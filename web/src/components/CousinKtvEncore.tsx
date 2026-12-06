import React, { useCallback, useEffect, useRef, useState } from 'react';
import { LangCode } from '../types';
import { LiuAvatar } from './LiuAvatar';
import { PixelIcon } from './PixelIcon';
import { ZhihuTipCollectPill } from './ZhihuTipCollectPill';
import { playManagedVoiceAudio, playSfx, setMicAudioMute, stopAllVoiceAudio } from '../audio/sfx';
import { bgm8bit } from '../audio/bgm8bit';
import { t } from '../i18n/text';

// Classic Guangdong Folk Song 《月光光》 (Original Cantonese Folk Lyrics, 51.5s, F Major)
// Lead Vocals: Hao (npc_cousin_hao timbre via Seed-VC singing voice conversion) + warm acoustic guitar/harmonica accompaniment!
interface KtvLyricLine {
  id: string;
  startSec: number;
  endSec: number;
  sectionZh: string;
  sectionEn: string;
  lyricYue: string;
  jyutping: string;
  lyricEn: string;
  targetMidi: number;
  singAudioUrl?: string;
}

const KTV_LYRICS: KtvLyricLine[] = [
  {
    id: 'intro',
    startSec: 0,
    endSec: 7.9,
    sectionZh: '前奏 · 西关月夜口琴吉他',
    sectionEn: 'Intro · Acoustic Folk Guitar & Harmonica',
    lyricYue: '（温柔木吉他与口琴响起！阿豪拿起麦克风，准备一齐唱经典广府原歌谣《月光光》～）',
    jyutping: 'jyut6 gwong1 gwong1, ziu3 dei6 tong4 — zeon2 bei6 hoi1 coeng3!',
    lyricEn: '(Warm acoustic guitar & harmonica intro! Get ready to sing the classic Cantonese folk song "Moonlight" with Hao!)',
    targetMidi: 60,
  },
  {
    id: 'ygg_1',
    startSec: 7.9,
    endSec: 13.9,
    sectionZh: '《月光光》· 经典广府原歌谣',
    sectionEn: 'Moonlight · Traditional Cantonese Folk Song',
    lyricYue: '月光光，照地堂，',
    jyutping: 'jyut6 gwong1 gwong1, ziu3 dei6 tong4,',
    lyricEn: 'Bright moonlight shines across the courtyard,',
    targetMidi: 60,
    singAudioUrl: '/game-assets/audio/voicebank/npc_cousin_hao/ygg_sing_1.mp3',
  },
  {
    id: 'ygg_2',
    startSec: 13.9,
    endSec: 19.8,
    sectionZh: '《月光光》· 经典广府原歌谣',
    sectionEn: 'Moonlight · Traditional Cantonese Folk Song',
    lyricYue: '虾仔你乖乖瞓落床，',
    jyutping: 'haa1 zai2 nei5 gwaai1 gwaai1 fan3 lok6 cong4,',
    lyricEn: 'Little child, sleep sweetly in your bed,',
    targetMidi: 62,
    singAudioUrl: '/game-assets/audio/voicebank/npc_cousin_hao/ygg_sing_2.mp3',
  },
  {
    id: 'ygg_3',
    startSec: 19.8,
    endSec: 25.8,
    sectionZh: '《月光光》· 经典广府原歌谣',
    sectionEn: 'Moonlight · Traditional Cantonese Folk Song',
    lyricYue: '听朝阿妈要赶插秧啰，',
    jyutping: 'ting1 ziu1 aa3 maa1 jiu3 gon2 caap3 joeng1 lo3,',
    lyricEn: 'Tomorrow morning Mom goes early to plant the rice,',
    targetMidi: 65,
    singAudioUrl: '/game-assets/audio/voicebank/npc_cousin_hao/ygg_sing_3.mp3',
  },
  {
    id: 'ygg_4',
    startSec: 25.8,
    endSec: 32.2,
    sectionZh: '《月光光》· 经典广府原歌谣',
    sectionEn: 'Moonlight · Traditional Cantonese Folk Song',
    lyricYue: '阿爷睇牛佢上山岗。',
    jyutping: 'aa3 je4 tai2 ngau4 keoi5 soeng5 saan1 gong1.',
    lyricEn: 'And Grandpa herds the cattle up the hillside.',
    targetMidi: 60,
    singAudioUrl: '/game-assets/audio/voicebank/npc_cousin_hao/ygg_sing_4.mp3',
  },
  {
    id: 'ygg_hum',
    startSec: 32.2,
    endSec: 37.3,
    sectionZh: '间奏 · 温柔哼唱',
    sectionEn: 'Bridge · Gentle Folk Hum',
    lyricYue: '啊……啊……（伴着月色轻轻哼唱）',
    jyutping: 'aa3... aa3...',
    lyricEn: 'Ah... ah... (humming softly under the moonlight)',
    targetMidi: 62,
  },
  {
    id: 'ygg_5',
    startSec: 37.3,
    endSec: 43.4,
    sectionZh: '《月光光》· 温暖合唱',
    sectionEn: 'Moonlight · Warm Chorus',
    lyricYue: '虾仔你快高长大啰，',
    jyutping: 'haa1 zai2 nei5 faai3 gou1 zoeng2 daai6 lo3,',
    lyricEn: 'Little child, grow up tall and strong,',
    targetMidi: 65,
    singAudioUrl: '/game-assets/audio/voicebank/npc_cousin_hao/ygg_sing_5.mp3',
  },
  {
    id: 'ygg_6',
    startSec: 43.4,
    endSec: 51.5,
    sectionZh: '尾声 · 悠扬余韵',
    sectionEn: 'Finale · Lingering Folk Harmony',
    lyricYue: '帮手阿爷去睇牛羊。',
    jyutping: 'bong1 sau2 aa3 je4 heoi3 tai2 ngau4 joeng4.',
    lyricEn: 'To help Grandpa tend the cattle and sheep.',
    targetMidi: 60,
    singAudioUrl: '/game-assets/audio/voicebank/npc_cousin_hao/ygg_sing_6.mp3',
  },
];

const FOLLOW_LINES = KTV_LYRICS.filter((l) => Boolean(l.singAudioUrl));

