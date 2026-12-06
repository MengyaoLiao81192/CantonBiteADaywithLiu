#!/usr/bin/env python3
"""
《揾食广东：刘看山的一天》分角色粤语神经网络语音库生成工具
========================================================
用法：
  # 1. 全量生成（已存在的自动跳过，加 --force 强制重生成）
  python3 scripts/build_voicebank.py

  # 2. 以后每新增一个角色，先在 voice_profiles.json + voice_lines.json 添加配置，再跑：
  python3 scripts/build_voicebank.py --character <new_character_id>

输出目录：
  web/public/game-assets/audio/voicebank/<character_id>/<line_id>.mp3
  web/public/game-assets/audio/voicebank/manifest.json
"""

import argparse
import asyncio
import json
import os
import subprocess
import tempfile
from pathlib import Path

import edge_tts
try:
    import opencc
    _CC_S2HK = opencc.OpenCC("s2hk")
except Exception:
    _CC_S2HK = None

ROOT = Path(__file__).resolve().parent.parent
PROFILES_PATH = ROOT / "scripts" / "voice_profiles.json"
LINES_PATH = ROOT / "scripts" / "voice_lines.json"
OUT_ROOT = ROOT / "web" / "public" / "game-assets" / "audio" / "voicebank"


def normalize_for_zh_hk_tts(text: str) -> str:
    """Convert Simplified Chinese to Hong Kong Traditional Chinese so zh-HK TTS pronounces 靚(leng3)/蝦餃/燒賣 accurately."""
    t = text.strip()
    # Fix ambiguous Cantonese particle 吓 -> 下 so zh-HK doesn't read it as haak3 (scare)
    t = t.replace("招呼吓", "招呼下").replace("睇吓", "睇下").replace("试吓", "试下").replace("等吓", "等下")
    if _CC_S2HK is not None:
        t = _CC_S2HK.convert(t)
    # Guarantee Cantonese 靚 (leng3) and colloquial characters
    t = t.replace("靓", "靚").replace("虾饺", "蝦餃").replace("烧卖", "燒賣").replace("买餸", "買餸")
    return t


async def synthesize_one(
    sem: asyncio.Semaphore,
    item: dict,
    profile: dict,
    force: bool,
) -> dict:
    char_id = item["character"]
    line_id = item["line_id"]
    text = normalize_for_zh_hk_tts(item["text_yue"])
    char_dir = OUT_ROOT / char_id
    char_dir.mkdir(parents=True, exist_ok=True)
    out_file = char_dir / f"{line_id}.mp3"
    web_url = f"/game-assets/audio/voicebank/{char_id}/{line_id}.mp3"

    if out_file.exists() and out_file.stat().st_size > 1500 and not force:
        return {"line_id": line_id, "character": char_id, "url": web_url, "status": "cached"}

    async with sem:
        last_err = None
        for attempt in range(3):
            try:
                with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as tmp:
                    raw_path = tmp.name
                try:
                    comm = edge_tts.Communicate(
                        text=text,
                        voice=profile["base_voice"],
                        rate=profile.get("rate", "+0%"),
                        pitch=profile.get("pitch", "+0Hz"),
                        volume=profile.get("volume", "+0%"),
                    )
                    await comm.save(raw_path)

                    af = profile.get("ffmpeg_filter", "").strip()
                    if af:
                        cmd = [
                            "ffmpeg",
                            "-y",
                            "-loglevel",
                            "error",
                            "-i",
                            raw_path,
                            "-af",
                            af,
                            "-codec:a",
                            "libmp3lame",
                            "-b:a",
                            "128k",
                            "-ar",
                            "32000",
                            str(out_file),
                        ]
                        subprocess.run(cmd, check=True)
                    else:
                        os.replace(raw_path, out_file)
                    return {
                        "line_id": line_id,
                        "character": char_id,
                        "url": web_url,
                        "status": "generated",
                    }
                finally:
                    if os.path.exists(raw_path):
                        os.remove(raw_path)
            except Exception as e:
                last_err = e
                await asyncio.sleep(1.5 * (attempt + 1))

        return {
            "line_id": line_id,
            "character": char_id,
            "url": web_url,
            "status": f"failed: {last_err}",
        }


async def main():
    parser = argparse.ArgumentParser(description="Build per-character Cantonese neural voicebank")
    parser.add_argument("--character", help="Only build lines for a specific character ID")
    parser.add_argument("--skip-prefix", help="Skip line_ids starting with this prefix (e.g. card_)")
    parser.add_argument("--force", action="store_true", help="Overwrite existing mp3 files")
    parser.add_argument("--concurrency", type=int, default=4, help="Max concurrent TTS requests")
    args = parser.parse_args()

    profiles_doc = json.loads(PROFILES_PATH.read_text(encoding="utf-8"))
    lines_doc = json.loads(LINES_PATH.read_text(encoding="utf-8"))
    characters = profiles_doc["characters"]
    all_lines = lines_doc["lines"]

    target_lines = [
        item for item in all_lines
        if (not args.character or item["character"] == args.character)
        and (not args.skip_prefix or not item["line_id"].startswith(args.skip_prefix))
    ]
    if not target_lines:
        raise SystemExit(f"No lines found for character={args.character}")

    OUT_ROOT.mkdir(parents=True, exist_ok=True)
    sem = asyncio.Semaphore(max(1, args.concurrency))

    tasks = []
    for item in target_lines:
        char_id = item["character"]
        if char_id not in characters:
            raise SystemExit(f"Missing voice profile for character: {char_id}")
        tasks.append(synthesize_one(sem, item, characters[char_id], args.force))

    results = await asyncio.gather(*tasks)
    ok_count = sum(1 for r in results if r["status"] in ("generated", "cached"))
    failed = [r for r in results if r["status"].startswith("failed")]

    # Rebuild full manifest across all defined characters and lines
    legacy_map = {}
    by_character = {}
    by_line = {}
    for item in all_lines:
        char_id = item["character"]
        line_id = item["line_id"]
        rel_url = f"/game-assets/audio/voicebank/{char_id}/{line_id}.mp3"
        if (OUT_ROOT / char_id / f"{line_id}.mp3").exists():
            by_line[line_id] = {
                "character": char_id,
                "url": rel_url,
                "text_yue": item["text_yue"],
            }
            by_character.setdefault(char_id, []).append(
                {
                    "line_id": line_id,
                    "url": rel_url,
                    "text_yue": item["text_yue"],
                }
            )
            if item.get("legacy_url"):
                legacy_map[item["legacy_url"]] = rel_url

    manifest = {
        "version": 1,
        "engine": "edge_tts_zh_hk_neural",
        "characters": {
            cid: {
                "name_zh": cfg["name_zh"],
                "name_en": cfg["name_en"],
                "persona": cfg["persona"],
                "base_voice": cfg["base_voice"],
                "line_count": len(by_character.get(cid, [])),
            }
            for cid, cfg in characters.items()
        },
        "legacy_map": legacy_map,
        "by_line": by_line,
        "by_character": by_character,
    }
    (OUT_ROOT / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    print(f"Voicebank build complete: {ok_count}/{len(results)} ready ({len(failed)} failed).")
    print(f"Manifest written: {OUT_ROOT / 'manifest.json'} ({len(by_line)} total lines, {len(legacy_map)} legacy mappings)")
    for f in failed:
        print("  FAILED:", f)
    if failed:
        raise SystemExit(1)


if __name__ == "__main__":
    asyncio.run(main())
