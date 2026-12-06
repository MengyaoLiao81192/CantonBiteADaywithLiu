#!/usr/bin/env python3
"""
Ultra-lightweight CPU SenseVoiceSmall (INT8 ONNX) Cantonese Language-Gate & ASR Server
======================================================================================
Uses `sherpa-onnx` + `sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17` (~228MB).
Runs on pure CPU in ~80-180ms per 1-4s utterance (zero GPU, zero PyTorch required!).

Outputs BOTH:
  1. True acoustic spoken language (`yue` Cantonese vs `zh` Mandarin vs `en` English vs `ja`/`ko`)
  2. Auto-language transcript + forced-Cantonese (`yue`) transcript

Usage:
  .venv-jev/bin/python scripts/sensevoice_server.py --host 127.0.0.1 --port 3003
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
from pathlib import Path

import numpy as np
import sherpa_onnx
import soundfile as sf

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_MODEL_DIR = ROOT / "lab" / "models" / "sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17"


def clean_tag(tag: str) -> str:
    if not tag:
        return ""
    m = re.search(r"<\|([^|]+)\|>", str(tag))
    return (m.group(1) if m else str(tag)).strip().lower()


def load_wav_16k_mono(wav_bytes: bytes) -> tuple[np.ndarray, float, float]:
    """Decode WAV bytes, mix to mono, resample to 16kHz if needed, trim silence, normalize."""
    audio, sr = sf.read(io.BytesIO(wav_bytes), dtype="float32")
    if audio.ndim > 1:
        audio = audio.mean(axis=1)
    if len(audio) == 0:
        return np.zeros(1600, dtype=np.float32), 0.0, 0.0

    # Linear resample if client didn't send 16kHz
    if sr != 16000 and sr > 0:
        duration = len(audio) / float(sr)
        target_len = max(1, int(round(duration * 16000)))
        x_old = np.linspace(0.0, 1.0, len(audio), endpoint=False)
        x_new = np.linspace(0.0, 1.0, target_len, endpoint=False)
        audio = np.interp(x_new, x_old, audio).astype(np.float32)
        sr = 16000

    duration_sec = len(audio) / 16000.0
    rms_all = float(np.sqrt(np.mean(audio ** 2)))

    # Trim leading/trailing silence so short 1-2s Cantonese words score cleanly
    win = 320  # 20ms
    hop = 160  # 10ms
    if len(audio) > win:
        frames = np.lib.stride_tricks.sliding_window_view(audio, win)[::hop]
        frame_rms = np.sqrt(np.mean(frames ** 2, axis=1))
        peak = float(frame_rms.max()) if len(frame_rms) else 0.0
        if peak >= 0.004:
            thr = max(peak * 0.10, 0.005)
            active = np.where(frame_rms >= thr)[0]
            if len(active) > 0:
                start = max(0, int(active[0]) * hop - 1600)  # 100ms pad
                end = min(len(audio), int(active[-1]) * hop + win + 2400)  # 150ms pad
                audio = audio[start:end]

    mx = float(np.max(np.abs(audio))) if len(audio) else 0.0
    if mx > 1e-4:
        audio = (audio / mx * 0.90).astype(np.float32)

    return audio, rms_all, round(duration_sec, 2)


class SenseVoiceEngine:
    def __init__(self, model_dir: Path, num_threads: int = 4, load_yue_dual: bool = True):
        self.lock = threading.Lock()
        self.model_dir = model_dir
        model_path = model_dir / "model.int8.onnx"
        if not model_path.exists():
            model_path = model_dir / "model.onnx"
        tokens_path = model_dir / "tokens.txt"
        if not model_path.exists() or not tokens_path.exists():
            raise FileNotFoundError(
                f"SenseVoice model files not found in {model_dir} "
                "(need model.int8.onnx/model.onnx and tokens.txt)"
            )

        t0 = time.time()
        self.rec_auto = sherpa_onnx.OfflineRecognizer.from_sense_voice(
            model=str(model_path),
            tokens=str(tokens_path),
            num_threads=num_threads,
            provider="cpu",
            language="auto",
            use_itn=False,
        )
        self.rec_yue = None
        if load_yue_dual:
            self.rec_yue = sherpa_onnx.OfflineRecognizer.from_sense_voice(
                model=str(model_path),
                tokens=str(tokens_path),
                num_threads=num_threads,
                provider="cpu",
                language="yue",
                use_itn=False,
            )
        self.load_seconds = round(time.time() - t0, 2)
        self.model_file = model_path.name
        print(
            f"[sensevoice] Loaded {self.model_file} on CPU (threads={num_threads}, dual_yue={load_yue_dual}) "
            f"in {self.load_seconds}s",
            flush=True,
        )

    def recognize(self, wav_bytes: bytes, also_yue: bool = True) -> dict:
        t0 = time.time()
        samples, rms, duration_sec = load_wav_16k_mono(wav_bytes)
        if len(samples) < 1600 or rms < 0.004:
            return {
                "ok": True,
                "engine": "sensevoice-small-int8-cpu",
                "latency_ms": int((time.time() - t0) * 1000),
                "is_silent": True,
                "detected_lang": "",
                "raw_lang_tag": "",
                "text_auto": "",
                "text_yue": "",
                "emotion": "",
                "event": "",
                "rms": round(rms, 4),
                "duration_sec": duration_sec,
            }

        with self.lock:
            s_auto = self.rec_auto.create_stream()
            s_auto.accept_waveform(16000, samples)
            self.rec_auto.decode_stream(s_auto)
            r_auto = s_auto.result

            text_yue = ""
            if also_yue and self.rec_yue is not None:
                s_yue = self.rec_yue.create_stream()
                s_yue.accept_waveform(16000, samples)
                self.rec_yue.decode_stream(s_yue)
                text_yue = (s_yue.result.text or "").strip()

        latency_ms = int((time.time() - t0) * 1000)
        raw_lang = getattr(r_auto, "lang", "") or ""
        detected_lang = clean_tag(raw_lang)
        text_auto = (r_auto.text or "").strip()

        return {
            "ok": True,
            "engine": "sensevoice-small-int8-cpu",
            "latency_ms": latency_ms,
            "is_silent": False,
            "detected_lang": detected_lang,
            "raw_lang_tag": raw_lang,
            "text_auto": text_auto,
            "text_yue": text_yue or text_auto,
            "emotion": getattr(r_auto, "emotion", "") or "",
            "event": getattr(r_auto, "event", "") or "",
            "rms": round(rms, 4),
            "duration_sec": duration_sec,
        }


def make_handler(engine: SenseVoiceEngine):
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
                        "engine": "sensevoice-small-int8-cpu",
                        "model_file": engine.model_file,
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
                res = engine.recognize(wav_bytes, also_yue=also_yue)
                return self._send_json(200, res)
            except Exception as exc:
                return self._send_json(500, {"ok": False, "error": "INFERENCE_ERROR", "message": str(exc)})

    return Handler


def main():
    parser = argparse.ArgumentParser(description="SenseVoiceSmall INT8 CPU ASR & Cantonese Language Gate Server")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=3003)
    parser.add_argument("--model-dir", default=os.environ.get("SENSEVOICE_MODEL_DIR", str(DEFAULT_MODEL_DIR)))
    parser.add_argument("--threads", type=int, default=4)
    parser.add_argument("--single-only", action="store_true", help="Load only auto-lang recognizer (~250MB RAM)")
    args = parser.parse_args()

    engine = SenseVoiceEngine(
        model_dir=Path(args.model_dir),
        num_threads=args.threads,
        load_yue_dual=not args.single_only,
    )
    server = ThreadingHTTPServer((args.host, args.port), make_handler(engine))
    print(f"[sensevoice] Listening on http://{args.host}:{args.port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
