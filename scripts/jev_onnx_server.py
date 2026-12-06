#!/usr/bin/env python3
"""
Cross-Platform ONNXRuntime Server for Fine-Tuned Qwen-Audio-3.1-Jev-Tiny
========================================================================
Drop-in compatible with `scripts/jev_ft_server.py` (`/health`, `/evaluate` on port 3005),
executing the exported multi-platform ONNX bundle (`exports/jev-finetuned-onnx/`):
  - jev_audio_encoder.onnx
  - jev_text_embed.onnx
  - jev_decoder_heads.onnx

Automatically selects the best available ONNXRuntime execution provider:
  CUDAExecutionProvider -> CoreMLExecutionProvider -> DmlExecutionProvider -> CPUExecutionProvider

Usage:
  .venv-jev/bin/python scripts/jev_onnx_server.py --host 127.0.0.1 --port 3005
  .venv-jev/bin/python scripts/jev_onnx_server.py --onnx-dir exports/jev-finetuned-onnx --provider cpu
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
import onnxruntime as ort
import soundfile as sf

from qwen_audio_jev.hf.processing_jev import JevProcessor
from qwen_audio_jev.protocol import bundle_for, normalize_request, response_for

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_ONNX_DIR = ROOT / "exports" / "jev-finetuned-onnx"

# Mirror exact 27-entry game vocab from scripts/jev_ft_server.py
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


def pick_providers(requested: str = "auto") -> list[str]:
    avail = ort.get_available_providers()
    if requested == "cpu":
        return ["CPUExecutionProvider"]
    if requested == "coreml" and "CoreMLExecutionProvider" in avail:
        return ["CoreMLExecutionProvider", "CPUExecutionProvider"]
    if requested == "cuda" and "CUDAExecutionProvider" in avail:
        return ["CUDAExecutionProvider", "CPUExecutionProvider"]
    if requested == "dml" and "DmlExecutionProvider" in avail:
        return ["DmlExecutionProvider", "CPUExecutionProvider"]
    # Auto: prefer CUDA/DML on GPU boxes, CPU on macOS (fastest & most consistent for dynamic seq)
    ordered = []
    for p in ["CUDAExecutionProvider", "DmlExecutionProvider", "CPUExecutionProvider"]:
        if p in avail:
            ordered.append(p)
    return ordered or ["CPUExecutionProvider"]


def sigmoid(x: float) -> float:
    return float(1.0 / (1.0 + np.exp(-x)))


def softmax(vals: np.ndarray) -> np.ndarray:
    e = np.exp(vals - np.max(vals))
    return e / np.sum(e)


class JevOnnxEngine:
    def __init__(self, onnx_dir: Path, provider: str = "auto"):
        self.lock = threading.Lock()
        self.onnx_dir = onnx_dir
        t0 = time.time()

        manifest_path = onnx_dir / "export_manifest.json"
        self.manifest = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else {}
        self.window_size = int(self.manifest.get("audio_config", {}).get("window_size", 3000))
        self.processor = JevProcessor.from_pretrained(onnx_dir, max_length=2048)

        self.providers = pick_providers(provider)
        opts = ort.SessionOptions()
        opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL

        self.sess_audio = ort.InferenceSession(str(onnx_dir / "jev_audio_encoder.onnx"), opts, providers=self.providers)
        self.sess_embed = ort.InferenceSession(str(onnx_dir / "jev_text_embed.onnx"), opts, providers=self.providers)
        self.sess_dec = ort.InferenceSession(str(onnx_dir / "jev_decoder_heads.onnx"), opts, providers=self.providers)

        self.active_providers = self.sess_dec.get_providers()
        self.load_seconds = round(time.time() - t0, 2)
        print(
            f"[jev-onnx] Loaded ONNX bundle from {onnx_dir} (providers={self.active_providers}) in {self.load_seconds}s",
            flush=True,
        )

    def _run_request(self, req: dict) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        inp = self.processor(req)
        speech_list = inp["speech"]
        audio_chunks = []
        for speech_t in speech_list:
            arr = speech_t.numpy().astype(np.float32)
            parts = []
            for start in range(0, arr.shape[0], self.window_size):
                seg = arr[start : start + self.window_size][None, :, :]
                seg_len = np.array([seg.shape[1]], dtype=np.int64)
                emb, out_len = self.sess_audio.run(None, {"speech": seg, "speech_lengths": seg_len})
                parts.append(emb[0, : int(out_len[0])])
            audio_chunks.append(np.concatenate(parts, axis=0))

        input_ids = inp["input_ids"].numpy().astype(np.int64)
        embeds = self.sess_embed.run(None, {"input_ids": input_ids})[0]

        for chunk, beg, cnt in zip(audio_chunks, inp["feature_beg"], inp["fake_token_len"]):
            b, c = int(beg), int(cnt)
            embeds[0, b : b + c] = chunk[:c]

        seq_len = input_ids.shape[1]
        attn_mask = (
            inp["attention_mask"].numpy().astype(np.int64)
            if inp.get("attention_mask") is not None
            else np.ones((1, seq_len), dtype=np.int64)
        )
        pos_ids = (
            inp["position_ids"].numpy().astype(np.int64)
            if inp.get("position_ids") is not None
            else np.arange(seq_len, dtype=np.int64)[None, :]
        )
        dec_pos = np.array([int(inp["decision_position"])], dtype=np.int64)

        with self.lock:
            noul_logits, choice_logits, score_logits = self.sess_dec.run(
                None,
                {
                    "inputs_embeds": embeds,
                    "attention_mask": attn_mask,
                    "position_ids": pos_ids,
                    "decision_position": dec_pos,
                },
            )
        return noul_logits, choice_logits, score_logits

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
    ) -> dict:
        t0 = time.time()
        word, jp, m1_list, m2_list = self._resolve_target(target_card_id, target_word, jyutping)
        wav_path, rms, dur = self._ensure_wav16k_file(raw_bytes)
        try:
            if len(raw_bytes) < 400 or dur < 0.12 or rms < 0.006:
                return {
                    "ok": True,
                    "engine": "qwen-audio-jev-tiny-onnx",
                    "finetuned": True,
                    "target_card_id": target_card_id,
                    "target_word": word,
                    "jyutping": jp,
                    "silence": True,
                    "audio_stats": {"rms": round(rms, 4), "duration_s": round(dur, 2)},
                    "stage1": {"passed": False, "prob_true": 0.0, "threshold": threshold},
                    "stage2": None,
                    "latency_ms": int((time.time() - t0) * 1000),
                }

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
            noul_logits, _, _ = self._run_request(req1)
            p_true = sigmoid(float(noul_logits[0]))
            passed_stage1 = p_true >= threshold

            stage2 = None
            if (not passed_stage1) and m1_list and m2_list:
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
                _, choice_logits, _ = self._run_request(req2)
                probs2 = softmax(choice_logits[0, : len(req2["criteria"])]).tolist()
                ans2 = response_for(data2, probs2)["answers"]["q1"]
                probs_map = {k: round(float(v), 4) for k, v in ans2["probabilities"].items()}
                top_choice = ans2["choice"]
                top_mishear_prob = max(probs_map.get("mishear_1", 0.0), probs_map.get("mishear_2", 0.0))
                mishear_triggered = top_choice in ("mishear_1", "mishear_2") and top_mishear_prob >= 0.45
                stage2 = {
                    "choice": top_choice,
                    "probabilities": probs_map,
                    "mishear_triggered": mishear_triggered,
                    "mishear_label": " / ".join(m1_list if top_choice == "mishear_1" else m2_list) if mishear_triggered else "",
                }

            return {
                "ok": True,
                "engine": "qwen-audio-jev-tiny-onnx",
                "finetuned": True,
                "providers": self.active_providers,
                "meta": self.manifest.get("finetune_meta", {}),
                "target_card_id": target_card_id,
                "target_word": word,
                "jyutping": jp,
                "silence": False,
                "audio_stats": {"rms": round(rms, 4), "duration_s": round(dur, 2)},
                "stage1": {"passed": passed_stage1, "prob_true": round(p_true, 4), "threshold": threshold},
                "stage2": stage2,
                "latency_ms": int((time.time() - t0) * 1000),
            }
        finally:
            try:
                os.unlink(wav_path)
            except OSError:
                pass


def make_handler(engine: JevOnnxEngine):
    class Handler(BaseHTTPRequestHandler):
        def _send_json(self, code: int, payload: dict):
            raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def log_message(self, fmt, *args):
            pass

        def do_GET(self):
            if self.path == "/health":
                return self._send_json(
                    200,
                    {
                        "ok": True,
                        "engine": "qwen-audio-jev-tiny-onnx",
                        "finetuned": True,
                        "providers": engine.active_providers,
                        "meta": engine.manifest.get("finetune_meta", {}),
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
                raw_bytes = base64.b64decode(body.get("audio_base64", ""))
                res = engine.evaluate(
                    raw_bytes=raw_bytes,
                    target_card_id=str(body.get("target_card_id", "")).strip(),
                    target_word=str(body.get("target_word", "")).strip(),
                    jyutping=str(body.get("jyutping", "")).strip(),
                    threshold=float(body.get("threshold", 0.50)),
                )
                return self._send_json(200, res)
            except Exception as err:
                return self._send_json(500, {"ok": False, "error": str(err)})

    return Handler


def main():
    parser = argparse.ArgumentParser(description="Cross-Platform ONNXRuntime Server for Fine-Tuned Jev")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=3005)
    parser.add_argument("--onnx-dir", type=Path, default=DEFAULT_ONNX_DIR)
    parser.add_argument("--provider", default="auto", choices=["auto", "cpu", "coreml", "cuda", "dml"])
    args = parser.parse_args()

    engine = JevOnnxEngine(args.onnx_dir, provider=args.provider)
    server = ThreadingHTTPServer((args.host, args.port), make_handler(engine))
    print(f"[jev-onnx] Listening on http://{args.host}:{args.port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
