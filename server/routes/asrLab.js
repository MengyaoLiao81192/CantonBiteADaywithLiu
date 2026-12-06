import express from 'express';
import multer from 'multer';
import { getCard, getGameData } from '../lib/data.js';
import { evaluateSpokenText } from '../lib/cantoneseJudge.js';
import {
  getEnvConfiguredProviders,
  judgeWithDashscopeOmni,
  recognizeWithDashscopeAsr,
  recognizeWithHfQwen3Asr17B,
  recognizeWithTencentAsr,
  recognizeWithVolcAsr,
} from '../lib/domesticAsr.js';

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

function parseJsonSafe(raw, fallback = {}) {
  if (!raw) return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(String(raw));
  } catch {
    return fallback;
  }
}

function attachGameJudge(result, card) {
  if (!result?.ok || !card) return result;
  if (result.omni_eval) {
    return {
      ...result,
      game_eval: result.omni_eval,
    };
  }
  const text = String(result.text || '').trim();
  const gameEval = evaluateSpokenText(card, text, {});
  return {
    ...result,
    game_eval: gameEval,
  };
}

/**
 * GET /api/asr-lab/config
 * Returns sample target words from chapters.json and whether .env keys are present.
 */
router.get('/config', (_req, res) => {
  const data = getGameData();
  const cards = [];
  for (const ch of data.chapters || []) {
    for (const c of ch.cards || []) {
      cards.push({
        chapter_id: ch.chapter_id,
        chapter_title: ch.title_zh,
        card_id: c.card_id,
        word_yue: c.word_yue,
        jyutping: c.jyutping,
        meaning_en: c.meaning_en,
        mishear_joke: c.reactions?.tier3?.misheard_joke || '',
      });
    }
  }
  res.json({
    ok: true,
    env_configured: getEnvConfiguredProviders(),
    cards,
  });
});

/**
 * POST /api/asr-lab/test
 * Multipart form-data:
 *   - audio_file: 16kHz mono WAV (from browser mic)
 *   - provider: 'dashscope_asr' | 'dashscope_omni' | 'tencent_asr' | 'volc_asr' | 'all'
 *   - target_card_id: e.g. 'C1_01'
 *   - config: JSON string with optional keys/options per provider
 */
