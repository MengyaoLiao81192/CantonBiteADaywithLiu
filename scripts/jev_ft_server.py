#!/usr/bin/env python3
"""
Fine-Tuned Qwen-Audio-3.1-Jev-Tiny Final Game Scoring Server (Port 3005)
========================================================================
Loads base `FunAudioLLM/Qwen-Audio-3.1-Jev-Tiny` + merged RTX 4090 LoRA adapter &
fine-tuned `audio_adaptor` + `jev_decision_head`.

Default weights priority:
  1. --ft-dir / env JEV_FT_DIR
  2. lab/jev_gpu_ft/output_plan_b  (Plan B: Pure-Binary `noul` + Breeze-TTS-2 Hard Negatives, 27 entries)
  3. lab/jev_gpu_ft/output         (Plan A fallback)

Supports ALL 25 playable spoken cards (+ 靓仔/靓女 variants) AND dynamically accepts
any `target_word` + `jyutping` for all 42 cards in `data/chapters.json`.

Usage:
  .venv-jev/bin/python scripts/jev_ft_server.py --host 127.0.0.1 --port 3005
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

import numpy as np
import soundfile as sf
import torch
from huggingface_hub import snapshot_download
from peft import PeftModel
from qwen_audio_jev.hf import JevForAudioDecision
from qwen_audio_jev.hf.processing_jev import JevProcessor
from qwen_audio_jev.protocol import bundle_for, normalize_request, response_for

ROOT = Path(__file__).resolve().parent.parent
PLAN_B_DIR = ROOT / "lab" / "jev_gpu_ft" / "output_plan_b"
PLAN_A_DIR = ROOT / "lab" / "jev_gpu_ft" / "output"
MODEL_ID = "FunAudioLLM/Qwen-Audio-3.1-Jev-Tiny"

# All 25 playable spoken cards (+ C2_01B 靓仔 & C2_01G 靓女 variants)
VOCAB = {
    "C1_01": ("虾饺", "haa1 gaau2", ["下饺子", "水饺", "煮饺子"], ["吓跑", "傻狗"]),
    "C1_02": ("烧卖", "siu1 maai2", ["收麦", "割麦", "收麦子"], ["小卖", "烧麦子"]),
    "C1_03": ("叉烧包", "caa1 siu1 baau1", ["擦扫把", "叉扫把", "扫把"], ["可数簿", "差少包"]),
    "C1_04": ("饮茶", "jam2 caa4", ["阴查", "暗查", "查案"], ["引查", "音差"]),
    "C1_05": ("唔该", "m4 goi1", ["锅盖", "五盖", "大锅盖"], ["唔改", "唔够"]),
    "C1_06": ("艇仔粥", "teng5 zai2 zuk1", ["停在竹", "停仔竹", "听载猪"], ["挺在竹", "亭仔粥"]),
    "C1_07": ("肠粉", "coeng4 fan2", ["唱粉", "长粉", "墙粉"], ["成分", "常粉"]),
    "C1_08": ("马蹄糕", "maa5 tai4 gou1", ["马踢高", "马跳高", "麻踢高"], ["马蹄锅", "麻提锅"]),
    "C2_01": ("老细", "lou5 sai3", ["两蚊", "两块", "二蚊"], ["凉粉", "亮蚊"]),
    "C2_01B": ("靓仔", "leng3 zai2", ["两蚊", "冷仔"], ["凉粉", "亮仔"]),
    "C2_01G": ("靓女", "leng3 neoi2", ["凉粉", "冷女"], ["两蚊", "令女"]),
    "C2_02": ("几多钱", "gei2 do1 cin2", ["鸡多前", "鸡多钱", "好多鸡"], ["几多鸡", "记多钱"]),
    "C2_03": ("平啲啦", "peng4 di1 laa1", ["拼低啦", "平底啦", "瓶底啦"], ["游客价", "平地啦"]),
    "C2_04": ("叉烧饭", "caa1 siu1 faan6", ["插手翻", "叉手翻", "掀案板"], ["差少饭", "茶烧饭"]),
    "C2_05": ("搭条葱", "daap3 tiu4 cung1", ["打条虫", "大条虫", "打虫"], ["抓虫", "答条葱"]),
    "C3_01": ("鸡骨草", "gai1 gwat1 cou2", ["鸡屁股草", "鸡屁股", "鸡股草"], ["鸡骨头", "街骨草"]),
    "C3_02": ("罗汉果", "lo4 hon3 gwo2", ["罗汉锅", "大铁锅", "铁锅"], ["落汉锅", "老汗果"]),
    "C3_03": ("菊花茶", "guk1 faa1 caa4", ["焗花蟹", "菊花蟹", "花蟹"], ["局花蟹", "谷花茶"]),
    "C3_04": ("大火", "daai6 fo2", ["带货", "直播带货", "卖货"], ["代货", "大伙"]),
    "C3_05": ("细火", "sai3 fo2", ["喷火火山", "火山", "爆火"], ["晒火", "洗火"]),
    "C3_06": ("夏枯草", "haa6 fu1 cou2", ["吓哭草", "下苦草", "虾哭草"], ["吓哭", "夏苦草"]),
    "C3_07": ("桑叶", "song1 jip6", ["双页", "伤叶"], ["桑树", "松叶"]),
    "C3_08": ("木棉花", "muk6 min4 faa1", ["没棉花", "塞棉花", "目瞪花"], ["没棉", "木棉草"]),
    "C3_09": ("鸡蛋花", "gai1 daan2 faa1", ["鸡蛋炒", "街蛋花"], ["鸡旦花", "鸡蛋茶"]),
    "C3_10": ("金银花", "gam1 ngan4 faa1", ["金银财", "甘银花"], ["金鱼花", "金银草"]),
    "C3_11": ("湿气重", "sap1 hei3 cung5", ["生气重", "十气重"], ["湿气虫", "实气重"]),
    "C3_12": ("上火", "soeng5 fo2", ["上网", "下火"], ["商货", "上货"]),
}

C2_01_ALIASES = {
    "靓仔": ("靓仔", "leng3 zai2"),
    "靚仔": ("靓仔", "leng3 zai2"),
    "靓女": ("靓女", "leng3 neoi2"),
    "靚女": ("靓女", "leng3 neoi2"),
    "恭喜发财": ("恭喜发财", "gung1 hei2 faat3 coi4"),
    "老细": ("老细", "lou5 sai3"),
    "老細": ("老细", "lou5 sai3"),
    "老板": ("老细", "lou5 sai3"),
}


def resolve_default_ft_dir() -> Path:
    env_dir = os.environ.get("JEV_FT_DIR", "").strip()
    if env_dir:
        return Path(env_dir)
    # Prefer Plan B only if it achieved high validated accuracy (>= 85% BalAcc);
    # otherwise fall back to Plan A (93.8% BalAcc) so real Cantonese speakers aren't over-rejected.
    if (PLAN_B_DIR / "lora_adapter").exists() and (PLAN_B_DIR / "heads_and_adaptor.pt").exists():
        try:
            meta = torch.load(PLAN_B_DIR / "heads_and_adaptor.pt", map_location="cpu", weights_only=True)
            if float(meta.get("best_bal_acc", 0.0)) >= 0.85:
                return PLAN_B_DIR
        except Exception:
            pass
    return PLAN_A_DIR


class FineTunedJevEngine:
    def __init__(self, ft_dir: Path):
        self.lock = threading.Lock()
        self.device = "cuda" if torch.cuda.is_available() else ("mps" if torch.backends.mps.is_available() else "cpu")
        self.dtype = torch.bfloat16 if self.device in ("cuda", "mps") else torch.float32
        self.ft_dir = ft_dir
        t0 = time.time()

        ckpt = Path(snapshot_download(MODEL_ID, local_files_only=True))
        self.processor = JevProcessor.from_pretrained(ckpt, max_length=2048)
        self.model = JevForAudioDecision.from_pretrained(
            ckpt, dtype=self.dtype, local_files_only=True, attn_implementation="sdpa"
        )

        lora_dir = ft_dir / "lora_adapter"
        heads_pt = ft_dir / "heads_and_adaptor.pt"
        self.finetuned = False
        self.pure_binary = False
        self.meta = {}

        if lora_dir.exists() and heads_pt.exists():
            self.model.language_model = PeftModel.from_pretrained(self.model.language_model, str(lora_dir))
            self.model.language_model = self.model.language_model.merge_and_unload()
            saved = torch.load(heads_pt, map_location="cpu", weights_only=True)
            self.model.audio_adaptor.load_state_dict(saved["audio_adaptor"])
            self.model.jev_decision_head.load_state_dict(saved["jev_decision_head"])
            self.finetuned = True
            mode = str(saved.get("mode", "plan_a_two_stage"))
            self.pure_binary = mode.startswith("plan_b")
            self.meta = {
                "mode": mode,
                "ft_dir": str(ft_dir.name),
                "best_epoch": saved.get("best_epoch"),
                "best_bal_acc": round(float(saved.get("best_bal_acc", 0.0)) * 100, 1),
                "best_prob_gap": round(float(saved.get("best_prob_gap", 0.0)), 3) if "best_prob_gap" in saved else None,
                "vocab_count": int(saved.get("vocab_count", len(VOCAB))),
            }

        self.model = self.model.to(self.device, dtype=self.dtype)
        self.model.eval()
        self.load_seconds = round(time.time() - t0, 2)
        print(
            f"[jev-ft] Loaded {MODEL_ID} (finetuned={self.finetuned}, pure_binary={self.pure_binary}, meta={self.meta}) "
            f"on {self.device} in {self.load_seconds}s",
            flush=True,
        )

    def _ensure_wav16k_file(self, raw_bytes: bytes) -> tuple[str, float, float]:
        is_wav = len(raw_bytes) >= 44 and raw_bytes[:4] == b"RIFF" and raw_bytes[8:12] == b"WAVE"
        if is_wav:
            tmp = tempfile.NamedTemporaryFile(suffix=".wav", delete=False)
            tmp.write(raw_bytes)
            tmp.close()
            wav_path = tmp.name
        else:
            tmp_in = tempfile.NamedTemporaryFile(suffix=".webm", delete=False)
            tmp_wav = tempfile.NamedTemporaryFile(suffix=".wav", delete=False)
            tmp_in.write(raw_bytes)
            tmp_in.close()
            tmp_wav.close()
            try:
                subprocess.run(
                    ["ffmpeg", "-y", "-loglevel", "error", "-i", tmp_in.name, "-ar", "16000", "-ac", "1", "-f", "wav", tmp_wav.name],
                    check=True,
                )
                wav_path = tmp_wav.name
            finally:
                try:
                    os.unlink(tmp_in.name)
                except OSError:
                    pass
        try:
            audio, sr = sf.read(wav_path, dtype="float32")
            if audio.ndim > 1:
                audio = audio.mean(axis=1)
            rms = float(np.sqrt(np.mean(audio ** 2))) if len(audio) > 0 else 0.0
            dur = float(len(audio) / max(1, sr))
        except Exception:
            rms, dur = 0.05, 1.0
        return wav_path, rms, dur

    def _resolve_target(self, target_card_id: str, target_word: str = "", jyutping: str = ""):
        entry = VOCAB.get(target_card_id)
        if target_card_id == "C2_01" and target_word.strip() in C2_01_ALIASES:
            w, jp = C2_01_ALIASES[target_word.strip()]
            m1 = entry[2] if entry else ["两蚊"]
            m2 = entry[3] if entry else ["凉粉"]
            return w, jp, m1, m2
        if entry:
            return entry[0], entry[1], entry[2], entry[3]
        clean_word = target_word.strip() or target_card_id
        clean_jp = jyutping.strip() or clean_word
        return clean_word, clean_jp, [], []

    def evaluate(
        self,
        raw_bytes: bytes,
        target_card_id: str,
        target_word: str = "",
        jyutping: str = "",
        threshold: float = 0.50,
        run_stage2: bool | None = None,
        run_stage2_always: bool = False,
    ) -> dict:
        t0 = time.time()
        word, jp, m1_list, m2_list = self._resolve_target(target_card_id, target_word, jyutping)
        wav_path, rms, dur = self._ensure_wav16k_file(raw_bytes)
        try:
            # Fast silence guard (empty/near-silent mic click)
            if len(raw_bytes) < 400 or dur < 0.12 or rms < 0.006:
                return {
                    "ok": True,
                    "engine": "qwen-audio-jev-tiny-finetuned" if self.finetuned else "qwen-audio-jev-tiny-base",
                    "finetuned": self.finetuned,
                    "pure_binary": self.pure_binary,
                    "meta": self.meta,
                    "target_card_id": target_card_id,
                    "target_word": word,
                    "jyutping": jp,
                    "silence": True,
                    "audio_stats": {"rms": round(rms, 4), "duration_s": round(dur, 2)},
                    "stage1": {"passed": False, "prob_true": 0.0, "threshold": threshold},
                    "stage2": None,
                    "latency_ms": int((time.time() - t0) * 1000),
                }

            # Stage 1: Pure Binary Cantonese Verification (`noul`)
            req1 = normalize_request({
                "audio": wav_path,
                "task": "noul",
                "question_id": "q1",
                "question": f"说话人是否使用地道粤语准确说出了目标词「{word} ({jp})」？如果是普通话、英语、读偏空耳、无关词或噪音请判 false。",
                "criteria": {
                    "true": f"标准或清晰可辨的地道粤语「{word}」发音",
                    "false": "非粤语目标词（普通话、英语、空耳读偏、其他词或噪音）",
                },
            })
            inp1 = self.processor(req1).to(self.device)
            with self.lock, torch.inference_mode():
                out1 = self.model(**inp1)
                p_true = float(torch.sigmoid(out1.noul_logits[0]).float().item())

            passed_stage1 = p_true >= threshold
            stage2 = None

            # Optional Stage 2 (skipped by default in pure-binary Plan B mode for maximum speed!)
            want_stage2 = (
                bool(m1_list and m2_list)
                and (
                    run_stage2_always
                    or (run_stage2 is True and not passed_stage1)
                    or (run_stage2 is None and not self.pure_binary and not passed_stage1)
                )
            )
            if want_stage2:
                criteria2 = {
                    "mishear_1": f"空耳读成了「{' / '.join(m1_list)}」",
                    "mishear_2": f"空耳读成了「{' / '.join(m2_list)}」",
                    "other": "普通话直念、英文、其他无关词语或静音噪音",
                }
                req2 = normalize_request({
                    "audio": wav_path,
                    "task": "choice",
                    "question_id": "q1",
                    "question": f"玩家尝试念粤语「{word} ({jp})」但未通过，请判断它属于哪类空耳还是其他语音？",
                    "criteria": criteria2,
                })
                data2 = bundle_for(req2)
                inp2 = self.processor(req2).to(self.device)
                with self.lock, torch.inference_mode():
                    out2 = self.model(**inp2)
                    probs2 = out2.choice_logits[0, :len(req2["criteria"])].float().softmax(-1).tolist()
                ans2 = response_for(data2, probs2)["answers"]["q1"]
                probs_map = {k: round(float(v), 4) for k, v in ans2["probabilities"].items()}
                top_choice = ans2["choice"]
                top_mishear_prob = max(probs_map.get("mishear_1", 0.0), probs_map.get("mishear_2", 0.0))
                mishear_triggered = (not passed_stage1) and top_choice in ("mishear_1", "mishear_2") and top_mishear_prob >= 0.45
                stage2 = {
                    "choice": top_choice,
                    "probabilities": probs_map,
                    "mishear_triggered": mishear_triggered,
                    "mishear_label": " / ".join(m1_list if top_choice == "mishear_1" else m2_list) if mishear_triggered else "",
                    "labels": {
                        "mishear_1": " / ".join(m1_list),
                        "mishear_2": " / ".join(m2_list),
                        "other": "普通话 / 英文 / 无关词",
                    },
                }

            return {
                "ok": True,
                "engine": "qwen-audio-jev-tiny-finetuned" if self.finetuned else "qwen-audio-jev-tiny-base",
                "finetuned": self.finetuned,
                "pure_binary": self.pure_binary,
                "meta": self.meta,
                "target_card_id": target_card_id,
                "target_word": word,
                "jyutping": jp,
                "silence": False,
                "audio_stats": {"rms": round(rms, 4), "duration_s": round(dur, 2)},
                "stage1": {
                    "passed": passed_stage1,
                    "prob_true": round(p_true, 4),
                    "threshold": threshold,
                },
                "stage2": stage2,
                "latency_ms": int((time.time() - t0) * 1000),
            }
        finally:
            try:
                os.unlink(wav_path)
            except OSError:
                pass


def make_handler(engine: FineTunedJevEngine):
    class Handler(BaseHTTPRequestHandler):
        def _send_json(self, code: int, payload: dict):
            raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            try:
                self.send_response(code)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)
            except BrokenPipeError:
                pass

        def log_message(self, fmt, *args):
            pass

        def do_GET(self):
            if self.path == "/health":
                return self._send_json(
                    200,
                    {
                        "ok": True,
                        "engine": "qwen-audio-jev-tiny-finetuned" if engine.finetuned else "qwen-audio-jev-tiny-base",
                        "finetuned": engine.finetuned,
                        "pure_binary": engine.pure_binary,
                        "device": engine.device,
                        "meta": engine.meta,
                        "load_seconds": engine.load_seconds,
                        "vocab_count": len(VOCAB),
                    },
                )
            return self._send_json(404, {"ok": False, "error": "NOT_FOUND"})

        def do_POST(self):
            if self.path != "/evaluate":
                return self._send_json(404, {"ok": False, "error": "NOT_FOUND"})
            try:
                length = int(self.headers.get("Content-Length", "0"))
                body = json.loads(self.rfile.read(length).decode("utf-8"))
                audio_b64 = body.get("audio_base64", "")
                if not audio_b64:
                    return self._send_json(400, {"ok": False, "error": "MISSING_AUDIO"})
                raw_run_s2 = body.get("run_stage2", None)
                run_s2 = None if raw_run_s2 is None else bool(raw_run_s2)
                res = engine.evaluate(
                    base64.b64decode(audio_b64),
                    target_card_id=str(body.get("target_card_id", "C1_01")),
                    target_word=str(body.get("target_word", "")),
                    jyutping=str(body.get("jyutping", "")),
                    threshold=float(body.get("threshold", float(os.environ.get("JEV_FT_THRESHOLD", "0.50")))),
                    run_stage2=run_s2,
                    run_stage2_always=bool(body.get("run_stage2_always", False)),
                )
                return self._send_json(200, res)
            except Exception as exc:
                return self._send_json(500, {"ok": False, "error": "EVAL_ERROR", "message": str(exc)})

    return Handler


def main():
    parser = argparse.ArgumentParser(description="Fine-Tuned Qwen-Audio-Jev Final Scoring Server")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=3005)
    parser.add_argument("--ft-dir", default="")
    args = parser.parse_args()

    ft_dir = Path(args.ft_dir) if args.ft_dir else resolve_default_ft_dir()
    engine = FineTunedJevEngine(ft_dir)
    server = ThreadingHTTPServer((args.host, args.port), make_handler(engine))
    print(f"[jev-ft] Listening on http://{args.host}:{args.port} (weights={ft_dir})", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
