#!/usr/bin/env python3
"""
Local Qwen-Audio-3.1-Jev-Tiny Per-Word Independent Audio Decision Sidecar
=========================================================================
Runs FunAudioLLM/Qwen-Audio-3.1-Jev-Tiny once in memory on Apple Silicon MPS (or CPU)
and exposes a lightweight HTTP JSON API on 127.0.0.1:3002.

Strict Rules (BUG-61):
  1. Every target word (`target_card_id`) has its OWN completely independent Jev Choice
     candidate group (`WORD_JEV_GROUPS[card_id]`) — NEVER shared across different words!
  2. Each group has `n` options:
       - `correct`: Accurate Cantonese pronunciation of this target word
       - `mishear_1` .. `mishear_k`: This word's own phonetic mishear variant(s)
       - `other`: Unrelated speech, silence, or unclear audio
  3. Mishear trigger threshold is STRICTLY `0.7 / n`:
       - A mishear CG for `target_card_id` is triggered ONLY if `top_mishear_prob > 0.7 / n`.
       - NEVER force-assign a mishear when `top_mishear_prob <= 0.7 / n`!
       - NEVER assign a mishear belonging to any other word!

CLI helper:
  .venv-jev/bin/python scripts/jev_mishear_server.py --analyze-logs
    -> Evaluates every recorded audio file in server/mishear_logs/audio/ using its own
       independent per-word group and writes server/mishear_logs/jev_classification_report.md.
"""

import argparse
import base64
import json
import os
import subprocess
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import torch
from huggingface_hub import snapshot_download
from qwen_audio_jev.hf import JevForAudioDecision
from qwen_audio_jev.hf.processing_jev import JevProcessor
from qwen_audio_jev.protocol import bundle_for, normalize_request, response_for

ROOT = Path(__file__).resolve().parent.parent
MISHEAR_LOGS_DIR = ROOT / "server" / "mishear_logs"
MODEL_ID = "FunAudioLLM/Qwen-Audio-3.1-Jev-Tiny"

