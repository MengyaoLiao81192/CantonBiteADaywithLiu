import express from 'express';
import multer from 'multer';
import { getCard, getChapter, getRound } from '../lib/data.js';
import {
  evaluateAudioOfflineDemo,
  evaluateAudioWithLLM,
  evaluateMockTier,
  evaluateSpokenText,
} from '../lib/cantoneseJudge.js';
import {
  MISHEAR_LOG_DIR,
  readRecentMishearLogs,
  recordPlaytestMishear,
} from '../lib/mishearLogger.js';
import { checkJevHealth, classifyAudioWithJev } from '../lib/jevClassifier.js';
import { evaluateWithDeepSeekCoach } from '../lib/deepseekVoiceCoach.js';
import { getMishearCgUrl } from '../lib/mishearRules.js';

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB max in-memory upload (stateless, zero disk writes)
  },
});

function maybeMultipart(req, res, next) {
  if (req.is('multipart/form-data')) {
    return upload.single('audio_file')(req, res, next);
  }
  return next();
}

function parseBool(value) {
  if (typeof value === 'boolean') return value;
  const s = String(value || '').trim().toLowerCase();
  return s === 'true' || s === '1' || s === 'yes';
}

/**
 * POST /api/game/evaluate-voice
 * Accepts either multipart/form-data (with optional audio_file) or JSON.
 * V2 Evaluation Priority Order:
 *   1. mock_tier (1 | 2 | 3) -> explicit fallback button, deterministic response from chapters.json
 *   2. audio_file + VOICE_LLM_API_KEY + VOICE_LLM_BASE_URL -> Live Audio LLM (runs BEFORE spoken_text!)
 *   3. spoken_text -> Cantonese closeness judge + cross-object morph combos + retention/rescue
 *   4. offline_demo -> offline audio duration/RMS heuristic demo (mode: "offline_demo", never 500)
 */
