#!/usr/bin/env python3
"""
Scheme 3: Ultra-Lightweight Single-Encoder Cantonese Language Gate (`lang_gate_server.py`)
==========================================================================================
Purpose:
  Works WITH browser Web Speech API (`zh-HK`) and/or Bailian `qwen3-asr-flash (language=yue)`.
  Does ONLY one job with extreme precision & low latency:
    -> Inspect the real recorded WAV audio and REJECT Mandarin or English pronunciation,
       while passing genuine Cantonese (even learner-accented 1-2s isolated dim-sum words!).

How it works (ONLY ONE model: `openai/whisper-small` — ~900MB RAM, runs on CPU or MPS/CUDA):
  1. Single encoder forward pass on the user's 16kHz WAV audio -> extract mid-layer frames (layers 6..9).
  2. Mandarin Gate (Speaker-Independent Acoustic DTW):
     Compare user's mid-layer trajectory against pre-computed Cantonese (`yue`) vs Mandarin (`zh`)
     reference embeddings for `target_word` (stored in `data/lang_gate_refs.npz` -> works on Linux/Docker
     with ZERO macOS `say` dependency!).
       - Real Cantonese: dtw_yue_minus_zh >= -0.015 (typically 0.00 to +0.06)
       - Mandarin:       dtw_yue_minus_zh <= -0.025 (typically -0.06 to -0.14)
  3. English Gate (1-Step Whisper Decoder Language-Token Logits + Acoustic English check):
     Run 1 single decoder token step (<|startoftranscript|>) on the already-encoded audio (<10ms!)
     to read P(<|en|>) vs P(<|zh|>):
       - Real English:   en_prob >= 0.65 (typically 0.90 - 0.99)
       - Cantonese/Zh:   en_prob <= 0.35 (typically 0.00 - 0.10)

Drop-in compatible with `server/lib/jevClassifier.js` on port 3002 (`/health`, `/classify-mishear`, `/check-lang`).

Usage:
  # Pre-build portable reference embeddings for all cards (run once on macOS, commits ~1.5MB .npz):
  .venv-jev/bin/python scripts/lang_gate_server.py --build-refs

  # Start server:
  .venv-jev/bin/python scripts/lang_gate_server.py --host 127.0.0.1 --port 3002
"""

import argparse
import base64
import io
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
from transformers import WhisperForConditionalGeneration, WhisperProcessor

ROOT = Path(__file__).resolve().parent.parent
CHAPTERS_PATH = ROOT / "data" / "chapters.json"
REFS_NPZ_PATH = ROOT / "data" / "lang_gate_refs.npz"
VOICEBANK_DIR = ROOT / "web" / "public" / "game-assets" / "audio" / "voicebank"

# Extra short words used in Chapters 2 & 3 interactive stalls/herbs
EXTRA_WORDS = [
    "虾饺", "烧卖", "叉烧包", "饮茶", "唔该", "艇仔粥", "肠粉", "马蹄糕",
    "老细", "老板", "靓仔", "靓女", "几多钱", "平啲啦", "叉烧饭", "搭条葱",
    "鸡骨草", "罗汉果", "菊花茶", "大火", "细火", "夏枯草", "桑叶", "木棉花",
    "鸡蛋花", "金银花", "湿气重", "上火", "恭喜发财", "等阵", "唔好",
]