# 20 completely independent per-word Jev decision groups (zero cross-word sharing!).
# For each word, n = len(criteria), threshold = 0.7 / n.
WORD_JEV_GROUPS = {
    "C1_01": {
        "word": "虾饺 (haa1 gaau2)",
        "criteria": {
            "correct": "准确地道地说出了粤语「虾饺 (haa1 gaau2)」",
            "mishear_1": "把虾饺空耳或误读成了普通话「下饺子 / 煮饺子 / 水饺」",
            "mishear_2": "把虾饺空耳或误读成了「吓跑 / 下胶 / 傻狗」等谐音",
            "other": "说的是与虾饺完全无关的其他词语（例如靓仔、打招呼、噪音或无声）",
        },
    },
    "C1_02": {
        "word": "烧卖 (siu1 maai2)",
        "criteria": {
            "correct": "准确地道地说出了粤语「烧卖 (siu1 maai2)」",
            "mishear_1": "把烧卖空耳或误读成了「收麦 / 割麦 / 收麦子」",
            "mishear_2": "把烧卖空耳或误读成了「小卖 / 烧麦子 / 少买」等谐音",
            "other": "说的是与烧卖完全无关的其他词语、噪音或无声",
        },
    },
    "C1_03": {
        "word": "叉烧包 (caa1 siu1 baau1)",
        "criteria": {
            "correct": "准确地道地说出了粤语「叉烧包 (caa1 siu1 baau1)」",
            "mishear_1": "把叉烧包空耳或误读成了「擦扫把 / 叉扫把 / 扫把」",
            "mishear_2": "把叉烧包空耳或误读成了「可数簿 / 差少包 / 擦烧包」等谐音",
            "other": "说的是与叉烧包完全无关的其他词语、噪音或无声",
        },
    },
    "C1_04": {
        "word": "饮茶 (jam2 caa4)",
        "criteria": {
            "correct": "准确地道地说出了粤语「饮茶 (jam2 caa4)」",
            "mishear_1": "把饮茶空耳或误读成了「阴查 / 暗查 / 查案」",
            "mishear_2": "把饮茶空耳或误读成了「引查 / 音差 / 硬查」等谐音",
            "other": "说的是与饮茶完全无关的其他词语、噪音或无声",
        },
    },
    "C1_05": {
        "word": "唔该 (m4 goi1)",
        "criteria": {
            "correct": "准确地道地说出了粤语「唔该 (m4 goi1)」",
            "mishear_1": "把唔该空耳或误读成了「锅盖 / 五盖 / 嗯盖 / 屋盖」",
            "mishear_2": "把唔该空耳或误读成了「唔改 / 唔够 / 嗯改」等明显变调谐音",
            "other": "说的是与唔该完全无关的其他词语、噪音或无声",
        },
    },
    "C1_06": {
        "word": "艇仔粥 (teng5 zai2 zuk1)",
        "criteria": {
            "correct": "准确地道地说出了粤语「艇仔粥 (teng5 zai2 zuk1)」",
            "mishear_1": "把艇仔粥空耳或误读成了「停在竹 / 停仔竹 / 听载猪」",
            "mishear_2": "把艇仔粥空耳或误读成了「挺在竹 / 停在树 / 亭仔粥」等谐音",
            "other": "说的是与艇仔粥完全无关的其他词语、噪音或无声",
        },
    },
    "C1_07": {
        "word": "肠粉 (coeng4 fan2)",
        "criteria": {
            "correct": "准确地道地说出了粤语「肠粉 (coeng4 fan2)」",
            "mishear_1": "把肠粉空耳或误读成了「唱粉 / 长粉 / 墙粉 / 成分」等谐音",
            "other": "说的是与肠粉完全无关的其他词语、噪音或无声",
        },
    },
    "C1_08": {
        "word": "马蹄糕 (maa5 tai4 gou1)",
        "criteria": {
            "correct": "准确地道地说出了粤语「马蹄糕 (maa5 tai4 gou1)」",
            "mishear_1": "把马蹄糕空耳或误读成了「马踢高 / 马跳高 / 麻踢高」",
            "mishear_2": "把马蹄糕空耳或误读成了「马蹄锅 / 麻提锅 / 马踢锅」等谐音",
            "other": "说的是与马蹄糕完全无关的其他词语、噪音或无声",
        },
    },
    "C2_01": {
        "word": "老板 / 老细 / 靓仔靓女 (lou5 sai3 / leng3 zai2)",
        "criteria": {
            "correct": "准确地道地说出了粤语「老板 / 老细 / 靓仔 / 靓女」打招呼",
            "mishear_1": "把打招呼空耳或误读成了「两蚊 / 两块 / 二蚊 / 凉粉」",
            "other": "说的是与打招呼或两蚊完全无关的其他词语、噪音或无声",
        },
    },
    "C2_02": {
        "word": "几多钱 (gei2 do1 cin2)",
        "criteria": {
            "correct": "准确地道地说出了粤语「几多钱 (gei2 do1 cin2)」问价",
            "mishear_1": "把几多钱空耳或误读成了「鸡多前 / 鸡多钱 / 好多鸡 / 鸡在前」",
            "other": "说的是与几多钱完全无关的其他词语、噪音或无声",
        },
    },
    "C2_03": {
        "word": "平啲啦 (peng4 di1 laa1)",
        "criteria": {
            "correct": "准确地道地说出了粤语「平啲啦 (peng4 di1 laa1)」砍价",
            "mishear_1": "把平啲啦空耳或误读成了「拼低啦 / 平底啦 / 游客价 / 瓶底啦」",
            "other": "说的是与平啲啦完全无关的其他词语、噪音或无声",
        },
    },
    "C2_04": {
        "word": "叉烧饭 (caa1 siu1 faan6)",
        "criteria": {
            "correct": "准确地道地说出了粤语「叉烧饭 (caa1 siu1 faan6)」",
            "mishear_1": "把叉烧饭空耳或误读成了「插手翻 / 叉手翻 / 掀案板 / 差少饭」",
            "other": "说的是与叉烧饭完全无关的其他词语、噪音或无声",
        },
    },
    "C2_05": {
        "word": "搭条葱 (daap3 tiu4 cung1)",
        "criteria": {
            "correct": "准确地道地说出了粤语「搭条葱 (daap3 tiu4 cung1)」",
            "mishear_1": "把搭条葱空耳或误读成了「打条虫 / 大条虫 / 打虫 / 抓虫」",
            "other": "说的是与搭条葱完全无关的其他词语、噪音或无声",
        },
    },
    "C3_01": {
        "word": "鸡骨草 (gai1 gwat1 cou2)",
        "criteria": {
            "correct": "准确地道地说出了粤语「鸡骨草 (gai1 gwat1 cou2)」",
            "mishear_1": "把鸡骨草空耳或误读成了「鸡屁股草 / 鸡屁股 / 鸡股草」",
            "other": "说的是与鸡骨草完全无关的其他词语、噪音或无声",
        },
    },
    "C3_02": {
        "word": "罗汉果 (lo4 hon3 gwo2)",
        "criteria": {
            "correct": "准确地道地说出了粤语「罗汉果 (lo4 hon3 gwo2)」",
            "mishear_1": "把罗汉果空耳或误读成了「罗汉锅 / 大铁锅 / 铁锅 / 落汉锅」",
            "other": "说的是与罗汉果完全无关的其他词语、噪音或无声",
        },
    },
    "C3_03": {
        "word": "菊花茶 (guk1 faa1 caa4)",
        "criteria": {
            "correct": "准确地道地说出了粤语「菊花茶 (guk1 faa1 caa4)」",
            "mishear_1": "把菊花茶空耳或误读成了「焗花蟹 / 菊花蟹 / 局花蟹 / 花蟹」",
            "other": "说的是与菊花茶完全无关的其他词语、噪音或无声",
        },
    },
    "C3_04": {
        "word": "大火 (daai6 fo2)",
        "criteria": {
            "correct": "准确地道地说出了粤语「大火 (daai6 fo2)」",
            "mishear_1": "把大火空耳或误读成了「带货 / 直播带货 / 卖货 / 代货」",
            "other": "说的是与大火完全无关的其他词语、噪音或无声",
        },
    },
    "C3_05": {
        "word": "细火 (sai3 fo2)",
        "criteria": {
            "correct": "准确地道地说出了粤语「细火 (sai3 fo2)」",
            "mishear_1": "把细火空耳或误读成了「喷火火山 / 火山 / 爆火 / 晒火」",
            "other": "说的是与细火完全无关的其他词语、噪音或无声",
        },
    },
    "C3_06": {
        "word": "夏枯草 (haa6 fu1 cou2)",
        "criteria": {
            "correct": "准确地道地说出了粤语「夏枯草 (haa6 fu1 cou2)」",
            "mishear_1": "把夏枯草空耳或误读成了「吓哭草 / 下苦草 / 虾哭草 / 吓哭」",
            "other": "说的是与夏枯草完全无关的其他词语、噪音或无声",
        },
    },
    "C3_08": {
        "word": "木棉花 (muk6 min4 faa1)",
        "criteria": {
            "correct": "准确地道地说出了粤语「木棉花 (muk6 min4 faa1)」",
            "mishear_1": "把木棉花空耳或误读成了「没棉花 / 塞棉花 / 目瞪花 / 没棉」",
            "other": "说的是与木棉花完全无关的其他词语、噪音或无声",
        },
    },
}


