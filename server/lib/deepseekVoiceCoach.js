import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { getMishearRule } from './mishearRules.js';

const execFileAsync = promisify(execFile);

function isDisabledForTests() {
  if (process.env.DEEPSEEK_FORCE_ENABLE === 'true') return false;
  return (
    process.env.NODE_ENV === 'test' ||
    Boolean(process.env.NODE_TEST_CONTEXT) ||
    process.execArgv.includes('--test') ||
    process.argv.some((a) => String(a).endsWith('.test.js'))
  );
}

function extractJsonObject(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    const m = raw.match(/\{[\s\S]*\}/);
    if (!m) return null;
    try {
      return JSON.parse(m[0]);
    } catch {
      return null;
    }
  }
}

async function convertBufferToWav16k(audioBuffer, mimeType = 'audio/webm') {
  const lower = String(mimeType || '').toLowerCase();
  const ext = lower.includes('wav')
    ? '.wav'
    : lower.includes('mp3') || lower.includes('mpeg')
      ? '.mp3'
      : lower.includes('m4a') || lower.includes('mp4')
        ? '.m4a'
        : '.webm';
  const id = `ds_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const tmpIn = path.join(os.tmpdir(), `${id}_in${ext}`);
  const tmpWav = path.join(os.tmpdir(), `${id}_16k.wav`);
  await fs.writeFile(tmpIn, audioBuffer);
  try {
    await execFileAsync(
      'ffmpeg',
      ['-y', '-loglevel', 'error', '-i', tmpIn, '-ar', '16000', '-ac', '1', '-f', 'wav', tmpWav],
      { timeout: 8000 }
    );
    return { tmpIn, tmpWav };
  } catch (err) {
    await fs.unlink(tmpIn).catch(() => {});
    await fs.unlink(tmpWav).catch(() => {});
    throw err;
  }
}

/**
 * Version 2 Optional Cloud Precision Coach (DeepSeek ASR + DeepSeek Chat).
 * ONLY invoked when the player explicitly turns ON "大模型提高评审精度" in Settings.
 */
export async function evaluateWithDeepSeekCoach({
  audioBuffer,
  mimeType = 'audio/webm',
  targetCardId = '',
  targetWord = '',
  jyutping = '',
  localAcoustic = null,
  timeoutMs = 14000,
} = {}) {
  if (isDisabledForTests()) return null;
  const apiKey = String(process.env.DEEPSEEK_API_KEY || '').trim();
  if (!apiKey || !Buffer.isBuffer(audioBuffer) || audioBuffer.length === 0) {
    return null;
  }

  const startedAt = Date.now();
  let tmpIn = '';
  let tmpWav = '';

  try {
    const conv = await convertBufferToWav16k(audioBuffer, mimeType);
    tmpIn = conv.tmpIn;
    tmpWav = conv.tmpWav;
    const wavBytes = await fs.readFile(tmpWav);

    // Step 1: DeepSeek official cloud ASR endpoint
    const form = new FormData();
    form.append('file', new Blob([wavBytes], { type: 'audio/wav' }), 'utterance.wav');
    const asrRes = await fetch('https://api.deepseek.com/v1/tools/asr', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal: AbortSignal.timeout(Math.min(timeoutMs, 10000)),
    });
    if (!asrRes.ok) return null;
    const asrJson = await asrRes.json();
    const heardText = String(asrJson?.text || '').trim();

    // Step 2: DeepSeek Chat strict Cantonese judge combining cloud ASR + local acoustic metrics
    const rule = targetCardId ? getMishearRule(targetCardId) : null;
    const mishears = rule ? [...(rule.exactGags || []).slice(0, 4)] : [];
    const acousticSummary = localAcoustic
      ? `粤语模型对数分=${localAcoustic.target_avg_logprob ?? 'N/A'}，` +
        `普通话模型对数分=${localAcoustic.target_zh_logprob ?? 'N/A'}，` +
        `声学中层粤普差值 dtwΔ=${localAcoustic.dtw_yue_minus_zh ?? 'N/A'}（正数偏粤语、负数偏普通话），` +
        `本地初步判定=${localAcoustic.choice ?? 'N/A'}（is_mandarin=${Boolean(localAcoustic.is_mandarin)}）`
      : '无本地声学附加指标';

    const prompt = [
      '你是《揾食广东：刘看山的一天》的严格粤语正音评审老师。',
      `- 目标粤语词：「${targetWord || targetCardId}」（粤拼：${jyutping || '无'}）`,
      `- 当前词专属独立空耳变体（禁止跨词乱配）：${mishears.length ? mishears.join(' / ') : '无'}`,
      `- DeepSeek 云端语音听写：「${heardText || '(空/无声)'}」`,
      `- 底层粤普声学指标：${acousticSummary}`,
      '',
      '判分规则：',
      '1. 若听写为空或与目标词完全无关，且声学为 other -> verdict="other", score<=30, matched_mishear=null。',
      '2. 若听写出了目标词汉字，但声学明确指出在讲普通话（is_mandarin=true 或 dtwΔ < -0.006）-> verdict="mandarin_reject", is_mandarin=true, score=35~45（绝不放行！）。',
      '3. 若听写或读音明显偏向上述专属空耳变体之一且非正确粤语 -> verdict="mishear", matched_mishear=对应空耳词, score=20~35。',
      '4. 若听写命中目标词（或近音粤语）且声学证实是粤语（is_mandarin=false）-> verdict="cantonese_pass", is_mandarin=false, score=80~98。',
      '严格只输出一段 JSON，字段如下：',
      '{"verdict":"cantonese_pass"|"mandarin_reject"|"mishear"|"other","score":0-100,"is_mandarin":true|false,"heard_text":"听写文本","matched_mishear":string|null,"feedback_zh":"一句简短幽默且指出具体发音/声调亮点的中文点评（<=42字）","feedback_en":"One concise, witty English pronunciation tip (<=18 words)"}',
    ].join('\n');

    const chatRes = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: process.env.DEEPSEEK_CHAT_MODEL || 'deepseek-chat',
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [{ role: 'user', content: prompt }],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!chatRes.ok) return null;
    const chatJson = await chatRes.json();
    const content = chatJson?.choices?.[0]?.message?.content || '';
    const parsed = extractJsonObject(content);
    if (!parsed) return null;

    const validVerdicts = new Set(['cantonese_pass', 'mandarin_reject', 'mishear', 'other']);
    const verdict = validVerdicts.has(parsed.verdict) ? parsed.verdict : 'other';
    const score = Math.max(0, Math.min(100, Math.round(Number(parsed.score) || 0)));

    return {
      ok: true,
      provider: 'deepseek',
      model: `deepseek-asr + ${chatJson?.model || 'deepseek-chat'}`,
      verdict,
      score,
      is_mandarin: Boolean(parsed.is_mandarin || verdict === 'mandarin_reject'),
      heard_text: String(parsed.heard_text || heardText || '').trim(),
      matched_mishear: parsed.matched_mishear ? String(parsed.matched_mishear) : null,
      feedback_zh: String(parsed.feedback_zh || '').trim() || '语音复核已完成，继续加油讲地道粤语！',
      feedback_en: String(parsed.feedback_en || '').trim() || 'AI pronunciation check complete — keep practicing Cantonese!',
      elapsed_ms: Date.now() - startedAt,
    };
  } catch {
    return null;
  } finally {
    if (tmpIn) await fs.unlink(tmpIn).catch(() => {});
    if (tmpWav) await fs.unlink(tmpWav).catch(() => {});
  }
}
