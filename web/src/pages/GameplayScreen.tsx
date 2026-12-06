import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CardItem,
  ChapterConfig,
  HotEventResult,
  LiuState,
  LlmCoachFeedback,
  MorphState,
  NpcProfile,
  PlayerProfile,
  VoiceEvalResult,
  ZhihuHintResult,
} from '../types';
import { evaluateVoice, fetchHotEvent, fetchZhihuHint } from '../api/client';
import { useMicRecorder } from '../audio/mic';
import { getNpcConfusedAudioUrl, playCardAudio, playManagedVoiceAudio, playSfx, stopAllVoiceAudio } from '../audio/sfx';
import { PixelIcon } from '../components/PixelIcon';
import { LiuAvatar } from '../components/LiuAvatar';
import { MishearCgCutscene } from '../components/MishearCgCutscene';
import { LlmCoachPopup } from '../components/LlmCoachPopup';
import { PauseModal } from '../components/PauseModal';
import { GameplaySpotlightGuide, SpotlightStep } from '../components/GameplaySpotlightGuide';
import { ZhihuTipCollectPill } from '../components/ZhihuTipCollectPill';
import { MISHEAR_CG_MAP } from '../data/mishearCgs';
import { getLlmTieredCoins } from '../data/llmScoring';
import { matchMishearScene } from '../data/mishearMatcher';
import { t } from '../i18n/text';

export interface CookedDishSummary {
  id: string;
  nameZh: string;
  nameEn: string;
  imageUrl: string;
  rewardTitleZh: string;
  rewardTitleEn: string;
  rewardLoreZh?: string;
  rewardLoreEn?: string;
  isComfortBackup?: boolean;
}

export interface ChapterRunSummary {
  chapterId: string;
  scores: number[];
  stars: number;
  mishears: string[];
  budgetLeft?: number;
  boughtBonusDish?: boolean;
  cookedDishes?: CookedDishSummary[];
}

interface Props {
  chapter: ChapterConfig;
  allChapters?: ChapterConfig[];
  npcs: NpcProfile[];
  profile: PlayerProfile;
  onFinish: (summary: ChapterRunSummary) => void;
  onExit: () => void;
  onReturnHome: () => void;
  onOpenSettings: () => void;
  onOpenCodexCard: (cardId: string) => void;
  onRecordLearnedCard: (cardId: string) => void;
  onRecordHeardCard: (cardId: string) => void;
  onRecordMetNpc: (npcId: string) => void;
  onUnlockAchievement: (id: string) => void;
  onRecordMishear: (cardId: string) => void;
  onAddCoins?: (delta: number) => void;
  onCollectZhihuTip?: (tipId: string) => void;
}

const DEFAULT_BG_MAP: Record<string, string> = {
  ch1_dimsum: '/game-assets/sprites/bg/bg_ch1.jpg',
  ch2_market: '/game-assets/sprites/bg/bg_ch2_meat.jpg',
  ch3_herbal: '/game-assets/sprites/bg/bg_ch3_afternoon.jpg',
};

const PER_NPC_CH1_VOICE: Record<
  string,
  {
    urge_half: string;
    walk_away: string;
    walk_away_text: string;
    stay_back: string;
    filler: string;
    filler_text: string;
    thanks: string;
    thanks_text: string;
    thanks_tea?: string;
    thanks_tea_text?: string;
  }
> = {
  npc_uncle_bing: {
    urge_half: '/game-assets/audio/voicebank/npc_uncle_bing/urge_half.mp3',
    walk_away: '/game-assets/audio/voicebank/npc_uncle_bing/walk_away.mp3',
    walk_away_text: '唉，等咗咁耐都未上笼，阿叔去隔篱台算啦！',
    stay_back: '/game-assets/audio/voicebank/npc_uncle_bing/stay_back.mp3',
    filler: '/game-assets/audio/voicebank/npc_uncle_bing/filler.mp3',
    filler_text: '嗯……唔急，等阿叔听真啲你讲咩先……',
    thanks: '/game-assets/audio/voicebank/npc_uncle_bing/thanks.mp3',
    thanks_text: '唔该晒靓仔！热辣辣够晒新鲜，真系正！',
    thanks_tea: '/game-assets/audio/voicebank/npc_uncle_bing/thanks_tea.mp3',
    thanks_tea_text: '哈哈，唔使客气！咁有礼貌，真系识做！',
  },
  npc_granny_xia: {
    urge_half: '/game-assets/audio/voicebank/npc_granny_xia/urge_half.mp3',
    walk_away: '/game-assets/audio/voicebank/npc_granny_xia/walk_away.mp3',
    walk_away_text: '唉，等咁耐碗粥都未到，阿婆行去第二间食算啦！',
    stay_back: '/game-assets/audio/voicebank/npc_granny_xia/stay_back.mp3',
    filler: '/game-assets/audio/voicebank/npc_granny_xia/filler.mp3',
    filler_text: '嗯……后生仔讲慢啲，等阿婆听清楚先……',
    thanks: '/game-assets/audio/voicebank/npc_granny_xia/thanks.mp3',
    thanks_text: '唔该晒阿山同靓仔！碗艇仔粥热腾腾又绵滑，真系正！',
  },
  npc_hk_office: {
    urge_half: '/game-assets/audio/voicebank/npc_hk_office/urge_half.mp3',
    walk_away: '/game-assets/audio/voicebank/npc_hk_office/walk_away.mp3',
    walk_away_text: '唉唔得啦，再等真系赶唔切班车，我走先啦！',
    stay_back: '/game-assets/audio/voicebank/npc_hk_office/stay_back.mp3',
    filler: '/game-assets/audio/voicebank/npc_hk_office/filler.mp3',
    filler_text: '等阵，我听下你头先讲边款肠粉先……',
    thanks: '/game-assets/audio/voicebank/npc_hk_office/thanks.mp3',
    thanks_text: '唔该晒你哋！碟鲜虾肠粉滑嘟嘟又弹牙，赶高铁充满电啦！',
  },
  npc_macao_jia: {
    urge_half: '/game-assets/audio/voicebank/npc_macao_jia/urge_half.mp3',
    walk_away: '/game-assets/audio/voicebank/npc_macao_jia/walk_away.mp3',
    walk_away_text: '唉等咗咁耐都未有得食，我去下一间老字号打卡先啦！',
    stay_back: '/game-assets/audio/voicebank/npc_macao_jia/stay_back.mp3',
    filler: '/game-assets/audio/voicebank/npc_macao_jia/filler.mp3',
    filler_text: '咦，等我听清楚你头先讲乜先呀……',
    thanks: '/game-assets/audio/voicebank/npc_macao_jia/thanks.mp3',
    thanks_text: '唔该晒！呢碟马蹄糕清甜又爽脆，真系好好味呀！',
  },
};

const MOM_RESCUE_LINES: Record<string, { audio: string; textZh: string; textEn: string }> = {
  R1_01: {
    audio: '/game-assets/audio/voicebank/npc_mama/mom_rescue_R1_01.mp3',
    textZh: '炳叔唔好意思呀，阿妈帮手落单！热辣辣水晶虾饺即刻上台！',
    textEn: 'Sorry Uncle Bing, Mom has got this! Piping-hot Har Gow coming right up!',
  },
  R1_02: {
    audio: '/game-assets/audio/voicebank/npc_mama/mom_rescue_R1_02.mp3',
    textZh: '炳叔唔使急，阿妈嚟啦！一笼开花叉烧包马上送到！',
    textEn: 'No rush Uncle Bing, Mom is here! Blooming Char Siu Bao coming right up!',
  },
  R1_03: {
    audio: '/game-assets/audio/voicebank/npc_mama/mom_rescue_R1_03.mp3',
    textZh: '哈哈唔该晒炳叔斟茶！阿妈教佢行返个叩指礼先！',
    textEn: 'Haha thank you for pouring tea, Uncle Bing! Mom will show them the finger-tap bow!',
  },
  R1_04: {
    audio: '/game-assets/audio/voicebank/npc_mama/mom_rescue_R1_04.mp3',
    textZh: '霞婆久等啦，阿妈即刻端碗滚烫西关艇仔粥畀你，多花生脆油条！',
    textEn: 'Sorry for the wait Granny Xia! Piping-hot Sampan Congee with extra peanuts & crullers right away!',
  },
  R1_05: {
    audio: '/game-assets/audio/voicebank/npc_mama/mom_rescue_R1_05.mp3',
    textZh: '阿琳唔好急，阿妈快手帮你上一碟现拉鲜虾肠粉，甜豉油淋足两壳！',
    textEn: 'No worries Alin! Mom is bringing fresh shrimp Cheung Fun with double sweet soy right now!',
  },
  R1_06: {
    audio: '/game-assets/audio/voicebank/npc_mama/mom_rescue_R1_06.mp3',
    textZh: '嘉嘉久等啦，阿妈即刻上一碟煎到金黄焦香嘅泮塘马蹄糕！',
    textEn: 'Sorry for the wait Jiajia! Golden pan-seared Pantang Water Chestnut Cake coming right out!',
  },
};

const MOM_RESCUE_DEFAULT = {
  audio: '/game-assets/audio/voicebank/npc_mama/mom_rescue_generic.mp3',
  textZh: '各位街坊唔好意思呀，阿妈帮手招呼！你要嘅嘢即刻准备好！',
  textEn: 'Sorry for the wait everyone, Mom is stepping in to serve you right away!',
};

function playAudioFile(url: string, volume = 0.8, force = false) {
  playManagedVoiceAudio(url, volume, { force });
}