class JevMishearEngine:
    def __init__(self):
        self.lock = threading.Lock()
        self.device = "mps" if torch.backends.mps.is_available() else "cpu"
        self.dtype = torch.bfloat16 if self.device == "mps" else torch.float32
        t0 = time.time()
        self.ckpt = Path(snapshot_download(MODEL_ID, local_files_only=True))
        self.processor = JevProcessor.from_pretrained(self.ckpt, max_length=2048)
        self.model = JevForAudioDecision.from_pretrained(
            self.ckpt,
            dtype=self.dtype,
            local_files_only=True,
            attn_implementation="sdpa",
        ).to(self.device)
        self.model.eval()
        self.load_seconds = round(time.time() - t0, 2)
        print(
            f"[jev-server] Loaded {MODEL_ID} on {self.device} ({self.dtype}) in {self.load_seconds}s "
            f"({len(WORD_JEV_GROUPS)} independent per-word groups, threshold=0.7/n)",
            flush=True,
        )

    def _to_wav16k(self, src_path: str) -> str:
        tmp = tempfile.NamedTemporaryFile(suffix=".wav", delete=False)
        tmp.close()
        subprocess.run(
            [
                "ffmpeg", "-y", "-loglevel", "error",
                "-i", src_path,
                "-ar", "16000", "-ac", "1", "-f", "wav",
                tmp.name,
            ],
            check=True,
        )
        return tmp.name

    def classify_file(
        self,
        audio_path: str,
        *,
        chapter_id: str = "",
        target_card_id: str = "",
        target_word: str = "",
    ) -> dict:
        # Strict per-word isolation: ONLY evaluate the target word's own independent group!
        # Never share or borrow mishear groups from other words.
        group = WORD_JEV_GROUPS.get(target_card_id)
        if not group:
            return {
                "ok": True,
                "engine": "qwen-audio-3.1-jev-tiny",
                "device": self.device,
                "isolated_word_mode": True,
                "target_card_id": target_card_id,
                "n": 0,
                "threshold": 0.0,
                "choice": "other",
                "correct_prob": 0.0,
                "other_prob": 1.0,
                "top_mishear_variant": "",
                "top_mishear_prob": 0.0,
                "mishear_total_prob": 0.0,
                "threshold_met": False,
                "assigned_card_id": "",
                "fallback_assigned": False,
                "probabilities": {},
            }

        wav_path = self._to_wav16k(audio_path)
        try:
            criteria = dict(group["criteria"])
            n = len(criteria)
            threshold = 0.7 / n
            word_label = target_word or group["word"]

            question = (
                f"玩家正在尝试用粤语念目标词「{word_label}」。"
                "请根据音频实际发音，判断它最符合哪一个选项？"
            )
            req = normalize_request(
                {
                    "audio": wav_path,
                    "task": "choice",
                    "question_id": "q1",
                    "question": question,
                    "criteria": criteria,
                }
            )
            data = bundle_for(req)
            inputs = self.processor(req)

            t0 = time.time()
            with self.lock, torch.inference_mode():
                output = self.model(**inputs.to(self.device))
                probs = output.choice_logits[0, : len(req["criteria"])].float().softmax(-1).tolist()
            elapsed = round(time.time() - t0, 3)

            resp = response_for(data, probs)
            ans = resp["answers"]["q1"]
            raw_probs = {k: float(v) for k, v in ans["probabilities"].items()}

            correct_prob = raw_probs.get("correct", 0.0)
            other_prob = raw_probs.get("other", 0.0)
            mishear_probs = {k: v for k, v in raw_probs.items() if k.startswith("mishear")}
            ranked_m = sorted(mishear_probs.items(), key=lambda kv: kv[1], reverse=True)
            top_variant, top_mishear_prob = ranked_m[0] if ranked_m else ("", 0.0)
            mishear_total_prob = sum(mishear_probs.values())

            # STRICT user rule: ONLY trigger this word's mishear if NOT confidently correct
            # AND top_mishear_prob > 0.7 / n! Zero fallback forcing, zero cross-word sharing!
            is_confident_correct = ans["choice"] == "correct" and correct_prob >= 0.70
            threshold_met = (not is_confident_correct) and (top_mishear_prob > threshold)
            assigned_card_id = target_card_id if threshold_met else ""

            return {
                "ok": True,
                "engine": "qwen-audio-3.1-jev-tiny",
                "device": self.device,
                "isolated_word_mode": True,
                "elapsed_sec": elapsed,
                "target_card_id": target_card_id,
                "n": n,
                "threshold": round(threshold, 4),
                "choice": ans["choice"],
                "correct_prob": round(correct_prob, 4),
                "other_prob": round(other_prob, 4),
                "top_mishear_variant": top_variant,
                "top_mishear_variant_desc": criteria.get(top_variant, ""),
                "top_mishear_prob": round(top_mishear_prob, 4),
                "mishear_total_prob": round(mishear_total_prob, 4),
                "threshold_met": threshold_met,
                "assigned_card_id": assigned_card_id,
                "fallback_assigned": False,
                "probabilities": {k: round(v, 4) for k, v in raw_probs.items()},
            }
        finally:
            if os.path.exists(wav_path):
                os.remove(wav_path)


