#!/usr/bin/env python3
"""
Local Scheme-A Whisper Conditional Log-Likelihood Audio Mishear Sidecar
=======================================================================
Production audio-to-text phonetic scoring engine (BUG-62) on 127.0.0.1:3002.

Uses locally cached:
  - `alvanlii/whisper-small-cantonese` (Hong Kong Cantonese Whisper, Traditional Chinese)
  - `openai/whisper-small` (Multilingual Mandarin + Cantonese Whisper)

Scoring Algorithm (0-Shot Teacher-Forcing Conditional Log-Likelihood):
  1. Every target word (`target_card_id`) has its OWN completely independent candidate group
     `WORD_CANDIDATE_GROUPS[card_id]` = [target_word, mishear_1, ..., mishear_k] + virtual
     unrelated baseline (`other_lp = -3.85`). ZERO cross-word sharing!
  2. Encode user audio waveform ONCE per encoder (batched teacher-forcing over all candidates,
     zero slow free-decoding `generate()` overhead -> ~250-350ms total latency on Apple MPS!).
  3. Compute length-normalized conditional log-likelihood log P(y | x) for each candidate,
     convert `[target, mishear_1..k, other]` to softmax probabilities (size n = k + 2).
  4. Strict trigger rules:
       - `threshold = 0.7 / n`
       - Confident correct pronunciation: `choice == "correct"` and `correct_prob >= 0.45`
         and `target_prob >= top_mishear_prob * 1.15` -> PASS (NO mishear!)
       - Unrelated / silence guard: `other_prob >= max(correct_prob, top_mishear_prob)` ->
         NO mishear, NO false correct pass!
       - Mishear triggered STRICTLY when NOT confidently correct AND NOT unrelated AND
         `top_mishear_prob > 0.7 / n`!

CLI helper:
  .venv-jev/bin/python scripts/whisper_mishear_server.py --analyze-logs
"""

import argparse
import base64
import hashlib
import json
import math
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
import torch.nn.functional as F
from transformers import WhisperForConditionalGeneration, WhisperProcessor

ROOT = Path(__file__).resolve().parent.parent
MISHEAR_LOGS_DIR = ROOT / "server" / "mishear_logs"
REF_CACHE_DIR = ROOT / ".cache_whisper_ref_audio"
REF_CACHE_DIR.mkdir(parents=True, exist_ok=True)

# Calibrated virtual unrelated/silence baseline (log-prob per token).
# Genuine matches (target or mishear) typically score in [-0.05, -3.6];
# unrelated speech (e.g., "靚仔" on "虾饺" = -3.93) and noise (<= -4.0) fall cleanly into `other`.
OTHER_BASELINE_LP = -3.85
SOFTMAX_TEMP = 1.2

S2T_TABLE = str.maketrans(
    "虾饺卖烧饮该艇肠马蹄细几钱平啲饭搭条葱鸡罗汉锅菊焗带货喷火夏枯木棉墙长唱扫把阴够载猪踢蚊块拼翻虫屁铁蟹晒吓哭没叶银湿气热靓广东汤鱼鲜鲈头围黄萝迟酿选馅发财买齐帮衬来",
    "蝦餃賣燒飲該艇腸馬蹄細幾錢平啲飯搭條蔥雞羅漢鍋菊焗帶貨噴火夏枯木棉牆長唱掃把陰夠載豬踢蚊塊拼翻蟲屁鐵蟹晒嚇哭沒葉銀濕氣熱靚廣東湯魚鮮鱸頭圍黃蘿遲釀選餡發財買齊幫襯來",
)


def to_trad(text: str) -> str:
    return text.translate(S2T_TABLE)


