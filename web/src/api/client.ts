import { ChaptersPayload, HotEventResult, LangCode, LlmCoachFeedback, VoiceEvalResult, ZhihuHintResult } from '../types';
import {
  staticEvaluateVoice,
  staticFetchChapters,
  staticFetchHotEvent,
  staticFetchZhihuHint,
  staticJevModelStatus,
} from './staticTrialEngine';

export const IS_STATIC_TRIAL =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_STATIC_TRIAL === '1';

export async function fetchChapters(playerId: string): Promise<ChaptersPayload> {
  if (IS_STATIC_TRIAL) return staticFetchChapters();
  const res = await fetch('/api/game/chapters', {
    cache: 'no-store',
    headers: { 'X-Player-Id': playerId },
  });
  if (!res.ok) throw new Error(`Failed to fetch chapters: ${res.status}`);
  return res.json();
}

export async function evaluateVoice(params: {
  playerId: string;
  chapterId: string;
  roundId: string;
  targetCardId: string;
  objectId?: string;
  isRetention?: boolean;
  mockTier?: 1 | 2 | 3;
  spokenText?: string;
  audioBlob?: Blob;
  avgRms?: number;
  useLlmPrecision?: boolean;
}): Promise<VoiceEvalResult> {
  const {
    playerId,
    chapterId,
    roundId,
    targetCardId,
    objectId,
    isRetention,
    mockTier,
    spokenText,
    audioBlob,
    avgRms,
    useLlmPrecision,
  } = params;

  if (IS_STATIC_TRIAL) {
    return staticEvaluateVoice({
      playerId,
      chapterId,
      roundId,
      targetCardId,
      objectId,
      isRetention,
      mockTier,
      spokenText,
      audioBlob,
      avgRms,
    });
  }

  if (audioBlob) {
    const form = new FormData();
    form.append('chapter_id', chapterId);
    form.append('round_id', roundId);
    form.append('target_card_id', targetCardId);
    if (objectId) form.append('object_id', objectId);
    if (isRetention) form.append('is_retention', 'true');
    if (useLlmPrecision) form.append('use_llm_precision', 'true');
    if (spokenText) form.append('spoken_text', spokenText);
    if (typeof avgRms === 'number') form.append('avg_rms', String(avgRms));
    const fileName = audioBlob.type.includes('wav')
      ? 'utterance.wav'
      : audioBlob.type.includes('mp4') || audioBlob.type.includes('m4a')
        ? 'utterance.m4a'
        : 'utterance.webm';
    form.append('audio_file', audioBlob, fileName);

    const res = await fetch('/api/game/evaluate-voice', {
      method: 'POST',
      headers: { 'X-Player-Id': playerId },
      body: form,
    });
    if (!res.ok) throw new Error(`Voice eval failed: ${res.status}`);
    return res.json();
  }

  const res = await fetch('/api/game/evaluate-voice', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Player-Id': playerId,
    },
    body: JSON.stringify({
      chapter_id: chapterId,
      round_id: roundId,
      target_card_id: targetCardId,
      object_id: objectId,
      is_retention: isRetention,
      mock_tier: mockTier,
      spoken_text: spokenText,
      avg_rms: avgRms,
    }),
  });
  if (!res.ok) throw new Error(`Voice eval failed: ${res.status}`);
  return res.json();
}

export async function fetchZhihuHint(params: {
  playerId: string;
  chapterId: string;
  query: string;
  lang: LangCode;
}): Promise<ZhihuHintResult> {
  if (IS_STATIC_TRIAL) return staticFetchZhihuHint(params);
  const res = await fetch('/api/game/zhihu-hint', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Player-Id': params.playerId,
    },
    body: JSON.stringify({
      chapter_id: params.chapterId,
      symptom_or_query: params.query,
      lang: params.lang === 'en-US' ? 'en-US' : 'zh-CN',
    }),
  });
  if (!res.ok) throw new Error(`Hint failed: ${res.status}`);
  return res.json();
}

export async function fetchHotEvent(playerId: string, chapterId: string): Promise<HotEventResult> {
  if (IS_STATIC_TRIAL) return staticFetchHotEvent(chapterId);
  const res = await fetch(`/api/game/hot-event?chapter_id=${encodeURIComponent(chapterId)}`, {
    headers: { 'X-Player-Id': playerId },
  });
  if (!res.ok) throw new Error(`Hot event failed: ${res.status}`);
  return res.json();
}