def run_analyze_logs(engine: JevMishearEngine):
    jsonl_path = MISHEAR_LOGS_DIR / "all_mishears.jsonl"
    report_path = MISHEAR_LOGS_DIR / "jev_classification_report.md"
    records = []
    if jsonl_path.exists():
        for line in jsonl_path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line:
                records.append(json.loads(line))

    rows = []
    for rec in records:
        audio_rel = rec.get("audio_file") or ""
        audio_abs = MISHEAR_LOGS_DIR / audio_rel if audio_rel else None
        if not audio_abs or not audio_abs.exists():
            continue
        res = engine.classify_file(
            str(audio_abs),
            chapter_id=rec.get("chapter_id", ""),
            target_card_id=rec.get("target_card_id", ""),
            target_word=rec.get("target_word", ""),
        )
        rows.append((rec, res))
        print(
            f"[analyze-logs] {audio_rel} ({rec.get('target_card_id')}) -> "
            f"n={res['n']} thresh={res['threshold']} correct={res['correct_prob']} "
            f"top_m={res['top_mishear_prob']} trigger={res['threshold_met']} assigned={res['assigned_card_id']}",
            flush=True,
        )

    md = [
        "# Qwen-Audio-3.1-Jev-Tiny 单字独立空耳组分类报告（`0.7 / n` 严格阈值）",
        "",
        f"- **推理模型**：`{MODEL_ID}`（本地 Apple Silicon `{engine.device}` 实跑）",
        "- **决策规则（BUG-61）**：每个目标词拥有完全独立的 Jev `Choice` 候选组（含 `correct` 正确发音 + 当前词专属 `mishear_*` 变体 + `other` 无关语音，**绝不跨词共享**）；仅当当前词空耳变体概率 **严格大于 `0.7 / n`** 时才触发当前词对应的空耳 CG，绝不强行分配。",
        "",
        "| 录音文件 | 目标词 / 实录 ASR | 独立选项数 `n` / 阈值 `0.7/n` | 正确读音概率 | 当前词最高空耳概率 | 是否超过 `0.7/n` | 最终触发空耳 |",
        "|---|---|---|---|---|---|---|",
    ]
    for rec, res in rows:
        asr_txt = rec.get("spoken_input") or rec.get("recognized_text") or "(无文本)"
        trig_lbl = f"**是** → `{res['assigned_card_id']}`" if res["threshold_met"] else "否（不触发空耳）"
        md.append(
            f"| `{rec.get('audio_file')}` | `{rec.get('target_card_id')} {rec.get('target_word')}` / `{asr_txt}` | "
            f"`n={res['n']}` / `{res['threshold']:.4f}` | `{res['correct_prob']:.2%}` | "
            f"**`{res['top_mishear_prob']:.2%}`** (`{res['top_mishear_variant']}`) | "
            f"`{res['threshold_met']}` | {trig_lbl} |"
        )
    if not rows:
        md.append("| (无录音文件) | - | - | - | - | - | - |")

    report_path.write_text("\n".join(md) + "\n", encoding="utf-8")
    print(f"Wrote {report_path} ({len(rows)} audio files analyzed)", flush=True)