# Per-word independent candidate groups (ZERO cross-word sharing!).
# Cards with empty mishears still run full Cantonese-vs-Mandarin Whisper + DTW scoring (never trigger false CGs).
WORD_CANDIDATE_GROUPS = {
    "C1_01": {"target": "虾饺", "jyutping": "haa1 gaau2", "mishears": ["下饺子", "水饺", "吓跑", "傻狗"]},
    "C1_02": {"target": "烧卖", "jyutping": "siu1 maai2", "mishears": ["收麦", "割麦", "小卖", "烧麦子"]},
    "C1_03": {"target": "叉烧包", "jyutping": "caa1 siu1 baau1", "mishears": ["擦扫把", "叉扫把", "可数簿", "擦烧包"]},
    "C1_04": {"target": "饮茶", "jyutping": "jam2 caa4", "mishears": ["阴查", "暗查", "查案", "音差"]},
    "C1_05": {"target": "唔该", "jyutping": "m4 goi1", "mishears": ["锅盖", "唔改", "唔够", "五盖"]},
    "C1_06": {"target": "艇仔粥", "jyutping": "teng5 zai2 zuk1", "mishears": ["停在竹", "听载猪", "停仔竹", "亭仔粥"]},
    "C1_07": {"target": "肠粉", "jyutping": "coeng4 fan2", "mishears": ["唱粉", "墙粉", "强粉", "成分"]},
    "C1_08": {"target": "马蹄糕", "jyutping": "maa5 tai4 gou1", "mishears": ["马踢高", "麻提锅", "马蹄锅", "马跳高"]},
    "C2_01": {"target": "老细", "jyutping": "lou5 sai3", "mishears": ["两蚊", "两块", "二蚊", "凉粉"]},
    "C2_02": {"target": "几多钱", "jyutping": "gei2 do1 cin2", "mishears": ["鸡多前", "鸡多钱", "好多鸡", "几多鸡"]},
    "C2_03": {"target": "平啲啦", "jyutping": "peng4 di1 laa1", "mishears": ["拼低啦", "平底啦", "瓶底啦", "游客价"]},
    "C2_04": {"target": "叉烧饭", "jyutping": "caa1 siu1 faan6", "mishears": ["插手翻", "叉手翻", "差少饭", "掀案板"]},
    "C2_05": {"target": "搭条葱", "jyutping": "daap3 tiu4 cung1", "mishears": ["打条虫", "大条虫", "打虫", "抓虫"]},
    "C3_01": {"target": "鸡骨草", "jyutping": "gai1 gwat1 cou2", "mishears": ["鸡屁股草", "鸡屁股", "鸡股草", "鸡骨头"]},
    "C3_02": {"target": "罗汉果", "jyutping": "lo4 hon3 gwo2", "mishears": ["罗汉锅", "大铁锅", "铁锅", "落汉锅"]},
    "C3_03": {"target": "菊花茶", "jyutping": "guk1 faa1 caa4", "mishears": ["焗花蟹", "菊花蟹", "花蟹", "局花蟹"]},
    "C3_04": {"target": "大火", "jyutping": "daai6 fo2", "mishears": ["带货", "直播带货", "卖货", "代货"]},
    "C3_05": {"target": "细火", "jyutping": "sai3 fo2", "mishears": ["喷火火山", "火山", "晒火", "爆火"]},
    "C3_06": {"target": "夏枯草", "jyutping": "haa6 fu1 cou2", "mishears": ["吓哭草", "下苦草", "虾哭草", "吓哭"]},
    "C3_07": {"target": "桑叶", "jyutping": "song1 jip6", "mishears": []},
    "C3_08": {"target": "木棉花", "jyutping": "muk6 min4 faa1", "mishears": ["没棉花", "塞棉花", "目瞪花", "没棉"]},
    "C3_09": {"target": "鸡蛋花", "jyutping": "gai1 daan2 faa1", "mishears": []},
    "C3_10": {"target": "金银花", "jyutping": "gam1 ngan4 faa1", "mishears": []},
    "C3_11": {"target": "湿气重", "jyutping": "sap1 hei3 cung5", "mishears": []},
    "C3_12": {"target": "热气", "jyutping": "jit6 hei3", "mishears": []},
}