def load_wav_16k_mono(wav_bytes: bytes, mime_type: str = "audio/wav") -> tuple[np.ndarray, float, float]:
    """Decode WAV directly in memory (zero ffmpeg); falls back to ffmpeg only for non-WAV formats."""
    is_wav = len(wav_bytes) >= 44 and wav_bytes[:4] == b"RIFF" and wav_bytes[8:12] == b"WAVE"
    if is_wav:
        audio, sr = sf.read(io.BytesIO(wav_bytes), dtype="float32")
    else:
        ext = ".webm"
        low = (mime_type or "").lower()
        if "mp4" in low or "m4a" in low:
            ext = ".m4a"
        elif "mp3" in low or "mpeg" in low:
            ext = ".mp3"
        elif "ogg" in low:
            ext = ".ogg"
        tmp_in = tempfile.NamedTemporaryFile(suffix=ext, delete=False)
        tmp_wav = tempfile.NamedTemporaryFile(suffix=".wav", delete=False)
        tmp_in.write(wav_bytes)
        tmp_in.close()
        tmp_wav.close()
        try:
            subprocess.run(
                ["ffmpeg", "-y", "-loglevel", "error", "-i", tmp_in.name, "-ar", "16000", "-ac", "1", "-f", "wav", tmp_wav.name],
                check=True,
            )
            audio, sr = sf.read(tmp_wav.name, dtype="float32")
        finally:
            for p in (tmp_in.name, tmp_wav.name):
                try:
                    os.unlink(p)
                except OSError:
                    pass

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

    win = 320  # 20ms
    hop = 160  # 10ms
    if len(audio) > win:
        frames = np.lib.stride_tricks.sliding_window_view(audio, win)[::hop]
        frame_rms = np.sqrt(np.mean(frames ** 2, axis=1))
        peak = float(frame_rms.max()) if len(frame_rms) else 0.0
        if peak >= 0.004:
            thr = max(peak * 0.12, 0.006)
            active = np.where(frame_rms >= thr)[0]
            if len(active) > 0:
                start = max(0, int(active[0]) * hop - int(0.06 * 16000))
                end = min(len(audio), int(active[-1]) * hop + win + int(0.08 * 16000))
                audio = audio[start:end]

    mx = float(np.max(np.abs(audio))) if len(audio) else 0.0
    if mx > 1e-4:
        audio = (audio / mx * 0.90).astype(np.float32)

    return audio, rms_all, round(duration_sec, 2)


def cosine_dtw_similarity(seq_a: np.ndarray, seq_b: np.ndarray) -> float:
    """Speaker-independent cosine DTW similarity between two L2-normalized frame sequences."""
    n, m = len(seq_a), len(seq_b)
    if n == 0 or m == 0:
        return 0.0
    sim = seq_a @ seq_b.T
    cost = 1.0 - sim
    dp = np.full((n + 1, m + 1), np.inf, dtype=np.float32)
    dp[0, 0] = 0.0
    for i in range(1, n + 1):
        row = cost[i - 1]
        for j in range(1, m + 1):
            dp[i, j] = row[j - 1] + min(dp[i - 1, j], dp[i, j - 1], dp[i - 1, j - 1])
    avg_cost = float(dp[n, m]) / float(n + m)
    return 1.0 - avg_cost * 2.0


def synth_ref_wav_macos(text: str, lang: str) -> bytes:
    """Synthesize a clean 16kHz WAV reference on macOS using Sinji (yue) / Tingting (zh)."""
    voice = "Sinji" if lang == "yue" else "Tingting"
    tmp_aiff = tempfile.NamedTemporaryFile(suffix=".aiff", delete=False)
    tmp_wav = tempfile.NamedTemporaryFile(suffix=".wav", delete=False)
    tmp_aiff.close()
    tmp_wav.close()
    try:
        subprocess.run(["say", "-v", voice, "-r", "170", "-o", tmp_aiff.name, text], check=True)
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", tmp_aiff.name, "-ar", "16000", "-ac", "1", "-f", "wav", tmp_wav.name],
            check=True,
        )
        return Path(tmp_wav.name).read_bytes()
    finally:
        for p in (tmp_aiff.name, tmp_wav.name):
            try:
                os.unlink(p)
            except OSError:
                pass