export const GameplayScreen: React.FC<Props> = ({
  chapter,
  allChapters,
  npcs,
  profile,
  onFinish,
  onExit,
  onReturnHome,
  onOpenSettings,
  onRecordLearnedCard,
  onRecordHeardCard,
  onRecordMetNpc,
  onUnlockAchievement,
  onRecordMishear,
  onAddCoins,
  onCollectZhihuTip,
}) => {
  const lang = profile.lang;

  const allCards = useMemo<CardItem[]>(() => {
    const src = allChapters && allChapters.length > 0 ? allChapters : [chapter];
    return src.flatMap((ch) => ch.cards);
  }, [allChapters, chapter]);

  const storyTurns = useMemo(() => {
    if (chapter.story_dialogue && chapter.story_dialogue.length > 0) {
      return chapter.story_dialogue;
    }
    return chapter.intro_dialogue ? [chapter.intro_dialogue] : [];
  }, [chapter.story_dialogue, chapter.intro_dialogue]);

  const mamaDemoSteps = useMemo(() => chapter.mama_demo_steps || [], [chapter.mama_demo_steps]);

  const [showChapterIntro, setShowChapterIntro] = useState(storyTurns.length > 0);
  const [storyIdx, setStoryIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  // BUG-16: Chapter 2 Mom walkthrough demo before playing
  const [showMamaDemo, setShowMamaDemo] = useState(mamaDemoSteps.length > 0);
  const [mamaDemoIdx, setMamaDemoIdx] = useState(0);

  // BUG-28: Smooth automatic customer enter -> wait -> fade-out transition
  const [customerPhase, setCustomerPhase] = useState<'entering' | 'waiting' | 'leaving'>('entering');
  // BUG-32: Chapter 3 voice-controlled stove flame easter egg
  const [flameEggMsg, setFlameEggMsg] = useState<string | null>(null);
  const [flameEggDone, setFlameEggDone] = useState<boolean>(false);

  const [roundIdx, setRoundIdx] = useState(0);
  const [liuX, setLiuX] = useState(66);
  const [liuState, setLiuState] = useState<LiuState>('liu_idle');
  const [morphState, setMorphState] = useState<MorphState>('raw');
  const [activeObjectId, setActiveObjectId] = useState<string>('obj_dough');
  const [lastResult, setLastResult] = useState<VoiceEvalResult | null>(null);
  const [activeMishearCgId, setActiveMishearCgId] = useState<string | null>(null);
  const seenMishearLocalRef = useRef<Set<string>>(new Set(profile.mishear_history || []));
  const [busy, setBusy] = useState(false);
  const [fillerBubble, setFillerBubble] = useState<string | null>(null);

  const [scores, setScores] = useState<number[]>([]);
  const [mishears, setMishears] = useState<string[]>([]);
  const [spokenInput, setSpokenInput] = useState('');
  const [pocketWords, setPocketWords] = useState<string[]>([]);

  // Chapter mechanics
  const [knockCount, setKnockCount] = useState(0);
  const [teaPourFxKey, setTeaPourFxKey] = useState<number>(0);
  const [windowGlowKey, setWindowGlowKey] = useState<number>(0);
  const [uncleBingBlush, setUncleBingBlush] = useState<boolean>(false);

  const [budgetLeft, setBudgetLeft] = useState<number>(chapter.budget ?? 50);
  const [boughtItems, setBoughtItems] = useState<string[]>([]);
  const [boughtBonusDish, setBoughtBonusDish] = useState<boolean>(false);
  const [currentPrice, setCurrentPrice] = useState<number>(36);
  const [priceRevealed, setPriceRevealed] = useState<boolean>(true);
  const [vendorMood, setVendorMood] = useState<number>(50);
  const [vendorExpr, setVendorExpr] = useState<'normal' | 'happy' | 'confused'>('normal');
  const [sweetTalkBuff, setSweetTalkBuff] = useState<boolean>(false);
  const [touristStampOn, setTouristStampOn] = useState<boolean>(false);
  const [backpackItems, setBackpackItems] = useState<string[]>([]);
  const [herbalChaosCount, setHerbalChaosCount] = useState<number>(0);

  // BUG-16: Peek too many times -> Mom Cantonese scolding toast!
  const [peekCount, setPeekCount] = useState<number>(0);
  const [momScoldToast, setMomScoldToast] = useState<boolean>(false);

  // BUG-19: Gold Coins++ celebration burst & top-bar coin counter pop!
  const [coinBurst, setCoinBurst] = useState<{ amount: number; label: string; key: number } | null>(null);
  const [coinHudPop, setCoinHudPop] = useState<number>(0);

  const awardCoins = useCallback(
    (amount: number, label: string) => {
      if (amount <= 0) return;
      onAddCoins?.(amount);
      playSfx('cash', profile.sfx_volume);
      const key = Date.now();
      setCoinHudPop(key);
      setCoinBurst({ amount, label, key });
      window.setTimeout(() => {
        setCoinBurst((curr) => (curr?.key === key ? null : curr));
      }, 1450);
    },
    [onAddCoins, profile.sfx_volume]
  );

  // UX-07 Anti-stuck protection & ACH_12 Mandarin streak
  const [roundT3Count, setRoundT3Count] = useState<number>(0);
  const [antiStuckNotice, setAntiStuckNotice] = useState<boolean>(false);
  const [mandarinStreak, setMandarinStreak] = useState<number>(0);

  // BUG-10: In-game card popup (Collect vs Preview Now with PAUSED TIMER!)
  const [zhihuPhoneToast, setZhihuPhoneToast] = useState<{
    textZh: string;
    textEn: string;
    cardId: string;
  } | null>(null);
  const [previewCard, setPreviewCard] = useState<CardItem | null>(null);
  const [collectNotice, setCollectNotice] = useState<string | null>(null);

  // ZH-06 Hot Event guest banner
  const [hotEvent, setHotEvent] = useState<HotEventResult | null>(null);
  const [hotEventOpen, setHotEventOpen] = useState<boolean>(false);
  // BUG-63: Standalone Cloud AI Pronunciation Coach popup (shown ONLY when Settings toggle is ON)
  const [llmCoach, setLlmCoach] = useState<LlmCoachFeedback | null>(null);

  // Timer, Patience Meter, Urge, Walk-away & Retention
  const [timeLeft, setTimeLeft] = useState<number>(35);
  // One-time interactive 3-step Spotlight Onboarding shown ONLY once to new players in Act 1
  const [spotlightStep, setSpotlightStep] = useState<SpotlightStep | null>(null);
  const spotlightTriggeredRef = useRef<boolean>(false);

  const completeSpotlightGuide = useCallback(() => {
    setSpotlightStep(null);
    try {
      if (profile.role !== 'ephemeral') {
        window.localStorage.setItem('canton_bite_spotlight_seen_v1', '1');
      }
    } catch {
      // ignore
    }
  }, [profile.role]);

  useEffect(() => {
    if (
      chapter.chapter_id !== 'ch1_dimsum' ||
      roundIdx !== 0 ||
      showChapterIntro ||
      showMamaDemo ||
      spotlightTriggeredRef.current
    ) {
      return;
    }
    let alreadySeen = false;
    try {
      if (profile.role !== 'ephemeral') {
        alreadySeen = window.localStorage.getItem('canton_bite_spotlight_seen_v1') === '1';
      }
    } catch {
      alreadySeen = false;
    }
    // Also skip if persistent player already played chapters before
    if (profile.role === 'player' && profile.played_chapters.length > 0) {
      alreadySeen = true;
    }
    spotlightTriggeredRef.current = true;
    if (!alreadySeen) {
      setSpotlightStep(1);
    }
  }, [chapter.chapter_id, roundIdx, showChapterIntro, showMamaDemo, profile.role, profile.played_chapters.length]);
  const [maxTime, setMaxTime] = useState<number>(35);
  const [urgedHalf, setUrgedHalf] = useState<boolean>(false);
  const [leavingWarning, setLeavingWarning] = useState<boolean>(false);
  const [timedOutLeave, setTimedOutLeave] = useState<boolean>(false);
  const [momRescuedThisRound, setMomRescuedThisRound] = useState<boolean>(false);
  const [rescueTimer, setRescueTimer] = useState<number>(0);

  // 3.5-second fading cheat sheet peek
  const [peekFlash, setPeekFlash] = useState<{ key: number; mandarin: string; pinyin: string } | null>(
    null
  );

  // Zhihu hint drawer
  const [hintOpen, setHintOpen] = useState(false);
  const [hintLoading, setHintLoading] = useState(false);
  const [hintData, setHintData] = useState<ZhihuHintResult | null>(null);
  const [usedHintThisRound, setUsedHintThisRound] = useState(false);

  const { recording, rms, ambientNoiseHigh, micError, liveTranscript, startRecording, stopRecording } =
    useMicRecorder();

  const round = chapter.rounds[roundIdx];
  const targetCard: CardItem | undefined = chapter.cards.find(
    (c) => c.card_id === round?.target_card_id
  );
  const currentNpc: NpcProfile | undefined = useMemo(() => {
    if (round?.npc_id) {
      const found = npcs.find((n) => n.npc_id === round.npc_id);
      if (found) return found;
    }
    if (chapter.chapter_id === 'ch1_dimsum') return npcs.find((n) => n.npc_id === 'npc_uncle_bing');
    if (chapter.chapter_id === 'ch2_market')
      return npcs.find((n) => n.npc_id === (roundIdx === 0 ? 'npc_bro_ming' : 'npc_auntie_fang'));
    return npcs.find((n) => n.npc_id === (roundIdx === 0 ? 'npc_sz_student' : 'npc_grandpa_herb'));
  }, [chapter.chapter_id, npcs, round?.npc_id, roundIdx]);

  const timerRef = useRef<number | null>(null);
  const autoNextTimerRef = useRef<number | null>(null);
  const triggeredToastCardsRef = useRef<Set<string>>(new Set());
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);

  // Stop ALL audio & timers cleanly on unmount
  useEffect(() => {
    return () => {
      stopAllVoiceAudio();
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      if (autoNextTimerRef.current !== null) window.clearTimeout(autoNextTimerRef.current);
    };
  }, []);

  // BUG-32: Chapter 3 voice stove flame easter egg (super loud shout makes pot lid bounce & burst fireworks!)
  useEffect(() => {
    if (chapter.chapter_id !== 'ch3_herbal' || !recording || flameEggDone) return;
    if (rms >= 0.45) {
      setFlameEggDone(true);
      awardCoins(20, t(lang, '猛火镬气彩蛋！', 'Wok-Hei Flame Easter Egg!'));
      setFlameEggMsg(
        t(
          lang,
          '猛火彩蛋触发！砂锅盖被声浪顶飞跳起，满屋草药镬气四溢！',
          'Flame Easter Egg! Your loud voice bounced the clay pot lid sky-high!'
        )
      );
      window.setTimeout(() => setFlameEggMsg(null), 3200);
    }
  }, [chapter.chapter_id, recording, rms, flameEggDone, awardCoins, lang]);

  const sfxVolRef = useRef(profile.sfx_volume);
  sfxVolRef.current = profile.sfx_volume;

  // Auto-play Cantonese voice ONCE per story turn (no replay on volume change!)
  useEffect(() => {
    if (showChapterIntro && storyTurns[storyIdx]) {
      const turn = storyTurns[storyIdx];
      if (turn.audio_url) {
        playAudioFile(turn.audio_url, sfxVolRef.current);
      } else {
        stopAllVoiceAudio();
      }
    }
  }, [showChapterIntro, storyIdx, storyTurns]);

  useEffect(() => {
    if (!showChapterIntro && showMamaDemo && mamaDemoSteps[mamaDemoIdx]) {
      const step = mamaDemoSteps[mamaDemoIdx];
      if (step.audio_url) {
        playAudioFile(step.audio_url, sfxVolRef.current);
      } else {
        stopAllVoiceAudio();
      }
      if (step.teach_cards) {
        step.teach_cards.forEach((cid) => {
          onRecordLearnedCard(cid);
          setPocketWords((prev) => (prev.includes(cid) ? prev : [...prev, cid]));
        });
      }
    }
  }, [showChapterIntro, showMamaDemo, mamaDemoIdx, mamaDemoSteps]);

  // ZH-06: Fetch today's Zhihu Hot-Topic GBA guest event
  useEffect(() => {
    fetchHotEvent(profile.player_id, chapter.chapter_id)
      .then((ev) => setHotEvent(ev))
      .catch(() => setHotEvent(null));
  }, [profile.player_id, chapter.chapter_id]);

  // Initialize round state + play customer's age/gender-matched Cantonese voice
  useEffect(() => {
    if (!round) return;
    if (currentNpc) onRecordMetNpc(currentNpc.npc_id);
    if (chapter.intro_dialogue) onRecordMetNpc(chapter.intro_dialogue.speaker_id);

    const sec = round.timer_sec || 35;
    setMaxTime(sec);
    setTimeLeft(sec);
    setUrgedHalf(false);
    setLeavingWarning(false);
    setTimedOutLeave(false);
    setMomRescuedThisRound(false);
    setLastResult(null);
    setActiveMishearCgId(null);
    setFillerBubble(null);
    setLiuState('liu_idle');
    setMorphState('raw');
    setKnockCount(0);
    setRescueTimer(0);
    setUsedHintThisRound(false);
    setTouristStampOn(false);
    setUncleBingBlush(false);
    setVendorExpr('normal');
    setRoundT3Count(0);
    setAntiStuckNotice(false);

    if (round.object_id) {
      setActiveObjectId(round.object_id);
    } else if (chapter.chapter_id === 'ch1_dimsum') {
      setActiveObjectId(round.target_card_id === 'C1_03' ? 'obj_bun' : 'obj_dough');
    } else if (chapter.chapter_id === 'ch2_market') {
      setActiveObjectId(roundIdx === 2 ? 'obj_scallion' : 'obj_pricetag');
    } else {
      setActiveObjectId('obj_pot');
    }

    if (typeof round.base_price === 'number') setCurrentPrice(round.base_price);
    setPriceRevealed(!round.hidden_price);

    if (chapter.chapter_id === 'ch2_market') {
      setLiuX(roundIdx === 0 ? 58 : roundIdx === 1 ? 68 : 74);
    }

    setCustomerPhase('entering');
    if (autoNextTimerRef.current !== null) {
      window.clearTimeout(autoNextTimerRef.current);
      autoNextTimerRef.current = null;
    }

    if (!showChapterIntro && !showMamaDemo && round.request_audio_url) {
      playAudioFile(round.request_audio_url, sfxVolRef.current);
    }
  }, [roundIdx, showChapterIntro, showMamaDemo]);

  // Keyboard A/D walking + Ch1 Spacebar knock
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT') return;
      if (previewCard || hintOpen || hotEventOpen || activeMishearCgId || paused) return;
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        setLiuX((x) => Math.max(26, x - 5));
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        setLiuX((x) => Math.min(82, x + 5));
      } else if (e.code === 'Space' && chapter.chapter_id === 'ch1_dimsum' && !recording) {
        e.preventDefault();
        handleKnock();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [chapter.chapter_id, recording, knockCount, previewCard, hintOpen, hotEventOpen, activeMishearCgId, paused]);

  // Countdown timer & Patience Meter — PAUSES automatically when paused / spotlight / modals are open!
  const timerPaused = Boolean(
    paused || spotlightStep !== null || showChapterIntro || showMamaDemo || lastResult || timedOutLeave || busy || previewCard || hintOpen || hotEventOpen || activeMishearCgId
  );

  useEffect(() => {
    if (timerPaused) return;
    if (timeLeft <= 0) return;

    timerRef.current = window.setTimeout(() => {
      setTimeLeft((prev) => {
        const next = Math.max(0, prev - 1);
        if (next === Math.floor(maxTime / 2) && !urgedHalf) {
          setUrgedHalf(true);
          const npcVoice = currentNpc?.npc_id ? PER_NPC_CH1_VOICE[currentNpc.npc_id] : undefined;
          playAudioFile(
            npcVoice?.urge_half || '/game-assets/audio/voicebank/npc_auntie_fang/urge_half.mp3',
            sfxVolRef.current
          );
        }
        if (next === Math.max(6, Math.floor(maxTime * 0.22)) && !leavingWarning) {
          setLeavingWarning(true);
          const npcVoice = currentNpc?.npc_id ? PER_NPC_CH1_VOICE[currentNpc.npc_id] : undefined;
          playAudioFile(
            npcVoice?.walk_away || '/game-assets/audio/voicebank/npc_bro_ming/walk_away.mp3',
            sfxVolRef.current
          );
        }
        return next;
      });
    }, 1000);

    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, [timeLeft, maxTime, timerPaused, urgedHalf, leavingWarning, profile.sfx_volume, currentNpc?.npc_id]);

  // Patience depleted (timeLeft === 0) -> customer walks away immediately with 0 coins!
  useEffect(() => {
    if (timeLeft > 0 || timerPaused || timedOutLeave || lastResult || !round) return;
    setTimedOutLeave(true);
    setLeavingWarning(true);
    setLiuState('liu_panic');
    setScores((prev) => [...prev, 0]);
    playSfx('panic', sfxVolRef.current);
    const npcVoice = currentNpc?.npc_id ? PER_NPC_CH1_VOICE[currentNpc.npc_id] : undefined;
    if (npcVoice?.walk_away) {
      playAudioFile(npcVoice.walk_away, sfxVolRef.current);
    }
    if (autoNextTimerRef.current !== null) window.clearTimeout(autoNextTimerRef.current);
    autoNextTimerRef.current = window.setTimeout(() => {
      setCustomerPhase('leaving');
      autoNextTimerRef.current = window.setTimeout(() => {
        nextRoundRef.current();
      }, 520);
    }, 1100);
  }, [timeLeft, timerPaused, timedOutLeave, lastResult, round, currentNpc?.npc_id]);

  // T3 Rescue 4s timer (pauses while viewing card preview or Mishear CG cutscene)
  useEffect(() => {
    if (rescueTimer <= 0 || previewCard || activeMishearCgId) return;
    const id = window.setTimeout(() => setRescueTimer((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [rescueTimer, previewCard, activeMishearCgId]);

  // BUG-31: Never re-trigger a Zhihu / cultural learning card that was already collected!
  const triggerZhihuPhoneEgg = (cardId: string, textZh: string, textEn: string) => {
    if (profile.learned_cards.includes(cardId) || triggeredToastCardsRef.current.has(cardId)) {
      return;
    }
    triggeredToastCardsRef.current.add(cardId);
    setZhihuPhoneToast({ cardId, textZh, textEn });
  };

  // BUG-10: Collect card directly to Codex without interrupting gameplay
  const handleCollectToastCard = (cardId: string) => {
    playSfx('perfect', profile.sfx_volume);
    onRecordLearnedCard(cardId);
    setPocketWords((prev) => (prev.includes(cardId) ? prev : [...prev, cardId]));
    setZhihuPhoneToast(null);
    const cardObj = allCards.find((c) => c.card_id === cardId);
    setCollectNotice(
      t(
        lang,
        `已收集「${cardObj?.word_yue || cardId}」并点亮图鉴！`,
        `Collected "${cardObj?.word_yue || cardId}" to Codex!`
      )
    );
    window.setTimeout(() => setCollectNotice(null), 2400);
  };

  // BUG-10: Preview card right in-game with PAUSED background timer!
  const handlePreviewToastCard = (cardId: string) => {
    playSfx('click', profile.sfx_volume);
    onRecordLearnedCard(cardId);
    setPocketWords((prev) => (prev.includes(cardId) ? prev : [...prev, cardId]));
    const cardObj = allCards.find((c) => c.card_id === cardId) || targetCard || null;
    setZhihuPhoneToast(null);
    if (cardObj) {
      stopAllVoiceAudio();
      setPreviewCard(cardObj);
    }
  };

  // BUG-16: Track peek count -> >= 3 peeks triggers Mom's Cantonese scold!
  const registerPeekUsage = () => {
    setUsedHintThisRound(true);
    setPeekCount((prev) => {
      const next = prev + 1;
      if (next >= 3) {
        setMomScoldToast(true);
        playAudioFile('/game-assets/audio/voicebank/npc_mama/mom_peek_scold.mp3', profile.sfx_volume, true);
        window.setTimeout(() => setMomScoldToast(false), 4500);
      }
      return next;
    });
  };

  const handleKnock = () => {
    playSfx('knock', profile.sfx_volume);
    setTeaPourFxKey(Date.now());
    if (spotlightStep === 2) {
      window.setTimeout(() => setSpotlightStep((cur) => (cur === 2 ? 3 : cur)), 420);
    }
    setKnockCount((prev) => {
      const next = prev + 1;
      if (next === 2) {
        onUnlockAchievement('ACH_02');
        triggerZhihuPhoneEgg(
          'C1_04',
          '刘看山掏手机刷知乎：“原来知乎科普说早茶敲两下桌子叫『叩指礼』，源自乾隆微服私访！”',
          'Liu checks Zhihu: "Whoa! Tapping twice for tea is called Finger Kowtow—a real Qing legend!"'
        );
      }
      return next;
    });
  };

  const handleWindowPlay = () => {
    playSfx('perfect', profile.sfx_volume);
    setWindowGlowKey(Date.now());
    setActiveObjectId('obj_window');
    if (spotlightStep === 2) {
      window.setTimeout(() => setSpotlightStep((cur) => (cur === 2 ? 3 : cur)), 420);
    }
  };

  const handleEavesdropCollect = (card: CardItem) => {
    playSfx('click', profile.sfx_volume);
    playCardAudio(card.audio_url, card.word_yue, profile.sfx_volume);
    onRecordLearnedCard(card.card_id);
    onRecordHeardCard(card.card_id);
    setPocketWords((prev) => (prev.includes(card.card_id) ? prev : [...prev, card.card_id]));
  };

  const handlePullScallionToBackpack = () => {
    playSfx('cash', profile.sfx_volume);
    setBackpackItems((prev) => (prev.includes('巨无霸翡翠大葱') ? prev : [...prev, '巨无霸翡翠大葱']));
    onUnlockAchievement('ACH_01');
    triggerZhihuPhoneEgg(
      'C2_05',
      '刘看山惊呆刷知乎：“知乎高赞说买菜喊『搭条葱』真的白送，结果芳姐真塞了一棵比我还高的进背包！”',
      'Liu checks Zhihu: "The Zhihu legend is true—Auntie Fang packed a giant free scallion!"'
    );
  };

  const handleBuyBonusDish = () => {
    const cost = chapter.bonus_dish_cost || 12;
    if (boughtBonusDish || budgetLeft < cost) return;
    playSfx('cash', profile.sfx_volume);
    setBudgetLeft((b) => Math.max(0, b - cost));
    setBoughtBonusDish(true);
    setBoughtItems((prev) => [...prev, '番茄炒蛋食材']);
    setBackpackItems((prev) => [...prev, '番茄+鸡蛋']);
    setLastResult({
      score: 98,
      tier: 1,
      recognized_text: '省钱加菜！',
      recognized_jyutping: 'gaa1 sung3',
      misheard_joke: null,
      liu_state: 'liu_proud',
      liu_reply_yue: '哇！省下来的钱居然还能加买一份番茄炒蛋，阿姨开心坏了！',
      liu_reply_en: 'Whoa! Budget left for Tomato & Scrambled Eggs too—Mom is thrilled!',
      needs_rescue: false,
      rescue_keywords: [],
      morph_state: 'perfect',
      combo_easter_egg: true,
    });
  };

  const playThinkingFiller = () => {
    const npcVoice = currentNpc?.npc_id ? PER_NPC_CH1_VOICE[currentNpc.npc_id] : undefined;
    const elder = Boolean(currentNpc?.is_elder);
    playAudioFile(
      npcVoice?.filler ||
        (elder
          ? '/game-assets/audio/voicebank/npc_grandpa_herb/filler_elder.mp3'
          : '/game-assets/audio/voicebank/npc_auntie_fang/filler_normal.mp3'),
      profile.sfx_volume
    );
    setFillerBubble(
      npcVoice?.filler_text
        ? t(lang, npcVoice.filler_text, 'Hold on, let me listen closely...')
        : elder
          ? t(lang, '嗯……等阿伯慢慢听真啲先…', 'Hmm... let me listen slowly...')
          : t(lang, '等阵，等我谂谂你头先讲乜…', 'Hold on, let me think about that...')
    );
  };

  const applyEvaluation = (rawRes: VoiceEvalResult, usedCard?: CardItem) => {
    setFillerBubble(null);
    let res = rawRes;
    const activeEval = rawRes.llm_coach?.ok ? rawRes.llm_coach : rawRes.qwen_eval?.ok ? rawRes.qwen_eval : null;
    const llmAuthoritative = Boolean(activeEval);
    const llmReward = activeEval ? getLlmTieredCoins(activeEval, 'ch1') : null;
    if (profile.llm_precision_mode && rawRes.llm_coach?.ok && llmReward) {
      setLlmCoach({
        ...rawRes.llm_coach,
        passed: llmReward.passed,
        coins_awarded: llmReward.passed ? llmReward.coins : 0,
      });
    } else if (!profile.llm_precision_mode) {
      setLlmCoach(null);
    }

    // BUG-54: In Guangdong wet markets, shoppers call ANY stall owner 老板 / 老细 regardless of gender!
    if (chapter.chapter_id === 'ch2_market' && res.gender_greeting) {
      setVendorExpr('happy');
      setSweetTalkBuff(true);
      setVendorMood((m) => Math.min(100, m + 35));
      onUnlockAchievement('ACH_06');
      triggerZhihuPhoneEgg(
        'C2_03',
        '阿妈悄悄递给你一张短语卡：“买菜无论男女直接喊声『老板 / 老细』最地道，档主笑到见牙唔见眼！快收下『平啲啦』去砍价！”',
        'Mom hands you a phrase card: "Calling any vendor Boss (Laoban / Lou-sai) works for everyone! Collect \'Peng Di Laa\' to bargain!"'
      );
    }

    // UX-07: Anti-stuck gentle protection after 2 consecutive T3 mishears on the same round
    // (Skipped when LLM precision mode is active, since LLM >=60 pass/fail is strictly authoritative.)
    if (!llmAuthoritative && res.tier === 3 && roundT3Count >= 2) {
      res = {
        ...res,
        tier: 2,
        score: Math.max(66, res.score),
        liu_state: 'liu_unsure',
        liu_reply_yue: `别慌！我小声帮你翻译了一句，街坊听懂你是想要「${usedCard?.word_yue || ''}」啦！`,
        liu_reply_en: `No worries! I helped translate—the local got what you meant for ${usedCard?.word_yue || ''}!`,
        needs_rescue: false,
      };
      setAntiStuckNotice(false);
    }

    // BUG-60: ACH_12 (空耳大满贯) is now purely count-based (>= 6 distinct mishear scenes in App.tsx),
    // decoupled from any single mandarin trap or specific mishear condition.
    if (res.mandarin_trap) {
      setMandarinStreak((prev) => prev + 1);
    } else if (res.tier !== 3) {
      setMandarinStreak(0);
    }

    // GD2-03: Two-step hidden price flow at Auntie Fang's stall
    if (
      chapter.chapter_id === 'ch2_market' &&
      round?.hidden_price &&
      !priceRevealed &&
      (res.price_revealed_action || res.tier === 1 || res.tier === 2)
    ) {
      setPriceRevealed(true);
      setLiuState('liu_success');
      setMorphState('raw');
      playSfx('perfect', profile.sfx_volume);
      if (usedCard) onRecordLearnedCard(usedCard.card_id);
      setLastResult({
        ...res,
        tier: 2,
        liu_reply_yue: `芳姐亮出价签「¥${currentPrice}」！现在快喊「老板，平啲啦，下次仲来买」砍价吧！`,
        liu_reply_en: `Auntie Fang reveals "¥${currentPrice}"! Now greet "Boss (Laoban)" & haggle "Peng di laa"!`,
      });
      return;
    }

    setFillerBubble(null);
    setLastResult(res);
    setLiuState(res.liu_state);
    setScores((prev) => [...prev, res.score]);
    if (usedCard) onRecordLearnedCard(usedCard.card_id);

    const activeNpcVoice = currentNpc?.npc_id ? PER_NPC_CH1_VOICE[currentNpc.npc_id] : undefined;
    const thanksAudioUrl = activeNpcVoice
      ? round?.requires_knock_bonus && activeNpcVoice.thanks_tea
        ? activeNpcVoice.thanks_tea
        : activeNpcVoice.thanks
      : undefined;

    if (leavingWarning && (res.retention_success || res.tier === 1)) {
      setLeavingWarning(false);
      setTimeLeft((prev) => prev + 12);
      if (!(res.tier <= 2 && thanksAudioUrl)) {
        playAudioFile(
          activeNpcVoice?.stay_back || '/game-assets/audio/voicebank/npc_auntie_fang/stay_back.mp3',
          profile.sfx_volume,
          true
        );
      }
      onUnlockAchievement('ACH_10');
    }

    let resolvedMorph: MorphState = res.morph_state || 'raw';
    if (!res.morph_state) {
      if (res.tier === 1) {
        if (activeObjectId === 'obj_pricetag') resolvedMorph = 'flat';
        else if (activeObjectId === 'obj_scallion') resolvedMorph = 'giant';
        else if (activeObjectId === 'obj_bun') resolvedMorph = 'bloom';
        else resolvedMorph = 'perfect';
      } else if (res.tier === 2) {
        resolvedMorph = 'wobbly';
      } else {
        if (activeObjectId === 'obj_pricetag') resolvedMorph = 'inflated';
        else if (activeObjectId === 'obj_pot') resolvedMorph = 'purple_smoke';
        else if (activeObjectId === 'obj_bun') resolvedMorph = 'shrunk';
        else resolvedMorph = 'monster';
      }
    }
    setMorphState(resolvedMorph);

    if (resolvedMorph === 'glow') setWindowGlowKey(Date.now());
    if (resolvedMorph === 'blush' && (activeObjectId === 'npc_uncle_bing' || chapter.chapter_id === 'ch1_dimsum')) {
      setUncleBingBlush(true);
      setBackpackItems((prev) => (prev.includes('炳叔偷塞烧卖') ? prev : [...prev, '炳叔偷塞烧卖']));
      triggerZhihuPhoneEgg(
        'C2_01',
        '刘看山掏手机刷知乎：“等等！知乎上居然真有人提问『为什么在广东不管多大年纪都叫靓仔靓女』！”',
        'Liu pulls out his phone: "There really is a viral Zhihu thread on why everyone in Canton is called Handsome!"'
      );
    }
    if (resolvedMorph === 'giant') {
      onUnlockAchievement('ACH_01');
      triggerZhihuPhoneEgg(
        'C2_05',
        '刘看山惊呆刷知乎：“知乎高赞说买菜喊『搭条葱』真的白送，点那棵巨葱还能拔进背包带走！”',
        'Liu checks Zhihu: "The Zhihu legend is true—tap the giant scallion to pack it into your backpack!"'
      );
    }

    if (chapter.chapter_id === 'ch2_market' && (res.is_sweet_talk || resolvedMorph === 'wings')) {
      setSweetTalkBuff(true);
      setVendorMood((m) => Math.min(100, m + 30));
      onUnlockAchievement('ACH_06');
    }

    if (res.tier === 1) {
      setRoundT3Count(0);
      playSfx('perfect', profile.sfx_volume);
      const bonus = !res.accent_penalty && (knockCount >= 2 || sweetTalkBuff || res.is_sweet_talk) ? 10 : 0;
      const earnedCoins =
        llmAuthoritative && llmReward
          ? llmReward.coins + bonus
          : res.accent_penalty
            ? Math.floor(30 * 0.5)
            : 30 + bonus;
      if (profile.llm_precision_mode && rawRes.llm_coach?.ok) {
        setLlmCoach({ ...rawRes.llm_coach, passed: true, coins_awarded: earnedCoins });
      }
      awardCoins(
        earnedCoins,
        llmAuthoritative && llmReward && activeEval
          ? t(
              lang,
              `${llmReward.gradeZh}（${activeEval.score}分）${bonus > 0 ? ' + 街坊加分' : ''}！`,
              `${llmReward.gradeEn} (${activeEval.score}/100)${bonus > 0 ? ' + Bonus' : ''}!`
            )
          : res.accent_penalty
            ? res.spoken_lang === 'english'
              ? t(lang, '英语直念 · 得分与金币对半！', 'English: Half Score & Coins!')
              : t(lang, '普通话直念 · 得分与金币对半！', 'Mandarin: Half Score & Coins!')
            : bonus > 0
              ? t(lang, '地道粤语 + 街坊加分！', 'Native Cantonese + Bonus!')
              : t(lang, '地道粤语完成需求！', 'Order Fulfilled!')
      );
      if (usedHintThisRound) onUnlockAchievement('ACH_07');
      if (chapter.chapter_id === 'ch2_market') {
        setPriceRevealed(true);
        setVendorExpr('happy');
        setVendorMood((m) => Math.min(100, m + 30));
        const baseTarget =
          typeof round?.target_price === 'number'
            ? round.target_price
            : Math.max(0, Math.round(currentPrice * 0.65));
        const finalCost = sweetTalkBuff && baseTarget > 4 ? Math.max(4, baseTarget - 4) : baseTarget;
        setCurrentPrice(finalCost);
        if (round?.item_zh) {
          setBoughtItems((prev) => (prev.includes(round.item_zh!) ? prev : [...prev, round.item_zh!]));
          setBudgetLeft((b) => Math.max(0, b - finalCost));
        }
        if (sweetTalkBuff && !res.is_sweet_talk) setSweetTalkBuff(false);
        if (targetCard?.card_id === 'C2_01') onUnlockAchievement('ACH_06');
        if (targetCard?.card_id === 'C2_05') onUnlockAchievement('ACH_01');
      }
      // BUG-28: Play customer's polite Cantonese thank-you voice (if any), then fade out and advance cleanly!
      if (autoNextTimerRef.current !== null) window.clearTimeout(autoNextTimerRef.current);
      const scheduleAdvance = (delayMs: number) => {
        if (autoNextTimerRef.current !== null) window.clearTimeout(autoNextTimerRef.current);
        autoNextTimerRef.current = window.setTimeout(() => {
          setCustomerPhase('leaving');
          autoNextTimerRef.current = window.setTimeout(() => {
            nextRoundRef.current();
          }, 520);
        }, delayMs);
      };
      if (thanksAudioUrl && profile.sfx_volume > 0) {
        let advanced = false;
        const triggerAfterVoice = () => {
          if (advanced) return;
          advanced = true;
          scheduleAdvance(450);
        };
        playManagedVoiceAudio(thanksAudioUrl, profile.sfx_volume, {
          force: true,
          onEnd: triggerAfterVoice,
        });
        autoNextTimerRef.current = window.setTimeout(triggerAfterVoice, 7500);
      } else {
        scheduleAdvance(1550);
      }
    } else if (res.tier === 2) {
      playSfx('unsure', profile.sfx_volume);
      const t2Coins = llmAuthoritative && llmReward ? llmReward.coins : 15;
      if (profile.llm_precision_mode && rawRes.llm_coach?.ok) {
        setLlmCoach({ ...rawRes.llm_coach, passed: true, coins_awarded: t2Coins });
      }
      awardCoins(
        t2Coins,
        llmAuthoritative && llmReward && activeEval
          ? t(
              lang,
              `${llmReward.gradeZh}（${activeEval.score}分）！`,
              `${llmReward.gradeEn} (${activeEval.score}/100)!`
            )
          : res.accent_penalty
            ? res.spoken_lang === 'english'
              ? t(lang, '英语直念 · 得分与金币对半！', 'English: Half Score & Coins!')
              : t(lang, '普通话直念 · 得分与金币对半！', 'Mandarin: Half Score & Coins!')
            : t(lang, '完成沟通奖励！', 'Order Completed!')
      );
      if (chapter.chapter_id === 'ch2_market') {
        setPriceRevealed(true);
        // Out-of-town Mandarin/English accent does NOT get a wet-market discount!
        const mildCost = res.accent_penalty
          ? currentPrice
          : Math.max(0, currentPrice - (sweetTalkBuff ? 7 : 4));
        setCurrentPrice(mildCost);
        if (round?.item_zh) {
          setBoughtItems((prev) => (prev.includes(round.item_zh!) ? prev : [...prev, round.item_zh!]));
          setBudgetLeft((b) => Math.max(0, b - mildCost));
        }
      }
      // BUG-28: Play customer's polite Cantonese thank-you voice, then fade out and bring in next customer
      if (autoNextTimerRef.current !== null) window.clearTimeout(autoNextTimerRef.current);
      const scheduleAdvanceT2 = (delayMs: number) => {
        if (autoNextTimerRef.current !== null) window.clearTimeout(autoNextTimerRef.current);
        autoNextTimerRef.current = window.setTimeout(() => {
          setCustomerPhase('leaving');
          autoNextTimerRef.current = window.setTimeout(() => {
            nextRoundRef.current();
          }, 520);
        }, delayMs);
      };
      if (thanksAudioUrl && profile.sfx_volume > 0) {
        let advanced = false;
        const triggerAfterVoice = () => {
          if (advanced) return;
          advanced = true;
          scheduleAdvanceT2(450);
        };
        playManagedVoiceAudio(thanksAudioUrl, profile.sfx_volume, {
          force: true,
          onEnd: triggerAfterVoice,
        });
        autoNextTimerRef.current = window.setTimeout(triggerAfterVoice, 7500);
      } else {
        scheduleAdvanceT2(1550);
      }
    } else {
      // BUG-50 / BUG-61: Strictly per-word independent threshold-gated Mishear CG matching.
      // Only trigger & mark THIS word's mishear scene when Jev (> 0.7/n) or text rules match THIS word!
      const localMatch =
        res.mode !== 'mock_tier'
          ? matchMishearScene(res.recognized_text || '', {
              chapterId: chapter.chapter_id,
              targetCardId: targetCard?.card_id,
            })
          : null;
      const mishearCardId =
        res.mishear_cg_triggered && res.mishear_cg_card_id
          ? res.mishear_cg_card_id
          : localMatch && (!targetCard?.card_id || localMatch.cardId === targetCard.card_id)
            ? localMatch.cardId
            : '';

      const nextT3Count = roundT3Count + 1;
      setRoundT3Count(nextT3Count);
      if (nextT3Count >= 2 && targetCard) {
        setAntiStuckNotice(true);
      }

      if (mishearCardId && MISHEAR_CG_MAP[mishearCardId]) {
        playSfx('panic', profile.sfx_volume);
        setRescueTimer(4);
        const shouldOpenCg =
          profile.role === 'developer' ||
          (!profile.mishear_history.includes(mishearCardId) &&
            !seenMishearLocalRef.current.has(mishearCardId));
        if (shouldOpenCg) {
          seenMishearLocalRef.current.add(mishearCardId);
          setActiveMishearCgId(mishearCardId);
        } else if (targetCard?.audio_url) {
          // Even when the mishear CG was already seen before, play the standard Cantonese pronunciation once!
          playCardAudio(targetCard.audio_url, targetCard.word_yue, profile.sfx_volume, true);
        }
        onRecordMishear(mishearCardId);
        // BUG-17: Deduplicate identical mishear lines!
        const joke =
          MISHEAR_CG_MAP[mishearCardId]?.mishearGagZh ||
          res.misheard_joke ||
          targetCard?.word_yue ||
          mishearCardId;
        setMishears((prev) => (prev.includes(joke) ? prev : [...prev, joke]));
      } else {
        // Wrong pronunciation / Mandarin / unrecognized -> gentle confused reaction, THEN auto-play standard Cantonese pronunciation ONCE!
        playSfx('unsure', profile.sfx_volume);
        setLiuState('liu_unsure');
        setVendorExpr('confused');
        const activeNpcId = currentNpc?.npc_id || round?.npc_id || 'npc_mama';
        playManagedVoiceAudio(getNpcConfusedAudioUrl(activeNpcId), profile.sfx_volume, {
          force: true,
          onEnd: () => {
            if (targetCard?.audio_url) {
              playCardAudio(targetCard.audio_url, targetCard.word_yue, profile.sfx_volume, true);
            }
          },
        });
      }
      if (chapter.chapter_id === 'ch2_market') {
        setPriceRevealed(true);
        setTouristStampOn(true);
        setVendorExpr('confused');
        setVendorMood((m) => Math.max(10, m - 30));
        setCurrentPrice((p) => Math.min(99, p + 14));
      }
      if (chapter.chapter_id === 'ch3_herbal') {
        setHerbalChaosCount((c) => c + 1);
        onUnlockAchievement('ACH_03');
      }
    }
  };

  const handleMockEval = async (tier: 1 | 2 | 3) => {
    if (!round || !targetCard || busy) return;
    setBusy(true);
    playThinkingFiller();
    try {
      const res = await evaluateVoice({
        playerId: profile.player_id,
        chapterId: chapter.chapter_id,
        roundId: round.round_id,
        targetCardId: targetCard.card_id,
        objectId: activeObjectId,
        mockTier: tier,
      });
      applyEvaluation(res, targetCard);
    } finally {
      setBusy(false);
    }
  };

  const handleTextEval = async (customText?: string) => {
    const text = (customText ?? spokenInput).trim();
    if (!round || !targetCard || !text || busy) return;
    setActiveMishearCgId(null);
    setBusy(true);
    playThinkingFiller();
    try {
      const res = await evaluateVoice({
        playerId: profile.player_id,
        chapterId: chapter.chapter_id,
        roundId: round.round_id,
        targetCardId: targetCard.card_id,
        objectId: activeObjectId,
        isRetention: leavingWarning,
        spokenText: text,
      });
      if (!customText) setSpokenInput('');
      applyEvaluation(res, targetCard);
    } finally {
      setBusy(false);
    }
  };

  const finishAndSubmitRecording = useCallback(async () => {
    if (!round || !targetCard) return;
    setBusy(true);
    try {
      // IMPORTANT: stopRecording() FIRST (which releases mic & unmutes), THEN play thinking filler so zero NPC voice leaks into mic!
      const rec = await stopRecording();
      if (rec.noiseRejected && !rec.spokenText) {
        setLiuState('liu_unsure');
        playSfx('unsure', profile.sfx_volume);
        setLastResult({
          score: 0,
          tier: 3,
          recognized_text: '',
          recognized_jyutping: '',
          misheard_joke: null,
          liu_state: 'liu_unsure',
          liu_reply_yue: `检测到持续环境噪音干扰（要求 0 噪音环境开麦）！请保持安静并靠近麦克风再念「${targetCard.word_yue}」！`,
          liu_reply_en: `High background noise detected! Please keep a quiet (0-noise) space and speak "${targetCard.word_yue}" again!`,
          needs_rescue: false,
          rescue_keywords: [],
        });
        return;
      }
      playThinkingFiller();
      const res = await evaluateVoice({
        playerId: profile.player_id,
        chapterId: chapter.chapter_id,
        roundId: round.round_id,
        targetCardId: targetCard.card_id,
        objectId: activeObjectId,
        isRetention: leavingWarning,
        audioBlob: rec.audioBlob,
        spokenText: rec.spokenText,
        avgRms: rec.avgRms,
        useLlmPrecision: Boolean(profile.llm_precision_mode),
      });
      applyEvaluation(res, targetCard);
    } finally {
      setBusy(false);
    }
  }, [round, targetCard, stopRecording, profile.player_id, profile.llm_precision_mode, chapter.chapter_id, activeObjectId, leavingWarning]);

  const finishSubmitRef = useRef(finishAndSubmitRecording);
  finishSubmitRef.current = finishAndSubmitRecording;

  const handleMicToggle = async () => {
    if (!round || !targetCard || busy) return;
    if (spotlightStep === 3) {
      completeSpotlightGuide();
    }
    if (!recording) {
      setActiveMishearCgId(null);
      setLiuState('liu_listen');
      // BUG-12: Auto-stop after 1.4s silence once player finishes speaking!
      // Note: startRecording() strictly silences BGM, NPC voices, standard demos & SFX before capturing audio.
      await startRecording({
        silenceMs: 1400,
        maxNoSpeechMs: 5500,
        onAutoStop: () => {
          finishSubmitRef.current();
        },
      });
      return;
    }
    await finishAndSubmitRecording();
  };

  const handleRetentionClick = () => {
    const npcVoice = currentNpc?.npc_id ? PER_NPC_CH1_VOICE[currentNpc.npc_id] : undefined;
    playAudioFile(
      npcVoice?.stay_back || '/game-assets/audio/voicebank/npc_auntie_fang/stay_back.mp3',
      profile.sfx_volume,
      true
    );
    setLeavingWarning(false);
    setTimeLeft((prev) => prev + 12);
    onUnlockAchievement('ACH_10');
  };

  // Low-patience "Let Mom Help!" rescue: Mom delivers the correct Cantonese reply in Mom's own timbre, 0 coins!
  const handleMomRescue = () => {
    if (!round || lastResult || timedOutLeave || busy) return;
    const rescue = MOM_RESCUE_LINES[round.round_id] || MOM_RESCUE_DEFAULT;
    setLeavingWarning(false);
    setFillerBubble(null);
    setMomRescuedThisRound(true);
    setLiuState('liu_unsure');
    setMorphState(activeObjectId === 'obj_bun' ? 'bloom' : 'perfect');
    setScores((prev) => [...prev, 60]);
    if (targetCard) onRecordLearnedCard(targetCard.card_id);
    setLastResult({
      score: 60,
      tier: 2,
      recognized_text: t(lang, '让阿妈出手解围（0 金币）', 'Mom stepped in to help (0 coins)'),
      recognized_jyutping: targetCard?.jyutping || '',
      misheard_joke: null,
      liu_state: 'liu_unsure',
      liu_reply_yue: `阿妈及时出手解围：「${rescue.textZh}」（本轮由阿妈代劳，不获金币）`,
      liu_reply_en: `Mom stepped in: "${rescue.textEn}" (0 coins awarded)`,
      needs_rescue: false,
      rescue_keywords: [],
      morph_state: activeObjectId === 'obj_bun' ? 'bloom' : 'perfect',
    });

    if (autoNextTimerRef.current !== null) window.clearTimeout(autoNextTimerRef.current);
    const scheduleAfterMom = (delayMs: number) => {
      if (autoNextTimerRef.current !== null) window.clearTimeout(autoNextTimerRef.current);
      autoNextTimerRef.current = window.setTimeout(() => {
        setCustomerPhase('leaving');
        autoNextTimerRef.current = window.setTimeout(() => {
          nextRoundRef.current();
        }, 520);
      }, delayMs);
    };
    if (profile.sfx_volume > 0) {
      let advanced = false;
      const doneVoice = () => {
        if (advanced) return;
        advanced = true;
        scheduleAfterMom(450);
      };
      playManagedVoiceAudio(rescue.audio, profile.sfx_volume, {
        force: true,
        onEnd: doneVoice,
      });
      autoNextTimerRef.current = window.setTimeout(doneVoice, 7000);
    } else {
      scheduleAfterMom(1800);
    }
  };

  const handleRescue = () => {
    playSfx('perfect', profile.sfx_volume);
    setRescueTimer(0);
    setActiveMishearCgId(null);
    setLiuState('liu_unsure');
    onUnlockAchievement('ACH_05');
  };

  const handlePeekFlash = () => {
    if (!targetCard) return;
    playSfx('click', profile.sfx_volume);
    registerPeekUsage();
    const zhLabel = round?.mandarin_peek || targetCard.word_yue;
    const enLabel = `${targetCard.meaning_en} (${targetCard.word_yue})`;
    const mandarin =
      lang === 'en-US'
        ? enLabel
        : lang === 'bilingual'
          ? `${zhLabel} / ${targetCard.meaning_en}`
          : zhLabel;
    const pinyin =
      lang === 'en-US'
        ? targetCard.jyutping
        : round?.pinyin_peek || targetCard.jyutping;
    const key = Date.now();
    setPeekFlash({ key, mandarin, pinyin });
    window.setTimeout(() => {
      setPeekFlash((curr) => (curr?.key === key ? null : curr));
    }, 3600);
  };

  const handleOpenZhihuHint = async () => {
    playSfx('click', profile.sfx_volume);
    setHintOpen(true);
    registerPeekUsage();
    if (!round) return;
    setHintLoading(true);
    try {
      const res = await fetchZhihuHint({
        playerId: profile.player_id,
        chapterId: chapter.chapter_id,
        query: round.symptom_zh || targetCard?.word_yue || chapter.title_zh,
        lang: profile.lang,
      });
      setHintData(res);
    } finally {
      setHintLoading(false);
    }
  };

  const handleNextRound = () => {
    if (autoNextTimerRef.current !== null) {
      window.clearTimeout(autoNextTimerRef.current);
      autoNextTimerRef.current = null;
    }
    playSfx('click', profile.sfx_volume);
    if (roundIdx + 1 < chapter.rounds.length) {
      setRoundIdx((i) => i + 1);
    } else {
      if (chapter.chapter_id === 'ch2_market' && budgetLeft >= 0 && boughtItems.length >= 2) {
        onUnlockAchievement('ACH_09');
      }
      if (chapter.chapter_id === 'ch3_herbal' && herbalChaosCount === 0) {
        onUnlockAchievement('ACH_11');
      }
      const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 70;
      const stars = avg >= 85 ? 3 : avg >= 60 ? 2 : 1;
      onFinish({
        chapterId: chapter.chapter_id,
        scores,
        stars,
        mishears: Array.from(new Set(mishears)),
        budgetLeft,
        boughtBonusDish,
      });
    }
  };

  const nextRoundRef = useRef(handleNextRound);
  nextRoundRef.current = handleNextRound;

  const handleDevInstantClear = () => {
    playSfx('perfect', profile.sfx_volume);
    awardCoins(30, t(lang, 'DEV 快捷过关', 'DEV Clear'));
    if (targetCard) onRecordLearnedCard(targetCard.card_id);
    handleNextRound();
  };

  if (!round || !targetCard) return null;

  const bgUrl =
    round.stall_bg_url ||
    (chapter.lighting_stages && chapter.lighting_stages[roundIdx]
      ? chapter.lighting_stages[roundIdx]
      : chapter.bg_url || DEFAULT_BG_MAP[chapter.chapter_id] || DEFAULT_BG_MAP.ch1_dimsum);

  const stageTitleShort =
    chapter.chapter_id === 'ch1_dimsum'
      ? t(lang, '第一关 叹早茶', 'Stage 1: Dim Sum')
      : chapter.chapter_id === 'ch2_market'
        ? t(lang, '第二关 行午市', 'Stage 2: Market')
        : t(lang, '第三关 饮凉茶', 'Stage 3: Herbal Tea');

  const lightingLabel =
    chapter.lighting_labels_zh && chapter.lighting_labels_zh[roundIdx]
      ? chapter.lighting_labels_zh[roundIdx]
      : `${chapter.time_label} ${t(lang, chapter.title_zh, chapter.title_en)}`;

  // BUG-16 & BUG-18: Resolve current Kairosoft bust portrait (normal / happy / confused) + ?v=kairo3 cache-bust
  const activeNpcPortraitUrl = (() => {
    if (!currentNpc) return '';
    const rawUrl =
      vendorExpr === 'happy' && currentNpc.portrait_happy_url
        ? currentNpc.portrait_happy_url
        : vendorExpr === 'confused' && currentNpc.portrait_confused_url
          ? currentNpc.portrait_confused_url
          : currentNpc.portrait_url;
    return rawUrl.includes('?') ? rawUrl : `${rawUrl}?v=kairo3`;
  })();

  // BUG-11: Visual Patience Meter percentage & color
  const patiencePct = Math.max(0, Math.min(100, Math.round((timeLeft / Math.max(1, maxTime)) * 100)));
  const patienceColor =
    patiencePct > 50 ? '#3bb273' : patiencePct > 24 ? '#f39c2b' : '#d94336';
  const patienceLabel =
    patiencePct > 50
      ? t(lang, '耐心充足', 'Patient')
      : patiencePct > 24
        ? t(lang, '有点着急', 'Impatient')
        : t(lang, '快走人啦!', 'Leaving!');

  const morphSpriteUrl = (() => {
    if (morphState === 'bloom') return '/game-assets/sprites/morph/bun_bloom.png';
    if (morphState === 'shrunk') return '/game-assets/sprites/morph/bun_shrunk.png';
    if (morphState === 'burnt') return '/game-assets/sprites/morph/dough_burnt.png';
    if (morphState === 'monster') return '/game-assets/sprites/morph/hargow_monster.png';
    if (morphState === 'flat') return '/game-assets/sprites/morph/pricetag_flat.png';
    if (morphState === 'inflated') return '/game-assets/sprites/morph/pricetag_huge.png';
    if (morphState === 'wings') return '/game-assets/sprites/morph/pricetag_wings.png';
    if (morphState === 'giant') return '/game-assets/sprites/morph/scallion_giant.png';
    if (morphState === 'sleepy') return '/game-assets/sprites/morph/scallion_sleepy.png';
    if (morphState === 'purple_smoke') return '/game-assets/sprites/morph/purple_smoke_monster.png';
    if (morphState === 'perfect') return targetCard.icon_url;
    if (activeObjectId === 'obj_dough') return '/game-assets/sprites/morph/dough_raw.png';
    if (activeObjectId === 'npc_uncle_bing') return '/game-assets/sprites/npc/npc_uncle_bing.png';
    return targetCard.icon_url;
  })();

  const liveMorphScaleX = recording
    ? 1 + rms * 0.28
    : morphState === 'flat'
      ? 1.2
      : morphState === 'inflated' || morphState === 'bloom'
        ? 1.22
        : 1;
  const liveMorphScaleY = recording
    ? Math.max(0.76, 1 - rms * 0.2)
    : morphState === 'flat'
      ? 0.65
      : morphState === 'giant' || morphState === 'bloom'
        ? 1.26
        : morphState === 'shrunk'
          ? 0.72
          : 1;

  const isHighFlame = recording ? rms >= 0.32 : targetCard.card_id === 'C3_04';
  const flameScaleY = recording ? 0.75 + rms * 1.35 : isHighFlame ? 1.15 : 0.75;
  const flameScaleX = recording ? 0.85 + rms * 0.65 : isHighFlame ? 1.08 : 0.85;

  const canBuyBonusDish =
    chapter.chapter_id === 'ch2_market' &&
    !boughtBonusDish &&
    boughtItems.length >= 2 &&
    budgetLeft >= (chapter.bonus_dish_cost || 12);

  return (
    <div>
      {/* BUG-20 Minimal Gameplay HUD: Stage Name + Gold Coins + Quick Peek (+ essential Settings/Back) */}
      <div className="hud-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="hud-pill">{stageTitleShort}</span>
          <span className="hud-pill" style={{ background: '#fff5dc', color: 'var(--wood-dark)' }}>
            {t(lang, `茶客 ${roundIdx + 1}/${chapter.rounds.length}`, `Guest ${roundIdx + 1}/${chapter.rounds.length}`)}
          </span>
          <span
            key={coinHudPop}
            className={`coin-hud-pill ${coinHudPop > 0 ? 'coin-pop' : ''}`}
            title={t(lang, '当前持有金币', 'Gold Coins')}
          >
            <PixelIcon name="coin" size={18} />
            {profile.coins || 0}
          </span>
          <span
            className="hud-pill"
            style={{
              borderColor: leavingWarning ? 'var(--red-alert)' : 'var(--wood-dark)',
              color: leavingWarning ? 'var(--red-alert)' : 'var(--ink)',
            }}
          >
            <PixelIcon name="clock" size={16} />
            {`${timeLeft}s`}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {profile.role === 'developer' && (
            <button className="px-btn px-btn-sm px-btn-jade" onClick={handleDevInstantClear}>
              {t(lang, 'DEV 直接拿下', 'DEV Instant Clear')}
            </button>
          )}
          <button className="px-btn px-btn-sm" onClick={handlePeekFlash}>
            <PixelIcon name="note" size={16} />
            {t(lang, '偷瞄小抄', 'Quick Peek')}
          </button>
          <button className="px-btn px-btn-sm" onClick={onOpenSettings} title={t(lang, '设置', 'Settings')}>
            <PixelIcon name="settings" size={16} />
          </button>
          <button
            className="px-btn px-btn-sm px-btn-primary"
            onClick={() => {
              playSfx('click', profile.sfx_volume);
              stopAllVoiceAudio();
              setPaused(true);
            }}
            title={t(lang, '暂停游戏', 'Pause')}
          >
            ⏸ {t(lang, '暂停', 'Pause')}
          </button>
          <button
            className="px-btn px-btn-sm"
            onClick={() => {
              stopAllVoiceAudio();
              onExit();
            }}
            title={t(lang, '返回选关', 'Back')}
          >
            ←
          </button>
        </div>
      </div>

      {/* 1. Chapter Opening Multi-Turn Portrait Story Cutscene (BUG-09: Locals=Cantonese, Liu=Mandarin, Player translates!) */}
      {showChapterIntro && storyTurns.length > 0 ? (
        <div
          className="stage-viewport pixel-img stage-bg-transition"
          style={{
            backgroundImage: `url(${bgUrl})`,
            minHeight: 460,
            maxHeight: 540,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: 16,
          }}
        >
          <div className="stage-overlay-dim" />
          <div style={{ position: 'relative', zIndex: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="hud-pill">
              {lightingLabel}，{t(lang, `剧情对话 (${storyIdx + 1}/${storyTurns.length})`, `Story (${storyIdx + 1}/${storyTurns.length})`)}
            </span>
            <button
              className="px-btn px-btn-sm"
              onClick={() => {
                stopAllVoiceAudio();
                playSfx('click', profile.sfx_volume);
                storyTurns.forEach((turn) => onRecordMetNpc(turn.speaker_id));
                setShowChapterIntro(false);
              }}
            >
              {t(lang, '跳过对话 »', 'Skip Story »')}
            </button>
          </div>

          <div className="rpg-dialogue-wrap-bottom rpg-customer-enter" key={`story-${storyIdx}`} style={{ zIndex: 10 }}>
            {storyTurns[storyIdx].speaker_id?.startsWith('liu') || storyTurns[storyIdx].portrait_url.includes('/sprites/liu/') ? (
              <LiuAvatar
                pose={
                  (['liu_idle', 'liu_listen', 'liu_success', 'liu_unsure', 'liu_panic', 'liu_proud'].find((p) =>
                    storyTurns[storyIdx].portrait_url.includes(p)
                  ) as LiuState) || 'liu_unsure'
                }
                equippedOutfit={profile.equipped_outfit}
                equippedHat={profile.equipped_hat}
                height={162}
                className="rpg-bust-stand-lg rpg-bust-waiting"
                alt={storyTurns[storyIdx].speaker_name_zh}
              />
            ) : (
              <img
                src={`${storyTurns[storyIdx].portrait_url}${storyTurns[storyIdx].portrait_url.includes('?') ? '' : '?v=kairo3'}`}
                alt={storyTurns[storyIdx].speaker_name_zh}
                className="pixel-img rpg-bust-stand-lg rpg-bust-waiting"
              />
            )}
            <div className="rpg-dialogue-box-story">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8, flexWrap: 'wrap' }}>
                <span className="rpg-speaker-tag">
                  {t(lang, storyTurns[storyIdx].speaker_name_zh, storyTurns[storyIdx].speaker_name_en)}
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  {storyIdx === storyTurns.length - 1 && (
                    <button
                      className="px-btn px-btn-sm px-btn-zhihu"
                      onClick={() => {
                        playSfx('click', profile.sfx_volume);
                        // BUG-25: Ch1 story mentions 叩指礼 -> directly open C1_04 (饮茶·叩指礼), never 虾饺!
                        if (chapter.chapter_id === 'ch1_dimsum') {
                          handlePreviewToastCard('C1_04');
                        } else if (hotEvent) {
                          setHotEventOpen(true);
                        }
                      }}
                    >
                      <PixelIcon name="zhihu" size={14} />
                      {t(lang, '知乎锦囊', 'Zhihu Tip')}
                    </button>
                  )}
                  {storyTurns[storyIdx].audio_url && (
                    <button
                      className="px-btn px-btn-sm"
                      onClick={() => playAudioFile(storyTurns[storyIdx].audio_url!, profile.sfx_volume, true)}
                    >
                      <PixelIcon name="speaker" size={14} />
                    </button>
                  )}
                </div>
              </div>
              <p style={{ margin: '0 0 12px', fontSize: 18, fontWeight: 800, lineHeight: 1.65, whiteSpace: 'pre-line' }}>
                {storyTurns[storyIdx].is_cantonese_speaker
                  ? lang === 'zh-CN'
                    ? storyTurns[storyIdx].text_zh
                    : `${storyTurns[storyIdx].text_zh}\n${storyTurns[storyIdx].text_en}`
                  : t(lang, storyTurns[storyIdx].text_zh, storyTurns[storyIdx].text_en, '\n')}
              </p>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div>
                  {chapter.chapter_id === 'ch1_dimsum' && storyIdx === storyTurns.length - 1 && (
                    <ZhihuTipCollectPill
                      tipId="ZH_01"
                      collectedTips={profile.collected_zhihu_tips}
                      lang={lang}
                      sfxVolume={profile.sfx_volume}
                      onCollect={onCollectZhihuTip}
                      compact
                    />
                  )}
                </div>
                {storyIdx < storyTurns.length - 1 ? (
                  <button
                    className="px-btn px-btn-primary px-btn-sm"
                    onClick={() => {
                      playSfx('click', profile.sfx_volume);
                      onRecordMetNpc(storyTurns[storyIdx].speaker_id);
                      setStoryIdx((i) => i + 1);
                    }}
                  >
                    {t(lang, '下一句 →', 'Next →')}
                  </button>
                ) : (
                  <button
                    className="px-btn px-btn-jade"
                    onClick={() => {
                      stopAllVoiceAudio();
                      playSfx('click', profile.sfx_volume);
                      storyTurns.forEach((turn) => onRecordMetNpc(turn.speaker_id));
                      setShowChapterIntro(false);
                    }}
                  >
                    <PixelIcon name="play" size={16} />
                    {mamaDemoSteps.length > 0
                      ? t(lang, '看阿妈示范买菜 →', "Watch Mom's Demo →")
                      : t(lang, '正式开档！', 'Start Playing!')}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : showMamaDemo && mamaDemoSteps.length > 0 ? (
        /* BUG-16: Chapter 2 Host Family Mom Full Market Walkthrough + Teachable Phrase Cards! */
        <div
          className="stage-viewport pixel-img stage-bg-transition"
          style={{
            backgroundImage: `url(/game-assets/sprites/bg/bg_ch2_veg.jpg)`,
            minHeight: 460,
            maxHeight: 540,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: 16,
          }}
        >
          <div className="stage-overlay-dim" />
          <div style={{ position: 'relative', zIndex: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="hud-pill">
              {t(lang, `阿妈实战示范 · 街市买菜完整流程 (${mamaDemoIdx + 1}/${mamaDemoSteps.length})`, `Mom's Market Walkthrough (${mamaDemoIdx + 1}/${mamaDemoSteps.length})`)}
            </span>
            <button
              className="px-btn px-btn-sm"
              onClick={() => {
                stopAllVoiceAudio();
                chapter.cards.forEach((c) => onRecordLearnedCard(c.card_id));
                setShowMamaDemo(false);
              }}
            >
              {t(lang, '看懂了，换我来买 »', 'Got it, My Turn »')}
            </button>
          </div>

          <div className="rpg-dialogue-wrap-bottom rpg-customer-enter" key={`mama-${mamaDemoIdx}`} style={{ zIndex: 10 }}>
            <img
              src={`${mamaDemoSteps[mamaDemoIdx].portrait_url}${mamaDemoSteps[mamaDemoIdx].portrait_url.includes('?') ? '' : '?v=kairo3'}`}
              alt={mamaDemoSteps[mamaDemoIdx].speaker_name_zh}
              className="pixel-img rpg-bust-stand-lg rpg-bust-waiting"
            />
            <div className="rpg-dialogue-box-story" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div>
                <div style={{ marginBottom: 6 }}>
                  <span className="rpg-speaker-tag">
                    {t(lang, mamaDemoSteps[mamaDemoIdx].speaker_name_zh, mamaDemoSteps[mamaDemoIdx].speaker_name_en)}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: 18, fontWeight: 800, lineHeight: 1.6, whiteSpace: 'pre-line' }}>
                  {mamaDemoSteps[mamaDemoIdx].is_cantonese_speaker
                    ? lang === 'zh-CN'
                      ? mamaDemoSteps[mamaDemoIdx].text_zh
                      : `${mamaDemoSteps[mamaDemoIdx].text_zh}\n${mamaDemoSteps[mamaDemoIdx].text_en}`
                    : t(lang, mamaDemoSteps[mamaDemoIdx].text_zh, mamaDemoSteps[mamaDemoIdx].text_en, '\n')}
                </p>
              </div>

            {/* Teachable Phrase Cards popped up during Mom's demo -> Collect or Preview! */}
            {mamaDemoSteps[mamaDemoIdx].teach_cards && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', padding: '8px 10px', background: '#fff9eb', border: '2px dashed var(--wood-light)' }}>
                <span style={{ fontSize: 12, fontWeight: 900, color: 'var(--wood-dark)' }}>
                  {t(lang, '弹出街市短语学习卡（已收录至锦囊，可点预览）：', 'New Phrase Cards (Added to Pocket):')}
                </span>
                {mamaDemoSteps[mamaDemoIdx].teach_cards!.map((cid) => {
                  const cardObj = chapter.cards.find((c) => c.card_id === cid);
                  if (!cardObj) return null;
                  return (
                    <div key={cid} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <button
                        className="px-btn px-btn-sm px-btn-primary"
                        onClick={() => handleEavesdropCollect(cardObj)}
                      >
                        <PixelIcon name="speaker" size={14} />
                        {cardObj.word_yue} ({cardObj.jyutping})
                      </button>
                      <button
                        className="px-btn px-btn-sm"
                        onClick={() => handlePreviewToastCard(cid)}
                      >
                        {t(lang, '预览', 'Preview')}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              {mamaDemoIdx < mamaDemoSteps.length - 1 ? (
                <button
                  className="px-btn px-btn-primary px-btn-sm"
                  onClick={() => {
                    playSfx('click', profile.sfx_volume);
                    setMamaDemoIdx((i) => i + 1);
                  }}
                >
                  {t(lang, '下一步示范 →', 'Next Tip →')}
                </button>
              ) : (
                <button
                  className="px-btn px-btn-jade"
                  onClick={() => {
                    stopAllVoiceAudio();
                    playSfx('click', profile.sfx_volume);
                    setShowMamaDemo(false);
                  }}
                >
                  <PixelIcon name="play" size={16} />
                  {t(lang, '轮到我们上场买菜！', 'Start Bargaining!')}
                </button>
              )}
            </div>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Center Interactive Close-up Pixel Stage */}
          <div
            className="stage-viewport pixel-img stage-bg-transition"
            style={{ backgroundImage: `url(${bgUrl})` }}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const pct = ((e.clientX - rect.left) / rect.width) * 100;
              setLiuX(Math.min(82, Math.max(26, Math.round(pct))));
            }}
          >
            <div className="stage-overlay-dim" />
            {(liuState === 'liu_panic' || morphState === 'purple_smoke') && <div className="purple-chaos-fx" />}
            {windowGlowKey > 0 && <div key={windowGlowKey} className="manchurian-glow-fx" />}
            {chapter.chapter_id === 'ch3_herbal' && morphState === 'perfect' && <div className="golden-steam-fx" />}

            {teaPourFxKey > 0 && (
              <svg key={teaPourFxKey} className="tea-pour-arc" viewBox="0 0 110 70">
                <path d="M10 14 Q 58 2, 92 56" fill="none" stroke="#e39d3b" strokeWidth="6" strokeDasharray="6 4" />
                <circle cx="92" cy="58" r="7" fill="#ffde7a" />
                <circle cx="80" cy="54" r="3" fill="#fff6e2" />
                <circle cx="101" cy="52" r="3" fill="#fff6e2" />
              </svg>
            )}

            {peekFlash && (
              <div key={peekFlash.key} className="peek-flash">
                <div style={{ fontSize: 12, fontWeight: 900, color: 'var(--jade-dark)', letterSpacing: 1 }}>
                  {peekFlash.pinyin}
                </div>
                <div style={{ fontSize: 24, fontWeight: 900, color: 'var(--ink)' }}>
                  {peekFlash.mandarin}
                </div>
              </div>
            )}

            {/* Collect confirmation micro-banner */}
            {collectNotice && (
              <div className="peek-flash" style={{ top: 14, background: '#e7f9ee', borderColor: 'var(--jade-dark)' }}>
                <div style={{ fontSize: 12, fontWeight: 900, color: 'var(--jade-dark)' }}>{collectNotice}</div>
              </div>
            )}

            {/* BUG-19: Floating Gold Coins++ Celebration VFX upon completing a customer's request! */}
            {coinBurst && (
              <div key={coinBurst.key} className="coin-burst-layer">
                <div className="coin-spark-row">
                  <span className="coin-spark-item" style={{ animationDelay: '0ms' }}>
                    <PixelIcon name="coin" size={24} />
                  </span>
                  <span className="coin-spark-item" style={{ animationDelay: '90ms' }}>
                    <PixelIcon name="coin" size={28} />
                  </span>
                  <span className="coin-spark-item" style={{ animationDelay: '180ms' }}>
                    <PixelIcon name="coin" size={24} />
                  </span>
                </div>
                <div className="coin-burst-badge">
                  <PixelIcon name="coin" size={20} />
                  <span>+{coinBurst.amount} {t(lang, '金币!', 'COINS!')}</span>
                </div>
                <div
                  style={{
                    marginTop: 4,
                    background: 'rgba(36, 22, 12, 0.82)',
                    color: '#ffefad',
                    padding: '2px 10px',
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: 900,
                  }}
                >
                  {coinBurst.label}
                </div>
              </div>
            )}

            {/* BUG-16: Mom's Cantonese scolding box when player peeks too many times! */}
            {momScoldToast && (
              <div
                className="rpg-dialogue-box rpg-customer-enter"
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: 14,
                  transform: 'translateX(-50%)',
                  zIndex: 18,
                  display: 'flex',
                  gap: 10,
                  alignItems: 'center',
                  background: 'rgba(255, 243, 224, 0.94)',
                  borderColor: 'var(--red-alert)',
                  padding: '10px 14px',
                  maxWidth: 420,
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <img
                  src="/game-assets/sprites/npc/npc_mama.png?v=kairo3"
                  alt="Mom"
                  className="pixel-img"
                  style={{ width: 64, height: 64, objectFit: 'contain', flexShrink: 0 }}
                />
                <div>
                  <div style={{ fontSize: 12, fontWeight: 900, color: 'var(--red-alert)' }}>
                    西关阿妈吐槽（偷看太多啦！）
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 900 }}>
                    「哎呀！呢个都要偷睇？！阿妈头先先教完你㗎，自己讲一次啦！」
                  </div>
                </div>
              </div>
            )}

            {/* BUG-32: Chapter 3 Stove Flame Easter Egg Banner */}
            {flameEggMsg && (
              <div className="peek-flash" style={{ top: 14, background: '#fff0d6', borderColor: '#d94336' }}>
                <div style={{ fontSize: 12, fontWeight: 900, color: '#b93118' }}>{flameEggMsg}</div>
              </div>
            )}

            {/* BUG-18, BUG-19, BUG-24, BUG-27, BUG-28: Cutout Kairosoft Bust ABOVE Translucent Rounded Box + Auto Enter/Leave! */}
            <div
              key={`cust-${round.round_id}`}
              data-guide="customer-demand"
              className={`rpg-dialogue-wrap ${customerPhase === 'leaving' ? 'rpg-customer-leave' : 'rpg-customer-enter'}`}
              style={{
                position: 'absolute',
                left: 14,
                top: 8,
                zIndex: 8,
                width: 'min(495px, 66%)',
                paddingTop: 22,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {currentNpc && (
                <div
                  className={`rpg-bust-stand ${!lastResult || lastResult.tier === 3 ? 'rpg-bust-waiting' : ''}`}
                >
                  <img
                    src={activeNpcPortraitUrl}
                    alt={currentNpc.name_zh}
                    className="pixel-img"
                    style={{
                      width: 118,
                      height: 118,
                      objectFit: 'contain',
                      filter:
                        uncleBingBlush || vendorExpr === 'happy'
                          ? 'drop-shadow(0 0 8px rgba(255, 130, 165, 0.8))'
                          : undefined,
                    }}
                  />
                  {morphState === 'purple_smoke' && (
                    <img
                      src="/game-assets/sprites/morph/npc_soul_out.png"
                      alt="Soul Out"
                      className="pixel-img soul-float"
                    />
                  )}
                </div>
              )}

              <div className="rpg-dialogue-box" style={{ padding: '10px 14px 10px 134px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 4, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span className="rpg-speaker-tag">
                      {currentNpc
                        ? t(lang, currentNpc.name_zh, currentNpc.name_en)
                        : t(lang, round.customer_name_zh, round.customer_name_en)}
                    </span>
                    {!lastResult || lastResult.tier === 3 ? (
                      <span className="rpg-waiting-pill">
                        {timedOutLeave
                          ? t(lang, '等太久离开啦！', 'Walked away!')
                          : t(lang, '等候中...', 'Waiting...')}
                      </span>
                    ) : momRescuedThisRound ? (
                      <span className="rpg-waiting-pill" style={{ background: '#fff2cc', color: '#6b3700', borderColor: '#c97a16', animation: 'none' }}>
                        {t(lang, '阿妈出手解围（0 金币）', 'Mom Helped (0 Coins)')}
                      </span>
                    ) : (
                      <span className="rpg-waiting-pill" style={{ background: '#dff7e8', color: '#154c3b', borderColor: '#27735a', animation: 'none' }}>
                        {t(lang, '好嘢！满意！', 'Happy!')}
                      </span>
                    )}
                  </div>
                  <button
                    className="px-btn px-btn-sm"
                    style={{ padding: '2px 7px' }}
                    onClick={() => {
                      const npcVoice = currentNpc?.npc_id ? PER_NPC_CH1_VOICE[currentNpc.npc_id] : undefined;
                      if (momRescuedThisRound) {
                        const rescue = MOM_RESCUE_LINES[round.round_id] || MOM_RESCUE_DEFAULT;
                        playAudioFile(rescue.audio, profile.sfx_volume, true);
                      } else if (lastResult && lastResult.tier <= 2 && npcVoice) {
                        const thanksUrl =
                          round?.requires_knock_bonus && npcVoice.thanks_tea
                            ? npcVoice.thanks_tea
                            : npcVoice.thanks;
                        playAudioFile(thanksUrl, profile.sfx_volume, true);
                      } else if (leavingWarning && npcVoice) {
                        playAudioFile(npcVoice.walk_away, profile.sfx_volume, true);
                      } else if (round.request_audio_url) {
                        playAudioFile(round.request_audio_url, profile.sfx_volume, true);
                      }
                    }}
                    title={t(lang, '重听粤语', 'Replay Cantonese')}
                  >
                    <PixelIcon name="speaker" size={14} />
                  </button>
                </div>

                {/* BUG-27: Satisfied customer responds warmly with polite Cantonese gratitude instead of repeating waiting/filler text! */}
                <div style={{ fontSize: 12, fontWeight: 800, lineHeight: 1.45 }}>
                  {lastResult && lastResult.tier <= 2
                    ? currentNpc?.npc_id && PER_NPC_CH1_VOICE[currentNpc.npc_id]
                      ? round?.requires_knock_bonus && PER_NPC_CH1_VOICE[currentNpc.npc_id].thanks_tea_text
                        ? PER_NPC_CH1_VOICE[currentNpc.npc_id].thanks_tea_text
                        : PER_NPC_CH1_VOICE[currentNpc.npc_id].thanks_text
                      : currentNpc?.npc_id === 'npc_bro_ming'
                        ? '得嘞！好嘴甜，即刻同你斩份最靓嘅猪骨！'
                        : currentNpc?.npc_id === 'npc_auntie_fang'
                          ? '好嘞！新鲜菜心同你包好，下次再帮衬吖！'
                          : currentNpc?.npc_id === 'npc_grandpa_herb'
                            ? '啱晒火候！呢碗凉茶够晒正气，饮得！'
                            : currentNpc?.npc_id === 'npc_sz_student'
                              ? '正呀！饮完即刻下火，多谢晒你哋！'
                              : '好嘢！热辣辣上台，唔该晒靓仔！'
                    : fillerBubble
                      ? fillerBubble
                      : leavingWarning
                        ? (currentNpc?.npc_id && PER_NPC_CH1_VOICE[currentNpc.npc_id]?.walk_away_text) ||
                          '唉，等咁耐，算啦我唔买啦，行先！'
                        : round.customer_line_zh}
                </div>
                {lang !== 'zh-CN' && !fillerBubble && (
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                    {lastResult && lastResult.tier <= 2
                      ? 'Awesome! Thank you so much!'
                      : leavingWarning
                        ? "Taking too long—I'm leaving!"
                        : round.customer_line_en}
                  </div>
                )}

                {/* BUG-11: Customer Visual Patience Meter! */}
                <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 12, fontWeight: 900, color: patienceColor, whiteSpace: 'nowrap' }}>
                    {t(lang, '耐心值', 'Patience')} · {patienceLabel}
                  </span>
                  <div className="meter-track" style={{ flex: 1, height: 10 }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${patiencePct}%`,
                        background: patienceColor,
                        transition: 'width 0.35s linear, background 0.35s ease',
                      }}
                    />
                  </div>
                </div>

                {round.symptom_zh && !fillerBubble && (
                  <div style={{ fontSize: 12, color: 'var(--red-alert)', marginTop: 4, fontWeight: 700 }}>
                    {t(lang, round.symptom_zh, round.symptom_en || '')}
                  </div>
                )}
              </div>
            </div>

            {/* Interactive Morphable Object on Counter/Stage */}
            <div
              className="morph-hotspot selected"
              style={{ left: '36%', bottom: '12%' }}
              onClick={(e) => {
                e.stopPropagation();
                if (morphState === 'giant') {
                  handlePullScallionToBackpack();
                  return;
                }
                playSfx('click', profile.sfx_volume);
                if (chapter.chapter_id === 'ch1_dimsum') handleKnock();
                else {
                  onRecordHeardCard(targetCard.card_id);
                  playCardAudio(targetCard.audio_url, targetCard.word_yue, profile.sfx_volume);
                }
              }}
            >
              <div style={{ position: 'relative', display: 'inline-block' }}>
                {chapter.chapter_id === 'ch3_herbal' && (
                  <img
                    src={
                      isHighFlame
                        ? '/game-assets/sprites/morph/flame_orange.png'
                        : '/game-assets/sprites/morph/flame_blue.png'
                    }
                    alt="Stove Flame"
                    className="pixel-img stove-flame-actor"
                    style={{
                      width: 68,
                      height: 68,
                      transform: `translateX(-50%) scale(${flameScaleX}, ${flameScaleY})`,
                    }}
                  />
                )}

                <img
                  src={morphSpriteUrl}
                  alt="Interactive Object"
                  className={`pixel-img ${chapter.chapter_id === 'ch3_herbal' && recording && rms >= 0.4 ? 'pot-lid-bounce' : ''}`}
                  style={{
                    width: 96,
                    height: 96,
                    objectFit: 'contain',
                    position: 'relative',
                    zIndex: 6,
                    transform: `scale(${liveMorphScaleX}, ${liveMorphScaleY})`,
                    transition: 'transform 0.12s ease',
                  }}
                />

                {touristStampOn && chapter.chapter_id === 'ch2_market' && (
                  <img
                    src="/game-assets/sprites/morph/tourist_stamp.png"
                    alt="Tourist Price x2"
                    className="pixel-img tourist-stamp-slam"
                    style={{ width: 92, height: 40 }}
                  />
                )}
              </div>

              <span className="morph-label">
                {chapter.chapter_id === 'ch2_market'
                  ? morphState === 'giant'
                    ? t(lang, '点我拔巨葱放进背包！', 'Click to Pack Giant Scallion!')
                    : morphState === 'wings'
                      ? t(lang, `价签长出爱心翅膀！¥${currentPrice}`, `Heart Wings! ¥${currentPrice}`)
                      : morphState === 'sleepy'
                        ? t(lang, '小葱被细火哄睡着啦 Zzz', 'Sleepy Scallion Zzz')
                        : priceRevealed
                          ? `${round.item_zh || targetCard.word_yue} · ¥${currentPrice}`
                          : `${round.item_zh || '时蔬'} · ？？？(先问「几多钱」)`
                  : morphState === 'bloom'
                    ? t(lang, '三瓣开花叉烧包！', '3-Petal Blooming Bun!')
                    : morphState === 'shrunk'
                      ? t(lang, '缩成干瘪硬球啦！', 'Deflated Hard Bun!')
                      : morphState === 'blush'
                        ? t(lang, '炳叔害羞面红红！', 'Uncle Bing Blushed!')
                        : morphState === 'glow'
                          ? t(lang, '满洲花窗声波流光！', 'Glowing Manchurian Glass!')
                          : morphState === 'raw'
                            ? t(lang, `对着「${activeObjectId === 'obj_bun' ? '生叉烧包' : targetCard.word_yue}」发声塑形`, `Shape with Cantonese`)
                            : morphState === 'perfect'
                              ? t(lang, '完美成形！', 'Perfect Form!')
                              : morphState === 'purple_smoke'
                                ? t(lang, '紫烟怪兽出没！', 'Purple Smoke Monster!')
                                : morphState === 'monster'
                                  ? t(lang, '方砖怪饺！', 'Blocky Monster!')
                                  : morphState === 'burnt'
                                    ? t(lang, '烤焦黑炭！', 'Burnt Crisp!')
                                    : morphState === 'flat'
                                      ? t(lang, '物理压扁！', 'Squashed Flat!')
                                      : t(lang, '微微歪斜', 'A Bit Wobbly')}
              </span>
            </div>

            {/* Liu Kanshan Reaction Bubble (Mandarin / System language subtitles!) */}
            {lastResult && (
              <div
                className="speech-bubble"
                style={{
                  position: 'absolute',
                  right: 14,
                  top: 14,
                  zIndex: 8,
                  maxWidth: 315,
                  borderColor:
                    lastResult.tier === 1
                      ? 'var(--jade-mid)'
                      : lastResult.tier === 3
                        ? 'var(--red-alert)'
                        : 'var(--amber-btn-dark)',
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 900,
                    color: lastResult.accent_penalty ? '#b45309' : 'var(--wood-mid)',
                    marginBottom: 4,
                  }}
                >
                  {lastResult.combo_easter_egg
                    ? t(lang, '彩蛋互动反应！', 'Sandbox Combo!')
                    : lastResult.accent_penalty
                      ? lastResult.spoken_lang === 'english'
                        ? t(lang, `英语直念 · 得分与金币对半（${lastResult.score}分）`, `English · Half Score & Coins (${lastResult.score} pts)`)
                        : t(lang, `普通话直念 · 得分与金币对半（${lastResult.score}分）`, `Mandarin · Half Score & Coins (${lastResult.score} pts)`)
                      : lastResult.tier === 1
                        ? t(lang, '地道粤语暴击！', 'Native Cantonese Hit!')
                        : lastResult.tier === 2
                          ? t(lang, '勉强听懂，再地道点更佳~', 'Understood~ Cantonese is even better!')
                          : lastResult.mishear_cg_triggered
                            ? t(lang, '爆笑空耳大翻车！', 'Hilarious Mishear!')
                            : t(lang, '没听清楚，再念一次试试~', "Didn't catch that — try again!")}
                </div>
                <div style={{ fontSize: 12, fontWeight: 800 }}>
                  {t(lang, lastResult.liu_reply_yue, lastResult.liu_reply_en)}
                </div>
                {lastResult.misheard_joke && (
                  <div style={{ fontSize: 12, color: 'var(--red-alert)', marginTop: 4 }}>
                    {lastResult.misheard_joke}
                  </div>
                )}
                {lastResult.tier === 3 &&
                  !activeMishearCgId &&
                  lastResult.mishear_cg_triggered &&
                  lastResult.mishear_cg_card_id &&
                  MISHEAR_CG_MAP[lastResult.mishear_cg_card_id] && (
                    <button
                      className="px-btn px-btn-sm px-btn-danger"
                      style={{ marginTop: 6, fontSize: 12 }}
                      onClick={() => setActiveMishearCgId(lastResult.mishear_cg_card_id!)}
                    >
                      {t(lang, '重温空耳名场面', 'Replay Mishear CG')}
                    </button>
                  )}
              </div>
            )}

            {/* BUG-10: Card / Zhihu Toast with TWO options: 「收集起来」 vs 「现在预览（暂停计时）」! */}
            {zhihuPhoneToast && (
              <div className="zhihu-phone-toast" onClick={(e) => e.stopPropagation()}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 900, color: 'var(--zhihu-blue-dark)' }}>
                    <PixelIcon name="zhihu" size={16} />
                    {t(lang, '知乎小百科', 'Zhihu Cultural Note')}
                  </span>
                  <button
                    className="px-btn px-btn-sm"
                    style={{ padding: '1px 6px', fontSize: 12 }}
                    onClick={() => setZhihuPhoneToast(null)}
                  >
                    X
                  </button>
                </div>
                <div style={{ fontSize: 12, fontWeight: 800, lineHeight: 1.45, marginBottom: 8 }}>
                  {t(lang, zhihuPhoneToast.textZh, zhihuPhoneToast.textEn)}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    className="px-btn px-btn-sm px-btn-jade"
                    onClick={() => handleCollectToastCard(zhihuPhoneToast.cardId)}
                  >
                    <PixelIcon name="codex" size={14} />
                    {t(lang, '收集', 'Collect')}
                  </button>
                  <button
                    className="px-btn px-btn-sm px-btn-zhihu"
                    onClick={() => handlePreviewToastCard(zhihuPhoneToast.cardId)}
                  >
                    <PixelIcon name="play" size={14} />
                    {t(lang, '预览', 'Preview')}
                  </button>
                </div>
              </div>
            )}

            {backpackItems.length > 0 && (
              <div className="backpack-pill" onClick={(e) => e.stopPropagation()}>
                <PixelIcon name="trophy" size={15} />
                <span>
                  {t(lang, '随身背包：', 'Bag: ')}
                  {backpackItems.join(' · ')}
                </span>
              </div>
            )}

            {/* Walkable Pixel Liu Kanshan (wearing equipped Shop outfit & hat!) */}
            <LiuAvatar
              pose={liuState}
              equippedOutfit={profile.equipped_outfit}
              equippedHat={profile.equipped_hat}
              height="54%"
              className={`liu-actor ${
                liuState === 'liu_panic'
                  ? 'anim-panic'
                  : liuState === 'liu_success'
                    ? 'anim-success'
                    : 'anim-idle'
              }`}
              style={{ position: 'absolute', left: `${liuX}%`, right: 'auto', transform: 'translateX(-50%)' }}
            />
          </div>

          {/* Bottom Interaction & Voice Bar */}
          <div style={{ padding: 14, background: 'var(--cream-panel)' }}>
            {antiStuckNotice && (
              <div
                style={{
                  background: '#e9f9f0',
                  border: '3px solid var(--jade-mid)',
                  padding: '8px 12px',
                  marginBottom: 10,
                  fontSize: 12,
                  fontWeight: 800,
                  color: 'var(--jade-dark)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <span>
                  {t(
                    lang,
                    `翻译搭档小声示范：「${targetCard.word_yue} (${targetCard.jyutping})」——别慌，跟着再用粤语读一遍，下一句判定会自动放宽！`,
                    `Translator demo: "${targetCard.word_yue} (${targetCard.jyutping})" — take a breath and try speaking it in Cantonese!`
                  )}
                </span>
                <button className="px-btn px-btn-sm px-btn-zhihu" onClick={handleOpenZhihuHint}>
                  <PixelIcon name="zhihu" size={14} />
                  {t(lang, '触发知乎锦囊', 'Open Zhihu Tip')}
                </button>
              </div>
            )}

            {timedOutLeave && !lastResult && (
              <div
                style={{
                  background: '#ffe3e0',
                  border: '3px solid var(--red-alert)',
                  padding: '8px 12px',
                  marginBottom: 10,
                  fontWeight: 900,
                  color: 'var(--red-alert)',
                  fontSize: 12,
                }}
              >
                {t(
                  lang,
                  '耐心耗尽！客人直接转身离开啦（本轮 0 金币），马上招呼下一位…',
                  'Patience ran out! The guest walked away (0 coins)—calling the next guest...'
                )}
              </div>
            )}

            {leavingWarning && !lastResult && !timedOutLeave && (
              <div
                style={{
                  background: '#fff0d6',
                  border: '3px solid var(--amber-btn-dark)',
                  padding: '8px 12px',
                  marginBottom: 10,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10,
                }}
              >
                <span style={{ fontWeight: 900, color: 'var(--wood-dark)', fontSize: 12 }}>
                  {t(
                    lang,
                    '客人耐心见底快走人啦！可喊挽留，或「让阿妈来」解围（0 金币）！',
                    'Patience almost empty! Shout to keep them, or let Mom help (0 coins)!'
                  )}
                </span>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button className="px-btn px-btn-primary px-btn-sm" onClick={handleRetentionClick}>
                    {t(lang, '喊「等阵！唔好走住！」挽留', 'Shout "Wait!" (+12s)')}
                  </button>
                  <button className="px-btn px-btn-jade px-btn-sm" onClick={handleMomRescue}>
                    {t(lang, '让阿妈来（0 金币）', 'Let Mom Help (0 Coins)')}
                  </button>
                </div>
              </div>
            )}

            {rescueTimer > 0 && (
              <div
                style={{
                  background: '#ffe3e0',
                  border: '3px solid var(--red-alert)',
                  padding: '8px 12px',
                  marginBottom: 10,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <span style={{ fontWeight: 800, color: 'var(--red-alert)', fontSize: 12 }}>
                  {t(
                    lang,
                    `翻车急救 ${rescueTimer}s！快喊「唔好啊」救场！`,
                    `Rescue ${rescueTimer}s! Shout "M-hou!" to stop chaos!`
                  )}
                </span>
                <button className="px-btn px-btn-danger px-btn-sm" onClick={handleRescue}>
                  {t(lang, '喊「唔好啊！」救场', 'Shout "M-hou!"')}
                </button>
              </div>
            )}

            {/* BUG-29: Streamlined stage actions with crisp hover tooltips + contextual manual-collect Zhihu Tips */}
            {chapter.chapter_id === 'ch1_dimsum' && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  {round?.round_id === 'R1_01' && (
                    <ZhihuTipCollectPill
                      tipId="ZH_02"
                      collectedTips={profile.collected_zhihu_tips}
                      lang={lang}
                      sfxVolume={profile.sfx_volume}
                      onCollect={onCollectZhihuTip}
                      compact
                    />
                  )}
                  {(round?.round_id === 'R1_03' || knockCount >= 1) && (
                    <ZhihuTipCollectPill
                      tipId="ZH_01"
                      collectedTips={profile.collected_zhihu_tips}
                      lang={lang}
                      sfxVolume={profile.sfx_volume}
                      onCollect={onCollectZhihuTip}
                      compact
                    />
                  )}
                  {round?.round_id === 'R1_05' && (
                    <ZhihuTipCollectPill
                      tipId="ZH_03"
                      collectedTips={profile.collected_zhihu_tips}
                      lang={lang}
                      sfxVolume={profile.sfx_volume}
                      onCollect={onCollectZhihuTip}
                      compact
                    />
                  )}
                </div>
                <div
                  data-guide="stage-buttons"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}
                >
                  <div className="px-tooltip-wrap">
                    <button className="px-btn px-btn-sm" onClick={handleKnock}>
                      {t(lang, `叩指倒茶 (${Math.min(2, knockCount)}/2)`, `Pour & Knock (${Math.min(2, knockCount)}/2)`)}
                    </button>
                    <div className="px-tooltip-bubble">
                      {t(lang, '轻点两下敲击桌面行「叩指礼」，答谢长辈斟茶并解锁隐藏科普！', 'Click twice to tap the table in the Cantonese tea-bow ritual!')}
                    </div>
                  </div>
                  <div className="px-tooltip-wrap">
                    <button className="px-btn px-btn-sm" onClick={handleWindowPlay}>
                      {t(lang, '轻触满洲花窗', 'Glow Window')}
                    </button>
                    <div className="px-tooltip-bubble">
                      {t(lang, '轻触茶楼彩色满洲花窗，点亮西关晨光流彩！', 'Tap the Xiguan stained-glass window to shimmer sunlight!')}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {chapter.chapter_id === 'ch2_market' && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, fontSize: 12, fontWeight: 800, flexWrap: 'wrap', gap: 8 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <PixelIcon name="coin" size={15} />
                  {t(lang, `菜篮预算 ¥${budgetLeft} · 已买：${boughtItems.join('、') || '暂无'}`, `Budget ¥${budgetLeft} · Bought: ${boughtItems.join(', ') || 'None'}`)}
                  {sweetTalkBuff && (
                    <span className="dev-badge">
                      {t(lang, '嘴甜砍价 x2！', 'Sweet-Talk x2!')}
                    </span>
                  )}
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {canBuyBonusDish && (
                    <div className="px-tooltip-wrap">
                      <button className="px-btn px-btn-sm px-btn-primary" onClick={handleBuyBonusDish}>
                        {t(lang, `省钱加菜：番茄炒蛋 (¥${chapter.bonus_dish_cost || 12})`, `Bonus: Tomato & Egg (¥${chapter.bonus_dish_cost || 12})`)}
                      </button>
                      <div className="px-tooltip-bubble">
                        {t(lang, '用砍价省下的预算多买一道番茄炒蛋带回家！', 'Spend saved budget to add Tomato & Egg to dinner!')}
                      </div>
                    </div>
                  )}
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <PixelIcon name="heart" size={15} />
                    {vendorMood}%
                  </span>
                </div>
              </div>
            )}

            {chapter.chapter_id === 'ch3_herbal' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                <div className="px-tooltip-wrap" style={{ alignItems: 'center', gap: 6 }}>
                  <PixelIcon name="flame" size={18} />
                  <span style={{ fontSize: 12, fontWeight: 800, cursor: 'help' }}>
                    {t(lang, '砂锅火候', 'Stove Flame')}
                  </span>
                  <div className="px-tooltip-bubble" style={{ left: 0, right: 'auto' }}>
                    {t(lang, '开麦声量实时控制火苗：轻声细火蓝焰慢熬，大喊猛火橙焰可顶飞锅盖触发彩蛋！', 'Your voice volume controls the flame: whisper for blue simmer, shout loud to bounce the clay lid!')}
                  </div>
                </div>
                <div className="meter-track" style={{ flex: 1 }}>
                  <div className="meter-fill" style={{ width: `${Math.max(10, Math.round(rms * 100))}%` }} />
                </div>
              </div>
            )}

            {/* Main Voice Control Row (BUG-12 Auto-End Silence VAD!) */}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
              <div
                data-guide="voice-controls"
                style={{
                  display: 'flex',
                  gap: 8,
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  padding: '6px 10px',
                  border: '3px solid var(--wood-dark)',
                  background: '#fffaf0',
                  borderRadius: 6,
                }}
              >
                <button
                  className={`px-btn ${recording ? 'px-btn-danger' : 'px-btn-primary'}`}
                  disabled={busy || timedOutLeave || momRescuedThisRound}
                  onClick={handleMicToggle}
                >
                  <PixelIcon name="mic" size={18} />
                  {busy
                    ? t(lang, '街坊正在听…', 'Listening...')
                    : recording
                      ? t(lang, '收音中（停顿自动结束）', 'Listening (Auto-stops)')
                      : t(lang, '开麦用粤语说', 'Speak Cantonese')}
                </button>

                {recording && (
                  <div style={{ width: 175 }}>
                    <div className="meter-track">
                      <div
                        className="meter-fill"
                        style={{
                          width: `${Math.round(rms * 100)}%`,
                          background: ambientNoiseHigh ? 'var(--red-alert)' : undefined,
                        }}
                      />
                    </div>
                    <div
                      style={{
                        fontSize: 11,
                        color: ambientNoiseHigh ? 'var(--red-alert)' : 'var(--jade-dark)',
                        marginTop: 2,
                        fontWeight: 800,
                      }}
                    >
                      {ambientNoiseHigh
                        ? t(lang, '检测到环境噪音，请保持安静', 'Noise detected — keep quiet')
                        : liveTranscript || t(lang, '已静音隔离 · 0 噪音收音中', 'Muted · 0-Noise Mic Active')}
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', gap: 4 }}>
                  <input
                    value={spokenInput}
                    onChange={(e) => setSpokenInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleTextEval()}
                    disabled={busy || timedOutLeave || momRescuedThisRound}
                    placeholder={t(lang, '用粤语说...', 'Speak in Cantonese...')}
                    style={{ padding: '7px 10px', border: '2px solid var(--wood-dark)', width: 190 }}
                  />
                  <button
                    className="px-btn px-btn-sm"
                    disabled={busy || timedOutLeave || momRescuedThisRound}
                    onClick={() => {
                      if (spotlightStep === 3) completeSpotlightGuide();
                      handleTextEval();
                    }}
                  >
                    {t(lang, '喊出', 'Say')}
                  </button>
                </div>
              </div>

              {/* BUG-28: Satisfied customers auto-fade and advance! Only show retry/skip button if Tier 3 */}
              {lastResult && lastResult.tier === 3 && (
                <button className="px-btn px-btn-sm" onClick={handleNextRound}>
                  {roundIdx + 1 < chapter.rounds.length
                    ? t(lang, '先招呼下一位 →', 'Next Guest →')
                    : t(lang, '收档小结 →', 'Wrap Up Shift →')}
                </button>
              )}
            </div>

            {(profile.role === 'developer' || profile.fallback_mode || micError) && (
              <div
                style={{
                  marginTop: 10,
                  paddingTop: 10,
                  borderTop: '2px dashed var(--wood-light)',
                  display: 'flex',
                  gap: 8,
                  alignItems: 'center',
                  flexWrap: 'wrap',
                }}
              >
                <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--muted)' }}>
                  {profile.role === 'developer'
                    ? t(lang, 'DEV 快捷调试：', 'DEV Quick Debug:')
                    : t(lang, '场馆备用模式：', 'Venue Fallback:')}
                </span>
                <button className="px-btn px-btn-sm px-btn-jade" disabled={busy} onClick={() => handleMockEval(1)}>
                  {t(lang, '地道变形', 'Native Morph')}
                </button>
                <button className="px-btn px-btn-sm px-btn-primary" disabled={busy} onClick={() => handleMockEval(2)}>
                  {t(lang, '微歪手抖', 'Wobbly')}
                </button>
                <button className="px-btn px-btn-sm px-btn-danger" disabled={busy} onClick={() => handleMockEval(3)}>
                  {t(lang, '爆笑空耳 CG', 'Chaos Mishear CG')}
                </button>
              </div>
            )}

            {micError && (
              <div style={{ color: 'var(--red-alert)', fontSize: 12, marginTop: 6 }}>{micError}</div>
            )}
          </div>
        </>
      )}

      {/* BUG-10: In-Game Card Preview Modal (Background countdown timer PAUSED while open!) */}
      {previewCard && (
        <div
          className="modal-backdrop"
          onClick={() => {
            if (previewVideoRef.current) previewVideoRef.current.pause();
            stopAllVoiceAudio();
            setPreviewCard(null);
          }}
        >
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', marginBottom: 6 }}>
              <button
                className="px-btn px-btn-sm"
                onClick={() => {
                  if (previewVideoRef.current) previewVideoRef.current.pause();
                  stopAllVoiceAudio();
                  setPreviewCard(null);
                }}
              >
                {t(lang, '继续游戏 X', 'Resume X')}
              </button>
            </div>

            <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 10 }}>
              <img src={previewCard.icon_url} alt={previewCard.word_yue} className="pixel-img" style={{ width: 68, height: 68 }} />
              <div>
                <h3 style={{ margin: 0, fontSize: 24 }}>{previewCard.word_yue}</h3>
                <div style={{ color: 'var(--jade-dark)', fontWeight: 800 }}>
                  {previewCard.jyutping} · {previewCard.meaning_en}
                </div>
                <button
                  className="px-btn px-btn-sm px-btn-primary"
                  style={{ marginTop: 6 }}
                  onClick={() => {
                    onRecordHeardCard(previewCard.card_id);
                    playCardAudio(previewCard.audio_url, previewCard.word_yue, profile.sfx_volume);
                  }}
                >
                  <PixelIcon name="speaker" size={14} />
                  {t(lang, '听标准粤语', 'Hear Cantonese')}
                </button>
              </div>
            </div>

            {previewCard.media_clip?.video_url && (
              <div style={{ border: '3px solid var(--wood-dark)', background: '#1a120d', marginBottom: 10 }}>
                <video
                  ref={previewVideoRef}
                  src={`${previewCard.media_clip.video_url}${previewCard.media_clip.video_url.includes('?') ? '' : '?v=real4'}`}
                  controls
                  playsInline
                  style={{ width: '100%', display: 'block', aspectRatio: '16 / 9' }}
                />
              </div>
            )}

            <div className="px-card" style={{ background: '#fffdf7' }}>
              <div style={{ fontWeight: 900, color: 'var(--zhihu-blue)', fontSize: 12, marginBottom: 4 }}>
                {t(lang, '知乎文化卡说明', 'Zhihu Cultural Note')}
              </div>
              <p style={{ margin: '0 0 6px', fontSize: 12, lineHeight: 1.55 }}>{previewCard.zhihu_lore_zh}</p>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>{previewCard.zhihu_lore_en}</p>
            </div>
          </div>
        </div>
      )}

      {/* Zhihu Hint Modal */}
      {hintOpen && (
        <div className="modal-backdrop" onClick={() => setHintOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h3 style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <PixelIcon name="zhihu" size={20} />
                {t(lang, '知乎文化锦囊', 'Zhihu Cultural Hint')}
              </h3>
              <button className="px-btn px-btn-sm" onClick={() => setHintOpen(false)}>
                X
              </button>
            </div>
            {hintLoading ? (
              <p>{t(lang, '正在检索知乎锦囊…', 'Querying Zhihu...')}</p>
            ) : hintData ? (
              <div className="px-card">
                {lang !== 'en-US' && (
                  <p style={{ margin: '0 0 8px 0', fontWeight: 700 }}>{hintData.answer_zh}</p>
                )}
                {lang !== 'zh-CN' && (
                  <p style={{ margin: '0 0 10px 0', fontSize: 12, fontWeight: lang === 'en-US' ? 700 : 500, color: lang === 'en-US' ? 'var(--ink)' : 'var(--muted)' }}>
                    {hintData.answer_en}
                  </p>
                )}
                {hintData.zhihu_url && (
                  <a
                    href={hintData.zhihu_url}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => onUnlockAchievement('ACH_08')}
                    className="px-btn px-btn-zhihu px-btn-sm"
                  >
                    {t(lang, '查看知乎原讨论 ↗', 'Read on Zhihu ↗')}
                  </a>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* ZH-06: Today's Zhihu Hot-Topic Regular Guest Modal */}
      {hotEventOpen && hotEvent && (
        <div className="modal-backdrop" onClick={() => setHotEventOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h3 style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <PixelIcon name="zhihu" size={20} />
                {t(lang, '今日知乎热榜 · 特别熟客彩蛋', "Today's Zhihu Hot-Topic Guest")}
              </h3>
              <button className="px-btn px-btn-sm" onClick={() => setHotEventOpen(false)}>
                X
              </button>
            </div>
            <div className="px-card" style={{ background: '#f2f7ff', borderColor: 'var(--zhihu-blue-dark)' }}>
              <div style={{ fontSize: 12, fontWeight: 900, color: 'var(--zhihu-blue)', marginBottom: 4 }}>
                {hotEvent.source === 'zhihu_live' ? 'LIVE ZHIHU HOT LIST' : 'ZHIHU BAY AREA HOT TOPIC'}
              </div>
              <div style={{ fontSize: 18, fontWeight: 900, marginBottom: 8 }}>
                「{t(lang, hotEvent.topic_title_zh, hotEvent.topic_title_en)}」
              </div>
              <p style={{ margin: '0 0 12px', fontSize: 12, fontWeight: 700, lineHeight: 1.55 }}>
                {t(lang, hotEvent.guest_line_zh, hotEvent.guest_line_en)}
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <a
                  href={hotEvent.zhihu_url}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => onUnlockAchievement('ACH_08')}
                  className="px-btn px-btn-zhihu px-btn-sm"
                >
                  <PixelIcon name="zhihu" size={14} />
                  {t(lang, '去知乎围观热议 ↗', 'Join Thread on Zhihu ↗')}
                </a>
                {hotEvent.recommended_card_id && (
                  <button
                    className="px-btn px-btn-primary px-btn-sm"
                    onClick={() => {
                      setHotEventOpen(false);
                      handlePreviewToastCard(hotEvent.recommended_card_id!);
                    }}
                  >
                    {t(lang, '现在预览关联词卡', 'Preview Related Card')}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* BUG-42: Fullscreen Scenic Mishear CG Cutscene (outside .stage-viewport overflow:hidden!) */}
      {activeMishearCgId && (
        <MishearCgCutscene
          cardId={activeMishearCgId}
          lang={lang}
          sfxVolume={profile.sfx_volume}
          equippedOutfit={profile.equipped_outfit}
          equippedHat={profile.equipped_hat}
          onClose={() => setActiveMishearCgId(null)}
        />
      )}

      <GameplaySpotlightGuide
        step={spotlightStep}
        lang={lang}
        sfxVolume={profile.sfx_volume}
        onNext={() => setSpotlightStep((cur) => (cur === 1 ? 2 : cur === 2 ? 3 : null))}
        onFinish={completeSpotlightGuide}
      />

      <LlmCoachPopup
        enabled={Boolean(profile.llm_precision_mode)}
        coach={llmCoach}
        lang={lang}
        onClose={() => setLlmCoach(null)}
      />

      <PauseModal
        open={paused}
        lang={lang}
        sfxVolume={profile.sfx_volume}
        stageTitle={stageTitleShort}
        portraitUrl="/game-assets/sprites/liu/liu_idle.png"
        portraitName="刘看山"
        equippedOutfit={profile.equipped_outfit}
        equippedHat={profile.equipped_hat}
        onResume={() => setPaused(false)}
        onReturnHome={onReturnHome}
      />
    </div>
  );
};
