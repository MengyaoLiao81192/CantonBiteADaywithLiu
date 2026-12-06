/**
 * Client for the Final Authoritative Voice Scoring Engine:
 * Fine-Tuned `Qwen-Audio-3.1-Jev-Tiny` Pure-Binary Cantonese Verifier (default http://127.0.0.1:3005).
 *
 * Maps Stage-1 binary probability `prob_true` (+ optional mishear detection from browser text or Stage-2)
 * directly into the game's unified `qwen_eval` / `llm_coach` scoring contract across Chapters 1, 2, and 3.
 */

import { matchMishearScene } from './mishearRules.js';
import { isJevModelComplete } from './jevModelManager.js';
import { jevNodeOnnxEngine } from './jevOnnxEngine.js';

const DEFAULT_JEV_FT_URL = process.env.JEV_FT_URL || 'http://127.0.0.1:3005';
const DEFAULT_THRESHOLD = Number(process.env.JEV_FT_THRESHOLD || 0.5);

function isDisabledForTests() {
  if (process.env.JEV_FT_FORCE_ENABLE === 'true') return false;
  return (
    process.env.DISABLE_JEV_FT === 'true' ||
    process.env.NODE_ENV === 'test' ||
    Boolean(process.env.NODE_TEST_CONTEXT) ||
    process.execArgv.includes('--test') ||
    process.argv.some((a) => String(a).endsWith('.test.js'))
  );
}

function mapProbToGameScore(probTrue, passed, threshold = 0.5) {
  const p = Math.max(0, Math.min(1, Number(probTrue) || 0));
  if (passed) {
    // Map [threshold, 1.0] smoothly into [62, 99]:
    //   p >= 0.85 -> 90..99 (地道满分 / Tier 1 / Top coins)
    //   p >= 0.68 -> 75..89 (准确流利 / Tier 1 / Mid coins)
    //   p >= 0.50 -> 62..74 (及格过关 / Tier 2 / Base coins)
    if (p >= 0.85) {
      return Math.min(99, Math.round(90 + ((p - 0.85) / 0.15) * 9));
    }
    if (p >= 0.68) {
      return Math.min(89, Math.round(75 + ((p - 0.68) / 0.17) * 14));
    }
    const span = Math.max(0.05, 0.68 - threshold);
    return Math.min(74, Math.max(62, Math.round(62 + ((p - threshold) / span) * 12)));
  }
  // Failed (< threshold): map [0, threshold) smoothly into [18, 52] (strictly < 60 -> Tier 3, 0 coins!)
  return Math.max(18, Math.min(52, Math.round(18 + (p / Math.max(0.05, threshold)) * 34)));
}