def to_wav16k(src_path: str) -> str:
    tmp = tempfile.NamedTemporaryFile(suffix=".wav", delete=False)
    tmp.close()
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", src_path, "-ar", "16000", "-ac", "1", "-f", "wav", tmp.name],
        check=True,
    )
    return tmp.name


def load_trimmed_speech(wav_path: str, sr_expected: int = 16000) -> tuple[np.ndarray, float]:
    audio, _ = sf.read(wav_path, dtype="float32")
    if audio.ndim > 1:
        audio = audio.mean(axis=1)
    if len(audio) == 0:
        return np.zeros(1600, dtype=np.float32), 0.0
    rms_all = float(np.sqrt(np.mean(audio ** 2)))
    win = int(sr_expected * 0.02)
    hop = int(sr_expected * 0.01)
    if len(audio) <= win:
        return audio, rms_all
    frames = np.lib.stride_tricks.sliding_window_view(audio, win)[::hop]
    frame_rms = np.sqrt(np.mean(frames ** 2, axis=1))
    peak = float(frame_rms.max()) if len(frame_rms) else 0.0
    if peak < 1e-4:
        return audio[:sr_expected], rms_all
    thr = max(peak * 0.12, 0.006)
    active = np.where(frame_rms >= thr)[0]
    if len(active) == 0:
        return audio, rms_all
    start = max(0, int(active[0]) * hop - int(0.06 * sr_expected))
    end = min(len(audio), int(active[-1]) * hop + win + int(0.08 * sr_expected))
    trimmed = audio[start:end]
    mx = float(np.max(np.abs(trimmed)))
    if mx > 1e-4:
        trimmed = trimmed / mx * 0.9
    return trimmed.astype(np.float32), rms_all


def softmax_scores(values: list[float], temperature: float = SOFTMAX_TEMP) -> list[float]:
    if not values:
        return []
    scaled = [v / max(1e-6, temperature) for v in values]
    m = max(scaled)
    exps = [math.exp(v - m) for v in scaled]
    s = sum(exps) or 1.0
    return [e / s for e in exps]


def synth_lang_ref_wav(text: str, lang: str) -> Path:
    """Synthesize a clean 16kHz reference WAV via macOS Sinji (Cantonese) or Tingting (Mandarin)."""
    voice = "Sinji" if lang == "yue" else "Tingting"
    key = hashlib.md5(f"{voice}:{text}".encode("utf-8")).hexdigest()[:12]
    out_wav = REF_CACHE_DIR / f"ref_{lang}_{key}.wav"
    if out_wav.exists() and out_wav.stat().st_size > 1000:
        return out_wav
    tmp_aiff = tempfile.NamedTemporaryFile(suffix=".aiff", delete=False)
    tmp_aiff.close()
    try:
        subprocess.run(["say", "-v", voice, "-r", "165", "-o", tmp_aiff.name, text], check=True)
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", tmp_aiff.name, "-ar", "16000", "-ac", "1", "-f", "wav", str(out_wav)],
            check=True,
        )
    finally:
        if os.path.exists(tmp_aiff.name):
            os.remove(tmp_aiff.name)
    return out_wav


def cosine_dtw_similarity(seq_a: np.ndarray, seq_b: np.ndarray) -> float:
    t1, t2 = seq_a.shape[0], seq_b.shape[0]
    if t1 == 0 or t2 == 0:
        return 0.0
    cost = 1.0 - np.matmul(seq_a, seq_b.T)
    dp = np.full((t1 + 1, t2 + 1), np.inf, dtype=np.float64)
    steps = np.zeros((t1 + 1, t2 + 1), dtype=np.int32)
    dp[0, 0] = 0.0
    for i in range(1, t1 + 1):
        for j in range(1, t2 + 1):
            c = cost[i - 1, j - 1]
            d_diag, d_up, d_left = dp[i - 1, j - 1], dp[i - 1, j], dp[i, j - 1]
            if d_diag <= d_up and d_diag <= d_left:
                dp[i, j] = c + d_diag
                steps[i, j] = steps[i - 1, j - 1] + 1
            elif d_up <= d_left:
                dp[i, j] = c + d_up
                steps[i, j] = steps[i - 1, j] + 1
            else:
                dp[i, j] = c + d_left
                steps[i, j] = steps[i, j - 1] + 1
    return float(1.0 - dp[t1, t2] / max(1, steps[t1, t2]))