// Custom crisp 16-bit pixel icons for the 4 KTV modes
const ModePixelIcon: React.FC<{ kind: 'follow' | 'duet' | 'backing' | 'listen' }> = ({ kind }) => {
  if (kind === 'listen') {
    // Cozy 16-bit headphones icon (Pure Listen Mode)
    return (
      <svg width="34" height="34" viewBox="0 0 16 16" style={{ imageRendering: 'pixelated', flexShrink: 0 }}>
        <rect x="4" y="2" width="8" height="2" fill="#c792ea" />
        <rect x="2" y="4" width="2" height="5" fill="#c792ea" />
        <rect x="12" y="4" width="2" height="5" fill="#c792ea" />
        <rect x="1" y="8" width="4" height="5" fill="#ffd966" stroke="#2d160b" strokeWidth="1" />
        <rect x="11" y="8" width="4" height="5" fill="#ffd966" stroke="#2d160b" strokeWidth="1" />
        <rect x="7" y="7" width="2" height="2" fill="#7df9ff" />
        <rect x="6" y="10" width="4" height="1" fill="#7df9ff" />
      </svg>
    );
  }
  if (kind === 'follow') {
    // Mic + speech wave (Call-and-Response Follow-Along)
    return (
      <svg width="34" height="34" viewBox="0 0 16 16" style={{ imageRendering: 'pixelated', flexShrink: 0 }}>
        <rect x="4" y="2" width="4" height="6" fill="#ffd966" stroke="#2d160b" strokeWidth="1" />
        <rect x="3" y="6" width="6" height="3" fill="none" stroke="#fff3cf" strokeWidth="1" />
        <rect x="5" y="9" width="2" height="3" fill="#fff3cf" />
        <rect x="3" y="12" width="6" height="2" fill="#ffd966" />
        <rect x="11" y="3" width="2" height="2" fill="#7df9ff" />
        <rect x="13" y="5" width="2" height="3" fill="#7df9ff" />
        <rect x="11" y="8" width="2" height="2" fill="#7df9ff" />
      </svg>
    );
  }
  if (kind === 'duet') {
    // Dual musical notes + heart sparkle (Duet Chorus with Hao)
    return (
      <svg width="34" height="34" viewBox="0 0 16 16" style={{ imageRendering: 'pixelated', flexShrink: 0 }}>
        <rect x="5" y="2" width="8" height="2" fill="#ff79c6" />
        <rect x="5" y="4" width="2" height="7" fill="#ff79c6" />
        <rect x="11" y="4" width="2" height="6" fill="#ff79c6" />
        <rect x="2" y="10" width="5" height="3" fill="#ffd966" stroke="#2d160b" strokeWidth="0.8" />
        <rect x="8" y="9" width="5" height="3" fill="#7df9ff" stroke="#2d160b" strokeWidth="0.8" />
      </svg>
    );
  }
  // Electric Guitar (Pure Instrumental Backing Track)
  return (
    <svg width="34" height="34" viewBox="0 0 16 16" style={{ imageRendering: 'pixelated', flexShrink: 0 }}>
      <rect x="11" y="1" width="3" height="3" fill="#ffd966" />
      <rect x="9" y="4" width="2" height="2" fill="#e6b87a" />
      <rect x="7" y="6" width="2" height="2" fill="#e6b87a" />
      <rect x="3" y="7" width="6" height="6" fill="#50e3c2" stroke="#162834" strokeWidth="1" />
      <rect x="2" y="10" width="5" height="4" fill="#50e3c2" stroke="#162834" strokeWidth="1" />
      <rect x="4" y="9" width="2" height="2" fill="#fff8dc" />
    </svg>
  );
};

// Lightweight autocorrelation pitch estimator
function detectPitchHz(buf: Float32Array, sampleRate: number): { hz: number; rms: number } {
  let sumSq = 0;
  for (let i = 0; i < buf.length; i += 1) {
    sumSq += buf[i] * buf[i];
  }
  const rms = Math.sqrt(sumSq / buf.length);
  if (rms < 0.015) return { hz: 0, rms };

  const minLag = Math.floor(sampleRate / 520);
  const maxLag = Math.min(Math.floor(sampleRate / 85), Math.floor(buf.length / 2));
  let bestLag = -1;
  let bestCorr = 0;

  for (let lag = minLag; lag <= maxLag; lag += 1) {
    let corr = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < maxLag; i += 2) {
      const a = buf[i];
      const b = buf[i + lag];
      corr += a * b;
      normA += a * a;
      normB += b * b;
    }
    const denom = Math.sqrt(normA * normB) || 1;
    const score = corr / denom;
    if (score > bestCorr) {
      bestCorr = score;
      bestLag = lag;
    }
  }
  if (bestCorr < 0.55 || bestLag <= 0) return { hz: 0, rms };
  return { hz: sampleRate / bestLag, rms };
}

function hzToMidi(hz: number): number {
  if (hz <= 0) return 0;
  return 69 + 12 * Math.log2(hz / 440);
}

function computeTextSimilarity(spoken: string, target: string): number {
  const clean = (s: string) => s.replace(/[^\u4e00-\u9fff]/g, '');
  const a = clean(spoken);
  const b = clean(target);
  if (!a || !b) return 0;
  const counts = new Map<string, number>();
  for (const ch of b) counts.set(ch, (counts.get(ch) || 0) + 1);
  let matches = 0;
  for (const ch of a) {
    const left = counts.get(ch) || 0;
    if (left > 0) {
      matches += 1;
      counts.set(ch, left - 1);
    }
  }
  const recall = matches / b.length;
  const precision = matches / a.length;
  return recall * 0.7 + precision * 0.3;
}

interface GreetingTurn {
  speaker: 'hao' | 'liu';
  speakerZh: string;
  speakerEn: string;
  liuPose?: 'liu_unsure' | 'liu_idle' | 'liu_proud';
  textZh: string;
  textEn: string;
  audioUrl: string;
}

const PRE_KTV_GREETINGS: GreetingTurn[] = [
  {
    speaker: 'hao',
    speakerZh: '阿豪',
    speakerEn: 'Hao',
    textZh: '喂！表弟、阿山！凉茶铺收档啦？辛苦晒！食咗饭未呀？',
    textEn: 'Hey cousin, hey Liu! Just wrapped up at the herbal shop? Have you eaten yet?',
    audioUrl: '/game-assets/audio/voicebank/npc_cousin_hao/ktv_greet_yue.mp3',
  },
  {
    speaker: 'liu',
    speakerZh: '刘看山',
    speakerEn: 'Liu Kanshan',
    liuPose: 'liu_unsure',
    textZh: '咦？去唱粤语 KTV 呀……可是表哥，我才刚来广东一天，粤语还不太会讲，怕唱跑调又空耳闹笑话……',
    textEn: "Wait—Cantonese KTV?! Cousin, it's only my first day in Guangdong, I barely know Cantonese and I'm afraid of singing wrong!",
    audioUrl: '/game-assets/audio/voicebank/npc_liu/sfx_liu_unsure.mp3',
  },
  {
    speaker: 'hao',
    speakerZh: '阿豪',
    speakerEn: 'Hao',
    textZh: '哎呀！听说阿山唔识讲粤语？唔理三七二十一啦，嚟到广东唱 K 最紧要大胆唱！唱错、空耳都完全冇所谓，表哥陪你笑住唱先至够开心！',
    textEn: "Pfft! Heard Liu can't speak Cantonese yet? Doesn't matter one bit! In Guangdong KTV, just belt it out boldly—wrong tones and mishears only make it funnier!",
    audioUrl: '/game-assets/audio/voicebank/npc_cousin_hao/ktv_encourage_yue.mp3',
  },
  {
    speaker: 'hao',
    speakerZh: '阿豪',
    speakerEn: 'Hao',
    textZh: '今晚唔准咁早返去瞓呀！表哥包咗西关复古 KTV 包厢，带你哋唱首最暖心嘅广东原歌谣《月光光》，跟唱、合唱、独唱定纯听表哥唱都随你拣！',
    textEn: 'No going to bed early tonight! I booked a retro Xiguan KTV lounge for the warm Cantonese folk song "Moonlight"—follow along, duet, go solo, or just sit back and listen!',
    audioUrl: '/game-assets/audio/voicebank/npc_cousin_hao/ktv_invite_ygg_yue.mp3',
  },
];

interface Props {
  lang: LangCode;
  sfxVolume: number;
  equippedOutfit?: string | null;
  equippedHat?: string | null;
  collectedZhihuTips?: string[];
  onCollectZhihuTip?: (tipId: string) => void;
  onMeetCousin: () => void;
  onAddCoins?: (delta: number) => void;
  onFinishToEncore: () => void;
  onReturnHome?: () => void;
}

