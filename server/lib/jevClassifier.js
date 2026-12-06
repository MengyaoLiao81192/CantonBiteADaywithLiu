/**
 * Client for the local Per-Word Independent Audio Mishear Decision Sidecar
 * (default: Scheme A `scripts/whisper_mishear_server.py` on http://127.0.0.1:3002,
 *  using alvanlii/whisper-small-cantonese + openai/whisper-small Teacher-Forcing Log-Likelihood;
 *  also drop-in compatible with optional `scripts/jev_mishear_server.py`).
 *
 * Strict Rules (BUG-61 / BUG-62):
 *   - Every target word (`targetCardId`) has its OWN independent candidate group of size `n`
 *     (correct target pronunciation + this word's mishear variants + other/unrelated baseline), ZERO sharing!
 *   - A mishear CG for `targetCardId` triggers ONLY if NOT confident-correct, NOT unrelated (`other`),
 *     and `top_mishear_prob > 0.7 / n` (`threshold_met === true`).
 */

const DEFAULT_JEV_URL =
  process.env.AUDIO_CLASSIFIER_URL || process.env.JEV_CLASSIFIER_URL || 'http://127.0.0.1:3002';

function isJevDisabledForTests() {
  if (process.env.JEV_FORCE_ENABLE === 'true') return false;
  return (
    process.env.DISABLE_JEV === 'true' ||
    process.env.NODE_ENV === 'test' ||
    Boolean(process.env.NODE_TEST_CONTEXT) ||
    process.execArgv.includes('--test') ||
    process.argv.some((a) => String(a).endsWith('.test.js'))
  );
}

export async function classifyAudioWithJev({
  audioBuffer,
  mimeType = 'audio/webm',
  chapterId = '',
  targetCardId = '',
  targetWord = '',
  timeoutMs = 5500,
} = {}) {
  if (isJevDisabledForTests()) return null;
  if (!audioBuffer || !Buffer.isBuffer(audioBuffer) || audioBuffer.length === 0) return null;
  if (!targetCardId) return null;

  try {
    const resp = await fetch(`${DEFAULT_JEV_URL.replace(/\/$/, '')}/classify-mishear`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audio_base64: audioBuffer.toString('base64'),
        mime_type: mimeType,
        chapter_id: chapterId,
        target_card_id: targetCardId,
        target_word: targetWord,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    if (!data?.ok) return null;
    return data;
  } catch {
    return null;
  }
}

export async function checkJevHealth(timeoutMs = 1000) {
  try {
    const resp = await fetch(`${DEFAULT_JEV_URL.replace(/\/$/, '')}/health`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!resp.ok) return { ok: false };
    return await resp.json();
  } catch {
    return { ok: false };
  }
}