router.post('/test', upload.single('audio_file'), async (req, res) => {
  const audioFile = req.file;
  if (!audioFile?.buffer || audioFile.buffer.length === 0) {
    return res.status(400).json({ ok: false, error: 'MISSING_AUDIO', message: '未收到录音文件' });
  }

  const provider = String(req.body?.provider || 'all').trim();
  const targetCardId = String(req.body?.target_card_id || 'C1_01').trim();
  const cfg = parseJsonSafe(req.body?.config, {});
  const cardMatch = getCard(targetCardId) || getCard('C1_01');
  const card = cardMatch?.card || null;
  const chapter = cardMatch?.chapter || null;

  const audioBuffer = audioFile.buffer;
  const mimeType = audioFile.mimetype || 'audio/wav';

  const runDashscopeAsr = () =>
    recognizeWithDashscopeAsr({
      audioBuffer,
      mimeType,
      apiKey: cfg.dashscope?.apiKey,
      model: cfg.dashscope?.asrModel || 'qwen3-asr-flash',
      language: cfg.dashscope?.language || 'auto',
      contextHint: cfg.dashscope?.contextHint || '',
    }).then((r) => attachGameJudge(r, card));

  const runDashscopeOmni = () =>
    judgeWithDashscopeOmni({
      audioBuffer,
      mimeType,
      apiKey: cfg.dashscope?.apiKey,
      model: cfg.dashscope?.omniModel || 'qwen-omni-turbo',
      card,
      chapter,
    }).then((r) => attachGameJudge(r, card));

  const runTencent = () =>
    recognizeWithTencentAsr({
      audioBuffer,
      secretId: cfg.tencent?.secretId,
      secretKey: cfg.tencent?.secretKey,
      engine: cfg.tencent?.engine || '16k_ca',
      region: cfg.tencent?.region || 'ap-guangzhou',
    }).then((r) => attachGameJudge(r, card));

  const runVolc = () =>
    recognizeWithVolcAsr({
      audioBuffer,
      appKey: cfg.volc?.appKey,
      accessKey: cfg.volc?.accessKey,
      apiKey: cfg.volc?.apiKey,
      resourceId: cfg.volc?.resourceId || 'volc.bigasr.auc_turbo',
    }).then((r) => attachGameJudge(r, card));

  if (provider === 'dashscope_asr') {
    return res.json({ ok: true, audio_bytes: audioBuffer.length, results: { dashscope_asr: await runDashscopeAsr() } });
  }
  if (provider === 'dashscope_omni') {
    return res.json({ ok: true, audio_bytes: audioBuffer.length, results: { dashscope_omni: await runDashscopeOmni() } });
  }
  if (provider === 'tencent_asr') {
    return res.json({ ok: true, audio_bytes: audioBuffer.length, results: { tencent_asr: await runTencent() } });
  }
  if (provider === 'volc_asr') {
    return res.json({ ok: true, audio_bytes: audioBuffer.length, results: { volc_asr: await runVolc() } });
  }

  // provider === 'all': run all 3 domestic providers (plus optional Omni if enabled) in parallel
  const envCfg = getEnvConfiguredProviders();
  const tasks = [];

  const hasDash = Boolean((cfg.dashscope?.apiKey || '').trim() || envCfg.dashscope);
  const hasTencent = Boolean(
    ((cfg.tencent?.secretId || '').trim() && (cfg.tencent?.secretKey || '').trim()) || envCfg.tencent
  );
  const hasVolc = Boolean(
    (cfg.volc?.apiKey || '').trim() ||
      ((cfg.volc?.appKey || '').trim() && (cfg.volc?.accessKey || '').trim()) ||
      envCfg.volc
  );

  if (hasDash) {
    tasks.push(['dashscope_asr', runDashscopeAsr()]);
    if (cfg.dashscope?.alsoRunOmni) {
      tasks.push(['dashscope_omni', runDashscopeOmni()]);
    }
  } else {
    tasks.push([
      'dashscope_asr',
      Promise.resolve({ ok: false, skipped: true, provider: 'dashscope_asr', message: '未填阿里云百炼 API Key，已跳过' }),
    ]);
  }

  if (hasTencent) {
    tasks.push(['tencent_asr', runTencent()]);
  } else {
    tasks.push([
      'tencent_asr',
      Promise.resolve({ ok: false, skipped: true, provider: 'tencent_asr', message: '未填腾讯云 SecretId/SecretKey，已跳过' }),
    ]);
  }

  if (hasVolc) {
    tasks.push(['volc_asr', runVolc()]);
  } else {
    tasks.push([
      'volc_asr',
      Promise.resolve({ ok: false, skipped: true, provider: 'volc_asr', message: '未填火山引擎 AppKey/AccessKey，已跳过' }),
    ]);
  }

  const settled = await Promise.all(tasks.map(async ([k, p]) => [k, await p]));
  const results = Object.fromEntries(settled);

  return res.json({
    ok: true,
    audio_bytes: audioBuffer.length,
    target_card: card
      ? { card_id: card.card_id, word_yue: card.word_yue, jyutping: card.jyutping }
      : null,
    results,
  });
});

const SENSEVOICE_URL = (process.env.SENSEVOICE_URL || 'http://127.0.0.1:3003').replace(/\/$/, '');
const QWEN3_ASR_URL = (process.env.QWEN3_ASR_URL || 'http://127.0.0.1:3004').replace(/\/$/, '');
const JEV_FT_URL = (process.env.JEV_FT_URL || 'http://127.0.0.1:3005').replace(/\/$/, '');