interface SpeechRecLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SingMode = 'follow' | 'duet' | 'backing' | 'listen';

export const CousinKtvEncore: React.FC<Props> = ({
  lang,
  sfxVolume,
  equippedOutfit,
  equippedHat,
  collectedZhihuTips,
  onCollectZhihuTip,
  onMeetCousin,
  onAddCoins,
  onFinishToEncore,
  onReturnHome,
}) => {
  const [phase, setPhase] = useState<'greeting' | 'mode_select' | 'follow' | 'track' | 'summary'>('greeting');
  const [greetIdx, setGreetIdx] = useState(0);
  const [selectedTrackMode, setSelectedTrackMode] = useState<'duet' | 'backing' | 'listen'>('duet');

  // Follow-Along (跟唱模式) state
  const [followIdx, setFollowIdx] = useState(0);
  const [followStage, setFollowStage] = useState<'demo' | 'listen' | 'scored' | 'round_done'>('demo');
  const [followScores, setFollowScores] = useState<number[]>([]);
  const [followRoundsDone, setFollowRoundsDone] = useState(0);
  const [bestFollowAvg, setBestFollowAvg] = useState<number | null>(null);
  const [lastLineSim, setLastLineSim] = useState<number | null>(null);
  const [lastHeardText, setLastHeardText] = useState('');
  const [demoPlaying, setDemoPlaying] = useState(false);

  // Full-Track (合唱模式 / 纯伴奏模式) state
  const [playing, setPlaying] = useState(false);
  const [curTime, setCurTime] = useState(0);
  const [duration, setDuration] = useState(51.5);
  const [ktvScore, setKtvScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [hitFlash, setHitFlash] = useState<'perfect' | 'good' | null>(null);
  const [rewardGiven, setRewardGiven] = useState(false);

  // 3-frame Dual-Color Neon Bulb Marquee ticker (Color A -> Color B -> Both Lit)
  const [neonFrame, setNeonFrame] = useState<1 | 2 | 3>(1);

  useEffect(() => {
    // Preload all 3 neon bulb border frames for instant zero-flicker cycling
    [1, 2, 3].forEach((n) => {
      const im = new Image();
      im.src = `/game-assets/ui/frames/ktv_neon_frame_${n}.png`;
    });
    const timer = window.setInterval(() => {
      setNeonFrame((prev) => (prev === 1 ? 2 : prev === 2 ? 3 : 1));
    }, 420);
    return () => window.clearInterval(timer);
  }, []);

  // Shared Mic & Pitch state
  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [liveRms, setLiveRms] = useState(0);
  const [liveMidi, setLiveMidi] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const speechRecRef = useRef<SpeechRecLike | null>(null);
  const lastPitchScoreAtRef = useRef<number>(0);
  const followAutoStopRef = useRef<number | null>(null);

  const followSamplesRef = useRef({
    totalFrames: 0,
    voicedFrames: 0,
    pitchDiffSum: 0,
    pitchFrames: 0,
    transcript: '',
  });

  const volRef = useRef(sfxVolume);
  volRef.current = sfxVolume;

  const stopMicAndSpeech = useCallback(() => {
    if (followAutoStopRef.current) {
      window.clearTimeout(followAutoStopRef.current);
      followAutoStopRef.current = null;
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.onresult = null;
        speechRecRef.current.onerror = null;
        speechRecRef.current.onend = null;
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((tr) => tr.stop());
      micStreamRef.current = null;
    }
    if (micCtxRef.current) {
      micCtxRef.current.close().catch(() => {});
      micCtxRef.current = null;
    }
    setMicAudioMute(false);
    setMicActive(false);
    setLiveRms(0);
    setLiveMidi(0);
  }, []);

  useEffect(() => {
    onMeetCousin();
    bgm8bit.stop();
    return () => {
      stopAllVoiceAudio();
      stopMicAndSpeech();
    };
  }, [onMeetCousin, stopMicAndSpeech]);

  useEffect(() => {
    if (phase !== 'greeting') return;
    const g = PRE_KTV_GREETINGS[greetIdx];
    if (g?.audioUrl) {
      playManagedVoiceAudio(g.audioUrl, volRef.current, { force: true });
    }
  }, [phase, greetIdx]);

  // Skip KTV completely -> NO scoring, go straight to Encore!
  const handleSkipAllNoScore = () => {
    stopAllVoiceAudio();
    stopMicAndSpeech();
    if (audioRef.current) audioRef.current.pause();
    setPlaying(false);
    playSfx('click', volRef.current);
    onFinishToEncore();
  };

  const openModeSelect = () => {
    stopAllVoiceAudio();
    stopMicAndSpeech();
    if (audioRef.current) audioRef.current.pause();
    setPlaying(false);
    setPhase('mode_select');
  };

  const launchMode = (mode: SingMode) => {
    playSfx('click', volRef.current);
    stopAllVoiceAudio();
    stopMicAndSpeech();
    if (mode === 'follow') {
      setFollowIdx(0);
      setFollowScores([]);
      setLastLineSim(null);
      setLastHeardText('');
      setFollowStage('demo');
      setPhase('follow');
    } else {
      setSelectedTrackMode(mode);
      setCurTime(0);
      setKtvScore(0);
      setCombo(0);
      setMaxCombo(0);
      setPlaying(false);
      setPhase('track');
    }
  };

  // ==================== FOLLOW-ALONG (跟唱模式) ====================
  const activeFollowLine = FOLLOW_LINES[Math.min(followIdx, FOLLOW_LINES.length - 1)];

  const finalizeFollowLineScore = useCallback(
    (forcedSim?: number) => {
      stopMicAndSpeech();
      const targetLine = FOLLOW_LINES[Math.min(followIdx, FOLLOW_LINES.length - 1)];
      let sim: number;
      const stats = followSamplesRef.current;

      if (typeof forcedSim === 'number') {
        sim = forcedSim;
      } else {
        const textSim = computeTextSimilarity(stats.transcript, targetLine.lyricYue);
        const voicedRatio = stats.totalFrames > 0 ? stats.voicedFrames / stats.totalFrames : 0;
        const avgPitchDiff = stats.pitchFrames > 0 ? stats.pitchDiffSum / stats.pitchFrames : 3.5;
        const pitchSim = Math.max(0, Math.min(1, 1 - avgPitchDiff / 6));
        const rhythmSim = Math.max(0, Math.min(1, voicedRatio / 0.35));

        if (stats.voicedFrames < 4 && !stats.transcript.trim()) {
          sim = 20;
        } else if (stats.transcript.trim().length > 0) {
          const blended = textSim * 0.62 + pitchSim * 0.23 + rhythmSim * 0.15;
          sim = Math.round(Math.max(45, Math.min(99, 32 + blended * 68)));
        } else {
          const blended = pitchSim * 0.55 + rhythmSim * 0.45;
          sim = Math.round(Math.max(52, Math.min(96, 38 + blended * 58)));
        }
      }

      setLastLineSim(sim);
      setLastHeardText(stats.transcript.trim());
      setFollowScores((prev) => {
        const copy = [...prev];
        copy[followIdx] = sim;
        return copy;
      });
      playSfx(sim >= 80 ? 'perfect' : sim >= 60 ? 'click' : 'unsure', volRef.current);
      setFollowStage('scored');
    },
    [followIdx, stopMicAndSpeech]
  );

  const startFollowListening = useCallback(async () => {
    stopAllVoiceAudio();
    stopMicAndSpeech();
    setMicAudioMute(true);
    setMicError(null);
    setLastLineSim(null);
    setLastHeardText('');
    followSamplesRef.current = {
      totalFrames: 0,
      voicedFrames: 0,
      pitchDiffSum: 0,
      pitchFrames: 0,
      transcript: '',
    };
    setFollowStage('listen');

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecLike;
      webkitSpeechRecognition?: new () => SpeechRecLike;
    };
    const RecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (RecCtor) {
      try {
        const rec = new RecCtor();
        rec.lang = 'zh-HK';
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (ev) => {
          let full = '';
          for (let i = 0; i < ev.results.length; i += 1) {
            full += ev.results[i][0]?.transcript || '';
          }
          followSamplesRef.current.transcript = full;
          setLastHeardText(full);
        };
        rec.onerror = () => {};
        rec.onend = () => {};
        rec.start();
        speechRecRef.current = rec;
      } catch {
        // fallback cleanly
      }
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      src.connect(analyser);

      micStreamRef.current = stream;
      micCtxRef.current = ctx;
      setMicActive(true);

      const targetMidi = FOLLOW_LINES[Math.min(followIdx, FOLLOW_LINES.length - 1)].targetMidi;
      const buf = new Float32Array(analyser.fftSize);
      const tick = () => {
        analyser.getFloatTimeDomainData(buf);
        const { hz, rms } = detectPitchHz(buf, ctx.sampleRate);
        setLiveRms(Math.min(1, rms * 4.5));
        const midi = hz > 0 ? hzToMidi(hz) : 0;
        setLiveMidi(midi);

        const stats = followSamplesRef.current;
        stats.totalFrames += 1;
        if (rms >= 0.02) {
          stats.voicedFrames += 1;
          if (midi > 0) {
            const diff = Math.abs(((midi - targetMidi + 18) % 12) - 6);
            stats.pitchDiffSum += diff;
            stats.pitchFrames += 1;
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);

      followAutoStopRef.current = window.setTimeout(() => {
        finalizeFollowLineScore();
      }, 7500);
    } catch {
      setMicError(
        t(
          lang,
          '未获取到麦克风权限，可点下方「无麦模拟跟唱」完成本句。',
          'Microphone unavailable—tap "Simulate Sing-Along" below.'
        )
      );
    }
  }, [followIdx, lang, stopMicAndSpeech, finalizeFollowLineScore]);

  const playCousinSingLine = useCallback(
    (idx: number) => {
      stopMicAndSpeech();
      setMicError(null);
      setLastLineSim(null);
      setLastHeardText('');
      setFollowStage('demo');
      const line = FOLLOW_LINES[Math.min(idx, FOLLOW_LINES.length - 1)];
      if (!line?.singAudioUrl) return;
      setDemoPlaying(true);
      playManagedVoiceAudio(line.singAudioUrl, volRef.current, {
        force: true,
        onStart: () => setDemoPlaying(true),
        onEnd: () => setDemoPlaying(false),
      });
    },
    [stopMicAndSpeech]
  );

  useEffect(() => {
    if (phase !== 'follow' || followStage !== 'demo') return;
    playCousinSingLine(followIdx);
  }, [phase, followIdx, followStage, playCousinSingLine]);

  const handleNextFollowLine = () => {
    stopMicAndSpeech();
    stopAllVoiceAudio();
    if (followIdx + 1 < FOLLOW_LINES.length) {
      setFollowIdx((i) => i + 1);
      setFollowStage('demo');
    } else {
      const valid = followScores.filter((v) => typeof v === 'number');
      const avg = valid.length > 0 ? Math.round(valid.reduce((a, b) => a + b, 0) / valid.length) : 80;
      setFollowRoundsDone((n) => n + 1);
      setBestFollowAvg((prev) => (prev === null ? avg : Math.max(prev, avg)));
      playSfx('perfect', volRef.current);
      setFollowStage('round_done');
    }
  };

  // ==================== FULL TRACK (合唱模式 / 纯伴奏模式) ====================
  const registerSingHit = useCallback((quality: 'perfect' | 'good') => {
    const pts = quality === 'perfect' ? 140 : 85;
    setKtvScore((s) => s + pts);
    setCombo((c) => {
      const next = c + 1;
      setMaxCombo((m) => Math.max(m, next));
      return next;
    });
    setHitFlash(quality);
    window.setTimeout(() => setHitFlash(null), 260);
  }, []);

  const currentLine =
    KTV_LYRICS.find((l) => curTime >= l.startSec && curTime < l.endSec) ||
    KTV_LYRICS[KTV_LYRICS.length - 1];
  const currentLineRef = useRef(currentLine);
  currentLineRef.current = currentLine;
  const playingRef = useRef(playing);
  playingRef.current = playing;

  const startTrackMicTracker = async () => {
    setMicError(null);
    stopMicAndSpeech();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      src.connect(analyser);

      micStreamRef.current = stream;
      micCtxRef.current = ctx;
      setMicActive(true);

      const buf = new Float32Array(analyser.fftSize);
      const tick = () => {
        analyser.getFloatTimeDomainData(buf);
        const { hz, rms } = detectPitchHz(buf, ctx.sampleRate);
        setLiveRms(Math.min(1, rms * 4.5));
        const midi = hz > 0 ? hzToMidi(hz) : 0;
        setLiveMidi(midi);

        const now = performance.now();
        if (playingRef.current && rms >= 0.025 && now - lastPitchScoreAtRef.current >= 420) {
          lastPitchScoreAtRef.current = now;
          const target = currentLineRef.current.targetMidi;
          if (midi > 0) {
            const diff = Math.abs(((midi - target + 18) % 12) - 6);
            registerSingHit(diff <= 2.2 ? 'perfect' : 'good');
          } else {
            registerSingHit('good');
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      setMicError(
        t(
          lang,
          '未检测到麦克风权限，可直接按【空格键】跟着节奏打拍拿分。',
          'No mic access—tap Space on the beat to score.'
        )
      );
    }
  };

  useEffect(() => {
    if (phase !== 'track' || selectedTrackMode === 'listen') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && playingRef.current) {
        e.preventDefault();
        playSfx('knock', volRef.current * 0.6);
        registerSingHit('perfect');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, selectedTrackMode, registerSingHit]);

  // Auto-start audio immediately when entering Pure Listen mode!
  useEffect(() => {
    if (phase !== 'track' || selectedTrackMode !== 'listen') return;
    const id = window.setTimeout(() => {
      const el = audioRef.current;
      if (!el) return;
      el.currentTime = 0;
      el.volume = Math.min(1, Math.max(0.35, volRef.current || 0.8));
      el.play().then(() => setPlaying(true)).catch(() => {});
    }, 120);
    return () => window.clearTimeout(id);
  }, [phase, selectedTrackMode]);

  const handleToggleTrackPlay = () => {
    const el = audioRef.current;
    if (!el) return;
    stopAllVoiceAudio();
    el.volume = Math.min(1, Math.max(0.3, volRef.current || 0.8));
    if (el.paused) {
      el.play().then(() => setPlaying(true)).catch(() => {});
    } else {
      el.pause();
      setPlaying(false);
    }
  };

  const enterSummary = () => {
    if (audioRef.current) audioRef.current.pause();
    setPlaying(false);
    stopMicAndSpeech();
    playSfx('perfect', volRef.current);
    if (!rewardGiven) {
      setRewardGiven(true);
      onAddCoins?.(60);
    }
    setPhase('summary');
  };

  const trackUrl =
    selectedTrackMode === 'backing'
      ? '/game-assets/audio/ktv/ktv_yueguangguang_inst.m4a?v=hao1'
      : '/game-assets/audio/ktv/ktv_yueguangguang_hao_duet.m4a?v=hao1';

  const lineProgress = Math.max(
    0,
    Math.min(100, ((curTime - currentLine.startSec) / Math.max(0.1, currentLine.endSec - currentLine.startSec)) * 100)
  );
  const currentFollowAvg =
    followScores.length > 0
      ? Math.round(followScores.reduce((a, b) => a + b, 0) / followScores.length)
      : bestFollowAvg ?? 0;
  const combinedRank =
    (bestFollowAvg ?? currentFollowAvg) >= 85 || ktvScore >= 3000
      ? 'S'
      : (bestFollowAvg ?? currentFollowAvg) >= 70 || ktvScore >= 1400
        ? 'A'
        : 'B';

  return (
    <div style={{ padding: 14, background: '#160d18', color: '#fff7e6', minHeight: 540 }}>
      {/* PHASE 1: BRIEF 2-LINE CANTONESE GREETING */}
      {phase === 'greeting' && (
        <div
          className="stage-viewport pixel-img"
          style={{
            backgroundImage: 'url(/game-assets/sprites/bg/bg_ch3_dusk.jpg)',
            minHeight: 490,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: 18,
            border: '4px solid #ffdf8c',
          }}
        >
          <div className="stage-overlay-dim" />
          <div style={{ position: 'relative', zIndex: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="hud-pill" style={{ background: '#5e2412', color: '#fff3cf', borderColor: '#ffdf8c' }}>
              {t(lang, `安可前夕 · 表哥来接风 (${greetIdx + 1}/${PRE_KTV_GREETINGS.length})`, `Pre-Encore · Hao (${greetIdx + 1}/${PRE_KTV_GREETINGS.length})`)}
            </span>
            <button className="px-btn px-btn-sm" onClick={handleSkipAllNoScore}>
              {t(lang, '跳过唱 K »', 'Skip KTV »')}
            </button>
          </div>

          <div className="rpg-dialogue-wrap-bottom rpg-customer-enter" key={`g-${greetIdx}`} style={{ zIndex: 10 }}>
            {PRE_KTV_GREETINGS[greetIdx].speaker === 'liu' ? (
              <div style={{ position: 'absolute', bottom: 4, left: 16, zIndex: 12 }}>
                <LiuAvatar
                  pose={PRE_KTV_GREETINGS[greetIdx].liuPose || 'liu_unsure'}
                  equippedOutfit={equippedOutfit}
                  equippedHat={equippedHat}
                  height={118}
                  className="anim-idle"
                />
              </div>
            ) : (
              <img
                src="/game-assets/sprites/npc/npc_cousin_hao.png?v=1"
                alt="Hao"
                className="pixel-img rpg-bust-stand-lg rpg-bust-waiting"
                style={{ position: 'absolute', bottom: 0, left: 10, zIndex: 12 }}
              />
            )}
            <div className="rpg-dialogue-box-story" style={{ paddingLeft: 164 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span
                  className="rpg-speaker-tag"
                  style={{
                    background: PRE_KTV_GREETINGS[greetIdx].speaker === 'liu' ? 'var(--zhihu-blue)' : '#b8421b',
                  }}
                >
                  {t(lang, PRE_KTV_GREETINGS[greetIdx].speakerZh, PRE_KTV_GREETINGS[greetIdx].speakerEn)}
                </span>
                <button
                  className="px-btn px-btn-sm"
                  onClick={() =>
                    playManagedVoiceAudio(PRE_KTV_GREETINGS[greetIdx].audioUrl, volRef.current, { force: true })
                  }
                >
                  <PixelIcon name="speaker" size={14} />
                </button>
              </div>

              <p style={{ margin: '4px 0 14px', fontSize: 18, fontWeight: 900, lineHeight: 1.65, color: 'var(--ink)' }}>
                {t(lang, PRE_KTV_GREETINGS[greetIdx].textZh, PRE_KTV_GREETINGS[greetIdx].textEn)}
              </p>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div>
                  <ZhihuTipCollectPill
                    tipId="ZH_06"
                    collectedTips={collectedZhihuTips}
                    lang={lang}
                    sfxVolume={sfxVolume}
                    onCollect={onCollectZhihuTip}
                    compact
                  />
                </div>
                <button
                  className="px-btn px-btn-primary"
                  onClick={() => {
                    playSfx('click', volRef.current);
                    if (greetIdx + 1 < PRE_KTV_GREETINGS.length) {
                      setGreetIdx((i) => i + 1);
                    } else {
                      openModeSelect();
                    }
                  }}
                >
                  {greetIdx + 1 < PRE_KTV_GREETINGS.length
                    ? t(lang, '继续 →', 'Next →')
                    : t(lang, '进 KTV 选模式 →', 'Choose KTV Mode →')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PHASE 2: COMPACT 3-MODE SELECTION BOX WITH SCENE PIXEL ICONS */}
      {phase === 'mode_select' && (
        <div
          className="stage-viewport pixel-img"
          style={{
            backgroundImage: 'url(/game-assets/sprites/bg/bg_ch3_ktv_room.jpg)',
            minHeight: 490,
            position: 'relative',
            border: '4px solid #ff79c6',
            boxShadow: '0 0 28px rgba(255, 121, 198, 0.35)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 18,
          }}
        >
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(18, 8, 30, 0.72)',
              pointerEvents: 'none',
            }}
          />

          <div
            className={`ktv-neon-marquee frame-${neonFrame}`}
            style={{
              position: 'relative',
              zIndex: 10,
              width: 'min(560px, 95%)',
              padding: '10px 14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: 18, fontWeight: 900, color: '#ffd966' }}>
                  {t(lang, '西关复古 KTV · 选择演唱模式', 'Retro KTV · Pick Your Mode')}
                </div>
                <div style={{ fontSize: 12, color: '#d7c9e8', marginTop: 2 }}>
                  {t(lang, '曲目：经典广府原歌谣《月光光》（阿豪温柔领唱）', 'Song: Traditional Cantonese Folk Song "Moonlight" (Lead: Hao)')}
                </div>
              </div>
              <img
                src="/game-assets/sprites/npc/npc_cousin_hao.png?v=1"
                alt="Hao"
                className="pixel-img"
                style={{ width: 52, height: 52, objectFit: 'contain' }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {/* Option 1: Follow-Along */}
              <button
                onClick={() => launchMode('follow')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  width: '100%',
                  textAlign: 'left',
                  padding: '12px 14px',
                  background: 'linear-gradient(90deg, rgba(84,48,18,0.92), rgba(46,24,58,0.92))',
                  border: '2px solid #ffd966',
                  color: '#fff8dc',
                  cursor: 'pointer',
                }}
              >
                <ModePixelIcon kind="follow" />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 18, fontWeight: 900, color: '#ffd966' }}>
                    {t(lang, '跟唱模式', 'Follow-Along Mode')}
                  </div>
                  <div style={{ fontSize: 12, color: '#e6dcf5', marginTop: 2 }}>
                    {t(lang, '阿豪先唱一句原歌谣《月光光》、给出粤拼，你重复一句按相似度打分', 'Hao sings a line of "Moonlight" with Jyutping, you repeat & get scored')}
                  </div>
                </div>
              </button>

              {/* Option 2: Duet Chorus */}
              <button
                onClick={() => launchMode('duet')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  width: '100%',
                  textAlign: 'left',
                  padding: '12px 14px',
                  background: 'linear-gradient(90deg, rgba(78,22,74,0.92), rgba(38,20,58,0.92))',
                  border: '2px solid #ff79c6',
                  color: '#fff8dc',
                  cursor: 'pointer',
                }}
              >
                <ModePixelIcon kind="duet" />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 18, fontWeight: 900, color: '#ff9ce3' }}>
                    {t(lang, '合唱模式', 'Duet Mode')}
                  </div>
                  <div style={{ fontSize: 12, color: '#e6dcf5', marginTop: 2 }}>
                    {t(lang, '阿豪温暖清唱 + 原版木吉他口琴《月光光》伴奏合唱，看滚动歌词一路唱！', 'Sing along with Hao’s warm Cantonese vocals & acoustic folk backing!')}
                  </div>
                </div>
              </button>

              {/* Option 3: Pure Backing Track */}
              <button
                onClick={() => launchMode('backing')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  width: '100%',
                  textAlign: 'left',
                  padding: '12px 14px',
                  background: 'linear-gradient(90deg, rgba(16,58,66,0.92), rgba(32,20,54,0.92))',
                  border: '2px solid #50e3c2',
                  color: '#fff8dc',
                  cursor: 'pointer',
                }}
              >
                <ModePixelIcon kind="backing" />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 18, fontWeight: 900, color: '#7df9ff' }}>
                    {t(lang, '纯伴奏模式', 'Backing Track Mode')}
                  </div>
                  <div style={{ fontSize: 12, color: '#e6dcf5', marginTop: 2 }}>
                    {t(lang, '纯净木吉他口琴《月光光》原曲伴奏 + 同步歌词粤拼，全开麦独唱！', 'Pure acoustic folk backing track + live lyrics for solo spotlight!')}
                  </div>
                </div>
              </button>

              {/* Option 4: Pure Listen Mode (纯听模式) */}
              <button
                onClick={() => launchMode('listen')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  width: '100%',
                  textAlign: 'left',
                  padding: '12px 14px',
                  background: 'linear-gradient(90deg, rgba(56,28,88,0.94), rgba(28,18,52,0.94))',
                  border: '2px solid #c792ea',
                  color: '#fff8dc',
                  cursor: 'pointer',
                }}
              >
                <ModePixelIcon kind="listen" />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 18, fontWeight: 900, color: '#e1baff' }}>
                    {t(lang, '纯听模式', 'Pure Listen Mode')}
                  </div>
                  <div style={{ fontSize: 12, color: '#e6dcf5', marginTop: 2 }}>
                    {t(lang, '无需开麦，放松静静欣赏表哥阿豪温柔演唱原歌谣《月光光》与同步粤拼歌词～', 'No mic needed—just sit back and enjoy Hao singing "Moonlight" with synced lyrics!')}
                  </div>
                </div>
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, gap: 8, flexWrap: 'wrap' }}>
              <div>
                <ZhihuTipCollectPill
                  tipId="ZH_11"
                  collectedTips={collectedZhihuTips}
                  lang={lang}
                  sfxVolume={sfxVolume}
                  onCollect={onCollectZhihuTip}
                  compact
                />
              </div>
              <button className="px-btn px-btn-sm" onClick={handleSkipAllNoScore}>
                {t(lang, '跳过唱 K（不计分）»', 'Skip KTV (No Score) »')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PHASE 3A: FOLLOW-ALONG MODE (跟唱模式) */}
      {phase === 'follow' && (
        <div>
          <div
            className="stage-viewport pixel-img"
            style={{
              backgroundImage: 'url(/game-assets/sprites/bg/bg_ch3_ktv_room.jpg)',
              minHeight: 420,
              position: 'relative',
              border: '4px solid #ffd966',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              padding: 14,
            }}
          >
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'linear-gradient(180deg, rgba(20,8,34,0.48) 0%, rgba(18,8,28,0.22) 45%, rgba(16,6,24,0.82) 100%)',
                pointerEvents: 'none',
              }}
            />

            {/* Minimal Top Bar */}
            <div style={{ position: 'relative', zIndex: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span className="hud-pill" style={{ background: '#4a2b10', color: '#ffd966', borderColor: '#ffd966' }}>
                {t(
                  lang,
                  `跟唱模式 (${followIdx + 1}/${FOLLOW_LINES.length})${followScores.length > 0 ? ` · 均值 ${currentFollowAvg}%` : ''}`,
                  `Follow-Along (${followIdx + 1}/${FOLLOW_LINES.length})`
                )}
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="px-btn px-btn-sm" onClick={openModeSelect}>
                  {t(lang, '换模式', 'Modes')}
                </button>
                <button className="px-btn px-btn-sm" onClick={handleSkipAllNoScore}>
                  {t(lang, '跳过 »', 'Skip »')}
                </button>
              </div>
            </div>

            {followStage !== 'round_done' ? (
              <div
                className={`ktv-neon-marquee frame-${neonFrame}`}
                style={{
                  position: 'relative',
                  zIndex: 10,
                  alignSelf: 'center',
                  width: 'min(680px, 96%)',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 900, marginBottom: 8, color: followStage === 'listen' ? '#50e3c2' : '#ffd966' }}>
                  {followStage === 'demo'
                    ? demoPlaying
                      ? t(lang, '阿豪正在领唱这一句…', 'Hao is singing this line…')
                      : t(lang, '阿豪唱完啦，轮到你跟唱！', 'Your turn to sing this line!')
                    : followStage === 'listen'
                      ? t(lang, '正在收音…大声唱出来吧！', 'Listening… sing it out!')
                      : t(lang, `本句相似度：${lastLineSim ?? 0}%`, `Similarity: ${lastLineSim ?? 0}%`)}
                </div>

                <div style={{ fontSize: 24, fontWeight: 900, lineHeight: 1.45, color: '#fff8dc', marginBottom: 6 }}>
                  {activeFollowLine.lyricYue}
                </div>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#7df9ff', marginBottom: 4 }}>
                  {activeFollowLine.jyutping}
                </div>
                {lang !== 'zh-CN' && (
                  <div style={{ fontSize: 12, color: '#d7c9e8' }}>{activeFollowLine.lyricEn}</div>
                )}

                {followStage === 'listen' && (
                  <div style={{ marginTop: 10 }}>
                    <div style={{ height: 10, background: '#1e1030', border: '2px solid #50e3c2' }}>
                      <div
                        style={{
                          height: '100%',
                          width: `${Math.max(6, Math.round(liveRms * 100))}%`,
                          background: liveRms > 0.3 ? '#ffd966' : '#50e3c2',
                          transition: 'width 0.08s linear',
                        }}
                      />
                    </div>
                    {lastHeardText && (
                      <div style={{ fontSize: 12, color: '#ffd966', fontWeight: 800, marginTop: 5 }}>
                        {t(lang, `识别到：「${lastHeardText}」`, `Heard: "${lastHeardText}"`)}
                      </div>
                    )}
                  </div>
                )}

                {followStage === 'scored' && lastLineSim !== null && (
                  <div style={{ marginTop: 10, fontSize: 18, fontWeight: 900, color: lastLineSim >= 80 ? '#ffd966' : '#7df9ff' }}>
                    {t(
                      lang,
                      `相似度 ${lastLineSim}% · ${lastLineSim >= 85 ? '唱得超有粤韵！' : lastLineSim >= 65 ? '节奏唔错喎！' : '差少少，可以再试一次！'}`,
                      `Similarity ${lastLineSim}%`
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div
                style={{
                  position: 'relative',
                  zIndex: 10,
                  alignSelf: 'center',
                  width: 'min(620px, 95%)',
                  background: 'rgba(22, 12, 38, 0.94)',
                  border: '3px solid #ffd966',
                  padding: '16px 20px',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: 18, fontWeight: 900, color: '#ffd966', marginBottom: 8 }}>
                  {t(lang, `第 ${followRoundsDone} 遍跟唱完成！平均相似度 ${currentFollowAvg}%`, `Round #${followRoundsDone} Complete! Avg ${currentFollowAvg}%`)}
                </div>
                <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <ZhihuTipCollectPill
              tipId="ZH_12"
              collectedTips={collectedZhihuTips}
              lang={lang}
              sfxVolume={sfxVolume}
              onCollect={onCollectZhihuTip}
            />
                  <button className="px-btn" onClick={() => launchMode('follow')}>
                    {t(lang, '再唱一遍跟唱', 'Sing Follow-Along Again')}
                  </button>
                  <button className="px-btn px-btn-primary" onClick={() => launchMode('backing')}>
                    {t(lang, '去纯伴奏版 →', 'Try Backing Track →')}
                  </button>
                  <button className="px-btn px-btn-jade" onClick={enterSummary}>
                    {t(lang, '结束看分 →', 'Finish & Score →')}
                  </button>
                </div>
              </div>
            )}

            <div style={{ position: 'relative', zIndex: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', padding: '0 24px' }}>
              <img
                src="/game-assets/sprites/npc/npc_cousin_hao.png?v=1"
                alt="Hao"
                className={`pixel-img ${demoPlaying ? 'anim-success' : ''}`}
                style={{ width: 104, height: 104, objectFit: 'contain' }}
              />
              <LiuAvatar
                pose={followStage === 'listen' ? 'liu_proud' : 'liu_idle'}
                equippedOutfit={equippedOutfit}
                equippedHat={equippedHat}
                height={110}
                className={followStage === 'listen' ? 'anim-success' : 'anim-idle'}
              />
            </div>
          </div>

          {/* Minimal 2-Button Control Deck */}
          {followStage !== 'round_done' && (
            <div style={{ marginTop: 10, display: 'flex', gap: 10, justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap' }}>
              <button className="px-btn" onClick={() => playCousinSingLine(followIdx)}>
                <PixelIcon name="speaker" size={16} />
                {t(lang, '重听阿豪', 'Replay Hao')}
              </button>

              {followStage === 'demo' && (
                <button className="px-btn px-btn-primary" onClick={startFollowListening}>
                  <PixelIcon name="mic" size={16} />
                  {t(lang, '开麦跟唱本句', 'Sing This Line')}
                </button>
              )}

              {followStage === 'listen' && (
                <>
                  <button className="px-btn px-btn-jade" onClick={() => finalizeFollowLineScore()}>
                    {t(lang, '唱完打分', 'Score Line')}
                  </button>
                  {micError && (
                    <button className="px-btn px-btn-primary" onClick={() => finalizeFollowLineScore(84)}>
                      {t(lang, '无麦模拟跟唱', 'Simulate')}
                    </button>
                  )}
                </>
              )}

              {followStage === 'scored' && (
                <>
                  <button className="px-btn" onClick={startFollowListening}>
                    {t(lang, '重唱', 'Retry')}
                  </button>
                  <button className="px-btn px-btn-primary" onClick={handleNextFollowLine}>
                    {followIdx + 1 < FOLLOW_LINES.length ? t(lang, '下一句 →', 'Next →') : t(lang, '完成本遍 →', 'Finish Round →')}
                  </button>
                </>
              )}
            </div>
          )}
          {micError && <div style={{ marginTop: 6, fontSize: 12, color: '#ffdf8c', textAlign: 'center' }}>{micError}</div>}
        </div>
      )}

      {/* PHASE 3B: DUET OR BACKING TRACK MODE (合唱模式 / 纯伴奏模式) */}
      {phase === 'track' && (
        <div>
          <audio
            ref={audioRef}
            src={trackUrl}
            preload="auto"
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 51.5)}
            onTimeUpdate={(e) => setCurTime(e.currentTarget.currentTime)}
            onEnded={enterSummary}
          />

          <div
            className="stage-viewport pixel-img"
            style={{
              backgroundImage: 'url(/game-assets/sprites/bg/bg_ch3_ktv_room.jpg)',
              minHeight: 420,
              position: 'relative',
              border: `4px solid ${selectedTrackMode === 'duet' ? '#ff79c6' : '#50e3c2'}`,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              padding: 14,
            }}
          >
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'linear-gradient(180deg, rgba(20,8,34,0.42) 0%, rgba(18,8,28,0.18) 45%, rgba(16,6,24,0.8) 100%)',
                pointerEvents: 'none',
              }}
            />

            {/* Minimal Top Bar */}
            <div style={{ position: 'relative', zIndex: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span className="hud-pill" style={{ background: '#3c144a', color: '#ffd966', borderColor: selectedTrackMode === 'listen' ? '#c792ea' : '#ff79c6' }}>
                {selectedTrackMode === 'listen'
                  ? t(lang, '纯听模式 · 静享阿豪《月光光》', 'Pure Listen · Enjoy "Moonlight"')
                  : selectedTrackMode === 'duet'
                    ? t(lang, `合唱模式 · 得分 ${ktvScore}`, `Duet · Score ${ktvScore}`)
                    : t(lang, `纯伴奏模式 · 得分 ${ktvScore}`, `Backing · Score ${ktvScore}`)}
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="px-btn px-btn-sm" onClick={openModeSelect}>
                  {t(lang, '换模式', 'Modes')}
                </button>
                <button className="px-btn px-btn-sm" onClick={handleSkipAllNoScore}>
                  {t(lang, '跳过 »', 'Skip »')}
                </button>
              </div>
            </div>

            {/* Center Dual-Color 3-Frame Neon Bulb Lyrics Marquee */}
            <div
              className={`ktv-neon-marquee frame-${neonFrame}`}
              style={{
                position: 'relative',
                zIndex: 10,
                alignSelf: 'center',
                width: 'min(680px, 96%)',
                textAlign: 'center',
                filter:
                  hitFlash === 'perfect'
                    ? 'drop-shadow(0 0 22px #ffd966)'
                    : undefined,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 12, fontWeight: 900, color: '#ff9ce3' }}>
                <span>{t(lang, currentLine.sectionZh, currentLine.sectionEn)}</span>
                <span>{hitFlash ? (hitFlash === 'perfect' ? 'PERFECT!' : 'GOOD!') : `${Math.floor(curTime)}s / ${Math.floor(duration)}s`}</span>
              </div>

              <div style={{ fontSize: 24, fontWeight: 900, lineHeight: 1.45, color: '#fff8dc', marginBottom: 4 }}>
                {currentLine.lyricYue}
              </div>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#7df9ff', marginBottom: 6 }}>
                {currentLine.jyutping}
              </div>

              <div style={{ height: 8, background: '#2b1942', border: '2px solid #ff79c6', overflow: 'hidden', marginBottom: 8 }}>
                <div
                  style={{
                    height: '100%',
                    width: `${lineProgress}%`,
                    background: 'linear-gradient(90deg, #ffd966 0%, #ff79c6 100%)',
                    transition: 'width 0.12s linear',
                  }}
                />
              </div>

              {selectedTrackMode === 'listen' ? (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 12, color: '#e1baff', fontWeight: 800 }}>
                  <span>
                    {playing
                      ? t(lang, '纯听欣赏中 · 无需开麦，放松感受广府月夜民谣～', 'Listening peacefully · No mic needed, enjoy the Cantonese lullaby~')
                      : t(lang, '已暂停 · 点击下方按钮继续收听阿豪演唱', 'Paused · Click below to resume listening')}
                  </span>
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, color: '#c8f7dc' }}>
                  <span style={{ whiteSpace: 'nowrap', fontWeight: 800 }}>
                    {micActive
                      ? liveMidi > 0
                        ? t(lang, `音高 ${Math.round(liveMidi)} / 目标 ${currentLine.targetMidi}`, `Pitch ${Math.round(liveMidi)}/${currentLine.targetMidi}`)
                        : t(lang, '麦克风收音中…', 'Mic live…')
                      : t(lang, '可开麦演唱或按空格打拍', 'Enable Mic or press Space')}
                  </span>
                  <div style={{ flex: 1, height: 10, background: '#1e1030', border: '2px solid #50e3c2' }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${Math.max(6, Math.round(liveRms * 100))}%`,
                        background: liveRms > 0.35 ? '#ffd966' : '#50e3c2',
                        transition: 'width 0.08s linear',
                      }}
                    />
                  </div>
                </div>
              )}
            </div>

            <div style={{ position: 'relative', zIndex: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', padding: '0 24px' }}>
              <img
                src="/game-assets/sprites/npc/npc_cousin_hao.png?v=1"
                alt="Hao"
                className={`pixel-img ${playing ? 'anim-success' : ''}`}
                style={{ width: 108, height: 108, objectFit: 'contain' }}
              />
              <LiuAvatar
                pose={playing ? 'liu_proud' : 'liu_idle'}
                equippedOutfit={equippedOutfit}
                equippedHat={equippedHat}
                height={114}
                className={playing ? 'anim-success' : 'anim-idle'}
              />
            </div>
          </div>

          {/* Control Deck */}
          <div style={{ marginTop: 10, display: 'flex', gap: 10, justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap' }}>
            <button className={`px-btn ${playing ? 'px-btn-danger' : 'px-btn-primary'}`} onClick={handleToggleTrackPlay}>
              <PixelIcon name={playing ? 'speaker' : 'play'} size={16} />
              {playing
                ? t(lang, '暂停', 'Pause')
                : selectedTrackMode === 'listen'
                  ? t(lang, '继续收听', 'Play')
                  : t(lang, '开始唱 K', 'Start')}
            </button>
            {selectedTrackMode !== 'listen' && (
              <button
                className={`px-btn ${micActive ? 'px-btn-jade' : ''}`}
                onClick={() => (micActive ? stopMicAndSpeech() : startTrackMicTracker())}
              >
                <PixelIcon name="mic" size={16} />
                {micActive ? t(lang, '关麦', 'Stop Mic') : t(lang, '开麦打分', 'Enable Mic')}
              </button>
            )}
            <button className="px-btn px-btn-sm" onClick={enterSummary}>
              {selectedTrackMode === 'listen'
                ? t(lang, '听完进入结算 →', 'Finish →')
                : t(lang, '唱完看分 →', 'Finish →')}
            </button>
          </div>
          {micError && <div style={{ marginTop: 6, fontSize: 12, color: '#ffdf8c', textAlign: 'center' }}>{micError}</div>}
        </div>
      )}

      {/* PHASE 4: KTV SUMMARY (Only shown when completed, NOT when skipped!) */}
      {phase === 'summary' && (
        <div
          className="px-card"
          style={{
            maxWidth: 640,
            margin: '18px auto',
            textAlign: 'center',
            background: 'linear-gradient(180deg, #fff8e2 0%, #ffe9b8 100%)',
            color: 'var(--ink)',
            borderColor: '#ff79c6',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: 18, marginBottom: 10 }}>
            <img
              src="/game-assets/sprites/npc/npc_cousin_hao.png?v=1"
              alt="Hao"
              className="pixel-img"
              style={{ width: 96, height: 96, objectFit: 'contain' }}
            />
            <LiuAvatar
              pose="liu_proud"
              equippedOutfit={equippedOutfit}
              equippedHat={equippedHat}
              height={102}
            />
          </div>
          <h2 style={{ margin: '4px 0', color: '#7a2508' }}>
            {t(lang, `西关复古 KTV 演出圆满落幕！综合评级：${combinedRank} 级`, `Retro KTV Complete! Rank: ${combinedRank}`)}
          </h2>
          <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--jade-dark)', marginBottom: 10 }}>
            {selectedTrackMode === 'listen' && ktvScore === 0 && bestFollowAvg === null
              ? t(lang, '纯听静享完表哥阿豪唱的《月光光》 · 阿豪请客奖励 +60 金币！', 'Enjoyed Hao singing "Moonlight" · +60 Coins!')
              : t(
                  lang,
                  `${bestFollowAvg !== null ? `跟唱最高相似度 ${bestFollowAvg}% · ` : ''}${ktvScore > 0 ? `演唱得分 ${ktvScore} · 连击 x${maxCombo} · ` : ''}阿豪请客奖励 +60 金币！`,
                  `${bestFollowAvg !== null ? `Follow-Along ${bestFollowAvg}% · ` : ''}${ktvScore > 0 ? `Score ${ktvScore} · ` : ''}+60 Coins!`
                )}
          </div>
          <p style={{ fontSize: 12, lineHeight: 1.7, fontWeight: 800, margin: '0 auto 16px', maxWidth: 500 }}>
            {t(
              lang,
              '「同表哥阿豪一齐唱完呢首广府原歌谣《月光光》，真系好治愈好暖心！得闲常返广东叹早茶、再去潮汕中山顺德开平揾食呀！」',
              '"Singing the classic Cantonese folk song Moonlight together with Hao felt so warm and cozy! Come back to Guangdong anytime!"'
            )}
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <ZhihuTipCollectPill
              tipId="ZH_12"
              collectedTips={collectedZhihuTips}
              lang={lang}
              sfxVolume={sfxVolume}
              onCollect={onCollectZhihuTip}
            />
            {onReturnHome && (
              <button
                className="px-btn"
                onClick={() => {
                  playSfx('click', volRef.current);
                  stopAllVoiceAudio();
                  onReturnHome();
                }}
              >
                ← {t(lang, '返回首页', 'Back to Home')}
              </button>
            )}
            <button className="px-btn" onClick={openModeSelect}>
              {t(lang, '换模式再唱一曲', 'Sing Again')}
            </button>
            <button
              className="px-btn px-btn-primary"
              onClick={() => {
                playSfx('click', volRef.current);
                onFinishToEncore();
              }}
            >
              {t(lang, '进入安可致谢幕 →', 'Continue to Encore Credits →')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
