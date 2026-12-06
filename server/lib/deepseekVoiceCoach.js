import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { getCard } from './data.js';
import { evaluateSpokenText } from './cantoneseJudge.js';
import { recognizeWithDashscopeAsr, recognizeWithHfQwen3Asr17B } from './domesticAsr.js';
import { matchMishearScene } from './mishearRules.js';

const execFileAsync = promisify(execFile);

// Smart circuit breaker for HF ZeroGPU Space quota limits:
// If HF Qwen3-ASR-1.7B Space returns a quota/Gradio error, fail over immediately to Bailian qwen3-asr-flash
// for 90s instead of adding 3s delay to every turn, then auto-probe HF Space again.
let hfQuotaBlockedUntil = 0;
const HF_COOLDOWN_MS = 90_000;

function isDisabledForTests() {
  if (
    process.env.QWEN3_17B_FORCE_ENABLE === 'true' ||
    process.env.DEEPSEEK_FORCE_ENABLE === 'true' ||
    process.env.DASHSCOPE_FORCE_ENABLE === 'true'
  ) {
    return false;
  }
  return (
    process.env.NODE_ENV === 'test' ||
    Boolean(process.env.NODE_TEST_CONTEXT) ||
    process.execArgv.includes('--test') ||
    process.argv.some((a) => String(a).endsWith('.test.js'))
  );
}

export function isDashscopeApiConfigured() {
  return Boolean(String(process.env.DASHSCOPE_API_KEY || '').trim());
}

function isWavBuffer(buf) {
  return (
    Buffer.isBuffer(buf) &&
    buf.length >= 44 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WAVE'
  );
}

