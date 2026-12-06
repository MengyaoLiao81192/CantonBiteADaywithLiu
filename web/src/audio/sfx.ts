// Centralized Web Audio API retro 8-bit SFX + STRICT single-channel monophonic voice player.
// Guarantees:
// 1. NEVER plays two voice tracks simultaneously (single active HTMLAudioElement + generation token).
// 2. NEVER repeats the same line twice due to React StrictMode / effect re-runs (600ms same-URL dedup guard).
// 3. NEVER switches a character's timbre (zero browser speechSynthesis fallback, zero legacy Sinji fallback;
//    all voices play strictly from the unified generated per-character voicebank).

import { bgm8bit } from './bgm8bit';

let audioCtx: AudioContext | null = null;
let currentVoiceAudio: HTMLAudioElement | null = null;
let voicePlayGen = 0;
let lastStartedCleanUrl = '';
let lastStartedAt = 0;
let activeVoiceLang: 'zh-CN' | 'en-US' | 'bilingual' = 'zh-CN';
let micOpenMuteLock = false;

/**
 * Strict microphone capture isolation:
 * While the player's mic is open, forcibly stop and block ALL BGM, NPC voices,
 * standard pronunciation demos, Web Speech TTS, and game SFX so zero speaker audio leaks into ASR.
 */
export function setMicAudioMute(muted: boolean): void {
  micOpenMuteLock = muted;
  bgm8bit.setMicMuted(muted);
  if (muted) {
    stopAllVoiceAudio();
    if (audioCtx && audioCtx.state === 'running') {
      audioCtx.suspend().catch(() => {});
    }
    // Pause any other <audio> or <video> elements on the page (e.g. KTV / Gallery preview)
    if (typeof document !== 'undefined') {
      document.querySelectorAll('audio, video').forEach((el) => {
        try {
          const media = el as HTMLMediaElement;
          if (!media.paused) {
            media.pause();
          }
        } catch {
          // ignore
        }
      });
    }
  } else if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
}

export function isMicAudioMuted(): boolean {
  return micOpenMuteLock;
}

export function setActiveVoiceLang(lang: 'zh-CN' | 'en-US' | 'bilingual'): void {
  activeVoiceLang = lang;
}

const CONFUSED_VOICE_NPCS = new Set([
  'npc_mama',
  'npc_grandpa_herb',
  'npc_uncle_bing',
  'npc_auntie_fang',
  'npc_bro_ming',
  'npc_auntie_dou',
  'npc_uncle_hai',
  'npc_sz_student',
  'npc_granny_xia',
  'npc_hk_office',
  'npc_macao_jia',
  'npc_cousin_hao',
]);

/**
 * Returns the character-specific Cantonese confused fallback voice ("嗯？靓仔，你啱啱讲咩呀？我冇听明白。")
 * played whenever player speech does not trigger any specific story, keyword, or calibrated mishear scene.
 */
export function getNpcConfusedAudioUrl(npcId?: string | null): string {
  const id = npcId && CONFUSED_VOICE_NPCS.has(npcId) ? npcId : 'npc_mama';
  return `/game-assets/audio/voicebank/${id}/confused_${id}.mp3`;
}

function localizeVoiceUrl(cleanUrl: string): string {
  // Both Liu Kanshan (sfx_liu_*) and Player (sfx_player_*) now use universal expressive vocal interjections
  // across all UI languages (zh-CN / bilingual / en-US), while Guangdong NPCs always speak authentic Cantonese.
  return cleanUrl;
}

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) audioCtx = new Ctor();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'square',
  volume = 0.15,
  delay = 0
) {
  const ctx = getCtx();
  if (!ctx || volume <= 0) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(Math.max(0.001, volume * 0.28), now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration);
}

