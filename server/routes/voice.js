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
import { checkFineTunedJevHealth, evaluateWithFineTunedJev } from '../lib/jevFineTunedClient.js';
import {
  cancelJevModelDownload,
  getJevModelStatus,
  startJevModelDownload,
} from '../lib/jevModelManager.js';
import { warmupJevOnnxEngine } from '../lib/jevOnnxEngine.js';
import { evaluateWithQwen3Asr17b, isDashscopeApiConfigured } from '../lib/deepseekVoiceCoach.js';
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
    const g = result.jev_classification;
    const c = result.llm_coach;
    console.log(
      `[canton-bite-voice] card=${card.card_id}(${card.word_yue}) api=${useLlmPrecision} ` +
        `browser="${spokenInput}" heard="${result.recognized_text || ''}" ` +
        `gate=${g?.choice || 'none'}(dtwΔ=${g?.dtw_yue_minus_zh ?? 'n/a'},zh_lp=${g?.zh_target_lp ?? 'n/a'},en=${g?.en_global_prob ?? 'n/a'}) ` +
        `coach=${c?.verdict || 'none'}(${c?.score ?? '-'}) -> T${result.tier} ${result.score}pts`
    );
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
    if (isRescue) return result;

    const browserSpoken = typeof body.spoken_text === 'string' ? body.spoken_text.trim() : '';

    // #1 Final Authoritative Scoring Engine: Fine-Tuned Qwen-Audio-3.1-Jev-Tiny (port 3005)
    // Pure-binary Cantonese verification trained with Breeze-TTS-2 + Edge-TTS multi-speaker positives & hard negatives!
    const ftEval = await evaluateWithFineTunedJev({
      audioBuffer,
      targetCardId: card.card_id,
      targetWord: card.word_yue,
      jyutping: card.jyutping || '',
      browserSpokenText: browserSpoken,
    });

    // Failover only when local Fine-Tuned Jev (3005) is offline:
    const jev = ftEval
      ? null
      : await classifyAudioWithJev({
          audioBuffer,
          mimeType,
          chapterId: chapter?.chapter_id || chapterId,
          targetCardId: card.card_id,
          targetWord: card.word_yue,
        });

    const qwenEval = ftEval
      ? ftEval
      : await evaluateWithQwen3Asr17b({
          audioBuffer,
          mimeType,
          targetCardId: card.card_id,
          targetWord: card.word_yue,
          jyutping: card.jyutping || '',
          localAcoustic: jev,
          browserSpokenText: browserSpoken,
        });

    if (!jev && !qwenEval) return result;

    const attachCoach = (payload) => {
      if (!qwenEval || !qwenEval.ok) return payload;
      // Authoritative Qwen3-ASR-1.7B API scoring (passing threshold = 60 points):
      const llmScore = Math.max(0, Math.min(100, Math.round(Number(qwenEval.score) || 0)));
      const llmIsMandarin = Boolean(qwenEval.is_mandarin || qwenEval.verdict === 'mandarin_reject');
      const llmPassed = !llmIsMandarin && llmScore >= 60;
      // Only attach `llm_coach` popup payload when the Settings popup switch is ON;
      // always attach `qwen_eval` so gameplay scoring itself is powered by Qwen3-ASR-1.7B API!
      const coachForPopup = useLlmPrecision ? { ...qwenEval, passed: llmPassed } : null;

      if (llmPassed) {
        const passTier = llmScore >= 75 ? 1 : 2;
        const rxP = passTier === 1 ? (card.reactions?.tier1 || {}) : (card.reactions?.tier2 || {});
        return {
          ...payload,
          score: llmScore,
          tier: passTier,
          recognized_text: qwenEval.heard_text || card.word_yue,
          recognized_jyutping: card.jyutping || payload.recognized_jyutping,
          liu_state: llmScore >= 75 ? 'liu_success' : 'liu_unsure',
          liu_reply_yue: rxP.liu_reply_yue || '讲得几地道喎！',
          liu_reply_en: rxP.liu_reply_en || 'Authentic Cantonese!',
          misheard_joke: null,
          mishear_cg_triggered: false,
          mishear_cg_card_id: null,
          mishear_cg_url: null,
          mandarin_trap: false,
          accent_penalty: false,
          needs_rescue: false,
          morph_state: llmScore >= 75 ? 'perfect' : 'wobbly',
          qwen_eval: { ...qwenEval, passed: true },
          llm_coach: coachForPopup,
        };
      }

      // Failed (< 60 points or Mandarin/English): strictly Tier 3 (0 coins, must retry!)
      if (llmIsMandarin) {
        const isEn = qwenEval.detected_language === 'en';
        return {
          ...payload,
          score: Math.min(55, llmScore),
          tier: 3,
          recognized_text: qwenEval.heard_text || payload.recognized_text,
          liu_state: 'liu_unsure',
          liu_reply_yue: isEn
            ? `听出你刚刚讲紧英文哦！试着跟着小抄粤拼（${card.jyutping}）用广东话念「${card.word_yue}」吧！`
            : `听出你刚刚用的是普通话念「${card.word_yue}」哦！试着跟着小抄粤拼（${card.jyutping}）用广东话再念一次吧！`,
          liu_reply_en: isEn
            ? `That sounded like English! Try speaking "${card.word_yue}" in Cantonese (${card.jyutping})!`
            : `That sounded like Mandarin for "${card.word_yue}"! Try speaking it in Cantonese (${card.jyutping})!`,
          misheard_joke: null,
          mishear_cg_triggered: false,
          mishear_cg_card_id: null,
          mishear_cg_url: null,
          mandarin_trap: true,
          accent_penalty: false,
          needs_rescue: false,
          morph_state: 'wobbly',
          qwen_eval: { ...qwenEval, passed: false },
          llm_coach: coachForPopup,
        };
      }

      if (qwenEval.verdict === 'mishear' && qwenEval.matched_mishear) {
        const rx3 = card.reactions?.tier3 || {};
        return {
          ...payload,
          score: llmScore,
          tier: 3,
          recognized_text: qwenEval.heard_text || payload.recognized_text,
          liu_state: 'liu_panic',
          liu_reply_yue: rx3.liu_reply_yue || qwenEval.feedback_zh || payload.liu_reply_yue,
          liu_reply_en: rx3.liu_reply_en || qwenEval.feedback_en || payload.liu_reply_en,
          misheard_joke: rx3.misheard_joke || payload.misheard_joke,
          mishear_cg_triggered: true,
          mishear_cg_card_id: card.card_id,
          mishear_cg_url: getMishearCgUrl(card.card_id),
          mandarin_trap: false,
          accent_penalty: false,
          needs_rescue: true,
          morph_state: 'monster',
          qwen_eval: { ...qwenEval, passed: false },
          llm_coach: coachForPopup,
        };
      }

      return {
        ...payload,
        score: llmScore,
        tier: 3,
        recognized_text: qwenEval.heard_text || payload.recognized_text,
        liu_state: 'liu_unsure',
        liu_reply_yue: qwenEval.feedback_zh || `这次得分 ${llmScore} 分（需 ≥60 分合格），试着跟着粤拼（${card.jyutping}）再用粤语念一次「${card.word_yue}」！`,
        liu_reply_en: qwenEval.feedback_en || `Score ${llmScore}/100 (need 60+ to pass). Try "${card.word_yue}" (${card.jyutping}) in Cantonese again!`,
        misheard_joke: null,
        mishear_cg_triggered: false,
        mishear_cg_card_id: null,
        mishear_cg_url: null,
        mandarin_trap: false,
        accent_penalty: false,
        needs_rescue: false,
        morph_state: 'wobbly',
        qwen_eval: { ...qwenEval, passed: false },
        llm_coach: coachForPopup,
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

        if (!isSilent && (jev.choice === 'english' || jev.is_english)) {
          return {
            ...result,
            score: 36,
            tier: 3,
            liu_state: 'liu_unsure',
            liu_reply_yue: `听出你刚刚讲紧英文哦！试着跟着小抄粤拼（${card.jyutping}）用广东话念「${card.word_yue}」吧！`,
            liu_reply_en: `That sounded like English! Try speaking "${card.word_yue}" in Cantonese (${card.jyutping})!`,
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

        if (
          !isSilent &&
          jev.engine === 'whisper-lang-gate' &&
          jev.choice === 'cantonese_ok' &&
          (jev.is_standard_match || (Number(jev.dtw_yue || 0) >= 0.86 && Number(jev.dtw_yue_minus_zh || 0) >= 0.015))
        ) {
          const perfectScore = jev.is_standard_match
            ? 100
            : Math.min(98, Math.round(78 + Number(jev.dtw_yue || 0.86) * 20));
          return {
            ...result,
            score: perfectScore,
            tier: 1,
            recognized_text: card.word_yue,
            recognized_jyutping: card.jyutping || result.recognized_jyutping,
            liu_state: 'liu_success',
            liu_reply_yue: rxT1.liu_reply_yue || '讲得超地道喎！满分！',
            liu_reply_en: rxT1.liu_reply_en || 'Spot-on authentic Cantonese! Full marks!',
            misheard_joke: null,
            mishear_cg_triggered: false,
            mishear_cg_card_id: null,
            mishear_cg_url: null,
            mishear_confidence: 0,
            needs_rescue: false,
            morph_state: 'perfect',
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

      // Case 2: Text + Audio submission (Scheme 3: browser zh-HK text + Audio Mandarin/English Gate)
      if (jev.choice === 'english' || jev.is_english) {
        return {
          ...result,
          score: 36,
          tier: 3,
          liu_state: 'liu_unsure',
          liu_reply_yue: `听出你刚刚讲紧英文哦！试着跟着小抄粤拼（${card.jyutping}）用广东话念「${card.word_yue}」吧！`,
          liu_reply_en: `That sounded like English! Try speaking "${card.word_yue}" in Cantonese (${card.jyutping})!`,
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

      if (
        (jev.engine === 'whisper-lang-gate' || jev.engine === 'whisper-conditional-ll') &&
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

      if (jev.is_standard_match) {
        return {
          ...result,
          score: 100,
          tier: 1,
          recognized_text: card.word_yue,
          recognized_jyutping: card.jyutping || result.recognized_jyutping,
          liu_state: 'liu_success',
          liu_reply_yue: rxT1.liu_reply_yue || '讲得超地道喎！满分！',
          liu_reply_en: rxT1.liu_reply_en || 'Spot-on authentic Cantonese! Full marks!',
          misheard_joke: null,
          mishear_cg_triggered: false,
          mishear_cg_card_id: null,
          mishear_cg_url: null,
          mishear_confidence: 0,
          mandarin_trap: false,
          accent_penalty: false,
          needs_rescue: false,
          morph_state: 'perfect',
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
  const cardMatch = targetCardId ? getCard(targetCardId) : null;
  const cardObj = cardMatch?.card || null;
  const browserSpoken = String(b.spoken_text || '').trim();

  // #1 Final Authoritative Scoring Engine across Ch2 Market & Ch3 Herbal: Fine-Tuned Qwen-Audio-Jev (port 3005)
  const ftEval = await evaluateWithFineTunedJev({
    audioBuffer,
    targetCardId,
    targetWord: targetWord || cardObj?.word_yue || '',
    jyutping: cardObj?.jyutping || '',
    browserSpokenText: browserSpoken,
  });

  if (ftEval && ftEval.ok) {
    const llmCoach = useLlmPrecision ? ftEval : null;
    const isMishear = ftEval.verdict === 'mishear';
    return res.json({
      ok: true,
      engine: ftEval.provider,
      target_card_id: targetCardId,
      choice: ftEval.passed ? 'cantonese_ok' : isMishear ? 'mishear' : 'mandarin',
      is_mandarin: Boolean(ftEval.is_mandarin),
      prob_true: ftEval.prob_true,
      threshold: ftEval.threshold,
      threshold_met: isMishear,
      assigned_card_id: isMishear ? targetCardId : '',
      fallback_assigned: false,
      cg_url: isMishear ? getMishearCgUrl(targetCardId) : null,
      qwen_eval: ftEval,
      llm_coach: llmCoach,
    });
  }

  // Graceful failover if local Fine-Tuned Jev (3005) is offline:
  const jev = await classifyAudioWithJev({
    audioBuffer,
    mimeType: audioFile?.mimetype || 'audio/webm',
    chapterId,
    targetCardId,
    targetWord,
  });
  const qwenEval = await evaluateWithQwen3Asr17b({
    audioBuffer,
    mimeType: audioFile?.mimetype || 'audio/webm',
    targetCardId,
    targetWord: targetWord || cardObj?.word_yue || '',
    jyutping: cardObj?.jyutping || '',
    localAcoustic: jev,
    browserSpokenText: browserSpoken,
  });
  const llmCoach = useLlmPrecision ? qwenEval : null;

  if (!jev) {
    return res.json({
      ok: true,
      engine: qwenEval?.provider || (isDashscopeApiConfigured() ? 'qwen3-asr-1.7b' : 'jev_unavailable'),
      target_card_id: targetCardId,
      n: 0,
      threshold: 0,
      threshold_met: false,
      assigned_card_id: '',
      fallback_assigned: false,
      cg_url: null,
      qwen_eval: qwenEval,
      llm_coach: llmCoach,
    });
  }
  const assignedId = jev.threshold_met && jev.assigned_card_id ? jev.assigned_card_id : '';
  return res.json({
    ...jev,
    assigned_card_id: assignedId,
    cg_url: assignedId ? getMishearCgUrl(assignedId) : null,
    qwen_eval: qwenEval,
    llm_coach: llmCoach,
  });
});

router.get('/jev-health', async (_req, res) => {
  const modelStatus = getJevModelStatus();
  const ft = await checkFineTunedJevHealth();
  if (ft?.ok) {
    return res.json({ ...ft, model_status: modelStatus });
  }
  const status = await checkJevHealth();
  return res.json({ ...status, model_status: modelStatus });
});

/**
 * GET /api/game/jev-model/status
 * Inspect local ONNX model cache (relative exports/jev-finetuned-onnx or JEV_ONNX_DIR),
 * in-process Node ONNX engine, optional external 3005 sidecar, & hf-mirror.com download progress.
 */
router.get('/jev-model/status', async (_req, res) => {
  const status = getJevModelStatus();
  const isTest =
    process.env.NODE_ENV === 'test' ||
    Boolean(process.env.NODE_TEST_CONTEXT) ||
    process.execArgv.includes('--test') ||
    process.argv.some((a) => String(a).endsWith('.test.js'));

  let externalServiceOnline = false;
  if (!isTest) {
    if (status.files_ready && !status.engine_loaded && status.state !== 'loading') {
      warmupJevOnnxEngine().catch(() => {});
    }
    try {
      const sidecarUrl = (process.env.JEV_FT_URL || 'http://127.0.0.1:3005').replace(/\/$/, '');
      const resp = await fetch(`${sidecarUrl}/health`, { signal: AbortSignal.timeout(450) });
      if (resp.ok) {
        const j = await resp.json();
        externalServiceOnline = Boolean(j?.ok);
      }
    } catch {
      externalServiceOnline = false;
    }
  }

  const ready = Boolean(status.files_ready || status.engine_loaded || externalServiceOnline);
  return res.json({
    ok: true,
    ...status,
    ready,
    external_service_online: externalServiceOnline,
  });
});

/**
 * POST /api/game/jev-model/download
 * Trigger (or resume / switch mirror) downloading the fine-tuned Jev ONNX bundle.
 */
router.post('/jev-model/download', async (req, res) => {
  const preferredEndpoint =
    typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : '';
  const current = getJevModelStatus();
  if (current.files_ready) {
    if (!current.engine_loaded) {
      warmupJevOnnxEngine().catch(() => {});
    }
    return res.json({ ok: true, started: false, ready: true, ...getJevModelStatus() });
  }
  startJevModelDownload({ preferredEndpoint }).catch(() => {});
  await Promise.resolve();
  return res.json({ ok: true, started: true, ready: false, ...getJevModelStatus() });
});

/**
 * POST /api/game/jev-model/cancel
 * Abort an in-progress download cleanly (keeps .part files for future resume).
 */
router.post('/jev-model/cancel', async (_req, res) => {
  const status = await cancelJevModelDownload();
  return res.json({
    ok: true,
    ready: Boolean(status.files_ready || status.engine_loaded),
    ...status,
  });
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
