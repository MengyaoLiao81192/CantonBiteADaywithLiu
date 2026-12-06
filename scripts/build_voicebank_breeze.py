#!/usr/bin/env python3
"""
《揾食广东：刘看山的一天》本地 Breeze-TTS-2 (MLX 4-bit) 原生明快版粤语配音生成器 (v2 · 1.25x 自然对话节奏)
====================================================================================================
改进点：
  - 使用原生快节奏清晰粤语锚点 + 显式快语速 Voice Direction (`cfg_scale=2.6`) 重新生成全部 8 位广府 NPC 台词
  - 配合自然句间静音微收紧 (`stop_duration=0.22`) 与透明微调 (`atempo=1.15`，短词卡 `atempo=1.08`)，
    成品相比最初 1.0x 版本自然提速约 **1.25 倍**，同时彻底避免 1.5x 后期变速的发紧/失真感
  - 刘看山 (`npc_liu`) 语气词与玩家 (`npc_player`) 中性少年短句保持原样不动
"""

import argparse
from concurrent.futures import ThreadPoolExecutor
import gc
import json
import os
import subprocess
import tempfile
import time
from pathlib import Path

import mlx.core as mx
import numpy as np
import soundfile as sf
from mlx_audio.tts.utils import load_model

ROOT = Path(__file__).resolve().parent.parent
LINES_PATH = ROOT / "scripts" / "voice_lines.json"
OUT_ROOT = ROOT / "web" / "public" / "game-assets" / "audio" / "voicebank"
ANCHOR_ROOT = ROOT / "scripts" / "breeze_anchors"
DONE_ROOT = ROOT / "scripts" / "breeze_done_v2"
MODEL_ID = "mlx-community/Breeze-TTS-2-mlx-4bit"

CANTON_CAST = {
    "npc_mama": {
        "anchor_file": "npc_mama_yue.wav",
        "anchor_text": "得闲饮茶呀！今晚记得返屋企饮靓汤！",
        "instruct": "一位讲地道广州粤语的五十岁西关阿妈，温暖爽朗的女中音，语速偏快、明快流畅自然、干脆利落，没有多余停顿。",
        "seed": 2101,
    },
    "npc_auntie_fang": {
        "anchor_file": "npc_auntie_fang_yue.wav",
        "anchor_text": "哎呀叫得咁甜！芳姐顺手搭多两棵靓葱畀你啦！",
        "instruct": "一位讲地道广州粤语的四十二岁菜档大姐，嗓门亮堂清脆、语速偏快干脆利落，热情爽快带街市烟火气，绝不拖沓。",
        "seed": 2606,
    },
    "npc_auntie_dou": {
        "anchor_file": "npc_auntie_dou_yue.wav",
        "anchor_text": "朝早石磨磨出嚟嘅豆腐最滑最香，你摸吓仲暖笠笠㗎！",
        "instruct": "一位讲地道广州粤语的五十五岁温婉手艺人阿姨，音色柔美亲切，语速自然轻快流利、干净利落不慢吞吞。",
        "seed": 2010,
    },
    "npc_grandpa_herb": {
        "anchor_file": "npc_grandpa_herb_yue.wav",
        "anchor_text": "后生仔唔好成日熬夜呀，快啲饮返碗凉茶下下火啦！",
        "instruct": "一位讲地道广州粤语的七十二岁老中医阿爷，浑厚略带沙哑的慈祥男低音，吐字清晰干脆、语速自然流畅不拖泥带水。",
        "seed": 2505,
    },
    "npc_uncle_bing": {
        "anchor_file": "npc_uncle_bing_yue.wav",
        "anchor_text": "哈哈，识做喎！饮茶最紧要系开心嘛！",
        "instruct": "一位讲地道广州粤语的六十五岁退休老茶客阿叔，声音明朗爽快、乐呵健谈，语速轻快活泼带笑意，干净利落。",
        "seed": 2202,
    },
    "npc_uncle_hai": {
        "anchor_file": "npc_uncle_hai_yue.wav",
        "anchor_text": "游水海鲜新鲜到跳起呀！要清蒸定滚汤，海叔帮你拣最靓嗰条！",
        "instruct": "一位讲地道广州粤语的五十岁豪迈海鲜档老板，嗓音粗犷洪亮中气足，语速偏快干脆、街市吆喝爽利有力，不拖沓。",
        "seed": 2909,
    },
    "npc_bro_ming": {
        "anchor_file": "npc_bro_ming_yue.wav",
        "anchor_text": "要半肥瘦脢头肉系咪？哈哈，识食喎你！",
        "instruct": "一位讲地道香港粤语的二十八岁年轻烧腊档老板，青年男声清朗干练，语速偏快脆爽利落，自信潇洒。",
        "seed": 2707,
    },
    "npc_sz_student": {
        "anchor_file": "npc_sz_student_yue.wav",
        "anchor_text": "喂，表弟，收档啦。辛苦晒，食咗饭未呀，今晚我带你去西关行吓，顺便唱两首歌放松吓。",
        "instruct": "一位十八岁干净清朗的广州男生，讲地道广州粤语，说话清爽平实顺口、语速自然明快，每句结尾自然平稳收住，绝不上扬拉调。",
        "seed": 4404,
    },
    "npc_cousin_hao": {
        "anchor_file": "npc_cousin_hao_yue.wav",
        "anchor_text": "喂，表弟，收档啦。辛苦晒，食咗饭未呀，今晚我带你去西关行吓，顺便唱两首歌放松吓。",
        "instruct": "一位二十七岁温柔磁性的广州男中低音，讲地道广州粤语，说话松弛从容像老友聊天，语速自然流畅，句尾平稳收落，绝不拔高音调。",
        "seed": 4101,
    },
    "npc_granny_xia": {
        "anchor_file": "npc_granny_xia_yue.wav",
        "anchor_text": "朝早打完太极，坐低饮啖热茶食碗滚烫嘅艇仔粥，真系精神爽利！",
        "instruct": "一位讲地道广州西关粤语的七十岁慈祥老阿婆，嗓音温暖微带慈爱沙哑、笑意盈盈、爽朗亲切，语速自然明快流畅不拖沓。",
        "seed": 3101,
    },
    "npc_hk_office": {
        "anchor_file": "npc_hk_office_yue.wav",
        "anchor_text": "唔该晒！赶住搭早班高铁返香港返工，食碟鲜虾肠粉即刻满血复活！",
        "instruct": "一位讲地道香港粤语的二十七岁都市白领女青年，音色清亮干练、充满职场活力与效率感，语速偏快脆爽利落、咬字清晰自然。",
        "seed": 3202,
    },
    "npc_macao_jia": {
        "anchor_file": "npc_macao_jia_yue.wav",
        "anchor_text": "我专登由澳门过嚟西关打卡美食㗎，呢碟金黄马蹄糕好香好脆呀！",
        "instruct": "一位讲地道港澳粤语的二十一岁甜美活泼少女，音色清甜灵动、元气满满带惊喜笑意，语速轻快活泼流畅、自然可爱。",
        "seed": 3303,
    },
}

