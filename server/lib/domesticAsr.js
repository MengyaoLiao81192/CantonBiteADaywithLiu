import crypto from 'node:crypto';
import { evaluateAudioWithLLM } from './cantoneseJudge.js';

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key, data) {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function hmacSha256Hex(key, data) {
  return crypto.createHmac('sha256', key).update(data).digest('hex');
}

function extractDashscopeText(payload) {
  const msg = payload?.output?.choices?.[0]?.message || payload?.choices?.[0]?.message;
  const content = msg?.content;
  let text = '';
  if (typeof content === 'string') {
    text = content;
  } else if (Array.isArray(content)) {
    text = content
      .map((item) => (typeof item === 'string' ? item : item?.text || ''))
      .join('')
      .trim();
  }

  let detectedLanguage = '';
  const annotations = msg?.annotations;
  if (Array.isArray(annotations)) {
    const langAnn = annotations.find((a) => a && (a.language || a.type === 'audio_info'));
    if (langAnn?.language) detectedLanguage = String(langAnn.language);
  }
  return { text: text.trim(), detectedLanguage };
}

/**
 * 1A. Aliyun Bailian (DashScope) — Qwen3-ASR-Flash (Dedicated Cantonese/Multilingual ASR)
 */
export async function recognizeWithDashscopeAsr({
  audioBuffer,
  mimeType = 'audio/wav',
  apiKey = '',
  model = 'qwen3-asr-flash',
  language = 'auto', // 'auto' | 'yue' | 'zh'
  contextHint = '',
  timeoutMs = 15000,
}) {
  const key = (apiKey || process.env.DASHSCOPE_API_KEY || process.env.VOICE_LLM_API_KEY || '').trim();
  if (!key) {
    return {
      ok: false,
      provider: 'dashscope_asr',
      error: 'MISSING_API_KEY',
      message: '请填写阿里云百炼 API Key（sk-xxx）或在 .env 中配置 DASHSCOPE_API_KEY',
    };
  }

  const startedAt = Date.now();
  const base64Audio = audioBuffer.toString('base64');
  const cleanMime = (mimeType || 'audio/wav').split(';')[0].trim() || 'audio/wav';
  const dataUri = `data:${cleanMime};base64,${base64Audio}`;

  const messages = [];
  if (contextHint && contextHint.trim()) {
    messages.push({
      role: 'system',
      content: [{ text: contextHint.trim() }],
    });
  }
  messages.push({
    role: 'user',
    content: [{ audio: dataUri }],
  });

  const asrOptions = {
    enable_itn: false,
  };
  if (language && language !== 'auto') {
    asrOptions.language = language;
  }

  const endpoint =
    (process.env.DASHSCOPE_ASR_URL || '').trim() ||
    'https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation';

  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: model || 'qwen3-asr-flash',
        input: { messages },
        parameters: {
          result_format: 'message',
          asr_options: asrOptions,
        },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    const raw = await resp.json().catch(() => ({}));
    const latencyMs = Date.now() - startedAt;

    if (!resp.ok || raw?.code) {
      return {
        ok: false,
        provider: 'dashscope_asr',
        model,
        latency_ms: latencyMs,
        status: resp.status,
        error: raw?.code || `HTTP_${resp.status}`,
        message: raw?.message || `百炼请求失败 (HTTP ${resp.status})`,
        raw,
      };
    }

    const { text, detectedLanguage } = extractDashscopeText(raw);
    return {
      ok: true,
      provider: 'dashscope_asr',
      model,
      latency_ms: latencyMs,
      text,
      detected_language: detectedLanguage || (language !== 'auto' ? language : ''),
      raw,
    };
  } catch (err) {
    return {
      ok: false,
      provider: 'dashscope_asr',
      model,
      latency_ms: Date.now() - startedAt,
      error: 'REQUEST_FAILED',
      message: err?.message || '请求阿里云百炼失败',
    };
  }
}