async function ensureWav16kBytes(audioBuffer, mimeType = 'audio/webm') {
  if (isWavBuffer(audioBuffer)) {
    return { wavBytes: audioBuffer, cleanup: async () => {} };
  }

  const lower = String(mimeType || '').toLowerCase();
  const ext = lower.includes('wav')
    ? '.wav'
    : lower.includes('mp3') || lower.includes('mpeg')
      ? '.mp3'
      : lower.includes('m4a') || lower.includes('mp4')
        ? '.m4a'
        : '.webm';
  const id = `qwen_asr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const tmpIn = path.join(os.tmpdir(), `${id}_in${ext}`);
  const tmpWav = path.join(os.tmpdir(), `${id}_16k.wav`);
  await fs.writeFile(tmpIn, audioBuffer);
  try {
    await execFileAsync(
      'ffmpeg',
      ['-y', '-loglevel', 'error', '-i', tmpIn, '-ar', '16000', '-ac', '1', '-f', 'wav', tmpWav],
      { timeout: 8000 }
    );
    const wavBytes = await fs.readFile(tmpWav);
    return {
      wavBytes,
      cleanup: async () => {
        await fs.unlink(tmpIn).catch(() => {});
        await fs.unlink(tmpWav).catch(() => {});
      },
    };
  } catch (err) {
    await fs.unlink(tmpIn).catch(() => {});
    await fs.unlink(tmpWav).catch(() => {});
    throw err;
  }
}

/**
 * Primary Game Voice Scoring Engine — Qwen3-ASR-1.7B API First!
 *
 * Execution order:
 *   1. Primary: Official Hugging Face Space `Qwen/Qwen3-ASR` (`Qwen3-ASR-1.7B` on ZeroGPU A10G)
 *      with `language="Auto"` -> native Cantonese (`yue`) vs Mandarin (`zh`) vs English (`en`) detection + ASR.
 *   2. Resilient Failover (if HF ZeroGPU hits anonymous quota or times out):
 *      Aliyun Bailian `qwen3-asr-flash` (paired with local Audio LangGate when online) so gameplay never stalls.
 *   3. Strictly enforces Cantonese language gating + 60-point pass threshold + per-word mishear CG matching.
 */
export async function evaluateWithQwen3Asr17b({
  audioBuffer,
  mimeType = 'audio/webm',
  targetCardId = '',
  targetWord = '',
  jyutping = '',
  localAcoustic = null,
  browserSpokenText = '',
  timeoutMs = 15000,
} = {}) {
  if (isDisabledForTests()) return null;
  if (!Buffer.isBuffer(audioBuffer) || audioBuffer.length === 0) {
    return null;
  }

  const dashscopeKey = String(process.env.DASHSCOPE_API_KEY || '').trim();
  const startedAt = Date.now();
  let cleanup = async () => {};

  const hasAudioLangGate = Boolean(
    localAcoustic &&
      localAcoustic.ok &&
      (localAcoustic.engine === 'whisper-lang-gate' || localAcoustic.engine === 'whisper-conditional-ll')
  );
  const gateIsEnglish = Boolean(hasAudioLangGate && (localAcoustic.is_english || localAcoustic.choice === 'english'));
  const gateIsMandarin = Boolean(hasAudioLangGate && (localAcoustic.is_mandarin || localAcoustic.choice === 'mandarin'));

  try {
    const prepared = await ensureWav16kBytes(audioBuffer, mimeType);
    const wavBytes = prepared.wavBytes;
    cleanup = prepared.cleanup;

    const cardObj = targetCardId ? getCard(targetCardId)?.card || null : null;
    const displayWord = targetWord || cardObj?.word_yue || targetCardId;
    const displayJp = jyutping || cardObj?.jyutping || '';

    let heardText = '';
    let detectedLang = '';
    let providerName = '';
    let modelName = '';
    let usedNative17B = false;

    // Step 1 (PRIMARY): Aliyun Bailian Qwen3-ASR (`qwen3-asr-flash`, hosted Qwen3-ASR-1.7B commercial API)
    // using the configured `DASHSCOPE_API_KEY` (`sk-ws-...`) — fast (~400-700ms), zero HF ZeroGPU quota limits!
    // Paired with local Audio LangGate (`lang_gate_server.py` on :3002) for strict Mandarin & English rejection.
    if (dashscopeKey) {
      if (gateIsEnglish) {
        return {
          ok: true,
          provider: 'bailian-qwen3-asr+gate',
          model: process.env.DASHSCOPE_ASR_MODEL || 'qwen3-asr-flash',
          verdict: 'mandarin_reject',
          score: 36,
          passed: false,
          is_mandarin: true,
          detected_language: 'en',
          heard_text: browserSpokenText || '[English]',
          matched_mishear: null,
          feedback_zh: `听出你刚刚讲紧英文哦！请按粤拼（${displayJp}）用广东话念「${displayWord}」！`,
          feedback_en: `That sounded like English! Try Cantonese "${displayWord}" (${displayJp}).`,
          elapsed_ms: Date.now() - startedAt,
        };
      }

      if (hasAudioLangGate && localAcoustic.is_standard_match) {
        return {
          ok: true,
          provider: 'bailian-qwen3-asr+gate',
          model: process.env.DASHSCOPE_ASR_MODEL || 'qwen3-asr-flash',
          verdict: 'cantonese_pass',
          score: 100,
          passed: true,
          is_mandarin: false,
          detected_language: 'yue',
          heard_text: browserSpokenText || displayWord,
          matched_mishear: null,
          feedback_zh: `标准地道粤语满分命中「${displayWord}」（${displayJp}）！`,
          feedback_en: `100/100 authentic Cantonese for "${displayWord}" (${displayJp})!`,
          elapsed_ms: Date.now() - startedAt,
        };
      }

      const asrModel = process.env.DASHSCOPE_ASR_MODEL || 'qwen3-asr-flash';
      const asrLang = hasAudioLangGate ? (gateIsMandarin ? 'zh' : 'yue') : 'auto';
      const bailian = await recognizeWithDashscopeAsr({
        audioBuffer: wavBytes,
        mimeType: 'audio/wav',
        apiKey: dashscopeKey,
        model: asrModel,
        language: asrLang,
        timeoutMs: Math.min(timeoutMs, 10000),
      });
      if (bailian?.ok) {
        heardText = String(bailian.text || '').trim();
        detectedLang = hasAudioLangGate
          ? gateIsMandarin
            ? 'zh'
            : 'yue'
          : String(bailian.detected_language || '').trim().toLowerCase();
        providerName = hasAudioLangGate ? 'bailian-qwen3-asr+gate' : 'bailian-qwen3-asr';
        modelName = asrModel;
      }
    }

    // Step 2 (FALLBACK ONLY when DASHSCOPE_API_KEY is absent/failed): Free HF Space Qwen3-ASR-1.7B
    const hfDisabled = process.env.DISABLE_HF_QWEN3_17B === 'true';
    const hfInCooldown = Date.now() < hfQuotaBlockedUntil && !String(process.env.HF_TOKEN || '').trim();
    if (!providerName && !hfDisabled && !hfInCooldown) {
      const hfRes = await recognizeWithHfQwen3Asr17B({
        audioBuffer: wavBytes,
        language: 'Auto',
        timeoutMs: Math.min(timeoutMs, 12000),
      });
      if (hfRes?.ok) {
        heardText = String(hfRes.text_auto || '').trim();
        detectedLang = String(hfRes.detected_lang || '').trim().toLowerCase();
        providerName = 'hf-qwen3-asr-1.7b';
        modelName = 'Qwen3-ASR-1.7B';
        usedNative17B = true;
      } else if (hfRes?.error === 'GRADIO_ERROR' || hfRes?.error === 'CALL_HTTP_429') {
        hfQuotaBlockedUntil = Date.now() + HF_COOLDOWN_MS;
      }
    }

    if (!providerName) {
      return null;
    }

    // Silence / empty speech
    if (!heardText) {
      return {
        ok: true,
        provider: providerName,
        model: modelName,
        verdict: 'other',
        score: 12,
        passed: false,
        is_mandarin: false,
        detected_language: detectedLang,
        heard_text: '',
        matched_mishear: null,
        feedback_zh: `未听到清晰语音，请在安静环境下靠近麦克风用粤语念「${displayWord}」（${displayJp}）！`,
        feedback_en: `Didn't catch clear speech — try saying "${displayWord}" (${displayJp}) in a quiet spot!`,
        elapsed_ms: Date.now() - startedAt,
      };
    }

    // English detected -> strictly reject
    if (detectedLang === 'en' || (!usedNative17B && gateIsEnglish)) {
      return {
        ok: true,
        provider: providerName,
        model: modelName,
        verdict: 'mandarin_reject',
        score: 36,
        passed: false,
        is_mandarin: true,
        detected_language: 'en',
        heard_text: heardText,
        matched_mishear: null,
        feedback_zh: `听出你讲紧英文「${heardText}」呀！请按粤拼（${displayJp}）用广东话念「${displayWord}」！`,
        feedback_en: `That sounded like English ("${heardText}")! Try Cantonese "${displayWord}" (${displayJp}).`,
        elapsed_ms: Date.now() - startedAt,
      };
    }

    const mishearHit = targetCardId
      ? matchMishearScene(heardText, { targetCardId }) ||
        (browserSpokenText ? matchMishearScene(browserSpokenText, { targetCardId }) : null)
      : null;

    // Mandarin detected (either directly by Qwen3-ASR-1.7B `zh` or by failover Audio LangGate)
    const isMandarinDetected = usedNative17B
      ? detectedLang === 'zh'
      : gateIsMandarin || detectedLang === 'zh';

    if (isMandarinDetected) {
      if (mishearHit && mishearHit.cardId === targetCardId) {
        return {
          ok: true,
          provider: providerName,
          model: modelName,
          verdict: 'mishear',
          score: 28,
          passed: false,
          is_mandarin: false,
          detected_language: 'zh',
          heard_text: heardText,
          matched_mishear: mishearHit.matchedPhrase || heardText,
          feedback_zh: `哈哈听成「${mishearHit.gagLabelZh}」啦！试着按粤拼（${displayJp}）用广东话重念一次！`,
          feedback_en: `Misheard as "${mishearHit.gagLabelEn}"! Try Cantonese (${displayJp}) again!`,
          elapsed_ms: Date.now() - startedAt,
        };
      }
      return {
        ok: true,
        provider: providerName,
        model: modelName,
        verdict: 'mandarin_reject',
        score: 42,
        passed: false,
        is_mandarin: true,
        detected_language: 'zh',
        heard_text: heardText,
        matched_mishear: null,
        feedback_zh: `听出你刚刚是用普通话念「${heardText}」哦！试着跟着粤拼（${displayJp}）用广东话再念一次「${displayWord}」！`,
        feedback_en: `That sounded like Mandarin ("${heardText}")! Speak Cantonese "${displayWord}" (${displayJp}) to pass!`,
        elapsed_ms: Date.now() - startedAt,
      };
    }

    // Other non-Cantonese foreign language detected by Qwen3-ASR-1.7B (e.g. ja/ko/fr)
    if (detectedLang && detectedLang !== 'yue') {
      return {
        ok: true,
        provider: providerName,
        model: modelName,
        verdict: 'other',
        score: 24,
        passed: false,
        is_mandarin: false,
        detected_language: detectedLang,
        heard_text: heardText,
        matched_mishear: null,
        feedback_zh: `听起来不太像粤语哦（「${heardText}」），请按粤拼（${displayJp}）用广东话再念一次「${displayWord}」！`,
        feedback_en: `Didn't sound like Cantonese ("${heardText}") — try "${displayWord}" (${displayJp}) again!`,
        elapsed_ms: Date.now() - startedAt,
      };
    }

    // Confirmed Cantonese (`yue`): score recognized text against target card (and support exact shorter word match like "菊花" / "靓仔")
    const effectiveCard =
      cardObj && displayWord && displayWord !== cardObj.word_yue && !displayWord.includes('/')
        ? { ...cardObj, word_yue: displayWord, expected_keywords: [displayWord, ...(cardObj.expected_keywords || [])] }
        : cardObj;

    const evalAsr = effectiveCard ? evaluateSpokenText(effectiveCard, heardText, {}) : null;
    const cleanHeard = heardText.replace(/[\s，。！？,.!?]/g, '');
    const cleanTarget = displayWord.replace(/[\s，。！？,.!?（）()]/g, '');
    const exactSubstringHit = Boolean(cleanTarget.length >= 2 && cleanHeard.includes(cleanTarget));

    // Only let browser zh-HK rescue a close Cantonese miss if it's long enough AND native 1.7B already confirmed `yue`
    const browserCompactLen = String(browserSpokenText || '').replace(/[\s，。！？,.!?]/g, '').length;
    const browserLongEnough = cleanTarget.length <= 1 || browserCompactLen >= 2;
    const evalBrowser =
      effectiveCard && browserSpokenText && browserLongEnough
        ? evaluateSpokenText(effectiveCard, browserSpokenText, {})
        : null;

    let textEval = evalAsr;
    let displayHeard = heardText;
    if (evalBrowser && (!evalAsr || evalBrowser.tier < evalAsr.tier)) {
      textEval = evalBrowser;
      displayHeard = browserSpokenText;
    }

    if ((textEval && textEval.tier === 1) || exactSubstringHit) {
      const score =
        hasAudioLangGate && Number(localAcoustic?.dtw_yue || 0) >= 0.90
          ? 100
          : Math.max(90, Math.min(98, Number(textEval?.score) || 94));
      return {
        ok: true,
        provider: providerName,
        model: modelName,
        verdict: 'cantonese_pass',
        score,
        passed: true,
        is_mandarin: false,
        detected_language: 'yue',
        heard_text: displayHeard,
        matched_mishear: null,
        feedback_zh: `地道粤语命中「${displayWord}」（${displayJp}），发音清晰自然！`,
        feedback_en: `Spot-on Cantonese for "${displayWord}" (${displayJp})!`,
        elapsed_ms: Date.now() - startedAt,
      };
    }

    if (textEval && textEval.tier === 2 && !textEval.accent_penalty) {
      const score = Math.max(68, Math.min(80, Number(textEval.score) || 74));
      return {
        ok: true,
        provider: providerName,
        model: modelName,
        verdict: 'cantonese_pass',
        score,
        passed: true,
        is_mandarin: false,
        detected_language: 'yue',
        heard_text: displayHeard,
        matched_mishear: null,
        feedback_zh: `听出你在讲粤语「${displayHeard}」，已过关！微调一下声调（${displayJp}）就能拿满分啦！`,
        feedback_en: `Close Cantonese ("${displayHeard}") — passed! Polish the tones (${displayJp}) for top marks.`,
        elapsed_ms: Date.now() - startedAt,
      };
    }

    if (mishearHit && mishearHit.cardId === targetCardId) {
      return {
        ok: true,
        provider: providerName,
        model: modelName,
        verdict: 'mishear',
        score: 28,
        passed: false,
        is_mandarin: false,
        detected_language: 'yue',
        heard_text: displayHeard,
        matched_mishear: mishearHit.matchedPhrase || displayHeard,
        feedback_zh: `空耳偏成「${mishearHit.gagLabelZh}」啦！按粤拼（${displayJp}）再念一次「${displayWord}」！`,
        feedback_en: `Misheard as "${mishearHit.gagLabelEn}"! Try "${displayWord}" (${displayJp}) again!`,
        elapsed_ms: Date.now() - startedAt,
      };
    }

    return {
      ok: true,
      provider: providerName,
      model: modelName,
      verdict: 'other',
      score: 32,
      passed: false,
      is_mandarin: false,
      detected_language: 'yue',
      heard_text: displayHeard,
      matched_mishear: null,
      feedback_zh: `听到粤语「${displayHeard}」，但还不是目标词「${displayWord}」（${displayJp}），再试一次吧！`,
      feedback_en: `Heard Cantonese "${displayHeard}", not "${displayWord}" (${displayJp}) — try again!`,
      elapsed_ms: Date.now() - startedAt,
    };
  } catch {
    return null;
  } finally {
    await cleanup();
  }
}

// Backwards-compatible alias for existing imports
export const evaluateWithDeepSeekCoach = evaluateWithQwen3Asr17b;