router.post('/evaluate-voice', maybeMultipart, async (req, res) => {
  const body = req.body || {};
  const chapterId = body.chapter_id || '';
  const roundId = body.round_id || '';
  const isRescue = parseBool(body.is_rescue);
  const isRetention = parseBool(body.is_retention);
  const useLlmPrecision = parseBool(body.use_llm_precision);
  const explicitObjectId = typeof body.object_id === 'string' ? body.object_id.trim() : '';

  const rawTargetCardId = typeof body.target_card_id === 'string' ? body.target_card_id.trim() : '';
  let targetCardId = rawTargetCardId;
  let resolvedRound = null;
  let resolvedChapter = null;

  if (roundId) {
    const roundMatch = getRound(chapterId, roundId);
    if (roundMatch) {
      resolvedRound = roundMatch.round;
      resolvedChapter = roundMatch.chapter;
      if (!targetCardId) {
        targetCardId = roundMatch.round.target_card_id;
      }
    }
  }

  let cardMatch = getCard(targetCardId);
  if (!cardMatch && !rawTargetCardId && (isRetention || isRescue)) {
    const ch = getChapter(chapterId);
    const fallbackCardId = ch?.cards?.[0]?.card_id || 'C1_01';
    cardMatch = getCard(fallbackCardId);
  }

  if (!cardMatch) {
    return res.status(400).json({
      error: 'INVALID_TARGET_CARD',
      message: 'Missing or unknown target_card_id (and could not resolve from round_id).',
    });
  }

  const card = cardMatch.card;
  const chapter = resolvedChapter || cardMatch.chapter;
  const objectId = explicitObjectId || resolvedRound?.object_id || '';
  const hiddenPrice = resolvedRound ? Boolean(resolvedRound.hidden_price) : undefined;

  // 1st priority: Deterministic mock_tier (1 | 2 | 3) explicit fallback button
  const rawMockTier = body.mock_tier;
  if (rawMockTier !== undefined && rawMockTier !== null && String(rawMockTier).trim() !== '') {
    const parsedTier = Number(rawMockTier);
    if (![1, 2, 3].includes(parsedTier)) {
      return res.status(400).json({
        error: 'INVALID_MOCK_TIER',
        message: 'mock_tier must be 1, 2, or 3.',
      });
    }
    return res.json(
      evaluateMockTier(card, parsedTier, { objectId, isRescue, isRetention, hiddenPrice })
    );
  }

  // 2nd priority: Live Audio LLM (runs BEFORE spoken_text when real voice API key is configured!)
  const audioFile = req.file;
  const audioBuffer = audioFile?.buffer || null;
  const mimeType = audioFile?.mimetype || '';
  const filename = audioFile?.originalname || '';

  const hasLiveVoiceConfig = Boolean(
    (process.env.VOICE_LLM_API_KEY || '').trim() &&
    (process.env.VOICE_LLM_BASE_URL || '').trim()
  );

  const maybeLogResult = (result, { spokenInput = '', includeAudio = false } = {}) => {
    if (!result) return result;
    const isMishearOrMiss =
      Number(result.tier) >= 2 ||
      Boolean(result.mishear_cg_triggered);
    if (isMishearOrMiss) {
      recordPlaytestMishear(
        {
          player_id: req.playerId,
          source: 'evaluate_voice',
          chapter_id: chapter?.chapter_id || chapterId,
          round_id: roundId,
          target_card_id: card.card_id,
          target_word: card.word_yue,
          spoken_input: spokenInput,
          recognized_text: result.recognized_text || spokenInput,
          recognized_jyutping: result.recognized_jyutping || '',
          tier: result.tier,
          score: result.score,
          cg_triggered: Boolean(result.mishear_cg_triggered),
          cg_card_id: result.mishear_cg_card_id || '',
          misheard_joke: result.misheard_joke || '',
          mode: result.mode || '',
        },
        includeAudio ? { audioBuffer, mimeType, filename } : {}
      );
    }
    return result;
  };

  const maybeEnrichWithJev = async (result, { isAudioOnly = false } = {}) => {
    if (!result || !audioBuffer || audioBuffer.length === 0 || !card?.card_id) return result;
    if (isRescue || isRetention) return result;

    // BUG-61: Always score THIS target word's own independent Jev candidate group (size n, zero cross-word sharing).
    // A mishear CG for card.card_id triggers STRICTLY when top_mishear_prob > 0.7 / n (threshold_met === true).
    const jev = await classifyAudioWithJev({
      audioBuffer,
      mimeType,
      chapterId: chapter?.chapter_id || chapterId,
      targetCardId: card.card_id,
      targetWord: card.word_yue,
    });

    // BUG-63: Optional Version 2 DeepSeek Cloud Precision Coach — ONLY called when player enables
    // "大模型提高评审精度" in Settings! When OFF, llmCoach stays null and NO popup is shown.
    const llmCoach = useLlmPrecision
      ? await evaluateWithDeepSeekCoach({
          audioBuffer,
          mimeType,
          targetCardId: card.card_id,
          targetWord: card.word_yue,
          jyutping: card.jyutping || '',
          localAcoustic: jev,
        })
      : null;

    if (!jev && !llmCoach) return result;

    const attachCoach = (payload) => {
      if (!llmCoach) return payload;
      // Refine precision when DeepSeek Cloud Coach is enabled:
      if (llmCoach.verdict === 'mandarin_reject' || llmCoach.is_mandarin) {
        return {
          ...payload,
          score: Math.min(payload.score ?? 45, llmCoach.score || 40),
          tier: 3,
          liu_state: 'liu_unsure',
          liu_reply_yue: `听出你刚刚用的是普通话念「${card.word_yue}」哦！试着跟着小抄粤拼（${card.jyutping}）用广东话再念一次吧！`,
          liu_reply_en: `That sounded like Mandarin for "${card.word_yue}"! Try speaking it in Cantonese (${card.jyutping})!`,
          misheard_joke: null,
          mishear_cg_triggered: false,
          mishear_cg_card_id: null,
          mishear_cg_url: null,
          mandarin_trap: true,
          needs_rescue: false,
          morph_state: 'wobbly',
          llm_coach: llmCoach,
        };
      }
      if (llmCoach.verdict === 'cantonese_pass' && !llmCoach.is_mandarin && llmCoach.score >= 70 && Number(payload.tier) === 3 && !payload.mishear_cg_triggered) {
        const passTier = llmCoach.score >= 85 ? 1 : 2;
        const rxP = passTier === 1 ? (card.reactions?.tier1 || {}) : (card.reactions?.tier2 || {});
        return {
          ...payload,
          score: llmCoach.score,
          tier: passTier,
          recognized_text: card.word_yue,
          recognized_jyutping: card.jyutping || payload.recognized_jyutping,
          liu_state: passTier === 1 ? 'liu_success' : 'liu_unsure',
          liu_reply_yue: rxP.liu_reply_yue || '讲得几地道喎！',
          liu_reply_en: rxP.liu_reply_en || 'Authentic Cantonese!',
          misheard_joke: null,
          mishear_cg_triggered: false,
          mishear_cg_card_id: null,
          mishear_cg_url: null,
          needs_rescue: false,
          morph_state: passTier === 1 ? 'perfect' : 'wobbly',
          llm_coach: llmCoach,
        };
      }
      if (llmCoach.verdict === 'mishear' && llmCoach.matched_mishear && Number(payload.tier) === 3 && !payload.mishear_cg_triggered) {
        const rx3 = card.reactions?.tier3 || {};
        return {
          ...payload,
          liu_reply_yue: rx3.liu_reply_yue || payload.liu_reply_yue,
          liu_reply_en: rx3.liu_reply_en || payload.liu_reply_en,
          misheard_joke: rx3.misheard_joke || payload.misheard_joke,
          mishear_cg_triggered: true,
          mishear_cg_card_id: card.card_id,
          mishear_cg_url: getMishearCgUrl(card.card_id),
          llm_coach: llmCoach,
        };
      }
      return {
        ...payload,
        llm_coach: llmCoach,
      };
    };

    if (!jev) return attachCoach(result);

    const rxT1 = card.reactions?.tier1 || {};
    const rxT2 = card.reactions?.tier2 || {};
    const rxT3 = card.reactions?.tier3 || {};

    const resolveLocal = () => {
      // Case 1: Audio-only submission (Web Speech API returned empty spoken_text)
      if (isAudioOnly) {
        const audioRms = result.audio_stats?.rms ?? 0.05;
        const audioBytes = result.audio_stats?.bytes ?? audioBuffer.length;
        const isSilent = audioBytes < 200 || audioRms < 0.012;

        if (!isSilent && (jev.choice === 'mandarin' || jev.is_mandarin)) {
          return {
            ...result,
            score: 42,
            tier: 3,
            liu_state: 'liu_unsure',
            liu_reply_yue: `听出你刚刚用的是普通话念「${card.word_yue}」哦！试着跟着小抄粤拼（${card.jyutping}）用广东话再念一次吧！`,
            liu_reply_en: `That sounded like Mandarin for "${card.word_yue}"! Try speaking it in Cantonese (${card.jyutping})!`,
            misheard_joke: null,
            mishear_cg_triggered: false,
            mishear_cg_card_id: null,
            mishear_cg_url: null,
            mishear_confidence: 0,
            mandarin_trap: true,
            needs_rescue: false,
            morph_state: 'wobbly',
            jev_classification: jev,
          };
        }

        const passProbFloor = jev.engine === 'whisper-conditional-ll' ? 0.45 : 0.70;
        const tier1Floor = jev.engine === 'whisper-conditional-ll' ? 0.60 : 0.80;
        if (!isSilent && jev.choice === 'correct' && Number(jev.correct_prob || 0) >= passProbFloor && !jev.threshold_met) {
          const passTier = Number(jev.correct_prob) >= tier1Floor ? 1 : 2;
          const rxPass = passTier === 1 ? rxT1 : rxT2;
          return {
            ...result,
            score: passTier === 1 ? Math.min(96, Math.round(78 + Number(jev.correct_prob) * 18)) : 74,
            tier: passTier,
            recognized_text: card.word_yue,
            recognized_jyutping: card.jyutping || result.recognized_jyutping,
            liu_state: passTier === 1 ? 'liu_success' : 'liu_unsure',
            liu_reply_yue: rxPass.liu_reply_yue || rxT1.liu_reply_yue || '讲得几地道喎！',
            liu_reply_en: rxPass.liu_reply_en || rxT1.liu_reply_en || 'Authentic Cantonese!',
            misheard_joke: null,
            mishear_cg_triggered: false,
            mishear_cg_card_id: null,
            mishear_cg_url: null,
            mishear_confidence: 0,
            needs_rescue: false,
            morph_state: passTier === 1 ? 'perfect' : 'wobbly',
            jev_classification: jev,
          };
        }

        if (!isSilent && jev.threshold_met && jev.assigned_card_id === card.card_id) {
          return {
            ...result,
            score: 26,
            tier: 3,
            liu_state: 'liu_panic',
            liu_reply_yue: rxT3.liu_reply_yue || result.liu_reply_yue,
            liu_reply_en: rxT3.liu_reply_en || result.liu_reply_en,
            misheard_joke: rxT3.misheard_joke || result.misheard_joke,
            mishear_cg_triggered: true,
            mishear_cg_card_id: card.card_id,
            mishear_cg_url: getMishearCgUrl(card.card_id),
            mishear_confidence: jev.top_mishear_prob ?? 0,
            needs_rescue: true,
            jev_classification: jev,
          };
        }

        return {
          ...result,
          mishear_cg_triggered: false,
          mishear_cg_card_id: null,
          mishear_cg_url: null,
          mishear_confidence: jev.top_mishear_prob ?? 0,
          jev_classification: jev,
        };
      }

      // Case 2: Text + Audio submission
      if (
        jev.engine === 'whisper-conditional-ll' &&
        (jev.choice === 'mandarin' || jev.is_mandarin) &&
        !result.mishear_cg_triggered
      ) {
        return {
          ...result,
          score: 42,
          tier: 3,
          liu_state: 'liu_unsure',
          liu_reply_yue: `听出你刚刚用的是普通话念「${card.word_yue}」哦！试着跟着小抄粤拼（${card.jyutping}）用广东话再念一次吧！`,
          liu_reply_en: `That sounded like Mandarin for "${card.word_yue}"! Try speaking it in Cantonese (${card.jyutping})!`,
          misheard_joke: null,
          mishear_cg_triggered: false,
          mishear_cg_card_id: null,
          mishear_cg_url: null,
          mishear_confidence: 0,
          mandarin_trap: true,
          needs_rescue: false,
          morph_state: 'wobbly',
          jev_classification: jev,
        };
      }

      if (Number(result.tier) !== 3) {
        return {
          ...result,
          jev_classification: jev,
        };
      }

      if (result.mishear_cg_triggered && result.mishear_cg_card_id === card.card_id) {
        return {
          ...result,
          jev_classification: jev,
        };
      }

      if (
        jev.engine === 'whisper-conditional-ll' &&
        jev.choice === 'correct' &&
        !jev.threshold_met &&
        Number(jev.correct_prob || 0) >= 0.50 &&
        Number(jev.target_avg_logprob ?? -20) >= -2.8
      ) {
        const passTier = Number(jev.correct_prob) >= 0.65 ? 1 : 2;
        const rxPass = passTier === 1 ? rxT1 : rxT2;
        return {
          ...result,
          score: passTier === 1 ? Math.min(95, Math.round(78 + Number(jev.correct_prob) * 18)) : 74,
          tier: passTier,
          recognized_text: card.word_yue,
          recognized_jyutping: card.jyutping || result.recognized_jyutping,
          liu_state: passTier === 1 ? 'liu_success' : 'liu_unsure',
          liu_reply_yue: rxPass.liu_reply_yue || rxT1.liu_reply_yue || '讲得几地道喎！',
          liu_reply_en: rxPass.liu_reply_en || rxT1.liu_reply_en || 'Authentic Cantonese!',
          misheard_joke: null,
          mishear_cg_triggered: false,
          mishear_cg_card_id: null,
          mishear_cg_url: null,
          mishear_confidence: 0,
          needs_rescue: false,
          morph_state: passTier === 1 ? 'perfect' : 'wobbly',
          jev_classification: jev,
        };
      }

      if (jev.threshold_met && jev.assigned_card_id === card.card_id) {
        return {
          ...result,
          liu_reply_yue: rxT3.liu_reply_yue || result.liu_reply_yue,
          liu_reply_en: rxT3.liu_reply_en || result.liu_reply_en,
          misheard_joke: rxT3.misheard_joke || result.misheard_joke,
          mishear_cg_triggered: true,
          mishear_cg_card_id: card.card_id,
          mishear_cg_url: getMishearCgUrl(card.card_id),
          mishear_confidence: jev.top_mishear_prob ?? 0,
          jev_classification: jev,
        };
      }

      return {
        ...result,
        mishear_cg_triggered: false,
        mishear_cg_card_id: null,
        mishear_cg_url: null,
        mishear_confidence: jev.top_mishear_prob ?? 0,
        jev_classification: jev,
      };
    };

    return attachCoach(resolveLocal());
  };

  if (audioBuffer && audioBuffer.length > 0 && hasLiveVoiceConfig) {
    const liveResult = await evaluateAudioWithLLM({
      card,
      chapter,
      round: resolvedRound,
      audioBuffer,
      mimeType,
      filename,
      isRescue,
      isRetention,
      objectId,
    });
    if (liveResult) {
      const enriched = await maybeEnrichWithJev(liveResult);
      return res.json(
        maybeLogResult(enriched, {
          spokenInput: typeof body.spoken_text === 'string' ? body.spoken_text.trim() : '',
          includeAudio: true,
        })
      );
    }
  }

  // 3rd priority: Spoken text evaluation (browser Web Speech API zh-HK or text input)
  const hasSpokenTextField = typeof body.spoken_text === 'string';
  const spokenText = hasSpokenTextField ? body.spoken_text.trim() : '';
  if (spokenText || (hasSpokenTextField && (!audioBuffer || audioBuffer.length === 0))) {
    const textResult = evaluateSpokenText(card, spokenText, {
      isRescue,
      isRetention,
      objectId,
      hiddenPrice,
      expectedGender: resolvedRound?.expected_gender || '',
    });
    const enriched = await maybeEnrichWithJev(textResult);
    return res.json(maybeLogResult(enriched, { spokenInput: spokenText, includeAudio: Boolean(audioBuffer) }));
  }

  // 4th priority: Clean offline demo fallback (never crashes with 500) + Per-Word Jev audio evaluation
  const demoResult = evaluateAudioOfflineDemo({
    card,
    audioBuffer,
    mimeType,
    durationMs: body.duration_ms,
    clientRms: body.avg_rms ?? body.client_rms,
    isRescue,
    isRetention,
    objectId,
  });
  const enrichedDemo = await maybeEnrichWithJev(demoResult, { isAudioOnly: true });

  return res.json(maybeLogResult(enrichedDemo, { includeAudio: true }));
});