export function playSfx(
  kind:
    | 'click'
    | 'perfect'
    | 'unsure'
    | 'panic'
    | 'knock'
    | 'achievement'
    | 'mic_start'
    | 'cash'
    | 'volume_preview',
  volume = 0.7
) {
  if (volume <= 0 || micOpenMuteLock) return;
  switch (kind) {
    case 'click':
      playTone(620, 0.05, 'square', volume);
      break;
    case 'volume_preview':
      playTone(587.33, 0.07, 'triangle', volume, 0);
      playTone(880, 0.11, 'triangle', volume, 0.06);
      break;
    case 'mic_start':
      playTone(520, 0.06, 'triangle', volume);
      playTone(760, 0.08, 'triangle', volume, 0.05);
      break;
    case 'knock':
      playTone(180, 0.05, 'triangle', volume * 1.4);
      break;
    case 'cash':
      playTone(1046, 0.08, 'square', volume);
      playTone(1568, 0.18, 'square', volume, 0.07);
      break;
    case 'perfect':
      playTone(523.25, 0.09, 'square', volume, 0);
      playTone(659.25, 0.09, 'square', volume, 0.08);
      playTone(783.99, 0.18, 'square', volume, 0.16);
      break;
    case 'unsure':
      playTone(392, 0.1, 'triangle', volume, 0);
      playTone(349, 0.16, 'triangle', volume, 0.1);
      break;
    case 'panic':
      playTone(220, 0.1, 'sawtooth', volume, 0);
      playTone(170, 0.12, 'sawtooth', volume, 0.1);
      playTone(130, 0.22, 'sawtooth', volume, 0.22);
      break;
    case 'achievement':
      playTone(587.33, 0.08, 'square', volume, 0);
      playTone(880, 0.08, 'square', volume, 0.08);
      playTone(1174.66, 0.22, 'square', volume, 0.16);
      break;
  }
}