function applyCantoneseLanguageGate(asrOut, card, engineLabel) {
  const detectedLang = String(asrOut.detected_lang || '').toLowerCase();
  const textAuto = String(asrOut.text_auto || '').trim();
  const textYue = String(asrOut.text_yue || '').trim();

  const evalAuto = card ? evaluateSpokenText(card, textAuto, {}) : null;
  const evalYue = card ? evaluateSpokenText(card, textYue, {}) : null;

  let gateStatus = 'unknown';
  let gateLabel = '';
  let gateReason = '';
  let finalEval = evalAuto;

  if (asrOut.is_silent || (!textAuto && !textYue)) {
    gateStatus = 'silent';
    gateLabel = '🔇 未检测到清晰语音';
    gateReason = `音量 RMS=${asrOut.rms}，请靠近麦克风再试一次。`;
  } else if (detectedLang === 'en') {
    gateStatus = 'blocked_english';
    gateLabel = '🚫 拦截：英文发音';
    gateReason = `${engineLabel} 判定语种为英语（en），即使意思对也不给粤语满分！`;
    finalEval = {
      ...(evalAuto || {}),
      score: 40,
      tier: 3,
      spoken_language: 'english',
      accent_penalty: true,
      recognized_text: textAuto,
      liu_state: 'liu_panic',
      liu_reply_yue: `听出你讲紧英文「${textAuto}」呀！请用粤语讲「${card?.word_yue || ''}」（${card?.jyutping || ''}）！`,
      mishear_cg_triggered: false,
    };
  } else if (detectedLang === 'zh') {
    if (evalAuto?.mishear_cg_triggered) {
      gateStatus = 'mishear_cg';
      gateLabel = '💥 普通话读偏 → 触发空耳名场面！';
      gateReason = `声学语种为普通话（zh），文本「${textAuto}」精准命中空耳梗！`;
      finalEval = evalAuto;
    } else if (evalAuto && evalAuto.tier <= 2) {
      gateStatus = 'blocked_mandarin';
      gateLabel = '🟠 成功拦截：普通话硬念同名汉字！';
      gateReason = `虽然文字也是「${textAuto}」，但声学语种是普通话（zh），浏览器拦不住但 ${engineLabel} 拦住了！`;
      finalEval = {
        ...evalAuto,
        score: 45,
        tier: 2,
        spoken_language: 'mandarin',
        accent_penalty: true,
        liu_state: 'liu_unsure',
        liu_reply_yue: `捉到你啦！虽然字一样，但你刚才用普通话念「${card?.word_yue || ''}」，唔系地道粤语（${card?.jyutping || ''}），分数减半！`,
        mishear_cg_triggered: false,
      };
    } else {
      gateStatus = 'blocked_mandarin_miss';
      gateLabel = '🟠 拦截：普通话发音（未命中目标词）';
      gateReason = `声学语种为普通话（zh），识别文本为「${textAuto}」。`;
      finalEval = evalAuto;
    }
  } else if (detectedLang === 'yue') {
    if (evalAuto && evalYue) {
      if (evalAuto.tier === 1) {
        finalEval = evalAuto;
      } else if (evalYue.tier < evalAuto.tier) {
        finalEval = evalYue;
      } else if (!evalAuto.mishear_cg_triggered && evalYue.mishear_cg_triggered) {
        finalEval = evalYue;
      } else {
        finalEval = evalAuto;
      }
    }
    if (finalEval?.tier === 1) {
      gateStatus = 'pass_cantonese';
      gateLabel = '🟢 真粤语放行 · 满分通过！';
      gateReason = `声学语种确认为粤语（yue），发音准确命中「${card?.word_yue || ''}」。`;
    } else if (finalEval?.tier === 2) {
      gateStatus = 'pass_cantonese_near';
      gateLabel = '🟡 粤语接近 · 勉强通过';
      gateReason = `声学语种为粤语（yue），字音接近目标词。`;
    } else if (finalEval?.mishear_cg_triggered) {
      gateStatus = 'mishear_cg';
      gateLabel = '💥 粤语读偏 · 触发空耳名场面！';
      gateReason = `声学语种为粤语（yue），命中空耳梗！`;
    } else {
      gateStatus = 'cantonese_wrong_word';
      gateLabel = '🔴 是粤语，但说的不是这个词';
      gateReason = `声学语种为粤语（yue），识别文本「${textAuto}」/「${textYue}」与目标词「${card?.word_yue || ''}」不符。`;
    }
  } else {
    gateStatus = 'other_lang';
    gateLabel = `🟣 检测到其他语种（${detectedLang || 'unknown'}）`;
    gateReason = `模型判定语种为 ${detectedLang || 'unknown'}（auto: 「${textAuto}」，强制粤语: 「${textYue}」）。`;
    finalEval = evalAuto;
  }

  return {
    ok: true,
    asr: asrOut,
    gate: {
      status: gateStatus,
      label: gateLabel,
      reason: gateReason,
    },
    game_eval: finalEval,
    eval_debug: {
      auto_tier: evalAuto?.tier ?? null,
      yue_tier: evalYue?.tier ?? null,
    },
  };
}