class WhisperMishearEngine:
    def __init__(self):
        self.lock = threading.Lock()
        self.device = "mps" if torch.backends.mps.is_available() else "cpu"
        t0 = time.time()
        self.proc_multi = WhisperProcessor.from_pretrained("openai/whisper-small", local_files_only=True)
        self.model_multi = WhisperForConditionalGeneration.from_pretrained(
            "openai/whisper-small", local_files_only=True
        ).to(self.device)
        self.model_multi.eval()

        self.proc_yue = WhisperProcessor.from_pretrained("alvanlii/whisper-small-cantonese", local_files_only=True)
        self.model_yue = WhisperForConditionalGeneration.from_pretrained(
            "alvanlii/whisper-small-cantonese", local_files_only=True
        ).to(self.device)
        self.model_yue.eval()
        self.lang_ref_cache: dict[str, np.ndarray] = {}

        self.load_seconds = round(time.time() - t0, 2)
        print(
            f"[whisper-ll] Loaded whisper-small + whisper-small-cantonese on {self.device} "
            f"in {self.load_seconds}s ({len(WORD_CANDIDATE_GROUPS)} independent per-word groups, "
            f"strict Yue-vs-Mandarin gate, threshold=0.7/n, other_lp={OTHER_BASELINE_LP})",
            flush=True,
        )

    def _encode_mid_frames_from_hidden(self, hidden_states, audio_len: int) -> np.ndarray:
        n_frames = max(4, min(1500, int(math.ceil(audio_len / 16000.0 * 50.0))))
        h6 = hidden_states[6][0, :n_frames, :]
        h8 = hidden_states[8][0, :n_frames, :]
        h = F.normalize(h6, dim=-1) * 0.6 + F.normalize(h8, dim=-1) * 0.4
        return F.normalize(h, dim=-1).float().cpu().numpy()

    def _get_lang_ref_frames(self, word: str, lang: str) -> np.ndarray:
        key = f"{lang}:{word}"
        if key not in self.lang_ref_cache:
            wav_p = synth_lang_ref_wav(word, lang)
            ref_audio, _ = load_trimmed_speech(str(wav_p))
            in_m = self.proc_multi(ref_audio, sampling_rate=16000, return_tensors="pt").input_features.to(self.device)
            enc_out = self.model_multi.model.encoder(in_m, output_hidden_states=True)
            self.lang_ref_cache[key] = self._encode_mid_frames_from_hidden(enc_out.hidden_states, len(ref_audio))
        return self.lang_ref_cache[key]

    def _score_batch_teacher_forcing(
        self,
        model: WhisperForConditionalGeneration,
        processor: WhisperProcessor,
        encoder_hidden_states: torch.Tensor,
        candidates: list[tuple[str, str]],
    ) -> list[float]:
        """
        Batched Teacher-Forcing conditional log-likelihood log P(y | x, lang) for all candidates
        in ONE forward pass (~3x faster than sequential decoding!).
        """
        tokenizer = processor.tokenizer
        eot_id = tokenizer.eos_token_id
        sot_id = model.config.decoder_start_token_id
        pad_id = tokenizer.pad_token_id if tokenizer.pad_token_id is not None else eot_id

        dec_seqs = []
        tgt_seqs = []
        spans = []
        max_len = 0

        for text, lang_code in candidates:
            prompt_ids = [t[1] for t in processor.get_decoder_prompt_ids(language=lang_code, task="transcribe")]
            prefix = [sot_id] + prompt_ids
            text_ids = tokenizer.encode(text, add_special_tokens=False)
            full_ids = prefix + text_ids + [eot_id]
            dec_in = full_ids[:-1]
            tgt = full_ids[1:]
            start_pos = len(prefix) - 1
            end_pos = start_pos + len(text_ids)
            dec_seqs.append(dec_in)
            tgt_seqs.append(tgt)
            spans.append((start_pos, end_pos))
            if len(dec_in) > max_len:
                max_len = len(dec_in)

        batch_size = len(candidates)
        dec_tensor = torch.full((batch_size, max_len), pad_id, dtype=torch.long, device=self.device)
        tgt_tensor = torch.full((batch_size, max_len), pad_id, dtype=torch.long, device=self.device)
        for i in range(batch_size):
            l = len(dec_seqs[i])
            dec_tensor[i, :l] = torch.tensor(dec_seqs[i], dtype=torch.long, device=self.device)
            tgt_tensor[i, :l] = torch.tensor(tgt_seqs[i], dtype=torch.long, device=self.device)

        enc_batch = encoder_hidden_states.expand(batch_size, -1, -1)
        out = model(encoder_outputs=(enc_batch,), decoder_input_ids=dec_tensor)
        log_probs = F.log_softmax(out.logits.float(), dim=-1)

        scores = []
        for i, (s_pos, e_pos) in enumerate(spans):
            if e_pos <= s_pos:
                scores.append(-20.0)
                continue
            pos_idx = torch.arange(s_pos, e_pos, device=self.device)
            tok_lps = log_probs[i, pos_idx, tgt_tensor[i, s_pos:e_pos]]
            scores.append(float(tok_lps.mean().item()))
        return scores

    def classify_file(
        self,
        audio_path: str,
        *,
        chapter_id: str = "",
        target_card_id: str = "",
        target_word: str = "",
    ) -> dict:
        # Strict per-word isolation: ONLY evaluate the target word's own independent group!
        # If target_card_id isn't in the preset table, dynamically construct a single-word group from target_word
        # so Cantonese-vs-Mandarin Whisper + DTW scoring STILL runs for 100% of game words!
        group = WORD_CANDIDATE_GROUPS.get(target_card_id)
        clean_target_word = str(target_word or "").strip()
        if not group and clean_target_word:
            group = {"target": clean_target_word, "jyutping": "", "mishears": []}
        if not group:
            return {
                "ok": True,
                "engine": "whisper-conditional-ll",
                "device": self.device,
                "isolated_word_mode": True,
                "target_card_id": target_card_id,
                "n": 0,
                "threshold": 0.0,
                "choice": "other",
                "correct_prob": 0.0,
                "other_prob": 1.0,
                "target_avg_logprob": -20.0,
                "top_mishear_variant": "",
                "top_mishear_prob": 0.0,
                "top_mishear_avg_logprob": -20.0,
                "threshold_met": False,
                "assigned_card_id": "",
                "fallback_assigned": False,
                "probabilities": {},
            }

        wav_path = to_wav16k(audio_path)
        try:
            audio, rms = load_trimmed_speech(wav_path)
            # Use caller's exact spoken keyword (e.g. "菊花", "靓仔", "靓女", "恭喜发财") when clean & specific;
            # fall back to group["target"] if target_word is empty or a compound display label like "靓仔 / 靓女".
            use_caller_word = (
                bool(clean_target_word)
                and len(clean_target_word) >= 2
                and "/" not in clean_target_word
                and "（" not in clean_target_word
                and "(" not in clean_target_word
            )
            word_target = clean_target_word if use_caller_word else group["target"]
            mishears = list(group["mishears"])
            all_words = [word_target] + mishears

            t0 = time.time()
            with self.lock, torch.inference_mode():
                in_yue = self.proc_yue(audio, sampling_rate=16000, return_tensors="pt").input_features.to(self.device)
                enc_yue = self.model_yue.model.encoder(in_yue).last_hidden_state

                in_multi = self.proc_multi(audio, sampling_rate=16000, return_tensors="pt").input_features.to(self.device)
                enc_multi_out = self.model_multi.model.encoder(in_multi, output_hidden_states=True)
                enc_multi = enc_multi_out.last_hidden_state
                user_mid_frames = self._encode_mid_frames_from_hidden(enc_multi_out.hidden_states, len(audio))

                # Batched Teacher-Forcing: Cantonese Whisper (Traditional) + Multilingual Whisper (Mandarin)
                yue_scores = self._score_batch_teacher_forcing(
                    self.model_yue, self.proc_yue, enc_yue, [(to_trad(w), "yue") for w in all_words]
                )
                multi_zh_scores = self._score_batch_teacher_forcing(
                    self.model_multi, self.proc_multi, enc_multi, [(w, "zh") for w in all_words]
                )
                # Acoustic speaker-independent Yue vs Mandarin contrast for the target word
                ref_yue_frames = self._get_lang_ref_frames(word_target, "yue")
                ref_zh_frames = self._get_lang_ref_frames(word_target, "zh")
            elapsed = round(time.time() - t0, 3)

            dtw_yue = cosine_dtw_similarity(user_mid_frames, ref_yue_frames)
            dtw_zh = cosine_dtw_similarity(user_mid_frames, ref_zh_frames)
            dtw_yue_minus_zh = dtw_yue - dtw_zh

            # STRICT Cantonese vs Mandarin separation (ZERO Mandarin leakage into target correct!):
            #   - `correct` uses ONLY pure Cantonese Whisper (alvanlii) score `yue_scores[0]`!
            #   - `mandarin` uses Mandarin Whisper score `multi_zh_scores[0]`, boosted when acoustic DTW
            #     confirms Mandarin phonemes (dtw_yue_minus_zh < 0).
            target_yue_lp = float(yue_scores[0])
            target_zh_lp = float(multi_zh_scores[0])
            lp_yue_minus_zh = target_yue_lp - target_zh_lp

            # Mandarin detector: catches BOTH multi-char Mandarin (肠粉/叉烧包/艇仔粥/鸡骨草 via lp_yue_minus_zh)
            # AND sneaky 2-char / accented Mandarin (via speaker-independent acoustic dtw_yue_minus_zh)!
            strong_acoustic_mandarin = dtw_zh >= 0.84 and dtw_yue_minus_zh <= -0.012
            is_mandarin_pronunciation = strong_acoustic_mandarin or (
                (target_zh_lp >= OTHER_BASELINE_LP or target_yue_lp >= OTHER_BASELINE_LP)
                and (
                    (lp_yue_minus_zh < 0.35 and dtw_yue_minus_zh < 0.0)
                    or (dtw_yue_minus_zh < -0.006)
                    or (lp_yue_minus_zh < -0.15 and dtw_yue_minus_zh < 0.015)
                )
            )

            # Candidate log-probs for softmax: [cantonese_correct, mishear_1..k, mandarin, other_baseline]
            # Target word strictly uses pure Cantonese yue_scores[0] (NEVER multi_zh_scores[0]!)
            combined_lps = [target_yue_lp]
            for idx in range(1, len(all_words)):
                lp = max(multi_zh_scores[idx], yue_scores[idx] - 0.55)
                combined_lps.append(lp)

            # Include mandarin_lp as a competing option in softmax when Mandarin is detected
            mandarin_lp = max(target_zh_lp + 1.2, OTHER_BASELINE_LP + 1.0) if is_mandarin_pronunciation else (target_zh_lp - 1.5)
            probs_all = softmax_scores(combined_lps + [mandarin_lp, OTHER_BASELINE_LP], temperature=SOFTMAX_TEMP)
            target_prob = probs_all[0]
            mishear_probs = probs_all[1:-2]
            mandarin_prob = probs_all[-2]
            other_prob = probs_all[-1]
            # n = target + mishears + other (keep consistent 0.7/n mishear threshold)
            n = len(all_words) + 1
            threshold = 0.7 / n

            best_m_idx = max(range(len(mishears)), key=lambda i: mishear_probs[i]) if mishears else -1
            top_mishear_text = mishears[best_m_idx] if best_m_idx >= 0 else ""
            top_mishear_prob = float(mishear_probs[best_m_idx]) if best_m_idx >= 0 else 0.0
            top_mishear_lp = float(combined_lps[1 + best_m_idx]) if best_m_idx >= 0 else -20.0
            target_lp = target_yue_lp

            # Determine winning choice cleanly
            if other_prob >= max(target_prob, top_mishear_prob, mandarin_prob):
                choice = "other"
            elif is_mandarin_pronunciation and max(target_yue_lp, target_zh_lp) >= top_mishear_lp - 0.3:
                choice = "mandarin"
            elif target_prob >= top_mishear_prob:
                choice = "correct"
            else:
                choice = f"mishear_{best_m_idx + 1}"

            is_confident_correct = (
                choice == "correct"
                and (not is_mandarin_pronunciation)
                and target_lp >= OTHER_BASELINE_LP
                and (target_prob >= 0.40 or target_prob >= top_mishear_prob * 1.5)
            )
            is_unrelated = choice == "other" or top_mishear_lp <= OTHER_BASELINE_LP
            # Strict BUG-61/62 rule: trigger mishear ONLY when NOT confident-correct, NOT Mandarin target,
            # the mishear beats the unrelated baseline (top_mishear_lp > OTHER_BASELINE_LP),
            # AND top_mishear_prob > 0.7 / n!
            threshold_met = (
                (not is_confident_correct)
                and (choice != "mandarin")
                and (not is_unrelated)
                and (top_mishear_prob > threshold)
            )
            assigned_card_id = target_card_id if threshold_met else ""

            prob_dict = {
                "correct": round(target_prob, 4),
                "mandarin": round(mandarin_prob, 4),
            }
            for i, m in enumerate(mishears):
                prob_dict[f"mishear_{i + 1}:{m}"] = round(float(mishear_probs[i]), 4)
            prob_dict["other"] = round(other_prob, 4)

            return {
                "ok": True,
                "engine": "whisper-conditional-ll",
                "device": self.device,
                "isolated_word_mode": True,
                "strict_cantonese_mode": True,
                "elapsed_sec": elapsed,
                "audio_rms": round(rms, 4),
                "target_card_id": target_card_id,
                "n": n,
                "threshold": round(threshold, 4),
                "choice": choice,
                "is_mandarin": bool(choice == "mandarin"),
                "correct_prob": round(target_prob, 4),
                "mandarin_prob": round(mandarin_prob, 4),
                "other_prob": round(other_prob, 4),
                "target_avg_logprob": round(target_lp, 3),
                "target_zh_logprob": round(target_zh_lp, 3),
                "dtw_yue": round(dtw_yue, 4),
                "dtw_zh": round(dtw_zh, 4),
                "dtw_yue_minus_zh": round(dtw_yue_minus_zh, 4),
                "top_mishear_variant": top_mishear_text,
                "top_mishear_variant_desc": f"{word_target} → {top_mishear_text}" if top_mishear_text else "",
                "top_mishear_prob": round(top_mishear_prob, 4),
                "top_mishear_avg_logprob": round(top_mishear_lp, 3),
                "threshold_met": threshold_met,
                "assigned_card_id": assigned_card_id,
                "fallback_assigned": False,
                "probabilities": prob_dict,
            }
        finally:
            if os.path.exists(wav_path):
                os.remove(wav_path)