// Auto-synced static redirect map from legacy paths to our unified generated per-character voicebank.
// Pure synchronous lookup (zero async fetch race!) so even cached API payloads always play the new voicebank.
const LEGACY_TO_VOICEBANK: Record<string, string> = {
  "/game-assets/audio/npc/intro_mama_0.m4a": "/game-assets/audio/voicebank/npc_mama/intro_mama_0.mp3",
  "/game-assets/audio/npc/quote_npc_mama.m4a": "/game-assets/audio/voicebank/npc_mama/quote_npc_mama.mp3",
  "/game-assets/audio/npc/quote_npc_grandpa_herb.m4a": "/game-assets/audio/voicebank/npc_grandpa_herb/quote_npc_grandpa_herb.mp3",
  "/game-assets/audio/npc/quote_npc_sz_student.m4a": "/game-assets/audio/voicebank/npc_sz_student/quote_npc_sz_student.mp3",
  "/game-assets/audio/npc/quote_npc_uncle_bing.m4a": "/game-assets/audio/voicebank/npc_uncle_bing/quote_npc_uncle_bing.mp3",
  "/game-assets/audio/npc/quote_npc_auntie_fang.m4a": "/game-assets/audio/voicebank/npc_auntie_fang/quote_npc_auntie_fang.mp3",
  "/game-assets/audio/npc/quote_npc_bro_ming.m4a": "/game-assets/audio/voicebank/npc_bro_ming/quote_npc_bro_ming.mp3",
  "/game-assets/audio/npc/story_ch1_0.m4a": "/game-assets/audio/voicebank/npc_mama/story_ch1_0.mp3",
  "/game-assets/audio/npc/req_R1_01.m4a": "/game-assets/audio/voicebank/npc_uncle_bing/req_R1_01.mp3",
  "/game-assets/audio/npc/req_R1_02.m4a": "/game-assets/audio/voicebank/npc_uncle_bing/req_R1_02.mp3",
  "/game-assets/audio/npc/req_R1_03.m4a": "/game-assets/audio/voicebank/npc_uncle_bing/req_R1_03.mp3",
  "/game-assets/audio/npc/story_ch2_0.m4a": "/game-assets/audio/voicebank/npc_mama/story_ch2_0.mp3",
  "/game-assets/audio/npc/mama_demo_0.m4a": "/game-assets/audio/voicebank/npc_mama/mama_demo_0.mp3",
  "/game-assets/audio/npc/mama_demo_1.m4a": "/game-assets/audio/voicebank/npc_mama/mama_demo_1.mp3",
  "/game-assets/audio/npc/req_R2_01.m4a": "/game-assets/audio/voicebank/npc_bro_ming/req_R2_01.mp3",
  "/game-assets/audio/npc/req_R2_02.m4a": "/game-assets/audio/voicebank/npc_auntie_fang/req_R2_02.mp3",
  "/game-assets/audio/npc/req_R2_03.m4a": "/game-assets/audio/voicebank/npc_auntie_fang/req_R2_03.mp3",
  "/game-assets/audio/npc/mom_comfort_market.m4a": "/game-assets/audio/voicebank/npc_mama/mom_comfort_market.mp3",
  "/game-assets/audio/npc/mom_peek_scold.m4a": "/game-assets/audio/voicebank/npc_mama/mom_peek_scold.mp3",
  "/game-assets/audio/npc/story_ch3_0.m4a": "/game-assets/audio/voicebank/npc_grandpa_herb/story_ch3_0.mp3",
  "/game-assets/audio/npc/story_ch3_1.m4a": "/game-assets/audio/voicebank/npc_sz_student/story_ch3_1.mp3",
  "/game-assets/audio/npc/req_R3_01.m4a": "/game-assets/audio/voicebank/npc_grandpa_herb/req_R3_01.mp3",
  "/game-assets/audio/npc/req_R3_02.m4a": "/game-assets/audio/voicebank/npc_sz_student/req_R3_02.mp3",
  "/game-assets/audio/npc/req_R3_03.m4a": "/game-assets/audio/voicebank/npc_grandpa_herb/req_R3_03.mp3",
  "/game-assets/audio/npc/ch3_pulse_1.m4a": "/game-assets/audio/voicebank/npc_grandpa_herb/ch3_pulse_1.mp3",
  "/game-assets/audio/npc/ch3_symp_1.m4a": "/game-assets/audio/voicebank/npc_sz_student/ch3_symp_1.mp3",
  "/game-assets/audio/npc/ch3_pulse_2.m4a": "/game-assets/audio/voicebank/npc_grandpa_herb/ch3_pulse_2.mp3",
  "/game-assets/audio/npc/ch3_symp_2.m4a": "/game-assets/audio/voicebank/npc_bro_ming/ch3_symp_2.mp3",
  "/game-assets/audio/npc/ch3_pulse_3.m4a": "/game-assets/audio/voicebank/npc_grandpa_herb/ch3_pulse_3.mp3",
  "/game-assets/audio/npc/ch3_symp_3.m4a": "/game-assets/audio/voicebank/npc_auntie_fang/ch3_symp_3.mp3",
  "/game-assets/audio/npc/filler_elder.m4a": "/game-assets/audio/voicebank/npc_grandpa_herb/filler_elder.mp3",
  "/game-assets/audio/npc/filler_normal.m4a": "/game-assets/audio/voicebank/npc_auntie_fang/filler_normal.mp3",
  "/game-assets/audio/npc/urge_half.m4a": "/game-assets/audio/voicebank/npc_auntie_fang/urge_half.mp3",
  "/game-assets/audio/npc/walk_away.m4a": "/game-assets/audio/voicebank/npc_bro_ming/walk_away.mp3",
  "/game-assets/audio/npc/stay_back.m4a": "/game-assets/audio/voicebank/npc_auntie_fang/stay_back.mp3",
  "/game-assets/audio/cards/C1_01.m4a": "/game-assets/audio/voicebank/npc_mama/card_C1_01.mp3",
  "/game-assets/audio/cards/C1_02.m4a": "/game-assets/audio/voicebank/npc_mama/card_C1_02.mp3",
  "/game-assets/audio/cards/C1_03.m4a": "/game-assets/audio/voicebank/npc_mama/card_C1_03.mp3",
  "/game-assets/audio/cards/C1_04.m4a": "/game-assets/audio/voicebank/npc_uncle_bing/card_C1_04.mp3",
  "/game-assets/audio/cards/C1_05.m4a": "/game-assets/audio/voicebank/npc_mama/card_C1_05.mp3",
  "/game-assets/audio/cards/C2_01.m4a": "/game-assets/audio/voicebank/npc_auntie_fang/card_C2_01.mp3",
  "/game-assets/audio/cards/C2_02.m4a": "/game-assets/audio/voicebank/npc_auntie_fang/card_C2_02.mp3",
  "/game-assets/audio/cards/C2_03.m4a": "/game-assets/audio/voicebank/npc_mama/card_C2_03.mp3",
  "/game-assets/audio/cards/C2_04.m4a": "/game-assets/audio/voicebank/npc_bro_ming/card_C2_04.mp3",
  "/game-assets/audio/cards/C2_05.m4a": "/game-assets/audio/voicebank/npc_auntie_fang/card_C2_05.mp3",
  "/game-assets/audio/cards/C3_01.m4a": "/game-assets/audio/voicebank/npc_grandpa_herb/card_C3_01.mp3",
  "/game-assets/audio/cards/C3_02.m4a": "/game-assets/audio/voicebank/npc_grandpa_herb/card_C3_02.mp3",
  "/game-assets/audio/cards/C3_03.m4a": "/game-assets/audio/voicebank/npc_sz_student/card_C3_03.mp3",
  "/game-assets/audio/cards/C3_04.m4a": "/game-assets/audio/voicebank/npc_grandpa_herb/card_C3_04.mp3",
  "/game-assets/audio/cards/C3_05.m4a": "/game-assets/audio/voicebank/npc_grandpa_herb/card_C3_05.mp3",
  "/game-assets/audio/cards/card_C1_06.m4a": "/game-assets/audio/voicebank/npc_mama/card_C1_06.mp3",
  "/game-assets/audio/cards/card_C1_07.m4a": "/game-assets/audio/voicebank/npc_mama/card_C1_07.mp3",
  "/game-assets/audio/cards/card_C1_08.m4a": "/game-assets/audio/voicebank/npc_mama/card_C1_08.mp3",
  "/game-assets/audio/cards/card_C2_06.m4a": "/game-assets/audio/voicebank/npc_bro_ming/card_C2_06.mp3",
  "/game-assets/audio/cards/card_C2_07.m4a": "/game-assets/audio/voicebank/npc_bro_ming/card_C2_07.mp3",
  "/game-assets/audio/cards/card_C2_08.m4a": "/game-assets/audio/voicebank/npc_bro_ming/card_C2_08.mp3",
  "/game-assets/audio/cards/card_C2_09.m4a": "/game-assets/audio/voicebank/npc_uncle_hai/card_C2_09.mp3",
  "/game-assets/audio/cards/card_C2_10.m4a": "/game-assets/audio/voicebank/npc_uncle_hai/card_C2_10.mp3",
  "/game-assets/audio/cards/card_C2_11.m4a": "/game-assets/audio/voicebank/npc_uncle_hai/card_C2_11.mp3",
  "/game-assets/audio/cards/card_C2_12.m4a": "/game-assets/audio/voicebank/npc_auntie_dou/card_C2_12.mp3",
  "/game-assets/audio/cards/card_C2_13.m4a": "/game-assets/audio/voicebank/npc_auntie_dou/card_C2_13.mp3",
  "/game-assets/audio/cards/card_C2_14.m4a": "/game-assets/audio/voicebank/npc_auntie_dou/card_C2_14.mp3",
  "/game-assets/audio/cards/card_C2_15.m4a": "/game-assets/audio/voicebank/npc_auntie_fang/card_C2_15.mp3",
  "/game-assets/audio/cards/card_C2_16.m4a": "/game-assets/audio/voicebank/npc_auntie_fang/card_C2_16.mp3",
  "/game-assets/audio/cards/card_C2_17.m4a": "/game-assets/audio/voicebank/npc_auntie_fang/card_C2_17.mp3",
  "/game-assets/audio/cards/card_C3_06.m4a": "/game-assets/audio/voicebank/npc_grandpa_herb/card_C3_06.mp3",
  "/game-assets/audio/cards/card_C3_07.m4a": "/game-assets/audio/voicebank/npc_grandpa_herb/card_C3_07.mp3",
  "/game-assets/audio/cards/card_C3_08.m4a": "/game-assets/audio/voicebank/npc_grandpa_herb/card_C3_08.mp3",
  "/game-assets/audio/cards/card_C3_09.m4a": "/game-assets/audio/voicebank/npc_grandpa_herb/card_C3_09.mp3",
  "/game-assets/audio/cards/card_C3_10.m4a": "/game-assets/audio/voicebank/npc_grandpa_herb/card_C3_10.mp3",
  "/game-assets/audio/clips/clip_C1_01.m4a": "/game-assets/audio/voicebank/npc_uncle_bing/clip_C1_01.mp3",
  "/game-assets/audio/clips/clip_C1_02.m4a": "/game-assets/audio/voicebank/npc_sz_student/clip_C1_02.mp3",
  "/game-assets/audio/clips/clip_C1_03.m4a": "/game-assets/audio/voicebank/npc_mama/clip_C1_03.mp3",
  "/game-assets/audio/clips/clip_C1_04.m4a": "/game-assets/audio/voicebank/npc_uncle_bing/clip_C1_04.mp3",
  "/game-assets/audio/clips/clip_C1_05.m4a": "/game-assets/audio/voicebank/npc_sz_student/clip_C1_05.mp3",
  "/game-assets/audio/voicebank/npc_player/clip_C1_05.mp3": "/game-assets/audio/voicebank/npc_sz_student/clip_C1_05.mp3",
  "/game-assets/audio/voicebank/npc_liu/intro_liu_1.mp3": "/game-assets/audio/voicebank/npc_liu/sfx_liu_unsure.mp3",
  "/game-assets/audio/voicebank/npc_liu/intro_liu_3.mp3": "/game-assets/audio/voicebank/npc_liu/sfx_liu_happy.mp3",
  "/game-assets/audio/voicebank/npc_liu/story_ch1_1.mp3": "/game-assets/audio/voicebank/npc_liu/sfx_liu_unsure.mp3",
  "/game-assets/audio/voicebank/npc_liu/story_ch2_1.mp3": "/game-assets/audio/voicebank/npc_liu/sfx_liu_unsure.mp3",
  "/game-assets/audio/voicebank/npc_liu/quote_npc_liu.mp3": "/game-assets/audio/voicebank/npc_liu/sfx_liu_happy.mp3",
  "/game-assets/audio/voicebank/npc_player/intro_player_2.mp3": "/game-assets/audio/voicebank/npc_player/sfx_player_reassure.mp3",
  "/game-assets/audio/voicebank/npc_player/story_ch1_2.mp3": "/game-assets/audio/voicebank/npc_player/sfx_player_guide.mp3",
  "/game-assets/audio/voicebank/npc_player/story_ch2_2.mp3": "/game-assets/audio/voicebank/npc_player/sfx_player_guide.mp3",
  "/game-assets/audio/voicebank/npc_player/story_ch3_2.mp3": "/game-assets/audio/voicebank/npc_player/sfx_player_guide.mp3",
  "/game-assets/audio/voicebank/npc_player/mama_demo_2.mp3": "/game-assets/audio/voicebank/npc_player/sfx_player_tip.mp3",
  "/game-assets/audio/voicebank/npc_player/market_demo_2.mp3": "/game-assets/audio/voicebank/npc_player/sfx_player_tip.mp3",
  "/game-assets/audio/voicebank/npc_player/quote_npc_player.mp3": "/game-assets/audio/voicebank/npc_player/sfx_player_reassure.mp3",
  "/game-assets/audio/voicebank/npc_cousin_hao/ktv_philosophy_zh.mp3": "/game-assets/audio/voicebank/npc_cousin_hao/ktv_philosophy_yue.mp3",
  "/game-assets/audio/clips/clip_C2_01.m4a": "/game-assets/audio/voicebank/npc_auntie_fang/clip_C2_01.mp3",
  "/game-assets/audio/clips/clip_C2_02.m4a": "/game-assets/audio/voicebank/npc_mama/clip_C2_02.mp3",
  "/game-assets/audio/clips/clip_C2_03.m4a": "/game-assets/audio/voicebank/npc_mama/clip_C2_03.mp3",
  "/game-assets/audio/clips/clip_C2_04.m4a": "/game-assets/audio/voicebank/npc_bro_ming/clip_C2_04.mp3",
  "/game-assets/audio/clips/clip_C2_05.m4a": "/game-assets/audio/voicebank/npc_mama/clip_C2_05.mp3",
  "/game-assets/audio/clips/clip_C3_01.m4a": "/game-assets/audio/voicebank/npc_grandpa_herb/clip_C3_01.mp3",
  "/game-assets/audio/clips/clip_C3_02.m4a": "/game-assets/audio/voicebank/npc_auntie_dou/clip_C3_02.mp3",
  "/game-assets/audio/clips/clip_C3_03.m4a": "/game-assets/audio/voicebank/npc_sz_student/clip_C3_03.mp3",
  "/game-assets/audio/clips/clip_C3_04.m4a": "/game-assets/audio/voicebank/npc_grandpa_herb/clip_C3_04.mp3",
  "/game-assets/audio/clips/clip_C3_05.m4a": "/game-assets/audio/voicebank/npc_grandpa_herb/clip_C3_05.mp3"
};