async function queryLocalModel(baseUrl, audioBuffer, card, engineLabel, timeoutMs = 15000) {
  try {
    const resp = await fetch(`${baseUrl}/recognize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audio_base64: audioBuffer.toString('base64'),
        also_yue: true,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const out = await resp.json();
    if (!resp.ok || !out?.ok) {
      return {
        ok: false,
        error: out?.error || `HTTP_${resp.status}`,
        message: out?.message || `${engineLabel} 推理失败`,
      };
    }
    return applyCantoneseLanguageGate(out, card, engineLabel);
  } catch (err) {
    return {
      ok: false,
      error: 'MODEL_OFFLINE',
      message: `${engineLabel} 未启动或正在加载 (${baseUrl})：${err?.message || err}`,
    };
  }
}

async function checkLocalHealth(baseUrl) {
  try {
    const resp = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(1500) });
    if (!resp.ok) return { ok: false, error: `HTTP_${resp.status}` };
    return { ok: true, ...(await resp.json()) };
  } catch (err) {
    return { ok: false, error: 'OFFLINE', message: err?.message || '未启动' };
  }
}

/**
 * GET /api/asr-lab/sensevoice/health
 */
router.get('/sensevoice/health', async (_req, res) => {
  return res.json(await checkLocalHealth(SENSEVOICE_URL));
});

/**
 * GET /api/asr-lab/local-models/health
 */
router.get('/local-models/health', async (_req, res) => {
  const [sensevoice, qwen3] = await Promise.all([
    checkLocalHealth(SENSEVOICE_URL),
    checkLocalHealth(QWEN3_ASR_URL),
  ]);
  return res.json({ ok: true, sensevoice, qwen3 });
});

/**
 * POST /api/asr-lab/sensevoice
 */
router.post('/sensevoice', upload.single('audio_file'), async (req, res) => {
  const audioFile = req.file;
  if (!audioFile?.buffer || audioFile.buffer.length === 0) {
    return res.status(400).json({ ok: false, error: 'MISSING_AUDIO', message: '未收到录音文件' });
  }
  const targetCardId = String(req.body?.target_card_id || 'C1_01').trim();
  const card = (getCard(targetCardId) || getCard('C1_01'))?.card || null;
  const result = await queryLocalModel(SENSEVOICE_URL, audioFile.buffer, card, 'SenseVoiceSmall');
  if (!result.ok) return res.status(503).json(result);
  return res.json({
    ...result,
    target_card: card ? { card_id: card.card_id, word_yue: card.word_yue, jyutping: card.jyutping } : null,
    sensevoice: result.asr,
  });
});

/**
 * POST /api/asr-lab/qwen3-17b
 * Calls the free official Hugging Face Space `Qwen/Qwen3-ASR` (Qwen3-ASR-1.7B on ZeroGPU A10G)
 * and runs Canton Bite's Cantonese Language Gate + Game Judge.
 */
router.post('/qwen3-17b', upload.single('audio_file'), async (req, res) => {
  const audioFile = req.file;
  if (!audioFile?.buffer || audioFile.buffer.length === 0) {
    return res.status(400).json({ ok: false, error: 'MISSING_AUDIO', message: '未收到录音文件' });
  }
  const targetCardId = String(req.body?.target_card_id || 'C1_01').trim();
  const card = (getCard(targetCardId) || getCard('C1_01'))?.card || null;
  const out = await recognizeWithHfQwen3Asr17B({ audioBuffer: audioFile.buffer });
  if (!out.ok) return res.status(502).json(out);
  const gated = applyCantoneseLanguageGate(out, card, 'Qwen3-ASR-1.7B (HF免费API)');
  return res.json({
    ...gated,
    target_card: card
      ? { card_id: card.card_id, word_yue: card.word_yue, jyutping: card.jyutping }
      : null,
  });
});

/**
 * POST /api/asr-lab/compare-local
 * Runs Qwen3-ASR-1.7B (free HF Space API), SenseVoiceSmall (port 3003), and Qwen3-ASR-0.6B (port 3004) in parallel!
 */
router.post('/compare-local', upload.single('audio_file'), async (req, res) => {
  const audioFile = req.file;
  if (!audioFile?.buffer || audioFile.buffer.length === 0) {
    return res.status(400).json({ ok: false, error: 'MISSING_AUDIO', message: '未收到录音文件' });
  }
  const targetCardId = String(req.body?.target_card_id || 'C1_01').trim();
  const mode = String(req.body?.mode || 'all').trim(); // '17b_only' | 'all'
  const card = (getCard(targetCardId) || getCard('C1_01'))?.card || null;

  const run17B = async () => {
    const out = await recognizeWithHfQwen3Asr17B({ audioBuffer: audioFile.buffer });
    if (!out.ok) return out;
    return applyCantoneseLanguageGate(out, card, 'Qwen3-ASR-1.7B');
  };

  if (mode === '17b_only') {
    const qwen3_17b = await run17B();
    return res.json({
      ok: true,
      audio_bytes: audioFile.buffer.length,
      target_card: card
        ? {
            card_id: card.card_id,
            word_yue: card.word_yue,
            jyutping: card.jyutping,
            mishear_joke: card.reactions?.tier3?.misheard_joke || '',
          }
        : null,
      qwen3_17b,
    });
  }

  const [qwen3_17b, sensevoice, qwen3] = await Promise.all([
    run17B(),
    queryLocalModel(SENSEVOICE_URL, audioFile.buffer, card, 'SenseVoiceSmall', 12000),
    queryLocalModel(QWEN3_ASR_URL, audioFile.buffer, card, 'Qwen3-ASR-0.6B', 25000),
  ]);

  return res.json({
    ok: true,
    audio_bytes: audioFile.buffer.length,
    target_card: card
      ? {
          card_id: card.card_id,
          word_yue: card.word_yue,
          jyutping: card.jyutping,
          mishear_joke: card.reactions?.tier3?.misheard_joke || '',
        }
      : null,
    qwen3_17b,
    sensevoice,
    qwen3,
  });
});

/**
 * GET /api/asr-lab/jev-ft/health
 */
router.get('/jev-ft/health', async (_req, res) => {
  return res.json(await checkLocalHealth(JEV_FT_URL));
});

/**
 * POST /api/asr-lab/jev-ft
 * Evaluates recorded 16kHz WAV with the RTX 4090 fine-tuned two-stage Qwen-Audio-Jev model.
 */
router.post('/jev-ft', upload.single('audio_file'), async (req, res) => {
  const audioFile = req.file;
  if (!audioFile?.buffer || audioFile.buffer.length === 0) {
    return res.status(400).json({ ok: false, error: 'MISSING_AUDIO', message: '未收到录音文件' });
  }
  const targetCardId = String(req.body?.target_card_id || 'C1_01').trim();
  const threshold = Number(req.body?.threshold || 0.5);
  try {
    const resp = await fetch(`${JEV_FT_URL}/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audio_base64: audioFile.buffer.toString('base64'),
        target_card_id: targetCardId,
        threshold: Number.isFinite(threshold) ? threshold : 0.5,
      }),
      signal: AbortSignal.timeout(15000),
    });
    const data = await resp.json();
    if (!resp.ok || !data?.ok) {
      return res.status(502).json(data);
    }
    return res.json(data);
  } catch (err) {
    return res.status(503).json({
      ok: false,
      error: 'JEV_FT_OFFLINE',
      message: `微调 Jev 服务未启动 (${JEV_FT_URL})：${err?.message || err}`,
    });
  }
});

export default router;