/**
 * POST /api/game/classify-audio-jev
 * Direct Qwen-Audio-3.1-Jev-Tiny per-word independent audio classifier endpoint for Chapter 2 / Chapter 3.
 * Strict BUG-61 rule: evaluates ONLY target_card_id's independent group (size n), and triggers
 * mishear ONLY when top_mishear_prob > 0.7 / n (zero cross-word sharing, zero fallback forcing).
 */
router.post('/classify-audio-jev', maybeMultipart, async (req, res) => {
  const audioFile = req.file;
  const audioBuffer = audioFile?.buffer || null;
  if (!audioBuffer || audioBuffer.length === 0) {
    return res.status(400).json({ ok: false, error: 'MISSING_AUDIO_FILE' });
  }
  const b = req.body || {};
  const chapterId = String(b.chapter_id || '');
  const targetCardId = String(b.target_card_id || '');
  const targetWord = String(b.target_word || '');
  const useLlmPrecision = parseBool(b.use_llm_precision);
  const jev = await classifyAudioWithJev({
    audioBuffer,
    mimeType: audioFile?.mimetype || 'audio/webm',
    chapterId,
    targetCardId,
    targetWord,
  });
  const cardObj = targetCardId ? getCard(targetCardId) : null;
  const llmCoach = useLlmPrecision
    ? await evaluateWithDeepSeekCoach({
        audioBuffer,
        mimeType: audioFile?.mimetype || 'audio/webm',
        targetCardId,
        targetWord: targetWord || cardObj?.word_yue || '',
        jyutping: cardObj?.jyutping || '',
        localAcoustic: jev,
      })
    : null;

  if (!jev) {
    return res.json({
      ok: true,
      engine: 'jev_unavailable',
      target_card_id: targetCardId,
      n: 0,
      threshold: 0,
      threshold_met: false,
      assigned_card_id: '',
      fallback_assigned: false,
      cg_url: null,
      llm_coach: llmCoach,
    });
  }
  const assignedId = jev.threshold_met && jev.assigned_card_id ? jev.assigned_card_id : '';
  return res.json({
    ...jev,
    assigned_card_id: assignedId,
    cg_url: assignedId ? getMishearCgUrl(assignedId) : null,
    llm_coach: llmCoach,
  });
});