def make_handler(engine: JevMishearEngine):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, fmt, *args):
            pass

        def _send_json(self, code: int, payload: dict):
            raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def do_GET(self):
            if self.path == "/health":
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "engine": "qwen-audio-3.1-jev-tiny",
                        "device": engine.device,
                        "load_seconds": engine.load_seconds,
                        "classes": len(WORD_JEV_GROUPS),
                        "isolated_word_mode": True,
                        "threshold_formula": "0.7/n",
                    },
                )
                return
            self._send_json(404, {"ok": False, "error": "NOT_FOUND"})

        def do_POST(self):
            if self.path != "/classify-mishear":
                self._send_json(404, {"ok": False, "error": "NOT_FOUND"})
                return
            try:
                length = int(self.headers.get("Content-Length", "0"))
                body = json.loads(self.rfile.read(length).decode("utf-8"))
                audio_b64 = body.get("audio_base64") or ""
                if not audio_b64:
                    self._send_json(400, {"ok": False, "error": "MISSING_AUDIO_BASE64"})
                    return
                mime = str(body.get("mime_type") or "audio/webm").lower()
                ext = ".wav" if "wav" in mime else ".mp3" if "mp3" in mime or "mpeg" in mime else ".m4a" if "mp4" in mime or "m4a" in mime else ".webm"
                tmp_in = tempfile.NamedTemporaryFile(suffix=ext, delete=False)
                try:
                    tmp_in.write(base64.b64decode(audio_b64))
                    tmp_in.close()
                    result = engine.classify_file(
                        tmp_in.name,
                        chapter_id=str(body.get("chapter_id") or ""),
                        target_card_id=str(body.get("target_card_id") or ""),
                        target_word=str(body.get("target_word") or ""),
                    )
                    self._send_json(200, result)
                finally:
                    if os.path.exists(tmp_in.name):
                        os.remove(tmp_in.name)
            except Exception as exc:
                self._send_json(500, {"ok": False, "error": str(exc)})

    return Handler


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=3002)
    parser.add_argument("--analyze-logs", action="store_true")
    args = parser.parse_args()

    engine = JevMishearEngine()
    if args.analyze_logs:
        run_analyze_logs(engine)
        return

    server = ThreadingHTTPServer((args.host, args.port), make_handler(engine))
    print(f"[jev-server] Listening on http://{args.host}:{args.port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