/**
 * 1B. Aliyun Bailian (DashScope) — Qwen-Omni Audio-Native Cantonese Judge
 * Reuses the exact game referee prompt in cantoneseJudge.js.
 */
export async function judgeWithDashscopeOmni({
  audioBuffer,
  mimeType = 'audio/wav',
  apiKey = '',
  model = 'qwen-omni-turbo',
  card,
  chapter,
}) {
  const key = (apiKey || process.env.DASHSCOPE_API_KEY || process.env.VOICE_LLM_API_KEY || '').trim();
  if (!key) {
    return {
      ok: false,
      provider: 'dashscope_omni',
      error: 'MISSING_API_KEY',
      message: '请填写阿里云百炼 API Key（sk-xxx）或在 .env 中配置 DASHSCOPE_API_KEY',
    };
  }

  const startedAt = Date.now();
  const prevKey = process.env.VOICE_LLM_API_KEY;
  const prevBase = process.env.VOICE_LLM_BASE_URL;
  const prevModel = process.env.VOICE_LLM_MODEL;

  try {
    process.env.VOICE_LLM_API_KEY = key;
    process.env.VOICE_LLM_BASE_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1';
    process.env.VOICE_LLM_MODEL = model || 'qwen-omni-turbo';

    const result = await evaluateAudioWithLLM({
      card,
      chapter,
      round: null,
      audioBuffer,
      mimeType,
      filename: 'recording.wav',
    });

    const latencyMs = Date.now() - startedAt;
    if (!result) {
      return {
        ok: false,
        provider: 'dashscope_omni',
        model,
        latency_ms: latencyMs,
        error: 'OMNI_EMPTY_OR_FAILED',
        message: 'Qwen-Omni 未返回有效 JSON（请确认 API Key 有效且已开通 qwen-omni-turbo 权限）',
      };
    }

    return {
      ok: true,
      provider: 'dashscope_omni',
      model,
      latency_ms: latencyMs,
      text: result.recognized_text || '',
      detected_language: result.spoken_language || '',
      omni_eval: result,
    };
  } finally {
    if (prevKey === undefined) delete process.env.VOICE_LLM_API_KEY;
    else process.env.VOICE_LLM_API_KEY = prevKey;
    if (prevBase === undefined) delete process.env.VOICE_LLM_BASE_URL;
    else process.env.VOICE_LLM_BASE_URL = prevBase;
    if (prevModel === undefined) delete process.env.VOICE_LLM_MODEL;
    else process.env.VOICE_LLM_MODEL = prevModel;
  }
}

/**
 * 2. Tencent Cloud ASR — SentenceRecognition (16k_ca Cantonese / 16k_zh)
 * Pure Node.js TC3-HMAC-SHA256 signer (zero external SDK required).
 */