export async function checkFineTunedJevHealth(timeoutMs = 1200) {
  if (!isDisabledForTests() && !process.env.JEV_FT_URL) {
    if (jevNodeOnnxEngine.isLoaded()) {
      return jevNodeOnnxEngine.getHealth();
    }
    if (isJevModelComplete()) {
      const loaded = await jevNodeOnnxEngine.ensureLoaded();
      if (loaded) return jevNodeOnnxEngine.getHealth();
    }
  }
  try {
    const resp = await fetch(`${DEFAULT_JEV_FT_URL.replace(/\/$/, '')}/health`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (resp.ok) return await resp.json();
  } catch {
    // fall through
  }
  if (!isDisabledForTests() && jevNodeOnnxEngine.isLoaded()) {
    return jevNodeOnnxEngine.getHealth();
  }
  return { ok: false };
}

async function fetchRawFineTunedEval({
  audioBuffer,
  targetCardId,
  targetWord,
  jyutping,
  threshold,
  timeoutMs,
}) {
  // Prefer in-process Node ONNXRuntime engine when model bundle is cached locally
  // (unless caller explicitly pointed JEV_FT_URL at a dedicated external sidecar)
  const preferInProcess = !process.env.JEV_FT_URL && (jevNodeOnnxEngine.isLoaded() || isJevModelComplete());
  if (preferInProcess) {
    try {
      const localRaw = await jevNodeOnnxEngine.evaluate({
        audioBuffer,
        targetCardId,
        targetWord,
        jyutping,
        threshold,
      });
      if (localRaw?.ok && localRaw.stage1) {
        return localRaw;
      }
    } catch {
      // fall back to HTTP sidecar
    }
  }

  try {
    const resp = await fetch(`${DEFAULT_JEV_FT_URL.replace(/\/$/, '')}/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audio_base64: audioBuffer.toString('base64'),
        target_card_id: targetCardId,
        target_word: targetWord,
        jyutping,
        threshold,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (resp.ok) {
      const raw = await resp.json();
      if (raw?.ok && raw.stage1) return raw;
    }
  } catch {
    // fall back to in-process engine if available
  }

  if (!preferInProcess && (jevNodeOnnxEngine.isLoaded() || isJevModelComplete())) {
    try {
      const localRaw = await jevNodeOnnxEngine.evaluate({
        audioBuffer,
        targetCardId,
        targetWord,
        jyutping,
        threshold,
      });
      if (localRaw?.ok && localRaw.stage1) {
        return localRaw;
      }
    } catch {
      // ignore
    }
  }
  return null;
}

export async function evaluateWithFineTunedJev({
  audioBuffer,
  targetCardId = '',
  targetWord = '',
  jyutping = '',
  browserSpokenText = '',
  threshold = DEFAULT_THRESHOLD,
  timeoutMs = 8000,
} = {}) {
  if (isDisabledForTests()) return null;
  if (!Buffer.isBuffer(audioBuffer) || audioBuffer.length === 0) return null;
  if (!targetCardId) return null;

  try {
    const raw = await fetchRawFineTunedEval({
      audioBuffer,
      targetCardId,
      targetWord,
      jyutping,
      threshold,
      timeoutMs,
    });
    if (!raw?.ok || !raw.stage1) return null;

    const word = targetWord || raw.target_word || targetCardId;
    const jp = jyutping || raw.jyutping || '';
    const pTrue = Number(raw.stage1.prob_true || 0);
    const pct = Math.round(pTrue * 100);
    const passed = Boolean(raw.stage1.passed);
    const isSilence = Boolean(raw.silence);
    const stage2 = raw.stage2 || null;

    if (isSilence) {
      return {
        ok: true,
        provider: raw.engine || 'qwen-audio-jev-tiny-finetuned',
        model: raw.meta?.mode || 'jev-ft',
        score: 12,
        passed: false,
        verdict: 'silence',
        is_mandarin: false,
        detected_language: 'none',
        heard_text: '（未检测到声音）',
        matched_mishear: null,
        feedback_zh: `没听到声音哦，请靠近麦克风大声用粤语念出「${word}」（${jp}）！`,
        feedback_en: `No voice detected. Please speak "${word}" (${jp}) closer to the mic!`,
        prob_true: 0,
        threshold,
        jev_ft: raw,
        latency_ms: raw.latency_ms || 0,
      };
    }

    const score = mapProbToGameScore(pTrue, passed, threshold);

    if (passed) {
      const gradeZh = score >= 90 ? '超地道满分' : score >= 75 ? '标准清晰' : '基本听懂过关';
      return {
        ok: true,
        provider: raw.engine || 'qwen-audio-jev-tiny-finetuned',
        model: raw.meta?.mode || 'jev-ft',
        score,
        passed: true,
        verdict: 'pass',
        is_mandarin: false,
        detected_language: 'yue',
        heard_text: word,
        matched_mishear: null,
        feedback_zh: `粤语发音${gradeZh}！「${word}」（${jp}）粤语声学匹配度 ${pct}%！`,
        feedback_en: `Authentic Cantonese "${word}" (${jp})! Acoustic match: ${pct}%.`,
        prob_true: pTrue,
        threshold,
        jev_ft: raw,
        latency_ms: raw.latency_ms || 0,
      };
    }

    // Failed Stage 1 (not standard Cantonese target word):
    // Check if browser text or Stage-2 indicates one of this card's hilarious mishear scenes
    const browserMishear = browserSpokenText ? matchMishearScene(targetCardId, browserSpokenText) : null;
    const s2Mishear = Boolean(stage2?.mishear_triggered);
    if (browserMishear || s2Mishear) {
      const mishearLabel = browserMishear?.matchedTrigger || stage2?.mishear_label || browserSpokenText || '读偏空耳';
      return {
        ok: true,
        provider: raw.engine || 'qwen-audio-jev-tiny-finetuned',
        model: raw.meta?.mode || 'jev-ft',
        score,
        passed: false,
        verdict: 'mishear',
        is_mandarin: false,
        detected_language: 'mishear',
        heard_text: browserSpokenText || mishearLabel,
        matched_mishear: mishearLabel,
        feedback_zh: `哎呀读偏成「${mishearLabel}」啦（粤语匹配度 ${pct}%，需 ≥${Math.round(threshold * 100)}%）！跟着粤拼（${jp}）再念一次「${word}」！`,
        feedback_en: `Oops, sounded like "${mishearLabel}" (Cantonese match ${pct}%). Try "${word}" (${jp}) again!`,
        prob_true: pTrue,
        threshold,
        jev_ft: raw,
        latency_ms: raw.latency_ms || 0,
      };
    }

    // Standard non-Cantonese / Mandarin / English / off-tone rejection
    return {
      ok: true,
      provider: raw.engine || 'qwen-audio-jev-tiny-finetuned',
      model: raw.meta?.mode || 'jev-ft',
      score,
      passed: false,
      verdict: 'mandarin_reject',
      is_mandarin: true,
      detected_language: 'non_yue',
      heard_text: browserSpokenText || `非地道粤语（匹配度 ${pct}%）`,
      matched_mishear: null,
      feedback_zh: `听出刚刚不是地道粤语「${word}」（粤语匹配度 ${pct}%，需 ≥${Math.round(threshold * 100)}% 合格），可能是普通话/英文或声调偏了，跟着粤拼（${jp}）用广东话再念一次吧！`,
      feedback_en: `That didn't sound like authentic Cantonese "${word}" (${pct}% match). Follow Jyutping (${jp}) and try again!`,
      prob_true: pTrue,
      threshold,
      jev_ft: raw,
      latency_ms: raw.latency_ms || 0,
    };
  } catch {
    return null;
  }
}