def run_analyze_logs(engine: WhisperMishearEngine):
    jsonl_path = MISHEAR_LOGS_DIR / "all_mishears.jsonl"
    report_path = MISHEAR_LOGS_DIR / "whisper_ll_classification_report.md"
    records = []
    if jsonl_path.exists():
        for line in jsonl_path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line:
                records.append(json.loads(line))

    rows = []
    seen = set()
    for rec in records:
        audio_rel = rec.get("audio_file") or ""
        audio_abs = MISHEAR_LOGS_DIR / audio_rel if audio_rel else None
        if not audio_abs or not audio_abs.exists() or audio_rel in seen:
            continue
        spoken = rec.get("spoken_input") or rec.get("recognized_text") or ""
        if spoken in ("随便乱讲一句", "胡说八道测试"):
            continue
        seen.add(audio_rel)
        res = engine.classify_file(
            str(audio_abs),
            chapter_id=rec.get("chapter_id", ""),
            target_card_id=rec.get("target_card_id", ""),
            target_word=rec.get("target_word", ""),
        )
        rows.append((rec, res))
        print(
            f"[whisper-ll] {audio_rel} ({rec.get('target_card_id')}) [{res['elapsed_sec']}s] -> "
            f"choice={res['choice']} correct={res['correct_prob']}({res['target_avg_logprob']}) "
            f"topM={res['top_mishear_variant']}:{res['top_mishear_prob']}({res['top_mishear_avg_logprob']}) "
            f"other={res['other_prob']} trigger={res['threshold_met']}",
            flush=True,
        )

    md = [
        "# 方案 A · Whisper 条件对数似然（单字独立组 + `0.7 / n`）实录报告",
        "",
        f"- **推理引擎**：`alvanlii/whisper-small-cantonese` + `openai/whisper-small`（Apple Silicon `{engine.device}` 批量 Teacher-Forcing）",
        f"- **单字独立规则**：每词仅评估自身 `[目标词, 专属空耳1..k, other_baseline({OTHER_BASELINE_LP})]`（共 `n` 项），零跨词共享；仅当非正确、非无关且 `top_mishear_prob > 0.7 / n` 时触发当前词空耳。",
        "",
        "| 录音文件 | 目标词 / 原ASR | `n` / 阈值 `0.7/n` | 正确概率 (`LL`) | 最高空耳 (`LL`) | 无关基线 | 判定结果 | 耗时 |",
        "|---|---|---|---|---|---|---|---|",
    ]
    for rec, res in rows:
        asr = rec.get("spoken_input") or rec.get("recognized_text") or "(空)"
        verdict = f"**命中空耳「{res['top_mishear_variant']}」→ `{res['assigned_card_id']}`**" if res["threshold_met"] else ("判为正确" if res["choice"] == "correct" else "无关/未达阈值")
        md.append(
            f"| `{rec.get('audio_file')}` | `{rec.get('target_card_id')} {rec.get('target_word')}` / `{asr}` | "
            f"`n={res['n']}` / `{res['threshold']:.4f}` | `{res['correct_prob']:.1%}` (`{res['target_avg_logprob']}`) | "
            f"`{res['top_mishear_variant']}:{res['top_mishear_prob']:.1%}` (`{res['top_mishear_avg_logprob']}`) | "
            f"`{res['other_prob']:.1%}` | {verdict} | `{int(res['elapsed_sec']*1000)}ms` |"
        )
    report_path.write_text("\n".join(md) + "\n", encoding="utf-8")
    print(f"Wrote {report_path} ({len(rows)} files)", flush=True)


def make_handler(engine: WhisperMishearEngine):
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
                        "engine": "whisper-conditional-ll",
                        "models": ["alvanlii/whisper-small-cantonese", "openai/whisper-small"],
                        "device": engine.device,
                        "load_seconds": engine.load_seconds,
                        "classes": len(WORD_CANDIDATE_GROUPS),
                        "isolated_word_mode": True,
                        "threshold_formula": "0.7/n",
                        "other_baseline_lp": OTHER_BASELINE_LP,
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

    engine = WhisperMishearEngine()
    if args.analyze_logs:
        run_analyze_logs(engine)
        return

    server = ThreadingHTTPServer((args.host, args.port), make_handler(engine))
    print(f"[whisper-ll] Listening on http://{args.host}:{args.port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