export async function recognizeWithTencentAsr({
  audioBuffer,
  secretId = '',
  secretKey = '',
  engine = '16k_ca', // 16k_ca (粤语), 16k_zh (中英普), 16k_zh-PY (中英粤)
  region = 'ap-guangzhou',
  timeoutMs = 15000,
}) {
  const sid = (secretId || process.env.TENCENT_SECRET_ID || '').trim();
  const skey = (secretKey || process.env.TENCENT_SECRET_KEY || '').trim();
  if (!sid || !skey) {
    return {
      ok: false,
      provider: 'tencent_asr',
      error: 'MISSING_CREDENTIALS',
      message: '请填写腾讯云 SecretId 与 SecretKey（或在 .env 中配置 TENCENT_SECRET_ID / TENCENT_SECRET_KEY）',
    };
  }

  const startedAt = Date.now();
  const host = 'asr.tencentcloudapi.com';
  const service = 'asr';
  const action = 'SentenceRecognition';
  const version = '2019-06-14';
  const algorithm = 'TC3-HMAC-SHA256';
  const timestamp = Math.floor(Date.now() / 1000);
  const date = new Date(timestamp * 1000).toISOString().slice(0, 10);

  const payloadObj = {
    EngSerViceType: engine || '16k_ca',
    SourceType: 1,
    VoiceFormat: 'wav',
    Data: audioBuffer.toString('base64'),
    DataLen: audioBuffer.length,
  };
  const payload = JSON.stringify(payloadObj);

  const contentType = 'application/json; charset=utf-8';
  const canonicalHeaders =
    `content-type:${contentType}\n` +
    `host:${host}\n` +
    `x-tc-action:${action.toLowerCase()}\n`;
  const signedHeaders = 'content-type;host;x-tc-action';
  const hashedPayload = sha256Hex(payload);

  const canonicalRequest = [
    'POST',
    '/',
    '',
    canonicalHeaders,
    signedHeaders,
    hashedPayload,
  ].join('\n');

  const credentialScope = `${date}/${service}/tc3_request`;
  const stringToSign = [
    algorithm,
    String(timestamp),
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const secretDate = hmacSha256(`TC3${skey}`, date);
  const secretService = hmacSha256(secretDate, service);
  const secretSigning = hmacSha256(secretService, 'tc3_request');
  const signature = hmacSha256Hex(secretSigning, stringToSign);

  const authorization = `${algorithm} Credential=${sid}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  try {
    const resp = await fetch(`https://${host}/`, {
      method: 'POST',
      headers: {
        Authorization: authorization,
        'Content-Type': contentType,
        Host: host,
        'X-TC-Action': action,
        'X-TC-Timestamp': String(timestamp),
        'X-TC-Version': version,
        ...(region ? { 'X-TC-Region': region } : {}),
      },
      body: payload,
      signal: AbortSignal.timeout(timeoutMs),
    });

    const raw = await resp.json().catch(() => ({}));
    const latencyMs = Date.now() - startedAt;
    const tcErr = raw?.Response?.Error;

    if (!resp.ok || tcErr) {
      return {
        ok: false,
        provider: 'tencent_asr',
        model: engine,
        latency_ms: latencyMs,
        status: resp.status,
        error: tcErr?.Code || `HTTP_${resp.status}`,
        message: tcErr?.Message || `腾讯云请求失败 (HTTP ${resp.status})`,
        raw,
      };
    }

    return {
      ok: true,
      provider: 'tencent_asr',
      model: engine,
      latency_ms: latencyMs,
      text: String(raw?.Response?.Result || '').trim(),
      audio_duration_ms: raw?.Response?.AudioDuration ?? null,
      raw,
    };
  } catch (err) {
    return {
      ok: false,
      provider: 'tencent_asr',
      model: engine,
      latency_ms: Date.now() - startedAt,
      error: 'REQUEST_FAILED',
      message: err?.message || '请求腾讯云 ASR 失败',
    };
  }
}

/**
 * 3. Volcengine (Doubao BigModel Flash ASR)
 * Endpoint: POST https://openspeech.bytedance.com/api/v3/auc/bigmodel/recognize/flash
 */
