#!/usr/bin/env python3
"""
Audit & surgically auto-trim trailing post-EOS blips across all 243 voicebank MP3s.
Also outputs exact `--line-ids` for any truly broken/oversized clips that need a seed-offset retry.
"""

import argparse
import json
import os
import re
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VL_PATH = ROOT / "scripts" / "voice_lines.json"
VB_ROOT = ROOT / "web" / "public" / "game-assets" / "audio" / "voicebank"


def analyze_mp3(path: Path):
    dur_out = subprocess.check_output(
        [
            "ffprobe", "-v", "error",
            "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        text=True,
    ).strip()
    dur = float(dur_out) if dur_out else 0.0

    res = subprocess.run(
        [
            "ffmpeg", "-i", str(path),
            "-af", "silencedetect=noise=-36dB:d=0.65",
            "-f", "null", "-",
        ],
        capture_output=True,
        text=True,
    )
    starts = [float(x) for x in re.findall(r"silence_start:\s*([0-9.]+)", res.stderr)]
    ends = [float(x) for x in re.findall(r"silence_end:\s*([0-9.]+)", res.stderr)]
    gaps = []
    for i, s in enumerate(starts):
        e = ends[i] if i < len(ends) else dur
        if s > 0.25 and e < dur - 0.1:
            gaps.append((s, e, e - s, dur - e))
    return dur, gaps


def trim_at(path: Path, cut_sec: float):
    with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False, dir=str(path.parent)) as tmp:
        tmp_path = tmp.name
    try:
        subprocess.run(
            [
                "ffmpeg", "-y", "-loglevel", "error",
                "-i", str(path),
                "-t", f"{cut_sec:.3f}",
                "-af", "afade=t=out:st={:.3f}:d=0.06,apad=pad_dur=0.06".format(max(0.05, cut_sec - 0.06)),
                "-codec:a", "libmp3lame", "-b:a", "128k", "-ar", "32000",
                tmp_path,
            ],
            check=True,
        )
        os.replace(tmp_path, path)
    finally:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--trim-tails", action="store_true", help="Surgically trim obvious post-EOS noise blips")
    args = parser.parse_args()

    vl = json.loads(VL_PATH.read_text(encoding="utf-8"))
    trimmed = []
    needs_regen = []
    ok = 0

    for item in vl["lines"]:
        cid = item["character"]
        lid = item["line_id"]
        text = item["text_yue"].strip()
        is_en = item.get("lang") == "en" or lid.endswith("_en")
        is_card = lid.startswith("card_")
        mp3 = VB_ROOT / cid / f"{lid}.mp3"

        if not mp3.exists() or mp3.stat().st_size < 1000:
            needs_regen.append((cid, lid, "MISSING", 0.0, text[:30]))
            continue

        dur, gaps = analyze_mp3(mp3)

        # Surgical tail trim check:
        # 1) On short word cards (card_*), any gap >= 0.75s after the spoken word is trailing noise.
        # 2) On normal lines, a gap >= 1.65s near the end followed by <= 2.4s tail (or >= 1.1s followed by <= 0.85s blip).
        cut_point = None
        if is_card and gaps:
            s, e, gdur, tail = gaps[0]
            if gdur >= 0.75 and s >= 0.35:
                cut_point = s + 0.12
        elif gaps:
            s, e, gdur, tail = gaps[-1]
            if (gdur >= 1.65 and tail <= 2.45) or (gdur >= 1.1 and tail <= 0.85):
                cut_point = s + 0.12

        if cut_point is not None and args.trim_tails:
            trim_at(mp3, cut_point)
            trimmed.append((cid, lid, dur, cut_point))
            dur, gaps = analyze_mp3(mp3)

        if is_en:
            words = max(1, len(text.split()))
            max_expected = max(4.2, words * 0.72 + 2.5)
            min_expected = max(0.5, words * 0.15)
        elif is_card:
            chars = len(re.sub(r"[\s，。！？、：「」“”（）…—\-\[\]/]", "", text))
            max_expected = max(2.2, chars * 0.45 + 0.9)
            min_expected = 0.30
        else:
            chars = len(re.sub(r"[\s，。！？、：「」“”（）…—\-\[\]]", "", text))
            max_expected = max(3.5, chars * 0.42 + 2.8)
            min_expected = max(0.4, chars * 0.10)

        if dur > max_expected or dur < min_expected:
            needs_regen.append((cid, lid, f"DUR({dur:.1f}s vs {min_expected:.1f}-{max_expected:.1f}s)", dur, text[:32]))
        else:
            ok += 1

    print(f"Audit complete: {ok} OK, {len(trimmed)} tail-trimmed, {len(needs_regen)} need regen (total {len(vl['lines'])})")
    for c, l, old_d, new_d in trimmed:
        print(f"  TRIM  {c}/{l}.mp3  {old_d:.2f}s -> {new_d:.2f}s")
    for row in needs_regen:
        print(f"  REGEN {row[0]}/{row[1]}.mp3  dur={row[3]:.2f}s  {row[2]}  text={row[4]}")
    if needs_regen:
        print("REGEN_IDS=" + ",".join(r[1] for r in needs_regen))


if __name__ == "__main__":
    main()
