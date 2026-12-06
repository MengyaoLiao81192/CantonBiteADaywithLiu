#!/usr/bin/env python3
"""
Mishear Corpus Curation & Periodic Maintenance CLI
==================================================
Helps game operators manage player-collected Cantonese mishear logs in
`server/mishear_logs/` as more players contribute diverse pronunciations:

  1. --report : Aggregates real player mishears per target word, separates noise
                from high-frequency candidate mishears ready to be promoted into
                a new Mishear CG + Cantonese dialogue scene.
  2. --prune  : Identifies & removes unrelated/silent/low-value noise entries and
                stale/orphaned `.webm` recordings (defaults to --dry-run!).

Examples:
  python3 scripts/manage_mishear_corpus.py --report
  python3 scripts/manage_mishear_corpus.py --prune --dry-run
  python3 scripts/manage_mishear_corpus.py --prune --max-age-days 30 --apply
"""

import argparse
import json
import os
import time
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOGS_DIR = ROOT / "server" / "mishear_logs"
JSONL_PATH = LOGS_DIR / "all_mishears.jsonl"
AUDIO_DIR = LOGS_DIR / "audio"
REPORT_PATH = LOGS_DIR / "mishear_curation_report.md"

NOISE_MARKERS = {"", "无声", "没听清", "随便乱讲一句", "胡说八道测试", "???", "[audio]", "[audio-jev]"}


def load_records() -> list[dict]:
    if not JSONL_PATH.exists():
        return []
    out = []
    for line in JSONL_PATH.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            out.append(json.loads(line))
        except Exception:
            continue
    return out


def is_noise_record(rec: dict) -> bool:
    spoken = str(rec.get("spoken_input") or rec.get("recognized_text") or "").strip()
    if spoken in NOISE_MARKERS or len(spoken) < 2:
        # Keep only if it has a real non-tiny audio file and was flagged for review
        audio_rel = rec.get("audio_file") or ""
        audio_abs = LOGS_DIR / audio_rel if audio_rel else None
        if not audio_abs or not audio_abs.exists() or audio_abs.stat().st_size < 1500:
            return True
    if spoken in ("随便乱讲一句", "胡说八道测试"):
        return True
    return False


def cmd_report(min_promote_count: int = 2):
    records = load_records()
    by_card = defaultdict(Counter)
    word_names = {}
    untriggered_count = 0

    for rec in records:
        if is_noise_record(rec):
            continue
        cid = rec.get("target_card_id") or "UNKNOWN"
        word_names[cid] = rec.get("target_word") or word_names.get(cid, "")
        spoken = str(rec.get("spoken_input") or rec.get("recognized_text") or "").strip()
        if spoken:
            by_card[cid][spoken] += 1
        if not rec.get("cg_triggered"):
            untriggered_count += 1

    lines = [
        "# 玩家空耳词库演进与新 CG 候选巡检报告",
        "",
        f"- 生成时间：{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}",
        f"- 总记录数：{len(records)} 条（未触发已有 CG：{untriggered_count} 条）",
        f"- 晋升建议阈值：同一目标词下出现 **≥ {min_promote_count} 次** 的高频趣味误读，建议补充进该词专属空耳变体并视热度新增一张像素 CG 与 Breeze-TTS-2 粤语会话。",
        "",
        "| 目标词 | 高频玩家实录误读（次数） | 是否建议晋升/新增 CG |",
        "|---|---|---|",
    ]
    for cid in sorted(by_card.keys()):
        top_items = by_card[cid].most_common(6)
        summary = "、".join(f"`{w}`×{c}" for w, c in top_items)
        promotable = [w for w, c in top_items if c >= min_promote_count]
        advice = f"建议评审晋升：{', '.join(promotable)}" if promotable else "继续观察 / 可定期清理无关词"
        lines.append(f"| `{cid}` {word_names.get(cid, '')} | {summary} | {advice} |")

    if not by_card:
        lines.append("| (暂无有效记录) | - | - |")

    REPORT_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"[mishear-corpus] Wrote curation report -> {REPORT_PATH} ({len(by_card)} cards)")


def cmd_prune(max_age_days: int, apply: bool):
    records = load_records()
    now = time.time()
    cutoff = now - max_age_days * 86400
    kept = []
    removed = []
    referenced_audio = set()

    for rec in records:
        ts_str = rec.get("timestamp") or ""
        old_untriggered = False
        if ts_str:
            try:
                ts = datetime.fromisoformat(ts_str.replace("Z", "+00:00")).timestamp()
                if ts < cutoff and not rec.get("cg_triggered"):
                    old_untriggered = True
            except Exception:
                pass
        if is_noise_record(rec) or old_untriggered:
            removed.append(rec)
        else:
            kept.append(rec)
            if rec.get("audio_file"):
                referenced_audio.add(os.path.basename(rec["audio_file"]))

    orphan_audio = []
    if AUDIO_DIR.exists():
        for f in AUDIO_DIR.iterdir():
            if f.is_file() and f.name not in referenced_audio:
                orphan_audio.append(f)

    mode_lbl = "APPLY" if apply else "DRY-RUN"
    print(
        f"[mishear-corpus] [{mode_lbl}] total={len(records)} keep={len(kept)} "
        f"prune_records={len(removed)} prune_audio_files={len(orphan_audio)}"
    )
    if apply:
        JSONL_PATH.write_text(
            "\n".join(json.dumps(r, ensure_ascii=False) for r in kept) + ("\n" if kept else ""),
            encoding="utf-8",
        )
        for f in orphan_audio:
            f.unlink(missing_ok=True)
        print("[mishear-corpus] Pruned cleanly.")


def main():
    parser = argparse.ArgumentParser(description="Curate and prune player-collected Cantonese mishear logs")
    parser.add_argument("--report", action="store_true", help="Generate mishear curation & CG promotion report")
    parser.add_argument("--prune", action="store_true", help="Prune noise & stale unrelated logs/audio")
    parser.add_argument("--max-age-days", type=int, default=30, help="Prune untriggered logs older than N days")
    parser.add_argument("--min-promote-count", type=int, default=2, help="Min frequency to suggest CG promotion")
    parser.add_argument("--apply", action="store_true", help="Actually delete pruned items (default is dry-run)")
    args = parser.parse_args()

    if args.report or not args.prune:
        cmd_report(min_promote_count=args.min_promote_count)
    if args.prune:
        cmd_prune(max_age_days=args.max_age_days, apply=args.apply)


if __name__ == "__main__":
    main()