function stripQuery(url: string): string {
  const idx = url.indexOf('?');
  return idx >= 0 ? url.slice(0, idx) : url;
}

/**
 * Live-update volume of the currently playing voice track without restarting it.
 */
export function setActiveVoiceVolume(volume: number): void {
  if (volume <= 0) {
    stopAllVoiceAudio();
    return;
  }
  if (currentVoiceAudio) {
    currentVoiceAudio.volume = Math.min(1, Math.max(0, volume));
  }
}

/**
 * Immediately and cleanly stop the single active voice track.
 * Unbinds all event handlers BEFORE clearing src so stopping never triggers an error/replay callback.
 */
export function stopAllVoiceAudio(): void {
  voicePlayGen += 1;
  lastStartedCleanUrl = '';
  lastStartedAt = 0;

  if (currentVoiceAudio) {
    const prev = currentVoiceAudio;
    currentVoiceAudio = null;
    try {
      prev.onplay = null;
      prev.onended = null;
      prev.onerror = null;
      prev.onpause = null;
      prev.pause();
      prev.currentTime = 0;
      prev.removeAttribute('src');
      prev.load();
    } catch {
      // ignore
    }
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export interface PlayVoiceOptions {
  /** Force restart from beginning even if the exact same URL just started (use for explicit Replay clicks). */
  force?: boolean;
  onStart?: () => void;
  onEnd?: () => void;
}

/**
 * Play a single generated voicebank audio clip through the strict monophonic voice channel.
 * - Stops any prior voice track first so two voices NEVER overlap.
 * - Suppresses accidental duplicate triggers of the same URL within 600ms unless `force: true`.
 * - Uses ONLY the generated audio URL (no timbre-changing fallback TTS).
 */
export function playManagedVoiceAudio(
  audioUrl: string,
  volume = 0.8,
  optionsOrUnused?: string | PlayVoiceOptions
): HTMLAudioElement | null {
  if (volume <= 0 || !audioUrl || micOpenMuteLock) return null;

  const opts: PlayVoiceOptions =
    typeof optionsOrUnused === 'object' && optionsOrUnused !== null ? optionsOrUnused : {};
  const rawClean = stripQuery(audioUrl);
  const mappedUrl = LEGACY_TO_VOICEBANK[rawClean] || rawClean;
  const cleanUrl = localizeVoiceUrl(mappedUrl);
  const now = Date.now();

  // Dedup guard: prevent StrictMode double-effect or rapid re-renders from speaking the same line twice
  if (
    !opts.force &&
    cleanUrl === lastStartedCleanUrl &&
    now - lastStartedAt < 600 &&
    currentVoiceAudio &&
    !currentVoiceAudio.ended
  ) {
    currentVoiceAudio.volume = Math.min(1, Math.max(0, volume));
    return currentVoiceAudio;
  }

  stopAllVoiceAudio();

  const myGen = ++voicePlayGen;
  lastStartedCleanUrl = cleanUrl;
  lastStartedAt = now;

  try {
    const bustedUrl = `${cleanUrl}?v=breeze11_p12`;
    const audio = new Audio(bustedUrl);
    audio.loop = false;
    audio.volume = Math.min(1, Math.max(0, volume));
    currentVoiceAudio = audio;

    const finish = () => {
      if (voicePlayGen !== myGen) return;
      if (currentVoiceAudio === audio) {
        currentVoiceAudio = null;
      }
      opts.onEnd?.();
    };

    audio.onplay = () => {
      if (voicePlayGen !== myGen) return;
      opts.onStart?.();
    };
    audio.onended = finish;
    audio.onerror = finish;

    audio.play().catch(finish);
    return audio;
  } catch {
    opts.onEnd?.();
    return null;
  }
}

export function playCardAudio(
  audioUrl: string,
  _fallbackText?: string,
  volume = 0.8,
  force = true
) {
  playManagedVoiceAudio(audioUrl, volume, { force });
}
