#!/usr/bin/env python3
"""
Finalize voicebank after Breeze-TTS-2 generation:
1. Verify all expected MP3s in scripts/voice_lines.json exist and are non-empty.
2. Rebuild web/public/game-assets/audio/voicebank/manifest.json with Breeze-TTS-2 metadata.
3. Remux all video clips in web/public/game-assets/video/clips/clip_C*.mp4 with their
   exact matching Breeze-TTS-2 audio tracks from data/chapters.json (extending last video
   frame if the new audio is slightly longer than the original video duration).
"""

import json
import os
import subprocess
import tempfile
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VL_PATH = ROOT / "scripts" / "voice_lines.json"
CH_PATH = ROOT / "data" / "chapters.json"
VB_ROOT = ROOT / "web" / "public" / "game-assets" / "audio" / "voicebank"
MANIFEST_PATH = VB_ROOT / "manifest.json"
CLIPS_DIR = ROOT / "web" / "public" / "game-assets" / "video" / "clips"


def probe_duration(path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe", "-v", "error",
            "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        text=True,
    ).strip()
    return float(out) if out else 0.0


def main():
    vl = json.loads(VL_PATH.read_text(encoding="utf-8"))
    ch = json.loads(CH_PATH.read_text(encoding="utf-8"))
    old_manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8")) if MANIFEST_PATH.exists() else {}

    missing = []
    counts = Counter()
    lines_meta = []

    for item in vl["lines"]:
        cid = item["character"]
        lid = item["line_id"]
        mp3 = VB_ROOT / cid / f"{lid}.mp3"
        if not mp3.exists() or mp3.stat().st_size < 500:
            missing.append(f"{cid}/{lid}.mp3")
            continue
        counts[cid] += 1
        lines_meta.append({
            "line_id": lid,
            "character": cid,
            "lang": item.get("lang", "yue" if cid not in ("npc_liu", "npc_player") or lid == "clip_C1_05" else "zh"),
            "url": f"/game-assets/audio/voicebank/{cid}/{lid}.mp3",
            "text": item["text_yue"],
            "bytes": mp3.stat().st_size,
        })

    if missing:
        print(f"WARNING: {len(missing)} missing MP3s:", missing[:15])
    else:
        print(f"VERIFIED: All {len(lines_meta)} voicebank MP3 files exist and are valid!")

    # Rebuild manifest.json
    chars = old_manifest.get("characters", {})
    for cid, cinfo in chars.items():
        cinfo["engine"] = "breeze_tts_2_mlx_4bit"
        cinfo["line_count"] = counts[cid]

    legacy_map = old_manifest.get("legacy_map", {})
    for c in ch["chapters"]:
        for card in c["cards"]:
            cid_str = card["card_id"]
            if card.get("audio_url", "").startswith("/game-assets/audio/voicebank/"):
                legacy_map[f"/game-assets/audio/cards/card_{cid_str}.m4a"] = card["audio_url"]
                legacy_map[f"/game-assets/audio/cards/{cid_str}.m4a"] = card["audio_url"]

    new_manifest = {
        "version": 2,
        "engine": "breeze_tts_2_mlx_4bit",
        "total_lines": len(lines_meta),
        "characters": chars,
        "legacy_map": legacy_map,
        "lines": lines_meta,
    }
    MANIFEST_PATH.write_text(json.dumps(new_manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {MANIFEST_PATH} ({len(lines_meta)} lines)")

    # Remux synthetic MP4 video clips referenced in chapters.json
    # IMPORTANT: Preserve all 42 authentic TVB / HK / Cantonese subtitled clips with real original Cantonese audio!
    REAL_TVB_CLIPS = {
        "C1_01", "C1_02", "C1_03", "C1_04", "C1_05", "C1_06", "C1_07", "C1_08",
        "C2_01", "C2_02", "C2_03", "C2_04", "C2_05", "C2_06", "C2_07", "C2_08",
        "C2_09", "C2_10", "C2_11", "C2_12", "C2_13", "C2_14", "C2_15", "C2_16", "C2_17",
        "C2_18", "C2_19", "C2_20", "C2_21", "C2_22",
        "C3_01", "C3_02", "C3_03", "C3_04", "C3_05", "C3_06", "C3_07", "C3_08", "C3_09", "C3_10",
        "C3_11", "C3_12",
    }
    remuxed = 0
    for c in ch["chapters"]:
        for card in c["cards"]:
            if card.get("card_id") in REAL_TVB_CLIPS:
                continue
            mc = card.get("media_clip") or {}
            v_url = mc.get("video_url") or ""
            a_url = mc.get("audio_url") or ""
            if not v_url or not a_url:
                continue
            v_path = ROOT / "web" / "public" / v_url.lstrip("/")
            a_path = ROOT / "web" / "public" / a_url.lstrip("/")
            if not v_path.exists() or not a_path.exists():
                print(f"  Skip remux {card['card_id']}: missing {v_path.exists()} / {a_path.exists()}")
                continue

            v_dur = probe_duration(v_path)
            a_dur = probe_duration(a_path)
            pad_sec = max(0.0, a_dur - v_dur + 0.15)

            with tempfile.NamedTemporaryFile(suffix=".mp4", delete=False, dir=str(CLIPS_DIR)) as tmp:
                tmp_mp4 = tmp.name
            try:
                if pad_sec > 0.05:
                    # Extend last video frame cleanly to match new audio length
                    cmd = [
                        "ffmpeg", "-y", "-loglevel", "error",
                        "-i", str(v_path), "-i", str(a_path),
                        "-vf", f"tpad=stop_mode=clone:stop_duration={pad_sec:.2f}",
                        "-map", "0:v:0", "-map", "1:a:0",
                        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "veryfast", "-crf", "22",
                        "-c:a", "aac", "-b:a", "128k",
                        "-shortest", "-movflags", "+faststart",
                        tmp_mp4,
                    ]
                else:
                    cmd = [
                        "ffmpeg", "-y", "-loglevel", "error",
                        "-i", str(v_path), "-i", str(a_path),
                        "-map", "0:v:0", "-map", "1:a:0",
                        "-c:v", "copy", "-c:a", "aac", "-b:a", "128k",
                        "-movflags", "+faststart",
                        tmp_mp4,
                    ]
                subprocess.run(cmd, check=True)
                os.replace(tmp_mp4, v_path)
                remuxed += 1
            finally:
                if os.path.exists(tmp_mp4):
                    os.remove(tmp_mp4)

    print(f"Remuxed {remuxed} video clips in {CLIPS_DIR}!")


if __name__ == "__main__":
    main()