EXPRESSIVE_TEXT_OVERRIDES = {
    "story_ch1_0": "[笑] 朝早八点啦！炳叔坐喺满洲窗边等紧虾饺同叉烧包，你哋帮阿妈招呼吓老街坊吖！",
    "req_R1_01": "[笑] 靓仔，嚟一笼热辣辣嘅虾饺，唔该晒！",
    "req_R1_02": "仲要一笼开花叉烧包呀，配普洱最正！",
    "req_R1_03": "[笑] 嚟，阿叔帮你斟杯热茶！快讲声「唔该」，再行个叩指礼啦！",
    "ev_ch1_04": "[笑] 一盅两件叹慢板，呢啲先叫真正饮茶嘛！",
}


def encode_and_stamp(wav_path: str, out_mp3: Path, stamp_path: Path, is_short_word: bool):
    try:
        if is_short_word:
            # Ultra-short 2-4 char learning cards: clean edge trim + very gentle 1.08x so tones stay crystal clear
            af = (
                "silenceremove=start_periods=1:start_duration=0.03:start_threshold=-40dB,"
                "areverse,silenceremove=start_periods=1:start_duration=0.05:start_threshold=-40dB,areverse,"
                "atempo=1.08,apad=pad_dur=0.06,loudnorm=I=-15.5:TP=-1.5:LRA=9"
            )
        else:
            # Conversational sentences: gentle pause tightening + transparent 1.14x -> clean natural ~1.25x pace!
            af = (
                "silenceremove=start_periods=1:start_duration=0.04:start_threshold=-42dB:"
                "stop_periods=-1:stop_duration=0.22:stop_threshold=-38dB,"
                "areverse,silenceremove=start_periods=1:start_duration=0.06:start_threshold=-42dB,areverse,"
                "atempo=1.14,apad=pad_dur=0.06,loudnorm=I=-16:TP=-1.5:LRA=9"
            )
        out_mp3.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            [
                "ffmpeg", "-y", "-loglevel", "error",
                "-i", wav_path, "-af", af,
                "-codec:a", "libmp3lame", "-b:a", "128k", "-ar", "32000",
                str(out_mp3),
            ],
            check=True,
        )
        os.chmod(out_mp3, 0o644)
        stamp_path.write_text(f"{MODEL_ID}:v2_125x\n", encoding="utf-8")
    finally:
        if os.path.exists(wav_path):
            os.remove(wav_path)


