#!/usr/bin/env python3
"""
Local Qwen/Qwen3-ASR-0.6B-hf Cantonese Language-Gate & ASR Server
=================================================================
Uses native Hugging Face `transformers` (`Qwen3ASRForConditionalGeneration` + `Qwen3ASRProcessor`)
— zero extra `qwen-asr` dependency required!

Supports Apple Silicon MPS / CUDA / CPU.
Automatically outputs BOTH:
  1. Spoken language identification (`Cantonese` -> yue, `Chinese` -> zh, `English` -> en, etc.)
  2. Auto-language transcript + optional forced-Cantonese transcript

Usage:
  .venv-jev/bin/python scripts/qwen3_asr_server.py --host 127.0.0.1 --port 3004
"""

import argparse
import base64
import io
import json
import os
import re
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np
import soundfile as sf
import torch
from transformers import Qwen3ASRForConditionalGeneration, Qwen3ASRProcessor

DEFAULT_MODEL_ID = "Qwen/Qwen3-ASR-0.6B-hf"

LANG_MAP = {
    "cantonese": "yue",
    "yue": "yue",
    "chinese": "zh",
    "mandarin": "zh",
    "zh": "zh",
    "english": "en",
    "en": "en",
    "japanese": "ja",
    "ja": "ja",
    "korean": "ko",
    "ko": "ko",
}


def load_wav_16k_mono(wav_bytes: bytes) -> tuple[np.ndarray, float, float]:
    audio, sr = sf.read(io.BytesIO(wav_bytes), dtype="float32")
    if audio.ndim > 1:
        audio = audio.mean(axis=1)
    if len(audio) == 0:
        return np.zeros(1600, dtype=np.float32), 0.0, 0.0

    if sr != 16000 and sr > 0:
        duration = len(audio) / float(sr)
        target_len = max(1, int(round(duration * 16000)))
        x_old = np.linspace(0.0, 1.0, len(audio), endpoint=False)
        x_new = np.linspace(0.0, 1.0, target_len, endpoint=False)
        audio = np.interp(x_new, x_old, audio).astype(np.float32)

    duration_sec = len(audio) / 16000.0
    rms_all = float(np.sqrt(np.mean(audio ** 2)))

    # Trim leading/trailing silence
    win = 320
    hop = 160
    if len(audio) > win:
        frames = np.lib.stride_tricks.sliding_window_view(audio, win)[::hop]
        frame_rms = np.sqrt(np.mean(frames ** 2, axis=1))
        peak = float(frame_rms.max()) if len(frame_rms) else 0.0
        if peak >= 0.004:
            thr = max(peak * 0.10, 0.005)
            active = np.where(frame_rms >= thr)[0]
            if len(active) > 0:
                start = max(0, int(active[0]) * hop - 1600)
                end = min(len(audio), int(active[-1]) * hop + win + 2400)
                audio = audio[start:end]

    mx = float(np.max(np.abs(audio))) if len(audio) else 0.0
    if mx > 1e-4:
        audio = (audio / mx * 0.90).astype(np.float32)

    return audio, rms_all, round(duration_sec, 2)


def parse_qwen3_asr_output(raw_text: str) -> tuple[str, str, str]:
    """
    Parse Qwen3-ASR output format: e.g. 'language Cantonese<asr_text>蝦餃'
    Returns (detected_lang_code, raw_lang_name, transcript_text).
    """
    s = (raw_text or "").strip()
    m = re.match(r"^\s*language\s+([^<\n]+?)\s*<asr_text>\s*(.*)$", s, flags=re.IGNORECASE | re.DOTALL)
    if m:
        raw_lang = m.group(1).strip()
        transcript = m.group(2).strip()
        code = LANG_MAP.get(raw_lang.lower(), raw_lang.lower())
        return code, raw_lang, transcript
    if "<asr_text>" in s:
        before, after = s.split("<asr_text>", 1)
        raw_lang = re.sub(r"^language\s+", "", before.strip(), flags=re.IGNORECASE).strip()
        code = LANG_MAP.get(raw_lang.lower(), raw_lang.lower())
        return code, raw_lang, after.strip()
    return "", "", s