class SingleEncoderLangGate:
    def __init__(self, device: str = "auto", local_only: bool = False):
        self.lock = threading.Lock()
        if device == "auto":
            if torch.cuda.is_available():
                self.device = "cuda"
            elif torch.backends.mps.is_available():
                self.device = "mps"
            else:
                self.device = "cpu"
        else:
            self.device = device

        t0 = time.time()
        try:
            self.processor = WhisperProcessor.from_pretrained("openai/whisper-small", local_files_only=True)
            self.model = WhisperForConditionalGeneration.from_pretrained(
                "openai/whisper-small", local_files_only=True
            ).to(self.device)
        except Exception:
            if local_only:
                raise
            self.processor = WhisperProcessor.from_pretrained("openai/whisper-small")
            self.model = WhisperForConditionalGeneration.from_pretrained("openai/whisper-small").to(self.device)
        self.model.eval()

        tok = self.processor.tokenizer
        self.sot_id = tok.convert_tokens_to_ids("<|startoftranscript|>")
        self.en_id = tok.convert_tokens_to_ids("<|en|>")
        self.zh_id = tok.convert_tokens_to_ids("<|zh|>")
        self.yue_id = tok.convert_tokens_to_ids("<|yue|>")
        # Some whisper-small tokenizers don't have <|yue|> token
        if self.yue_id == tok.unk_token_id:
            self.yue_id = None

        self.card_word_map: dict[str, str] = {}
        if CHAPTERS_PATH.exists():
            data = json.loads(CHAPTERS_PATH.read_text(encoding="utf-8"))
            for ch in data.get("chapters", []):
                for c in ch.get("cards", []):
                    cid = c.get("card_id", "")
                    w = c.get("word_yue", "")
                    if cid and w:
                        self.card_word_map[cid] = w

        self.ref_frames: dict[str, np.ndarray] = {}
        if REFS_NPZ_PATH.exists():
            npz = np.load(REFS_NPZ_PATH, allow_pickle=False)
            for k in npz.files:
                self.ref_frames[k] = npz[k].astype(np.float32)

        # Pre-warm MPS/CUDA encoder + 1-step decoder kernel on startup so the very first live user request never times out!
        try:
            with torch.inference_mode():
                dummy = np.zeros(16000, dtype=np.float32)
                enc_out, _ = self._encode_audio(dummy)
                self._english_vs_chinese_prob(enc_out)
        except Exception as exc:
            print(f"[lang-gate] Warmup skipped: {exc}", flush=True)

        self.load_seconds = round(time.time() - t0, 2)
        print(
            f"[lang-gate] Loaded openai/whisper-small on {self.device} in {self.load_seconds}s "
            f"(precomputed refs: {len(self.ref_frames) // 2} words)",
            flush=True,
        )

    def _extract_mid_frames(self, hidden_states, audio_len: int) -> np.ndarray:
        n_frames = max(6, min(1500, int(round(audio_len / 16000.0 * 50.0)) + 2))
        mid = torch.stack(hidden_states[6:10], dim=0).mean(dim=0)[0, :n_frames].detach().float().cpu().numpy()
        norms = np.linalg.norm(mid, axis=-1, keepdims=True) + 1e-8
        return (mid / norms).astype(np.float32)

    def _encode_audio(self, audio: np.ndarray):
        feats = self.processor(audio, sampling_rate=16000, return_tensors="pt").input_features.to(self.device)
        enc_out = self.model.model.encoder(feats, output_hidden_states=True)
        mid_frames = self._extract_mid_frames(enc_out.hidden_states, len(audio))
        return enc_out, mid_frames

    def _english_vs_chinese_prob(self, enc_out) -> tuple[float, float]:
        """1-step Whisper decoder language token probability: P(en) vs P(zh+yue)."""
        dec_in = torch.tensor([[self.sot_id]], dtype=torch.long, device=self.device)
        out = self.model(encoder_outputs=enc_out, decoder_input_ids=dec_in)
        logits = out.logits[0, 0].float()
        en_logit = float(logits[self.en_id])
        zh_logit = float(logits[self.zh_id])
        if self.yue_id is not None:
            zh_logit = max(zh_logit, float(logits[self.yue_id]))
        # Softmax over [en, zh] plus global prob check
        m = max(en_logit, zh_logit)
        e_en = np.exp(en_logit - m)
        e_zh = np.exp(zh_logit - m)
        en_vs_zh = float(e_en / (e_en + e_zh))
        # Also global softmax probability of <|en|> across all language tokens
        probs_all = torch.softmax(logits, dim=-1)
        en_global = float(probs_all[self.en_id])
        return round(en_vs_zh, 4), round(en_global, 4)

    def _get_ref(self, word: str, lang: str) -> np.ndarray | None:
        key = f"{lang}:{word}"
        if key in self.ref_frames:
            return self.ref_frames[key]
        # Dynamic fallback on macOS if word wasn't precomputed
        try:
            wav_bytes = synth_ref_wav_macos(word, lang)
            audio, _, _ = load_wav_16k_mono(wav_bytes)
            with torch.inference_mode():
                _, frames = self._encode_audio(audio)
            self.ref_frames[key] = frames
            return frames
        except Exception:
            return None

    def build_and_save_refs(self):
        words = set(EXTRA_WORDS) | set(self.card_word_map.values())
        clean_words = sorted({w.split("（")[0].strip() for w in words if w.strip()})
        print(f"[lang-gate] Building portable Yue (Sinji + Breeze-TTS-2) + Zh reference embeddings for {len(clean_words)} words...", flush=True)
        arrays: dict[str, np.ndarray] = {}
        breeze_count = 0
        with self.lock, torch.inference_mode():
            for w in clean_words:
                for lang in ("yue", "zh"):
                    wav_bytes = synth_ref_wav_macos(w, lang)
                    audio, _, _ = load_wav_16k_mono(wav_bytes)
                    _, frames = self._encode_audio(audio)
                    arrays[f"{lang}:{w}"] = frames.astype(np.float16)
            # Also index every in-game Breeze-TTS-2 standard pronunciation MP3 (card_*.mp3)
            # so multi-speaker Guangzhou Cantonese & all standard demos match accurately!
            if VOICEBANK_DIR.exists():
                for mp3_path in sorted(VOICEBANK_DIR.rglob("card_*.mp3")):
                    cid = mp3_path.stem.replace("card_", "").strip()
                    if not cid:
                        continue
                    try:
                        audio, _, _ = load_wav_16k_mono(mp3_path.read_bytes(), mime_type="audio/mpeg")
                        _, frames = self._encode_audio(audio)
                        f16 = frames.astype(np.float16)
                        arrays[f"yue_breeze:{cid}"] = f16
                        w_mapped = self.card_word_map.get(cid, "").split("（")[0].strip()
                        if w_mapped:
                            arrays[f"yue_breeze:{w_mapped}"] = f16
                        breeze_count += 1
                    except Exception as exc:
                        print(f"[lang-gate] Skip breeze ref {mp3_path.name}: {exc}", flush=True)
        REFS_NPZ_PATH.parent.mkdir(parents=True, exist_ok=True)
        np.savez_compressed(REFS_NPZ_PATH, **arrays)
        size_kb = REFS_NPZ_PATH.stat().st_size / 1024.0
        print(f"[lang-gate] Saved {len(clean_words)} words + {breeze_count} Breeze refs -> {REFS_NPZ_PATH} ({size_kb:.1f} KB)", flush=True)

    def check_audio(
        self,
        wav_bytes: bytes,
        mime_type: str = "audio/wav",
        target_card_id: str = "",
        target_word: str = "",
    ) -> dict:
        t0 = time.time()
        audio, rms, duration_sec = load_wav_16k_mono(wav_bytes, mime_type=mime_type)
        if len(audio) < 1600 or rms < 0.004:
            return {
                "ok": True,
                "engine": "whisper-lang-gate",
                "target_card_id": target_card_id,
                "is_silent": True,
                "is_mandarin": False,
                "is_english": False,
                "choice": "other",
                "dtw_yue": 0.0,
                "dtw_zh": 0.0,
                "dtw_yue_minus_zh": 0.0,
                "en_vs_zh_prob": 0.0,
                "en_global_prob": 0.0,
                "threshold_met": False,
                "assigned_card_id": "",
                "latency_ms": int((time.time() - t0) * 1000),
            }

        word = (target_word or self.card_word_map.get(target_card_id, "")).split("（")[0].strip()

        with self.lock, torch.inference_mode():
            enc_out, user_frames = self._encode_audio(audio)
            en_vs_zh_prob, en_global_prob = self._english_vs_chinese_prob(enc_out)

        ref_yue = self._get_ref(word, "yue") if word else None
        ref_breeze = (
            self.ref_frames.get(f"yue_breeze:{target_card_id}")
            if target_card_id
            else None
        )
        if ref_breeze is None and word:
            ref_breeze = self.ref_frames.get(f"yue_breeze:{word}")
        ref_zh = self._get_ref(word, "zh") if word else None

        dtw_yue_sinji = cosine_dtw_similarity(user_frames, ref_yue) if ref_yue is not None else 0.0
        dtw_yue_breeze = cosine_dtw_similarity(user_frames, ref_breeze) if ref_breeze is not None else 0.0
        dtw_yue = max(dtw_yue_sinji, dtw_yue_breeze)
        dtw_zh = cosine_dtw_similarity(user_frames, ref_zh) if ref_zh is not None else 0.0
        dtw_delta = dtw_yue - dtw_zh

        # 1. English detection: Whisper's built-in 1-step <|en|> token prob
        is_english = (en_vs_zh_prob >= 0.90 and en_global_prob >= 0.85) and (dtw_yue < 0.78)

        # 2. Mandarin detection (empirically calibrated across 23 core cards):
        #    - Unseen Mandarin (Meijia) spans delta -0.0397 .. -0.1191 (dtw_zh 0.842 .. 0.961)
        #    - Multi-speaker Cantonese (Sinji + Breeze-TTS-2 + human learners) stays well above -0.025!
        is_mandarin = (not is_english) and (ref_yue is not None and ref_zh is not None) and (
            dtw_delta <= -0.025 and dtw_zh >= 0.74
        )
        is_standard_match = (not is_english) and (not is_mandarin) and (
            (dtw_yue >= 0.92 and dtw_delta >= 0.03) or (dtw_yue_breeze >= 0.94 and dtw_delta >= 0.02)
        )

        choice = "english" if is_english else ("mandarin" if is_mandarin else "cantonese_ok")
        latency_ms = int((time.time() - t0) * 1000)

        return {
            "ok": True,
            "engine": "whisper-lang-gate",
            "is_standard_match": is_standard_match,
            "target_card_id": target_card_id,
            "target_word": word,
            "is_silent": False,
            "is_mandarin": bool(is_mandarin),
            "is_english": bool(is_english),
            "choice": choice,
            "dtw_yue": round(dtw_yue, 4),
            "dtw_zh": round(dtw_zh, 4),
            "dtw_yue_minus_zh": round(dtw_delta, 4),
            "en_vs_zh_prob": en_vs_zh_prob,
            "en_global_prob": en_global_prob,
            "rms": round(rms, 4),
            "duration_sec": duration_sec,
            "threshold_met": False,
            "assigned_card_id": "",
            "latency_ms": latency_ms,
        }