def compute_max_tokens(text: str, is_short_word: bool) -> int:
    if is_short_word:
        return 120
    chars = max(6, len(text))
    return min(460, max(140, chars * 10))


def main():
    parser = argparse.ArgumentParser(description="Regenerate 8 Guangdong NPC Cantonese voices natively at brisk ~1.25x pace")
    parser.add_argument("--characters", help="Comma-separated character_ids")
    parser.add_argument("--line-ids", help="Comma-separated specific line_ids")
    parser.add_argument("--resume", action="store_true")
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--seed-offset", type=int, default=0)
    args = parser.parse_args()

    char_filter = {c.strip() for c in args.characters.split(",") if c.strip()} if args.characters else None
    id_filter = {i.strip() for i in args.line_ids.split(",") if i.strip()} if args.line_ids else None

    lines_doc = json.loads(LINES_PATH.read_text(encoding="utf-8"))
    DONE_ROOT.mkdir(parents=True, exist_ok=True)

    targets = []
    for item in lines_doc["lines"]:
        cid, lid = item["character"], item["line_id"]
        if cid not in CANTON_CAST:
            continue
        if char_filter and cid not in char_filter:
            continue
        if id_filter and lid not in id_filter:
            continue
        stamp = DONE_ROOT / f"{cid}__{lid}.ok"
        out_mp3 = OUT_ROOT / cid / f"{lid}.mp3"
        if args.resume and not args.force and stamp.exists() and out_mp3.exists():
            continue
        targets.append(item)

    if not targets:
        print("All matched Cantonese NPC lines already regenerated!", flush=True)
        return

    try:
        mx.set_cache_limit(512 * 1024 * 1024)
    except Exception:
        pass

    t_load = time.time()
    model = load_model(MODEL_ID)
    print(f"Loaded {MODEL_ID} in {time.time() - t_load:.1f}s; regenerating {len(targets)} native brisk Cantonese lines...", flush=True)

    t_all = time.time()
    futures = []
    with ThreadPoolExecutor(max_workers=4) as pool:
        for idx, item in enumerate(targets, 1):
            char_id = item["character"]
            line_id = item["line_id"]
            cfg = CANTON_CAST[char_id]
            anchor_path = ANCHOR_ROOT / cfg["anchor_file"]

            text = EXPRESSIVE_TEXT_OVERRIDES.get(line_id, item["text_yue"]).strip()
            is_short_word = line_id.startswith("card_")
            instruct = cfg["instruct"]
            if is_short_word:
                instruct = instruct + " 发音清晰准确、干净利落，粤语单字声调标准。"

            max_tokens = compute_max_tokens(text, is_short_word)
            t0 = time.time()
            chunks = list(
                model.generate(
                    text=text,
                    ref_audio=str(anchor_path),
                    ref_text=cfg["anchor_text"],
                    instruct=instruct,
                    cfg_scale=2.6,
                    temperature=0.76 if is_short_word else 0.78,
                    seed=cfg["seed"] + args.seed_offset,
                    max_tokens=max_tokens,
                )
            )
            audio = np.concatenate([np.array(c.audio) for c in chunks])
            sr = chunks[0].sample_rate
            del chunks
            try:
                mx.clear_cache()
            except Exception:
                pass
            if idx % 10 == 0:
                gc.collect()

            with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
                wav_path = tmp.name
            sf.write(wav_path, audio, sr)

            out_mp3 = OUT_ROOT / char_id / f"{line_id}.mp3"
            stamp_path = DONE_ROOT / f"{char_id}__{line_id}.ok"
            futures.append(pool.submit(encode_and_stamp, wav_path, out_mp3, stamp_path, is_short_word))

            dur = len(audio) / sr
            elapsed = time.time() - t0
            total_el = time.time() - t_all
            eta = (total_el / idx) * (len(targets) - idx)
            print(
                f"[{idx}/{len(targets)}] {char_id}/{line_id}.mp3  raw={dur:.2f}s  gen={elapsed:.1f}s  ETA={eta/60:.1f}m  text={text[:28]}",
                flush=True,
            )

        for f in futures:
            f.result()

    print(f"ALL DONE: {len(targets)} brisk Cantonese lines in {(time.time() - t_all)/60:.1f} min!", flush=True)


if __name__ == "__main__":
    main()