class Qwen3AsrEngine:
    def __init__(self, model_id: str = DEFAULT_MODEL_ID, device: str = "auto"):
        self.lock = threading.Lock()
        self.model_id = model_id
        if device == "auto":
            if torch.cuda.is_available():
                self.device = "cuda"
            elif torch.backends.mps.is_available():
                self.device = "mps"
            else:
                self.device = "cpu"
        else:
            self.device = device

        self.dtype = torch.bfloat16 if self.device in ("cuda", "mps") else torch.float32
        t0 = time.time()
        self.processor = Qwen3ASRProcessor.from_pretrained(model_id)
        self.model = Qwen3ASRForConditionalGeneration.from_pretrained(
            model_id,
            dtype=self.dtype,
        ).to(self.device)
        self.model.eval()
        self.load_seconds = round(time.time() - t0, 2)
        print(
            f"[qwen3-asr] Loaded {model_id} on {self.device} ({self.dtype}) in {self.load_seconds}s",
            flush=True,
        )

    def _run_generate(self, samples: np.ndarray, force_lang: str = "", context_hint: str = "") -> str:
        messages = []
        if context_hint:
            messages.append({"role": "system", "content": context_hint})
        messages.append({"role": "user", "content": [{"type": "audio", "audio": samples}]})

        if force_lang:
            messages.append({"role": "assistant", "content": f"language {force_lang}<asr_text>"})
            prompt = self.processor.apply_chat_template(
                messages,
                add_generation_prompt=False,
                continue_final_message=True,
                tokenize=False,
            )
        else:
            prompt = self.processor.apply_chat_template(
                messages,
                add_generation_prompt=True,
                tokenize=False,
            )

        inputs = self.processor(
            text=prompt,
            audio=samples,
            return_tensors="pt",
        )
        inputs = {
            k: v.to(self.device, dtype=self.dtype) if torch.is_floating_point(v) else v.to(self.device)
            for k, v in inputs.items()
        }
        prompt_len = inputs["input_ids"].shape[1]

        with torch.no_grad():
            out_ids = self.model.generate(
                **inputs,
                max_new_tokens=64,
                do_sample=False,
            )
        gen_ids = out_ids[0, prompt_len:]
        return self.processor.tokenizer.decode(gen_ids, skip_special_tokens=True).strip()

    def recognize(self, wav_bytes: bytes, also_yue: bool = True, context_hint: str = "") -> dict:
        t0 = time.time()
        samples, rms, duration_sec = load_wav_16k_mono(wav_bytes)
        if len(samples) < 1600 or rms < 0.004:
            return {
                "ok": True,
                "engine": f"qwen3-asr-0.6b-{self.device}",
                "latency_ms": int((time.time() - t0) * 1000),
                "is_silent": True,
                "detected_lang": "",
                "raw_lang_tag": "",
                "text_auto": "",
                "text_yue": "",
                "raw_auto": "",
                "rms": round(rms, 4),
                "duration_sec": duration_sec,
            }

        with self.lock:
            raw_auto = self._run_generate(samples, force_lang="", context_hint=context_hint)
            detected_lang, raw_lang_name, text_auto = parse_qwen3_asr_output(raw_auto)

            text_yue = text_auto
            if also_yue and detected_lang != "yue":
                text_yue = self._run_generate(samples, force_lang="Cantonese", context_hint=context_hint)

        latency_ms = int((time.time() - t0) * 1000)
        return {
            "ok": True,
            "engine": f"qwen3-asr-0.6b-{self.device}",
            "latency_ms": latency_ms,
            "is_silent": False,
            "detected_lang": detected_lang,
            "raw_lang_tag": raw_lang_name,
            "text_auto": text_auto,
            "text_yue": text_yue,
            "raw_auto": raw_auto,
            "rms": round(rms, 4),
            "duration_sec": duration_sec,
        }


def make_handler(engine: Qwen3AsrEngine):
    class Handler(BaseHTTPRequestHandler):
        def _send_json(self, status: int, data: dict):
            raw = json.dumps(data, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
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
                        "engine": f"qwen3-asr-0.6b-{engine.device}",
                        "model_id": engine.model_id,
                        "device": engine.device,
                        "load_seconds": engine.load_seconds,
                    },
                )
            return self._send_json(404, {"ok": False, "error": "NOT_FOUND"})

        def do_POST(self):
            if self.path != "/recognize":
                return self._send_json(404, {"ok": False, "error": "NOT_FOUND"})
            try:
                length = int(self.headers.get("Content-Length", "0"))
                body = self.rfile.read(length)
                payload = json.loads(body.decode("utf-8"))
                audio_b64 = payload.get("audio_base64", "")
                if not audio_b64:
                    return self._send_json(400, {"ok": False, "error": "MISSING_AUDIO_BASE64"})
                wav_bytes = base64.b64decode(audio_b64)
                also_yue = bool(payload.get("also_yue", True))
                context_hint = str(payload.get("context_hint", "") or "")
                res = engine.recognize(wav_bytes, also_yue=also_yue, context_hint=context_hint)
                return self._send_json(200, res)
            except Exception as exc:
                return self._send_json(500, {"ok": False, "error": "INFERENCE_ERROR", "message": str(exc)})

    return Handler


def main():
    parser = argparse.ArgumentParser(description="Local Qwen3-ASR-0.6B-hf Server")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=3004)
    parser.add_argument("--model-id", default=os.environ.get("QWEN3_ASR_MODEL_ID", DEFAULT_MODEL_ID))
    parser.add_argument("--device", default="auto", choices=["auto", "mps", "cuda", "cpu"])
    args = parser.parse_args()

    engine = Qwen3AsrEngine(model_id=args.model_id, device=args.device)
    server = ThreadingHTTPServer((args.host, args.port), make_handler(engine))
    print(f"[qwen3-asr] Listening on http://{args.host}:{args.port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