export async function recognizeWithVolcAsr({
  audioBuffer,
  appKey = '',
  accessKey = '',
  apiKey = '',
  resourceId = 'volc.bigasr.auc_turbo',
  timeoutMs = 15000,
}) {
  const finalAppKey = (appKey || process.env.VOLC_ASR_APP_KEY || '').trim();
  const finalAccessKey = (accessKey || process.env.VOLC_ASR_ACCESS_KEY || '').trim();
  const finalApiKey = (apiKey || process.env.VOLC_ASR_API_KEY || '').trim();
  const finalResourceId = (resourceId || process.env.VOLC_ASR_RESOURCE_ID || 'volc.bigasr.auc_turbo').trim();

  if (!finalApiKey && (!finalAppKey || !finalAccessKey)) {
    return {
      ok: false,
      provider: 'volc_asr',
      error: 'MISSING_CREDENTIALS',
      message: '请填写火山引擎 App Key 与 Access Key（或新版 X-Api-Key），并在控制台开通「录音文件识别极速版」',
    };
  }

  const startedAt = Date.now();
  const requestId = crypto.randomUUID();
  const headers = {
    'Content-Type': 'application/json',
    'X-Api-Resource-Id': finalResourceId,
    'X-Api-Request-Id': requestId,
    'X-Api-Sequence': '-1',
  };
  if (finalAppKey && finalAccessKey) {
    headers['X-Api-App-Key'] = finalAppKey;
    headers['X-Api-Access-Key'] = finalAccessKey;
  } else {
    headers['X-Api-Key'] = finalApiKey;
  }

  const body = {
    user: { uid: 'canton-bite-asr-lab' },
    audio: {
      data: audioBuffer.toString('base64'),
    },
    request: {
      model_name: 'bigmodel',
      enable_itn: false,
      enable_punc: false,
    },
  };

  try {
    const resp = await fetch('https://openspeech.bytedance.com/api/v3/auc/bigmodel/recognize/flash', {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });

    const apiStatus = resp.headers.get('x-api-status-code') || '';
    const apiMsg = resp.headers.get('x-api-message') || '';
    const raw = await resp.json().catch(() => ({}));
    const latencyMs = Date.now() - startedAt;

    if (!resp.ok || (apiStatus && apiStatus !== '20000000')) {
      return {
        ok: false,
        provider: 'volc_asr',
        model: finalResourceId,
        latency_ms: latencyMs,
        status: resp.status,
        error: apiStatus || `HTTP_${resp.status}`,
        message: apiMsg || raw?.message || `火山引擎请求失败 (status=${apiStatus || resp.status})`,
        raw,
      };
    }

    const text = String(raw?.result?.text || '').trim();
    return {
      ok: true,
      provider: 'volc_asr',
      model: finalResourceId,
      latency_ms: latencyMs,
      text,
      audio_duration_ms: raw?.audio_info?.duration ?? null,
      raw,
    };
  } catch (err) {
    return {
      ok: false,
      provider: 'volc_asr',
      model: finalResourceId,
      latency_ms: Date.now() - startedAt,
      error: 'REQUEST_FAILED',
      message: err?.message || '请求火山引擎 ASR 失败',
    };
  }
}

const HF_LANG_MAP = {
  cantonese: 'yue',
  yue: 'yue',
  chinese: 'zh',
  mandarin: 'zh',
  zh: 'zh',
  english: 'en',
  en: 'en',
  japanese: 'ja',
  ja: 'ja',
  korean: 'ko',
  ko: 'ko',
};

/**
 * 4. Free Hugging Face Space — Qwen/Qwen3-ASR (Qwen3-ASR-1.7B on ZeroGPU A10G)
 * Zero API key required (optional HF_TOKEN for higher quota).
 */