export function logPlaytestMishear(params: {
  playerId: string;
  chapterId: string;
  roundId?: string;
  targetCardId?: string;
  targetWord?: string;
  spokenInput: string;
  recognizedText?: string;
  tier?: number;
  cgTriggered: boolean;
  cgCardId?: string;
  misheardJoke?: string;
  source?: string;
}): void {
  if (IS_STATIC_TRIAL) return;
  const spoken = params.spokenInput.trim();
  if (!spoken) return;
  fetch('/api/game/log-mishear', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Player-Id': params.playerId,
    },
    body: JSON.stringify({
      chapter_id: params.chapterId,
      round_id: params.roundId || '',
      target_card_id: params.targetCardId || '',
      target_word: params.targetWord || '',
      spoken_input: spoken,
      recognized_text: params.recognizedText || spoken,
      tier: params.tier ?? 3,
      cg_triggered: params.cgTriggered,
      cg_card_id: params.cgCardId || '',
      misheard_joke: params.misheardJoke || '',
      source: params.source || 'client_playtest',
    }),
  }).catch(() => {
    // Non-blocking telemetry
  });
}

export interface JevAudioClassifyResult {
  ok: boolean;
  engine: string;
  target_card_id?: string;
  n?: number;
  threshold?: number;
  choice?: string;
  is_mandarin?: boolean;
  is_english?: boolean;
  target_avg_logprob?: number;
  target_zh_logprob?: number;
  dtw_yue_minus_zh?: number;
  correct_prob?: number;
  other_prob?: number;
  assigned_card_id?: string;
  top_mishear_variant?: string;
  top_mishear_prob?: number;
  mishear_total_prob?: number;
  threshold_met?: boolean;
  fallback_assigned?: boolean;
  cg_url?: string | null;
  qwen_eval?: LlmCoachFeedback | null;
  llm_coach?: LlmCoachFeedback | null;
}

export async function classifyAudioWithJev(params: {
  playerId: string;
  audioBlob: Blob;
  chapterId: string;
  targetCardId?: string;
  targetWord?: string;
  spokenText?: string;
  useLlmPrecision?: boolean;
}): Promise<JevAudioClassifyResult | null> {
  if (IS_STATIC_TRIAL) return null;
  try {
    const form = new FormData();
    form.append('chapter_id', params.chapterId);
    if (params.targetCardId) form.append('target_card_id', params.targetCardId);
    if (params.targetWord) form.append('target_word', params.targetWord);
    if (params.spokenText) form.append('spoken_text', params.spokenText);
    if (params.useLlmPrecision) form.append('use_llm_precision', 'true');
    const fileName = params.audioBlob.type.includes('wav')
      ? 'mishear.wav'
      : params.audioBlob.type.includes('mp4') || params.audioBlob.type.includes('m4a')
        ? 'mishear.m4a'
        : 'mishear.webm';
    form.append('audio_file', params.audioBlob, fileName);

    const res = await fetch('/api/game/classify-audio-jev', {
      method: 'POST',
      headers: { 'X-Player-Id': params.playerId },
      body: form,
    });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

export interface JevModelStatusPayload {
  ok: boolean;
  ready: boolean;
  state: 'idle' | 'downloading' | 'loading' | 'ready' | 'cancelled' | 'error';
  files_ready: boolean;
  engine_loaded: boolean;
  external_service_online?: boolean;
  repo: string;
  mirror_url: string;
  active_endpoint: string;
  model_dir: string;
  current_file: string;
  completed_files: number;
  total_files: number;
  downloaded_bytes: number;
  total_bytes: number;
  downloaded_mb: number;
  total_mb: number;
  percent: number;
  speed_bps: number;
  speed_mbps: number;
  avg_speed_bps?: number;
  avg_speed_mbps?: number;
  eta_seconds: number | null;
  error: string | null;
  auto_download_enabled?: boolean;
}

export async function fetchJevModelStatus(playerId: string): Promise<JevModelStatusPayload> {
  if (IS_STATIC_TRIAL) return staticJevModelStatus();
  const res = await fetch('/api/game/jev-model/status', {
    cache: 'no-store',
    headers: { 'X-Player-Id': playerId },
  });
  if (!res.ok) throw new Error(`Failed to fetch Jev model status: ${res.status}`);
  return res.json();
}

export async function startJevModelDownload(
  playerId: string,
  endpoint?: string
): Promise<JevModelStatusPayload> {
  if (IS_STATIC_TRIAL) return staticJevModelStatus();
  const res = await fetch('/api/game/jev-model/download', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Player-Id': playerId,
    },
    body: JSON.stringify(endpoint ? { endpoint } : {}),
  });
  if (!res.ok) throw new Error(`Failed to start Jev model download: ${res.status}`);
  return res.json();
}

export async function cancelJevModelDownload(playerId: string): Promise<JevModelStatusPayload> {
  if (IS_STATIC_TRIAL) return staticJevModelStatus();
  const res = await fetch('/api/game/jev-model/cancel', {
    method: 'POST',
    headers: { 'X-Player-Id': playerId },
  });
  if (!res.ok) throw new Error(`Failed to cancel Jev model download: ${res.status}`);
  return res.json();
}