router.get('/jev-health', async (_req, res) => {
  const status = await checkJevHealth();
  return res.json(status);
});

/**
 * POST /api/game/log-mishear
 * Records client-evaluated playtest mishears (e.g. Chapter 2 market & Chapter 3 herbal local misses)
 * into server/mishear_logs/ so untriggered real-life mishear scenes are persisted for review.
 */
router.post('/log-mishear', (req, res) => {
  const b = req.body || {};
  const spoken = String(b.spoken_input || b.recognized_text || '').trim();
  if (!spoken) {
    return res.status(400).json({ ok: false, error: 'EMPTY_SPOKEN_TEXT' });
  }
  const saved = recordPlaytestMishear({
    player_id: req.playerId,
    source: b.source || 'client_playtest',
    chapter_id: b.chapter_id || '',
    round_id: b.round_id || '',
    target_card_id: b.target_card_id || '',
    target_word: b.target_word || '',
    spoken_input: spoken,
    recognized_text: String(b.recognized_text || spoken),
    recognized_jyutping: String(b.recognized_jyutping || ''),
    tier: b.tier ?? 3,
    score: b.score ?? null,
    cg_triggered: Boolean(b.cg_triggered),
    cg_card_id: String(b.cg_card_id || ''),
    misheard_joke: String(b.misheard_joke || ''),
    mode: String(b.mode || 'client_local'),
  });
  return res.json({ ok: true, log_dir: MISHEAR_LOG_DIR, record: saved });
});

/**
 * GET /api/game/mishear-logs
 * Inspect recorded playtest mishears (supports ?only_untriggered=true&limit=50).
 */
router.get('/mishear-logs', (req, res) => {
  const onlyUntriggered = parseBool(req.query?.only_untriggered);
  const limit = Number(req.query?.limit || 50);
  return res.json({
    ok: true,
    log_dir: MISHEAR_LOG_DIR,
    only_untriggered: onlyUntriggered,
    entries: readRecentMishearLogs({ onlyUntriggered, limit }),
  });
});

export default router;