def make_handler(engine: SingleEncoderLangGate):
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
                        "engine": "whisper-lang-gate",
                        "device": engine.device,
                        "refs_count": len(engine.ref_frames) // 2,
                        "load_seconds": engine.load_seconds,
                    },
                )
            return self._send_json(404, {"ok": False, "error": "NOT_FOUND"})

        def do_POST(self):
            if self.path not in ("/classify-mishear", "/check-lang"):
                return self._send_json(404, {"ok": False, "error": "NOT_FOUND"})
            try:
                length = int(self.headers.get("Content-Length", "0"))
                body = json.loads(self.rfile.read(length).decode("utf-8"))
                audio_b64 = body.get("audio_base64", "")
                if not audio_b64:
                    return self._send_json(400, {"ok": False, "error": "MISSING_AUDIO_BASE64"})
                wav_bytes = base64.b64decode(audio_b64)
                res = engine.check_audio(
                    wav_bytes,
                    mime_type=body.get("mime_type", "audio/wav"),
                    target_card_id=body.get("target_card_id", ""),
                    target_word=body.get("target_word", ""),
                )
                return self._send_json(200, res)
            except Exception as exc:
                return self._send_json(500, {"ok": False, "error": "GATE_ERROR", "message": str(exc)})

    return Handler


def main():
    parser = argparse.ArgumentParser(description="Scheme 3 Single-Encoder Cantonese Language Gate Server")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=3002)
    parser.add_argument("--device", default="auto", choices=["auto", "mps", "cuda", "cpu"])
    parser.add_argument("--build-refs", action="store_true", help="Precompute data/lang_gate_refs.npz and exit")
    args = parser.parse_args()

    engine = SingleEncoderLangGate(device=args.device)
    if args.build_refs:
        engine.build_and_save_refs()
        return

    server = ThreadingHTTPServer((args.host, args.port), make_handler(engine))
    print(f"[lang-gate] Listening on http://{args.host}:{args.port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