export async function recognizeWithHfQwen3Asr17B({
  audioBuffer,
  spaceUrl = 'https://qwen-qwen3-asr.hf.space',
  hfToken = '',
  language = 'Auto', // 'Auto' | 'Cantonese' | 'Chinese'
  timeoutMs = 25000,
}) {
  const base = (spaceUrl || process.env.HF_QWEN3_ASR_URL || 'https://qwen-qwen3-asr.hf.space').replace(/\/+$/, '');
  const token = (hfToken || process.env.HF_TOKEN || '').trim();
  const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};
  const startedAt = Date.now();

  try {
    // Step 1: Upload 16kHz WAV to Gradio space
    const upForm = new FormData();
    upForm.append('files', new Blob([audioBuffer], { type: 'audio/wav' }), 'utterance.wav');
    const upResp = await fetch(`${base}/gradio_api/upload`, {
      method: 'POST',
      headers: authHeaders,
      body: upForm,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!upResp.ok) {
      return {
        ok: false,
        provider: 'hf_qwen3_17b',
        latency_ms: Date.now() - startedAt,
        error: `UPLOAD_HTTP_${upResp.status}`,
        message: `上传录音到 HF Qwen3-ASR-1.7B Space 失败 (HTTP ${upResp.status})`,
      };
    }
    const uploadedPaths = await upResp.json();
    const remotePath = Array.isArray(uploadedPaths) ? uploadedPaths[0] : '';
    if (!remotePath) {
      return {
        ok: false,
        provider: 'hf_qwen3_17b',
        latency_ms: Date.now() - startedAt,
        error: 'UPLOAD_EMPTY_PATH',
        message: 'HF Space 未返回上传文件路径',
      };
    }

    // Step 2: Queue /transcribe call (return_ts=false for lowest latency)
    const callResp = await fetch(`${base}/gradio_api/call/transcribe`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
      },
      body: JSON.stringify({
        data: [
          { path: remotePath, orig_name: 'utterance.wav', meta: { _type: 'gradio.FileData' } },
          language || 'Auto',
          false,
        ],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!callResp.ok) {
      return {
        ok: false,
        provider: 'hf_qwen3_17b',
        latency_ms: Date.now() - startedAt,
        error: `CALL_HTTP_${callResp.status}`,
        message: `调用 HF Qwen3-ASR-1.7B 失败 (HTTP ${callResp.status})`,
      };
    }
    const callJson = await callResp.json();
    const eventId = callJson?.event_id;
    if (!eventId) {
      return {
        ok: false,
        provider: 'hf_qwen3_17b',
        latency_ms: Date.now() - startedAt,
        error: 'NO_EVENT_ID',
        message: 'HF Space 未返回 event_id',
      };
    }

    // Step 3: Read SSE completion event
    const sseResp = await fetch(`${base}/gradio_api/call/transcribe/${eventId}`, {
      headers: authHeaders,
      signal: AbortSignal.timeout(timeoutMs),
    });
    const sseText = await sseResp.text();
    const latencyMs = Date.now() - startedAt;

    let lastEvent = '';
    let completedData = null;
    let errorData = null;
    for (const rawLine of sseText.split('\n')) {
      const line = rawLine.trim();
      if (line.startsWith('event:')) {
        lastEvent = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        const bodyStr = line.slice(5).trim();
        if (lastEvent === 'complete') {
          try {
            completedData = JSON.parse(bodyStr);
          } catch {
            completedData = bodyStr;
          }
        } else if (lastEvent === 'error') {
          errorData = bodyStr;
        }
      }
    }

    if (errorData || !Array.isArray(completedData)) {
      return {
        ok: false,
        provider: 'hf_qwen3_17b',
        latency_ms: latencyMs,
        error: 'GRADIO_ERROR',
        message: `HF Space 返回错误或配额受限：${errorData || '无返回数据'}`,
      };
    }

    const rawLangName = String(completedData[0] || '').trim();
    const textAuto = String(completedData[1] || '').trim();
    const detectedLang = HF_LANG_MAP[rawLangName.toLowerCase()] || rawLangName.toLowerCase();

    return {
      ok: true,
      engine: 'hf-qwen3-asr-1.7b',
      latency_ms: latencyMs,
      is_silent: !textAuto,
      detected_lang: detectedLang,
      raw_lang_tag: rawLangName,
      text_auto: textAuto,
      text_yue: textAuto,
      raw_auto: `${rawLangName} | ${textAuto}`,
    };
  } catch (err) {
    return {
      ok: false,
      provider: 'hf_qwen3_17b',
      latency_ms: Date.now() - startedAt,
      error: 'REQUEST_FAILED',
      message: err?.message || '请求 HF Qwen3-ASR-1.7B Space 失败',
    };
  }
}

export function getEnvConfiguredProviders() {
  return {
    dashscope: Boolean((process.env.DASHSCOPE_API_KEY || process.env.VOICE_LLM_API_KEY || '').trim()),
    tencent: Boolean(
      (process.env.TENCENT_SECRET_ID || '').trim() && (process.env.TENCENT_SECRET_KEY || '').trim()
    ),
    volc: Boolean(
      (process.env.VOLC_ASR_API_KEY || '').trim() ||
        ((process.env.VOLC_ASR_APP_KEY || '').trim() && (process.env.VOLC_ASR_ACCESS_KEY || '').trim())
    ),
  };
}
