import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChapterConfig, LlmCoachFeedback, PlayerProfile } from '../types';
import { useMicRecorder } from '../audio/mic';
import { getNpcConfusedAudioUrl, playCardAudio, playManagedVoiceAudio, playSfx, stopAllVoiceAudio } from '../audio/sfx';
import { PixelIcon } from './PixelIcon';
import { LiuAvatar } from './LiuAvatar';
import { MishearCgCutscene } from './MishearCgCutscene';
import { LlmCoachPopup } from './LlmCoachPopup';
import { PauseModal } from './PauseModal';
import { ZhihuTipCollectPill } from './ZhihuTipCollectPill';
import { MISHEAR_CG_MAP } from '../data/mishearCgs';
import { getLlmTieredCoins } from '../data/llmScoring';
import { matchMishearScene } from '../data/mishearMatcher';
import { classifyAudioWithJev, logPlaytestMishear } from '../api/client';
import { t } from '../i18n/text';
import type { ChapterRunSummary } from '../pages/GameplayScreen';

interface Props {
  chapter: ChapterConfig;
  profile: PlayerProfile;
  onFinish: (summary: ChapterRunSummary) => void;
  onExit: () => void;
  onReturnHome: () => void;
  onOpenSettings: () => void;
  onRecordLearnedCard: (cardId: string) => void;
  onRecordMetNpc: (npcId: string) => void;
  onUnlockAchievement: (id: string) => void;
  onRecordMishear?: (cardId: string) => void;
  onAddCoins?: (delta: number) => void;
  onCollectZhihuTip?: (tipId: string) => void;
}

interface HerbDef {
  id: string;
  nameZh: string;
  nameEn: string;
  jyutping: string;
  dosage: string;
  natureZh: string;
  natureEn: string;
  patterns: string[];
  cardId: string;
  iconUrl: string;
}

interface PatientCaseDef {
  id: string;
  npcId: string;
  patientNameZh: string;
  patientNameEn: string;
  portraitUrl: string;
  bgUrl: string;
  timeStageZh: string;
  timeStageEn: string;
  pulseSpeedProfile: 'wiry_surge' | 'slippery_wave' | 'floating_double';
  pulseNameZh: string;
  pulseNameEn: string;
  syndromeZh: string;
  syndromeEn: string;
  grandpaPulseAudio: string;
  grandpaPulseZh: string;
  grandpaPulseEn: string;
  patientPulseIntroAudio: string;
  patientSymptomAudio: string;
  patientSymptomZh: string;
  patientSymptomEn: string;
  formulaNameZh: string;
  formulaNameEn: string;
  formulaSourceZh: string;
  formulaSourceEn: string;
  herbs: HerbDef[];
  eveningPromiseZh: string;
  eveningPromiseEn: string;
  patientAgreeZh: string;
  patientAgreeEn: string;
  eveningPickupPraiseZh: string;
  eveningPickupPraiseEn: string;
}

// Rigorously researched TCM Pulse -> Syndrome -> Pharmacopoeia-Verified Lingnan Herbal Tea Cases
const PATIENT_CASES: PatientCaseDef[] = [
  {
    id: 'case_1',
    npcId: 'npc_sz_student',
    patientNameZh: '阿杰',
    patientNameEn: 'Ajie',
    portraitUrl: '/game-assets/sprites/npc/npc_sz_student.png?v=sz6',
    bgUrl: '/game-assets/sprites/bg/bg_ch3_afternoon.jpg',
    timeStageZh: '午后 15:30',
    timeStageEn: 'Afternoon 15:30',
    pulseSpeedProfile: 'wiry_surge',
    pulseNameZh: '弦数脉（端直如按琴弦、脉率偏快）',
    pulseNameEn: 'Wiry-Rapid Pulse (Xian Shu Mai)',
    syndromeZh: '肝火上炎证（熬夜气郁化火）',
    syndromeEn: 'Liver-Fire Rising Syndrome',
    grandpaPulseAudio: '/game-assets/audio/voicebank/npc_grandpa_herb/ch3_pulse_1.mp3',
    grandpaPulseZh: '脉来端直如按琴弦、一息五至以上——典型嘅「弦数脉」！后生仔你肝胆郁火偏旺喎。',
    grandpaPulseEn: 'Taut like a zither string and rapid—classic Wiry-Rapid Pulse! Your Liver-fire is flaring up.',
    patientPulseIntroAudio: '/game-assets/audio/voicebank/npc_sz_student/ch3_pulse_intro_1.mp3',
    patientSymptomAudio: '/game-assets/audio/voicebank/npc_sz_student/ch3_symp_1.mp3',
    patientSymptomZh: '阿爷真系神！我连熬三晚刷题，眼睛又红又干，朝早起身口苦咽干，人仲成日心烦急躁！',
    patientSymptomEn: 'Spot on, Grandpa! Three all-nighters left my eyes red and dry, bitter mouth in the morning, and super irritable!',
    formulaNameZh: '夏桑菊清肝方',
    formulaNameEn: 'Classic Xia-Sang-Ju Liver-Clearing Tea',
    formulaSourceZh: '参考《中华人民共和国药典》与经典岭南夏桑菊配伍',
    formulaSourceEn: 'Based on Chinese Pharmacopoeia & traditional Lingnan Xia-Sang-Ju formula',
    herbs: [
      {
        id: 'xiakucao',
        nameZh: '夏枯草',
        nameEn: 'Prunella Spike (Xia Ku Cao)',
        jyutping: 'haa6 fu1 cou2',
        dosage: '6g',
        natureZh: '苦辛寒 · 归肝胆经｜清肝泻火、明目散结',
        natureEn: 'Bitter-cold · Liver meridian | Clears Liver fire & brightens eyes',
        patterns: ['夏枯草', '夏枯', 'haa6 fu1 cou2', 'haa fu cou', 'prunella', 'xiakucao', 'xia ku cao'],
        cardId: 'C3_06',
        iconUrl: '/game-assets/sprites/items/item_herb_xiakucao.png?v=1',
      },
      {
        id: 'sangye',
        nameZh: '桑叶',
        nameEn: 'Mulberry Leaf (Sang Ye)',
        jyutping: 'song1 jip6',
        dosage: '9g',
        natureZh: '甘苦寒 · 归肺肝经｜疏散风热、平肝明目',
        natureEn: 'Sweet-cold · Lung/Liver | Disperses wind-heat & calms Liver',
        patterns: ['桑叶', '桑葉', 'song1 jip6', 'song jip', 'mulberry', 'sangye', 'sang ye'],
        cardId: 'C3_07',
        iconUrl: '/game-assets/sprites/items/item_herb_sangye.png?v=1',
      },
      {
        id: 'juhua',
        nameZh: '菊花',
        nameEn: 'Chrysanthemum (Ju Hua)',
        jyutping: 'guk1 faa1',
        dosage: '12g',
        natureZh: '辛甘微寒 · 归肺肝经｜清肝明目、清热解毒',
        natureEn: 'Cool · Lung/Liver | Soothes dry eyes & clears heat',
        patterns: ['菊花', '菊花茶', 'guk1 faa1', 'guk faa', 'chrysanthemum', 'juhua', 'ju hua'],
        cardId: 'C3_03',
        iconUrl: '/game-assets/sprites/items/item_herb_juhua.png?v=1',
      },
    ],
    eveningPromiseZh: '三味药入齐砂锅啦！阿爷小店坚持古法现熬，慢火煲够半个钟先出味，阿杰你今晚放学再来攞（拿）啦！',
    eveningPromiseEn: 'All three herbs are in! Grandpa brews fresh to order—come back tonight to pick up your warm tea!',
    patientAgreeZh: '好嘞阿爷！我今晚八点前准时过来攞，多谢晒你哋！',
    patientAgreeEn: 'Got it! I will be back tonight to pick it up—thank you both!',
    eveningPickupPraiseZh: '阿杰回来取走温热的「夏桑菊清肝茶」，喝了一口直呼眼睛清爽多了！',
    eveningPickupPraiseEn: 'Ajie picked up his fresh Xia-Sang-Ju tea—his tired eyes felt refreshed immediately!',
  },
  {
    id: 'case_2',
    npcId: 'npc_bro_ming',
    patientNameZh: '明哥',
    patientNameEn: 'Bro Ming',
    portraitUrl: '/game-assets/sprites/npc/npc_bro_ming.png?v=kairo3',
    bgUrl: '/game-assets/sprites/bg/bg_ch3_sunset.jpg',
    timeStageZh: '黄昏 17:15',
    timeStageEn: 'Sunset 17:15',
    pulseSpeedProfile: 'slippery_wave',
    pulseNameZh: '滑数脉（往来流利、如珠走盘而偏快）',
    pulseNameEn: 'Slippery-Rapid Pulse (Hua Shu Mai)',
    syndromeZh: '岭南湿热内蕴证（湿浊热邪困脾）',
    syndromeEn: 'Lingnan Damp-Heat Accumulation',
    grandpaPulseAudio: '/game-assets/audio/voicebank/npc_grandpa_herb/ch3_pulse_2.mp3',
    grandpaPulseZh: '脉象往来流利、如珠走盘兼跳动偏快——呢个系「滑数脉」！湿热内蕴、困住脾胃啦。',
    grandpaPulseEn: 'Smooth like pearls rolling on a plate and rapid—Slippery-Rapid Pulse! Damp-heat is bogging down your digestion.',
    patientPulseIntroAudio: '/game-assets/audio/voicebank/npc_bro_ming/ch3_pulse_intro_2.mp3',
    patientSymptomAudio: '/game-assets/audio/voicebank/npc_bro_ming/ch3_symp_2.mp3',
    patientSymptomZh: '系呀阿爷！呢两日回南天湿气重，又食多咗烧腊，搞到成身重坠困倦、胸闷冇胃口！',
    patientSymptomEn: 'Right on! Humid weather plus extra roast meat made me feel heavy, sluggish, and zero appetite!',
    formulaNameZh: '鸡骨草五花祛湿方',
    formulaNameEn: 'Cantonese Abrus & Blossoms Damp-Clearing Tea',
    formulaSourceZh: '参考《中华人民共和国药典》鸡骨草与传统广东五花茶配伍',
    formulaSourceEn: 'Based on Chinese Pharmacopoeia Abrus herb & traditional Five-Flower Tea',
    herbs: [
      {
        id: 'jigucao',
        nameZh: '鸡骨草',
        nameEn: 'Canton Abrus (Ji Gu Cao)',
        jyutping: 'gai1 gwat1 cou2',
        dosage: '15g',
        natureZh: '甘微苦凉 · 归肝胃经｜利湿退黄、清热解毒、疏肝止痛',
        natureEn: 'Cool · Liver/Stomach | Drains dampness & protects Liver',
        patterns: ['鸡骨草', '雞骨草', 'gai1 gwat1 cou2', 'gai gwat cou', 'abrus', 'jigucao', 'ji gu cao'],
        cardId: 'C3_01',
        iconUrl: '/game-assets/sprites/items/item_C3_01.png',
      },
      {
        id: 'mumianhua',
        nameZh: '木棉花',
        nameEn: 'Kapok Flower (Mu Mian Hua)',
        jyutping: 'muk6 min4 faa1',
        dosage: '10g',
        natureZh: '甘淡凉 · 归大肠经｜清热利湿、解毒消暑',
        natureEn: 'Cool · Large Intestine | Clears damp-heat & summer fatigue',
        patterns: ['木棉花', '木棉', 'muk6 min4 faa1', 'muk min faa', 'kapok', 'mumianhua', 'mu mian hua'],
        cardId: 'C3_08',
        iconUrl: '/game-assets/sprites/items/item_herb_mumianhua.png?v=1',
      },
      {
        id: 'jidanhua',
        nameZh: '鸡蛋花',
        nameEn: 'Frangipani (Ji Dan Hua)',
        jyutping: 'gai1 daan2 faa1',
        dosage: '8g',
        natureZh: '甘微苦凉 · 归肺大肠经｜清热利湿、解暑润肺',
        natureEn: 'Cool · Lung/Intestine | Clears dampness & refreshes digestion',
        patterns: ['鸡蛋花', '雞蛋花', 'gai1 daan2 faa1', 'gai daan faa', 'frangipani', 'jidanhua', 'ji dan hua'],
        cardId: 'C3_09',
        iconUrl: '/game-assets/sprites/items/item_herb_jidanhua.png?v=1',
      },
    ],
    eveningPromiseZh: '鸡骨草同木棉花要先浸再现熬，慢火出药力！明哥你收完肉档今晚再来攞呢碗祛湿凉茶啦！',
    eveningPromiseEn: 'These herbs need a proper slow brew—drop by tonight after closing your butcher stall!',
    patientAgreeZh: '得嘞！我今晚收档就过来饮，顺便带嚿靓瘦肉探阿爷！',
    patientAgreeEn: 'Deal! I will swing by after closing the stall tonight!',
    eveningPickupPraiseZh: '明哥收档后准时来取「鸡骨草五花祛湿茶」，一口下肚大赞整个人轻快晒！',
    eveningPickupPraiseEn: 'Bro Ming grabbed his damp-clearing herbal tea after work and felt light as a feather!',
  },
  {
    id: 'case_3',
    npcId: 'npc_auntie_fang',
    patientNameZh: '芳姐',
    patientNameEn: 'Auntie Fang',
    portraitUrl: '/game-assets/sprites/npc/npc_auntie_fang.png?v=kairo3',
    bgUrl: '/game-assets/sprites/bg/bg_ch3_dusk.jpg',
    timeStageZh: '暮色 18:30',
    timeStageEn: 'Dusk 18:30',
    pulseSpeedProfile: 'floating_double',
    pulseNameZh: '浮数脉（指下轻取即得、势浮而数）',
    pulseNameEn: 'Floating-Rapid Pulse (Fu Shu Mai)',
    syndromeZh: '风热犯肺、肺热咽痛证',
    syndromeEn: 'Wind-Heat Invading Lung & Sore Throat',
    grandpaPulseAudio: '/game-assets/audio/voicebank/npc_grandpa_herb/ch3_pulse_3.mp3',
    grandpaPulseZh: '指下轻取即得、势浮而数——典型嘅「浮数脉」！风热邪气袭肺，灼伤咽喉啦。',
    grandpaPulseEn: 'Felt instantly on light touch and rapid—classic Floating-Rapid Pulse! Wind-heat is scorching your throat.',
    patientPulseIntroAudio: '/game-assets/audio/voicebank/npc_auntie_fang/ch3_pulse_intro_3.mp3',
    patientSymptomAudio: '/game-assets/audio/voicebank/npc_auntie_fang/ch3_symp_3.mp3',
    patientSymptomZh: '讲中晒呀！我喺街市吹咗阵风又讲太多话，而家喉咙干痛声沙、口渴发热！',
    patientSymptomEn: 'Exactly! Catching a draft at the market plus shouting prices left my throat sore, hoarse, and parched!',
    formulaNameZh: '金银花罗汉果利咽方',
    formulaNameEn: 'Honeysuckle & Monk Fruit Soothing Tea',
    formulaSourceZh: '参考《中华人民共和国药典》清热利咽经典岭南凉茶配伍',
    formulaSourceEn: 'Based on Chinese Pharmacopoeia throat-soothing herbal formula',
    herbs: [
      {
        id: 'jinyinhua',
        nameZh: '金银花',
        nameEn: 'Honeysuckle (Jin Yin Hua)',
        jyutping: 'gam1 ngan4 faa1',
        dosage: '10g',
        natureZh: '甘寒 · 归肺心胃经｜清热解毒、疏散风热、消肿利咽',
        natureEn: 'Sweet-cold · Lung/Stomach | Clears heat toxins & soothes throat',
        patterns: ['金银花', '金銀花', 'gam1 ngan4 faa1', 'gam ngan faa', 'honeysuckle', 'jinyinhua', 'jin yin hua'],
        cardId: 'C3_10',
        iconUrl: '/game-assets/sprites/items/item_herb_jinyinhua.png?v=1',
      },
      {
        id: 'luohanguo',
        nameZh: '罗汉果',
        nameEn: 'Monk Fruit (Luo Han Guo)',
        jyutping: 'lo4 hon3 gwo2',
        dosage: '半个',
        natureZh: '甘凉 · 归肺大肠经｜清热润肺、利咽开音、天然回甘',
        natureEn: 'Sweet-cool · Lung meridian | Moistens lungs & restores voice',
        patterns: ['罗汉果', '羅漢果', 'lo4 hon3 gwo2', 'lo hon gwo', 'monk fruit', 'luohanguo', 'luo han guo'],
        cardId: 'C3_02',
        iconUrl: '/game-assets/sprites/items/item_C3_02.png',
      },
      {
        id: 'sangye_3',
        nameZh: '桑叶',
        nameEn: 'Mulberry Leaf (Sang Ye)',
        jyutping: 'song1 jip6',
        dosage: '8g',
        natureZh: '苦甘寒 · 归肺肝经｜疏风清肺、润燥止咳',
        natureEn: 'Cool · Lung/Liver | Clears Lung wind-heat & eases dryness',
        patterns: ['桑叶', '桑葉', 'song1 jip6', 'song jip', 'mulberry', 'sangye', 'sang ye'],
        cardId: 'C3_07',
        iconUrl: '/game-assets/sprites/items/item_herb_sangye.png?v=1',
      },
    ],
    eveningPromiseZh: '罗汉果敲碎现熬出甘甜、金银花后下留清香！芳姐你今晚返屋企前顺路过来攞啦！',
    eveningPromiseEn: 'Monk fruit brews naturally sweet and honeysuckle goes in last—stop by tonight on your way home!',
    patientAgreeZh: '多谢阿爷同两位后生仔！今晚散步顺路过来攞，辛苦晒！',
    patientAgreeEn: 'Thank you so much! I will swing by tonight on my walk home!',
    eveningPickupPraiseZh: '芳姐晚间取走回甘清润的「金银花罗汉果茶」，嗓子立刻舒服得能重新响亮叫卖啦！',
    eveningPickupPraiseEn: 'Auntie Fang picked up her sweet soothing Monk Fruit tea and got her bright voice right back!',
  },
];

// Capturable Lingnan herbal wellness terms in Chapter 3 consultation dialogues (C3_11 湿气重, C3_12 上火/热气)
const CASE_WELLNESS_CAPTURE: Record<
  string,
  {
    cardId: 'C3_11' | 'C3_12';
    termZh: string;
    termEn: string;
    cueZh: string;
    cueEn: string;
    iconUrl: string;
    audioUrl: string;
  }
> = {
  case_1: {
    cardId: 'C3_12',
    termZh: '上火（热气）',
    termEn: 'Internal Heat (Yit Hei)',
    cueZh: '熬夜眼红口苦 · 典型「上火 / 热气」',
    cueEn: 'All-nighter dry eyes & bitter mouth -> "Yit Hei"',
    iconUrl: '/game-assets/sprites/items/item_C3_12.png',
    audioUrl: '/game-assets/audio/voicebank/npc_grandpa_herb/card_C3_12.mp3',
  },
  case_2: {
    cardId: 'C3_11',
    termZh: '湿气重',
    termEn: 'Heavy Dampness',
    cueZh: '回南天困倦胸闷 · 典型「湿气重」',
    cueEn: 'Humid sluggishness -> "Heavy Dampness"',
    iconUrl: '/game-assets/sprites/items/item_C3_11.png',
    audioUrl: '/game-assets/audio/voicebank/npc_grandpa_herb/card_C3_11.mp3',
  },
  case_3: {
    cardId: 'C3_12',
    termZh: '上火（热气）',
    termEn: 'Internal Heat (Yit Hei)',
    cueZh: '风热咽痛发热 · 典型「上火 / 热气」',
    cueEn: 'Sore throat & heat -> "Yit Hei"',
    iconUrl: '/game-assets/sprites/items/item_C3_12.png',
    audioUrl: '/game-assets/audio/voicebank/npc_grandpa_herb/card_C3_12.mp3',
  },
};

const HERB_STANDARD_AUDIO: Record<string, string> = {
  C3_01: '/game-assets/audio/voicebank/npc_grandpa_herb/card_C3_01.mp3',
  C3_02: '/game-assets/audio/voicebank/npc_grandpa_herb/card_C3_02.mp3',
  C3_03: '/game-assets/audio/voicebank/npc_sz_student/card_C3_03.mp3',
  C3_04: '/game-assets/audio/voicebank/npc_grandpa_herb/card_C3_04.mp3',
  C3_05: '/game-assets/audio/voicebank/npc_grandpa_herb/card_C3_05.mp3',
  C3_06: '/game-assets/audio/voicebank/npc_grandpa_herb/card_C3_06.mp3',
  C3_07: '/game-assets/audio/voicebank/npc_grandpa_herb/card_C3_07.mp3',
  C3_08: '/game-assets/audio/voicebank/npc_grandpa_herb/card_C3_08.mp3',
  C3_09: '/game-assets/audio/voicebank/npc_grandpa_herb/card_C3_09.mp3',
  C3_10: '/game-assets/audio/voicebank/npc_grandpa_herb/card_C3_10.mp3',
};

// Zone boundaries on the 0..100% pulse bar:
// Green: 0..100 (widest) | Yellow: 28..72 (medium) | Red: 44..56 (narrow precision core!)
const YELLOW_MIN = 28;
const YELLOW_MAX = 72;
const RED_MIN = 44;
const RED_MAX = 56;

export const HerbalChapter3: React.FC<Props> = ({
  chapter,
  profile,
  onFinish,
  onExit,
  onReturnHome,
  onOpenSettings,
  onRecordLearnedCard,
  onRecordMetNpc,
  onUnlockAchievement,
  onRecordMishear,
  onAddCoins,
  onCollectZhihuTip,
}) => {
  const lang = profile.lang;

  const [caseIdx, setCaseIdx] = useState(0);
  const [step, setStep] = useState<'pulse' | 'diagnosis' | 'brewing' | 'promise' | 'evening_pickup'>('pulse');
  const [paused, setPaused] = useState(false);
  const [diagTurn, setDiagTurn] = useState<0 | 1 | 2>(0); // 0=Grandpa pulse, 1=Patient symptom, 2=Grandpa formula

  // Pulse Timing Mini-Game state
  const [pointerPos, setPointerPos] = useState<number>(12);
  const [pulseRunning, setPulseRunning] = useState<boolean>(true);
  const [pulseResult, setPulseResult] = useState<'none' | 'red' | 'yellow' | 'green'>('none');
  const posRef = useRef<number>(12);
  const dirRef = useRef<number>(1);
  const lastFrameRef = useRef<number>(0);

  // Brewing state (speak each herb in the prescription!)
  const [addedHerbs, setAddedHerbs] = useState<string[]>([]);
  const [spokenInput, setSpokenInput] = useState('');
  const [brewFeedback, setBrewFeedback] = useState<string | null>(null);
  const [liuState, setLiuState] = useState<'liu_idle' | 'liu_success' | 'liu_unsure'>('liu_idle');
  const [peekOpen, setPeekOpen] = useState(false);
  const [flameEggDone, setFlameEggDone] = useState(false);
  const [flameEggMsg, setFlameEggMsg] = useState<string | null>(null);
  const [capturedWellnessIds, setCapturedWellnessIds] = useState<string[]>(() =>
    profile.learned_cards.filter((id) => id === 'C3_11' || id === 'C3_12')
  );
  const [wellnessToast, setWellnessToast] = useState<string | null>(null);

  // Coins & scoring
  const [perfectPulses, setPerfectPulses] = useState(0);
  const [brewScores, setBrewScores] = useState<number[]>([]);
  const [halvedHerbCount, setHalvedHerbCount] = useState(0);
  const [cantoneseHerbCount, setCantoneseHerbCount] = useState(0);
  const [coinBurst, setCoinBurst] = useState<{ amount: number; label: string; key: number } | null>(null);
  const [coinHudPop, setCoinHudPop] = useState(0);
  const [activeMishearCgId, setActiveMishearCgId] = useState<string | null>(null);
  const [llmCoach, setLlmCoach] = useState<LlmCoachFeedback | null>(null);
  const [mishears, setMishears] = useState<string[]>([]);
  const seenMishearLocalRef = useRef<Set<string>>(new Set(profile.mishear_history || []));
  const eveningRewardGivenRef = useRef(false);
  const usedPeekRef = useRef(false);

  const triggerFirstMishearCg = useCallback(
    (cardId: string) => {
      const scene = MISHEAR_CG_MAP[cardId];
      if (!scene) return;
      onRecordMishear?.(cardId);
      setMishears((prev) => (prev.includes(scene.mishearGagZh) ? prev : [...prev, scene.mishearGagZh]));
      if (
        profile.role !== 'developer' &&
        (profile.mishear_history.includes(cardId) || seenMishearLocalRef.current.has(cardId))
      ) {
        return;
      }
      seenMishearLocalRef.current.add(cardId);
      setActiveMishearCgId(cardId);
    },
    [onRecordMishear, profile.mishear_history, profile.role]
  );

  const { recording, rms, ambientNoiseHigh, liveTranscript, startRecording, stopRecording } = useMicRecorder();

  const currentCase = PATIENT_CASES[caseIdx] || PATIENT_CASES[0];
  const currentWellnessCapture = CASE_WELLNESS_CAPTURE[currentCase.id];
  const handleCaptureWellnessTerm = useCallback(
    (playVoice = true) => {
      if (!currentWellnessCapture) return;
      const { cardId, termZh, termEn, audioUrl } = currentWellnessCapture;
      const already = capturedWellnessIds.includes(cardId) || profile.learned_cards.includes(cardId);
      // Once a codex term has already been captured, it can never be captured again.
      if (already) return;
      onRecordLearnedCard(cardId);
      setCapturedWellnessIds((prev) => (prev.includes(cardId) ? prev : [...prev, cardId]));
      if (playVoice) {
        playSfx('perfect', profile.sfx_volume);
        playManagedVoiceAudio(audioUrl, profile.sfx_volume, { force: true });
      }
      setWellnessToast(
        t(
          lang,
          `已捕捉凉茶词条「${termZh}」并收录至图鉴！`,
          `Captured herbal term "${termEn}" into Codex!`
        )
      );
      window.setTimeout(() => setWellnessToast(null), 3200);
    },
    [currentWellnessCapture, capturedWellnessIds, profile.learned_cards, profile.sfx_volume, onRecordLearnedCard, lang]
  );
  const nextHerb: HerbDef | undefined = useMemo(
    () => currentCase.herbs.find((h) => !addedHerbs.includes(h.id)),
    [currentCase, addedHerbs]
  );

  const triggerCoins = useCallback(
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

  useEffect(() => {
    return () => stopAllVoiceAudio();
  }, []);

  // Record met NPCs as each patient arrives
  useEffect(() => {
    onRecordMetNpc('npc_grandpa_herb');
    onRecordMetNpc(currentCase.npcId);
  }, [currentCase.npcId, onRecordMetNpc]);

  // Variable-speed pointer animation loop for the Pulse Mini-Game!
  useEffect(() => {
    if (step !== 'pulse' || !pulseRunning || paused) return;
    let rafId = 0;
    lastFrameRef.current = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;
      const tSec = now / 1000;

      // Distinct variable speed profile per TCM pulse type!
      let speed = 64; // pct per second
      if (currentCase.pulseSpeedProfile === 'wiry_surge') {
        // 弦数脉: taut fast baseline with sudden mid-stroke surge
        const surge = Math.pow(Math.sin(tSec * 3.8), 2);
        speed = 54 + 66 * surge;
      } else if (currentCase.pulseSpeedProfile === 'slippery_wave') {
        // 滑数脉: rolling pearl-like alternating slow & fast wave
        speed = 40 + 82 * (0.5 + 0.5 * Math.sin(tSec * 2.9));
      } else {
        // 浮数脉: brisk double-beat pulse burst
        speed = 48 + 86 * Math.abs(Math.sin(tSec * 4.8));
      }

      let nextPos = posRef.current + dirRef.current * speed * dt;
      if (nextPos >= 98) {
        nextPos = 98;
        dirRef.current = -1;
      } else if (nextPos <= 2) {
        nextPos = 2;
        dirRef.current = 1;
      }
      posRef.current = nextPos;
      setPointerPos(nextPos);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [step, pulseRunning, paused, currentCase.pulseSpeedProfile]);

  const handleLockPulse = useCallback(() => {
    if (step !== 'pulse' || !pulseRunning) return;
    const pos = posRef.current;
    setPulseRunning(false);

    if (pos >= RED_MIN && pos <= RED_MAX) {
      setPulseResult('red');
      setPerfectPulses((n) => {
        const next = n + 1;
        if (next >= 2) onUnlockAchievement('ACH_05');
        return next;
      });
      playSfx('perfect', profile.sfx_volume);
      triggerCoins(15, t(lang, '精准把到红心脉门！', 'Bullseye Pulse!'));
      window.setTimeout(() => {
        setDiagTurn(0);
        setStep('diagnosis');
      }, 900);
    } else if (pos >= YELLOW_MIN && pos <= YELLOW_MAX) {
      setPulseResult('yellow');
      playSfx('unsure', profile.sfx_volume);
    } else {
      setPulseResult('green');
      playSfx('panic', profile.sfx_volume);
      window.setTimeout(() => {
        setPulseResult('none');
        setPulseRunning(true);
      }, 950);
    }
  }, [step, pulseRunning, profile.sfx_volume, triggerCoins, onUnlockAchievement, lang]);

  // Spacebar listener for the Pulse Mini-Game!
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (paused) return;
      if (document.activeElement?.tagName === 'INPUT') return;
      if (step === 'pulse' && e.code === 'Space') {
        e.preventDefault();
        handleLockPulse();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [step, paused, handleLockPulse]);

  const sfxVolRef = useRef(profile.sfx_volume);
  sfxVolRef.current = profile.sfx_volume;

  // Auto-play the on-screen patient's Cantonese voice when entering the pulse-taking scene
  useEffect(() => {
    if (step !== 'pulse') return;
    if (currentCase.patientPulseIntroAudio) {
      playManagedVoiceAudio(currentCase.patientPulseIntroAudio, sfxVolRef.current);
    }
  }, [step, currentCase.patientPulseIntroAudio]);

  // Auto-play Cantonese voice ONCE during Diagnosis turns (no replay on volume change!)
  useEffect(() => {
    if (step !== 'diagnosis') return;
    if (diagTurn === 0) {
      playManagedVoiceAudio(currentCase.grandpaPulseAudio, sfxVolRef.current);
    } else if (diagTurn === 1) {
      playManagedVoiceAudio(currentCase.patientSymptomAudio, sfxVolRef.current);
    } else {
      stopAllVoiceAudio();
    }
  }, [step, diagTurn, currentCase.grandpaPulseAudio, currentCase.patientSymptomAudio]);

  // Preserve Chapter 3 Stove Flame Easter Egg while recording! (Unlocks ACH_03 猛火炼茶师 + triggers C3_05 comedy bonus first time)
  useEffect(() => {
    if (step !== 'brewing' || !recording || flameEggDone) return;
    if (rms >= 0.45) {
      setFlameEggDone(true);
      onUnlockAchievement('ACH_03');
      triggerCoins(20, t(lang, '猛火镬气彩蛋！', 'Stove Flame Easter Egg!'));
      setFlameEggMsg(
        t(lang, '猛火彩蛋触发！砂锅盖被声浪顶得哒哒跳，阿爷笑着喊转细火！', 'Flame Easter Egg! Your loud voice made the clay lid dance!')
      );
      triggerFirstMishearCg('C3_05');
      window.setTimeout(() => setFlameEggMsg(null), 3200);
    }
  }, [step, recording, rms, flameEggDone, onUnlockAchievement, triggerCoins, triggerFirstMishearCg, lang]);

  // Evening pickup finale bonus coins (halved if player relied mainly on Mandarin/English)
  useEffect(() => {
    if (step !== 'evening_pickup' || eveningRewardGivenRef.current) return;
    eveningRewardGivenRef.current = true;
    onUnlockAchievement('ACH_11');
    const mostlyNonCantonese = halvedHerbCount > 0 && halvedHerbCount >= cantoneseHerbCount;
    triggerCoins(
      mostlyNonCantonese ? 22 : 45,
      mostlyNonCantonese
        ? t(lang, '三剂凉茶交付（普通话/英语抓药赏金对半）！', 'All 3 Brews Delivered (Non-Cantonese: Half Coins)!')
        : t(lang, '三剂现熬凉茶全数交付！', 'All 3 Fresh Brews Delivered!')
    );
  }, [step, halvedHerbCount, cantoneseHerbCount, onUnlockAchievement, triggerCoins, lang]);

  const handleSayHerb = async (rawInput?: string, audioBlob?: Blob) => {
    const text = (rawInput ?? spokenInput).trim();
    if ((!text && !audioBlob) || step !== 'brewing') return;
    setSpokenInput('');

    // Unified Scheme 1 (ALWAYS ON for recorded audio) + Scheme 1+2 (when Settings LLM switch is ON):
    // Runs BEFORE any local herb matching so Mandarin or wrong audio NEVER sneaks into the pot!
    if (audioBlob && audioBlob.size > 0) {
      const remainingHerbs = currentCase.herbs.filter((h) => !addedHerbs.includes(h.id));
      const normHint = text.toLowerCase().replace(/[\s，。！？,.!?]/g, '');
      const hintedHerb = normHint
        ? remainingHerbs.find((h) =>
            h.patterns.some((pat) => {
              const pNorm = pat.toLowerCase().replace(/\s+/g, '');
              return normHint.includes(pNorm) || (pNorm.length >= 2 && /[\u4e00-\u9fff]/.test(pNorm) && normHint.includes(pNorm.slice(0, 2)));
            })
          )
        : undefined;
      const targetHerb = hintedHerb || nextHerb;
      if (targetHerb) {
        setBrewFeedback(
          t(lang, `正在评审「${targetHerb.nameZh}」的粤语发音…`, `Scoring your Cantonese for "${targetHerb.nameEn}"...`)
        );
        const jev = await classifyAudioWithJev({
          playerId: profile.player_id,
          audioBlob,
          chapterId: 'ch3_herbal',
          targetCardId: targetHerb.cardId,
          targetWord: targetHerb.nameZh,
          spokenText: text,
          useLlmPrecision: Boolean(profile.llm_precision_mode),
        });

        // Primary Game Scoring Engine: Qwen3-ASR-1.7B API (>= 60 pass + accuracy-tiered coins);
        // centered popup only shows when Settings switch `llm_precision_mode` is ON!
        const primaryEval = jev?.llm_coach?.ok ? jev.llm_coach : jev?.qwen_eval?.ok ? jev.qwen_eval : null;
        if (primaryEval) {
          const coach = primaryEval;
          const reward = getLlmTieredCoins(coach, 'ch3');
          if (profile.llm_precision_mode && jev?.llm_coach?.ok) {
            setLlmCoach({
              ...coach,
              passed: reward.passed,
              coins_awarded: reward.passed ? reward.coins : 0,
            });
          } else {
            setLlmCoach(null);
          }
          if (!reward.passed) {
            setLiuState('liu_unsure');
            if (coach.verdict === 'mishear' && MISHEAR_CG_MAP[targetHerb.cardId]) {
              playSfx('panic', profile.sfx_volume);
              const scene = MISHEAR_CG_MAP[targetHerb.cardId];
              setBrewFeedback(
                t(
                  lang,
                  `空耳偏移「${scene.mishearGagZh}」（${coach.score} 分，需 ≥60 分合格）！「${targetHerb.nameZh}」未入锅，请再用粤语重念一次！`,
                  `Mishear "${scene.mishearGagEn}" (${coach.score}/100, need 60+ to pass)! "${targetHerb.nameEn}" not added—try again!`
                )
              );
              triggerFirstMishearCg(targetHerb.cardId);
            } else {
              playSfx('unsure', profile.sfx_volume);
              const herbStdUrl = HERB_STANDARD_AUDIO[targetHerb.cardId];
              if (!coach.is_mandarin) {
                playManagedVoiceAudio(getNpcConfusedAudioUrl('npc_grandpa_herb'), profile.sfx_volume, {
                  force: true,
                  onEnd: () => {
                    if (herbStdUrl) playCardAudio(herbStdUrl, targetHerb.nameZh, profile.sfx_volume, true);
                  },
                });
              } else if (herbStdUrl) {
                playCardAudio(herbStdUrl, targetHerb.nameZh, profile.sfx_volume, true);
              }
              setBrewFeedback(
                t(
                  lang,
                  coach.is_mandarin
                    ? `听出你刚刚是用普通话念「${targetHerb.nameZh}」（${coach.score} 分，需 ≥60 分合格），未入锅！已为你播放标准粤语示范（${targetHerb.jyutping}），跟着再念一次！`
                    : `发音得分 ${coach.score} 分（需 ≥60 分合格），「${targetHerb.nameZh}」未入锅！已为你播放标准粤语示范（${targetHerb.jyutping}），跟着再念一次吧！`,
                  `Score ${coach.score}/100 (need 60+ to pass). Listen to the standard Cantonese demo for "${targetHerb.nameEn}" (${targetHerb.jyutping}) and try again!`
                )
              );
            }
            logPlaytestMishear({
              playerId: profile.player_id,
              chapterId: 'ch3_herbal',
              roundId: currentCase.id,
              targetCardId: targetHerb.cardId,
              targetWord: targetHerb.nameZh,
              spokenInput: coach.heard_text || text || '[audio-llm]',
              tier: 3,
              cgTriggered: coach.verdict === 'mishear' && Boolean(MISHEAR_CG_MAP[targetHerb.cardId]),
              cgCardId: coach.verdict === 'mishear' ? targetHerb.cardId : '',
              misheardJoke: coach.feedback_zh,
              source: 'ch3_herbal_llm',
            });
            return;
          }

          const nextAdded = [...addedHerbs, targetHerb.id];
          setAddedHerbs(nextAdded);
          onRecordLearnedCard(targetHerb.cardId);
          if (usedPeekRef.current) onUnlockAchievement('ACH_07');
          setLiuState(coach.score >= 75 ? 'liu_success' : 'liu_unsure');
          setCantoneseHerbCount((c) => c + 1);
          setBrewScores((prev) => [...prev, coach.score]);
          playSfx('perfect', profile.sfx_volume);
          triggerCoins(
            reward.coins,
            t(
              lang,
              `「${targetHerb.nameZh}」${reward.gradeZh}（${coach.score}分）！`,
              `${targetHerb.nameEn} · ${reward.gradeEn} (${coach.score}/100)!`
            )
          );
          setBrewFeedback(
            t(
              lang,
              `${reward.gradeZh}（${coach.score}分，+${reward.coins}金币）！刘看山把 ${targetHerb.dosage}「${targetHerb.nameZh}」放进砂锅中（${targetHerb.natureZh}）。`,
              `${reward.gradeEn} (${coach.score}/100, +${reward.coins} coins)! Liu added ${targetHerb.dosage} of ${targetHerb.nameEn} into the pot.`
            )
          );
          if (nextAdded.length >= currentCase.herbs.length) {
            onUnlockAchievement('ACH_03');
            window.setTimeout(() => {
              setStep('promise');
            }, 1250);
          }
          return;
        }

        // Mode 1 (Default Scheme 3 Audio Language Gate — rejects Mandarin & English):
        if (jev?.ok && jev.engine !== 'jev_unavailable') {
          if (jev.is_mandarin || jev.choice === 'mandarin' || jev.is_english || jev.choice === 'english') {
            const isEn = Boolean(jev.is_english || jev.choice === 'english');
            setLiuState('liu_unsure');
            playSfx('unsure', profile.sfx_volume);
            const herbStdUrl = HERB_STANDARD_AUDIO[targetHerb.cardId];
            if (herbStdUrl) {
              playCardAudio(herbStdUrl, targetHerb.nameZh, profile.sfx_volume, true);
            }
            setBrewFeedback(
              t(
                lang,
                isEn
                  ? `听出你刚刚讲紧英文哦，「${targetHerb.nameZh}」未入锅！已播放标准粤语示范（${targetHerb.jyutping}），跟着再念一次吧！`
                  : `听出你刚刚是用普通话念「${targetHerb.nameZh}」哦，未入锅！已播放标准粤语示范（${targetHerb.jyutping}），跟着再念一次吧！`,
                isEn
                  ? `That sounded like English for "${targetHerb.nameEn}"—listen to the Cantonese demo (${targetHerb.jyutping}) and try again!`
                  : `That sounded like Mandarin for "${targetHerb.nameEn}"—listen to the Cantonese demo (${targetHerb.jyutping}) and try again!`
              )
            );
            logPlaytestMishear({
              playerId: profile.player_id,
              chapterId: 'ch3_herbal',
              roundId: currentCase.id,
              targetCardId: targetHerb.cardId,
              targetWord: targetHerb.nameZh,
              spokenInput: text || (isEn ? '[audio-english]' : '[audio-mandarin]'),
              tier: 3,
              cgTriggered: false,
              misheardJoke: isEn ? '音频检验拦截英文发音' : '音频检验拦截普通话发音',
              source: 'ch3_herbal_lang_gate',
            });
            return;
          }

          const assignedId = jev.threshold_met && jev.assigned_card_id ? jev.assigned_card_id : '';
          if (assignedId && MISHEAR_CG_MAP[assignedId]) {
            const scene = MISHEAR_CG_MAP[assignedId];
            setLiuState('liu_unsure');
            playSfx('panic', profile.sfx_volume);
            const confPct = Math.round(((jev.top_mishear_prob ?? 0) as number) * 100);
            const thrPct = Math.round(((jev.threshold ?? 0.14) as number) * 100);
            setBrewFeedback(
              t(
                lang,
                `语音空耳命中「${scene.mishearGagZh}」（${confPct}% > 阈值 ${thrPct}%）！砂锅差点听岔，再准确念一次「${targetHerb.nameZh}」吧！`,
                `Audio Mishear "${scene.mishearGagEn}" (${confPct}% > threshold ${thrPct}%)! Try pronouncing "${targetHerb.nameEn}" clearly!`
              )
            );
            triggerFirstMishearCg(assignedId);
            logPlaytestMishear({
              playerId: profile.player_id,
              chapterId: 'ch3_herbal',
              roundId: currentCase.id,
              targetCardId: targetHerb.cardId,
              targetWord: targetHerb.nameZh,
              spokenInput: text || '[audio-jev]',
              tier: 3,
              cgTriggered: true,
              cgCardId: assignedId,
              misheardJoke: scene.mishearGagZh,
              source: 'ch3_herbal_jev',
            });
            return;
          }

          if (jev.choice === 'correct' && !jev.is_mandarin) {
            const nextAdded = [...addedHerbs, targetHerb.id];
            setAddedHerbs(nextAdded);
            onRecordLearnedCard(targetHerb.cardId);
            if (usedPeekRef.current) onUnlockAchievement('ACH_07');
            setLiuState('liu_success');
            setCantoneseHerbCount((c) => c + 1);
            setBrewScores((prev) => [...prev, 92]);
            playSfx('perfect', profile.sfx_volume);
            triggerCoins(15, t(lang, `「${targetHerb.nameZh}」准确入锅！`, `Added ${targetHerb.nameEn}!`));
            setBrewFeedback(
              t(
                lang,
                `好精准！刘看山把 ${targetHerb.dosage}「${targetHerb.nameZh}」放进砂锅中（${targetHerb.natureZh}）。`,
                `Spot on! Liu added ${targetHerb.dosage} of ${targetHerb.nameEn} into the clay pot.`
              )
            );
            if (nextAdded.length >= currentCase.herbs.length) {
              onUnlockAchievement('ACH_03');
              window.setTimeout(() => {
                setStep('promise');
              }, 1250);
            }
            return;
          }

          // Scheme 1 explicitly classified as unrelated / unclear speech -> reject cleanly instead of letting Chrome ASR guess
          if (
            !text ||
            (jev.choice === 'other' && (jev.other_prob ?? 0) >= 0.65 && (jev.target_avg_logprob ?? -20) < -3.85)
          ) {
            setLiuState('liu_unsure');
            playSfx('unsure', profile.sfx_volume);
            const herbStdUrl = HERB_STANDARD_AUDIO[targetHerb.cardId];
            playManagedVoiceAudio(getNpcConfusedAudioUrl('npc_grandpa_herb'), profile.sfx_volume, {
              force: true,
              onEnd: () => {
                if (herbStdUrl) playCardAudio(herbStdUrl, targetHerb.nameZh, profile.sfx_volume, true);
              },
            });
            setBrewFeedback(
              t(
                lang,
                `嗯？后生仔你啱啱讲咩呀，阿爷冇听明白——药方下一味是「${targetHerb.nameZh}」，听一次标准示范（${targetHerb.jyutping}）再念吧！`,
                `Hm? Grandpa did not catch that — listen to "${targetHerb.nameEn}" (${targetHerb.jyutping}) and try again!`
              )
            );
            return;
          }
        }
      }
    }

    if (!text) {
      if (nextHerb) {
        setLiuState('liu_unsure');
        playSfx('unsure', profile.sfx_volume);
        const herbStdUrl = HERB_STANDARD_AUDIO[nextHerb.cardId];
        playManagedVoiceAudio(getNpcConfusedAudioUrl('npc_grandpa_herb'), profile.sfx_volume, {
          force: true,
          onEnd: () => {
            if (herbStdUrl) playCardAudio(herbStdUrl, nextHerb.nameZh, profile.sfx_volume, true);
          },
        });
        setBrewFeedback(
          t(
            lang,
            `嗯？后生仔你啱啱讲咩呀，阿爷冇听明白——药方下一味是「${nextHerb.nameZh}」，听一次标准示范再念吧！`,
            `Hm? Grandpa did not catch that — listen to "${nextHerb.nameEn}" (${nextHerb.jyutping}) and try again!`
          )
        );
      }
      return;
    }

    const norm = text.toLowerCase().replace(/[\s，。！？,.!?]/g, '');

    // BUG-50: Strictly threshold-gated (>= 0.65) Chapter 3 Mishear CG matching!
    // Intercepts genuine herbal mishear gags BEFORE fuzzy herb matching,
    // and NEVER falsely triggers C3_04 (带货) or unrelated CGs on ordinary misses.
    const herbalMishear = matchMishearScene(text, {
      chapterId: 'ch3_herbal',
      targetCardId: nextHerb?.cardId,
    });

    if (herbalMishear) {
      setLiuState('liu_unsure');
      playSfx('panic', profile.sfx_volume);
      setBrewFeedback(
        t(
          lang,
          `哎呀空耳翻车「${herbalMishear.gagLabelZh}」（匹配度 ${Math.round(herbalMishear.confidence * 100)}%）！「${text}」把砂锅吓一跳，快再准确念一次药方里的草药吧！`,
          `Hilarious mishear "${herbalMishear.gagLabelEn}" (${Math.round(herbalMishear.confidence * 100)}%)! "${text}" startled the clay pot—try pronouncing the herb clearly!`
        )
      );
      triggerFirstMishearCg(herbalMishear.cardId);
      logPlaytestMishear({
        playerId: profile.player_id,
        chapterId: 'ch3_herbal',
        roundId: currentCase.id,
        targetCardId: nextHerb?.cardId || herbalMishear.cardId,
        targetWord: nextHerb?.nameZh || '',
        spokenInput: text,
        tier: 3,
        cgTriggered: true,
        cgCardId: herbalMishear.cardId,
        misheardJoke: herbalMishear.gagLabelZh,
        source: 'ch3_herbal',
      });
      return;
    }

    // Check against ANY remaining herb in the prescription (flexible order!)
    // Distinguish authentic Cantonese / Jyutping vs English or Mandarin pinyin/phrasing (halved score & coins!)
    const hasCantoneseHerbCue = /唔该|唔該|畀|啲|落|嚟|嘅|呢味/.test(text);
    const hasMandarinHerbFrame =
      !hasCantoneseHerbCue &&
      /请问|請問|麻烦|麻煩|我要|给我|給我|来点|來點|放点|放點|加点|加點|这个|這個|谢谢|謝謝/.test(text);
    const isEnglishOrMandarinPinyinPat = (pat: string): boolean => {
      const p = pat.toLowerCase().trim();
      // CJK Chinese herb names are handled separately; among ASCII patterns, Jyutping uses Cantonese spellings
      // while English names & Mandarin pinyin are flagged for half score.
      if (/[\u4e00-\u9fff]/.test(p)) return false;
      return /^(prunella|xiakucao|xia ku cao|mulberry|sangye|sang ye|chrysanthemum|juhua|ju hua|abrus|jigucao|ji gu cao|kapok|mumianhua|mu mian hua|frangipani|jidanhua|ji dan hua|honeysuckle|jinyinhua|jin yin hua|monk fruit|luohanguo|luo han guo)$/.test(
        p
      );
    };

    const remaining = currentCase.herbs.filter((h) => !addedHerbs.includes(h.id));
    let matched: HerbDef | undefined;
    let matchedViaNonCantonese = false;
    let matchedLang: 'cantonese' | 'mandarin' | 'english' = 'cantonese';

    for (const h of remaining) {
      const hitPat = h.patterns.find((pat) => {
        const pNorm = pat.toLowerCase().replace(/\s+/g, '');
        return norm.includes(pNorm) || (pNorm.length >= 2 && /[\u4e00-\u9fff]/.test(pNorm) && norm.includes(pNorm.slice(0, 2)));
      });
      if (hitPat) {
        matched = h;
        const nonCantoPat = isEnglishOrMandarinPinyinPat(hitPat);
        if (nonCantoPat || hasMandarinHerbFrame) {
          matchedViaNonCantonese = true;
          const isEn =
            /^(prunella|mulberry|chrysanthemum|abrus|kapok|frangipani|honeysuckle|monk fruit)$/.test(
              hitPat.toLowerCase().trim()
            ) || (!/[\u4e00-\u9fff]/.test(text) && nonCantoPat && !/(cao|ye|hua|guo)$/.test(hitPat.toLowerCase().replace(/\s+/g, '')));
          matchedLang = isEn ? 'english' : 'mandarin';
        }
        break;
      }
    }

    if (matched) {
      const nextAdded = [...addedHerbs, matched.id];
      setAddedHerbs(nextAdded);
      onRecordLearnedCard(matched.cardId);
      if (usedPeekRef.current) onUnlockAchievement('ACH_07');
      if (matchedViaNonCantonese) {
        setLiuState('liu_unsure');
        setHalvedHerbCount((c) => c + 1);
        setBrewScores((prev) => [...prev, 48]);
        playSfx('unsure', profile.sfx_volume);
        triggerCoins(
          7,
          matchedLang === 'english'
            ? t(lang, `英语念「${matched.nameZh}」· 得分与金币对半！`, `English "${matched.nameEn}" · Half Score & Coins!`)
            : t(lang, `普通话念「${matched.nameZh}」· 得分与金币对半！`, `Mandarin "${matched.nameEn}" · Half Score & Coins!`)
        );
        setBrewFeedback(
          t(
            lang,
            `阿爷听得明你用${matchedLang === 'english' ? '英语' : '普通话'}念「${matched.nameZh}」入锅啦，不过用普通话/英语直念得分与赏金对半（+7金币）！下味试下跟粤拼（${matched.jyutping}）用粤语读啦！`,
            `Grandpa understood your ${matchedLang === 'english' ? 'English' : 'Mandarin'} and added ${matched.dosage} of ${matched.nameEn}, but score & coins are halved (+7 coins)! Try Cantonese (${matched.jyutping}) next!`
          )
        );
      } else {
        setLiuState('liu_success');
        setCantoneseHerbCount((c) => c + 1);
        setBrewScores((prev) => [...prev, 95]);
        playSfx('perfect', profile.sfx_volume);
        triggerCoins(15, t(lang, `「${matched.nameZh}」准确入锅！`, `Added ${matched.nameEn}!`));
        setBrewFeedback(
          t(
            lang,
            `好精准！刘看山把 ${matched.dosage}「${matched.nameZh}」放进砂锅中（${matched.natureZh}）。`,
            `Spot on! Liu added ${matched.dosage} of ${matched.nameEn} into the clay pot.`
          )
        );
      }
      if (nextAdded.length >= currentCase.herbs.length) {
        onUnlockAchievement('ACH_03');
        window.setTimeout(() => {
          setStep('promise');
        }, 1250);
      }
    } else if (nextHerb) {
      // Ordinary unrecognized input (below mishear threshold) -> gentle retry hint ONLY, NO false CG!
      logPlaytestMishear({
        playerId: profile.player_id,
        chapterId: 'ch3_herbal',
        roundId: currentCase.id,
        targetCardId: nextHerb.cardId,
        targetWord: nextHerb.nameZh,
        spokenInput: text,
        tier: 3,
        cgTriggered: false,
        misheardJoke: `凉茶抓药未识别（目标：${nextHerb.nameZh}）`,
        source: 'ch3_herbal',
      });
      setLiuState('liu_unsure');
      playSfx('unsure', profile.sfx_volume);
      const herbStdUrl = HERB_STANDARD_AUDIO[nextHerb.cardId];
      playManagedVoiceAudio(getNpcConfusedAudioUrl('npc_grandpa_herb'), profile.sfx_volume, {
        force: true,
        onEnd: () => {
          if (herbStdUrl) playCardAudio(herbStdUrl, nextHerb.nameZh, profile.sfx_volume, true);
        },
      });
      setBrewFeedback(
        t(
          lang,
          `嗯？后生仔你啱啱讲咩呀，阿爷冇听明白——药方下一味是「${nextHerb.nameZh}」，听一次标准粤语示范再念吧！`,
          `Hm? Grandpa did not catch "${text}" — listen to "${nextHerb.nameEn}" (${nextHerb.jyutping}) and try again!`
        )
      );
    }
  };

  const handleMicToggle = async () => {
    const handleRecordedHerb = async (clip: { audioBlob?: Blob; spokenText: string; noiseRejected?: boolean }) => {
      if (clip.noiseRejected && !clip.spokenText) {
        setLiuState('liu_unsure');
        playSfx('unsure', profile.sfx_volume);
        setBrewFeedback(
          t(
            lang,
            '检测到持续环境噪音干扰（要求 0 噪音环境开麦）！请保持安静并靠近麦克风再念药名！',
            'High background noise detected! Please keep a quiet (0-noise) space and speak the herb again!'
          )
        );
        return;
      }
      if (clip.spokenText || clip.audioBlob) {
        await handleSayHerb(clip.spokenText || '', clip.audioBlob);
      } else {
        setLiuState('liu_unsure');
        playSfx('unsure', profile.sfx_volume);
        setBrewFeedback(
          t(
            lang,
            '未听到清晰人声，请保持安静环境并靠近麦克风再念药名！',
            'No clear voice detected — please speak closer to the mic in a quiet spot!'
          )
        );
      }
    };

    if (recording) {
      const clip = await stopRecording();
      await handleRecordedHerb(clip);
      return;
    }
    await startRecording({
      silenceMs: 1400,
      maxNoSpeechMs: 5500,
      onAutoStop: () => {
        stopRecording().then((clip) => {
          void handleRecordedHerb(clip);
        });
      },
    });
  };

  const handleAdvancePatient = () => {
    stopAllVoiceAudio();
    playSfx('click', profile.sfx_volume);
    if (caseIdx + 1 < PATIENT_CASES.length) {
      setCaseIdx((i) => i + 1);
      setAddedHerbs([]);
      setBrewFeedback(null);
      setLiuState('liu_idle');
      setPulseResult('none');
      posRef.current = 12;
      dirRef.current = 1;
      setPointerPos(12);
      setPulseRunning(true);
      setStep('pulse');
    } else {
      setStep('evening_pickup');
    }
  };

  const activeBgUrl =
    step === 'evening_pickup'
      ? '/game-assets/sprites/bg/bg_ch3_dusk.jpg'
      : currentCase.bgUrl;

  return (
    <div style={{ position: 'relative' }}>
      {/* Minimal Stage 3 HUD */}
      <div className="hud-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="hud-pill">{t(lang, '第三关 饮凉茶', 'Stage 3: Herbal Tea')}</span>
          <span key={coinHudPop} className={`coin-hud-pill ${coinHudPop > 0 ? 'coin-pop' : ''}`}>
            <PixelIcon name="coin" size={18} />
            {profile.coins || 0}
          </span>
          <span className="hud-pill">
            {step === 'evening_pickup'
              ? t(lang, '晚间街坊来取茶', 'Evening Pickup')
              : `${t(lang, currentCase.timeStageZh, currentCase.timeStageEn)}（${caseIdx + 1}/${PATIENT_CASES.length}）`}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          {profile.role === 'developer' && step !== 'evening_pickup' && (
            <button
              className="px-btn px-btn-sm px-btn-jade"
              onClick={() => setStep('evening_pickup')}
            >
              DEV 直达晚间取茶
            </button>
          )}
          <button
            className="px-btn px-btn-sm"
            onClick={() => {
              playSfx('click', profile.sfx_volume);
              usedPeekRef.current = true;
              setPeekOpen((v) => !v);
            }}
          >
            <PixelIcon name="note" size={16} />
            {t(lang, '偷瞄小抄', 'Quick Peek')}
          </button>
          <button className="px-btn px-btn-sm" onClick={onOpenSettings}>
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
          >
            ←
          </button>
        </div>
      </div>

      {/* Quick Peek Sheet for Current Herbal Prescription */}
      {peekOpen && (
        <div
          className="px-card"
          style={{
            position: 'absolute',
            right: 12,
            top: 58,
            width: 350,
            maxWidth: 'calc(100% - 24px)',
            zIndex: 35,
            background: '#fffbe8',
            borderColor: 'var(--jade-dark)',
            boxShadow: '0 8px 18px rgba(0,0,0,0.32)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <strong>{t(lang, currentCase.formulaNameZh, currentCase.formulaNameEn)}</strong>
            <button className="px-btn px-btn-sm" onClick={() => setPeekOpen(false)}>
              X
            </button>
          </div>
          <div style={{ fontSize: 12, lineHeight: 1.75, fontWeight: 700 }}>
            {currentCase.herbs.map((h) => {
              const dosageLabel = h.dosage === '半个' ? t(lang, '半个', '1/2 fruit') : h.dosage;
              return (
                <div key={h.id}>
                  • <strong>{t(lang, h.nameZh, h.nameEn)}</strong> ({h.jyutping}) · {dosageLabel}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Floating Gold Coins++ VFX */}
      {coinBurst && (
        <div key={coinBurst.key} className="coin-burst-layer" style={{ left: '50%', top: '28%' }}>
          <div className="coin-spark-row">
            <PixelIcon name="coin" size={24} />
            <PixelIcon name="coin" size={28} />
            <PixelIcon name="coin" size={24} />
          </div>
          <div className="coin-burst-badge">
            <PixelIcon name="coin" size={20} />
            <span>+{coinBurst.amount} {t(lang, '金币!', 'COINS!')}</span>
          </div>
          <div style={{ marginTop: 4, background: 'rgba(36,22,12,0.85)', color: '#ffefad', padding: '2px 10px', borderRadius: 999, fontSize: 12, fontWeight: 900 }}>
            {coinBurst.label}
          </div>
        </div>
      )}

      {/* STEP A: PULSE-TAKING TIMING BAR MINI-GAME */}
      {step === 'pulse' && (
        <div
          className="stage-viewport pixel-img stage-bg-transition"
          style={{
            backgroundImage: `url(${activeBgUrl})`,
            minHeight: 470,
            maxHeight: 540,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: 18,
          }}
        >
          <div className="stage-overlay-dim" />

          {/* Patient sitting at counter extending wrist */}
          <div className="rpg-dialogue-wrap rpg-customer-enter" style={{ zIndex: 10, maxWidth: 520, paddingTop: 22 }}>
            <div className="rpg-bust-stand rpg-bust-waiting">
              <img
                src={currentCase.portraitUrl}
                alt={currentCase.patientNameZh}
                className="pixel-img"
                style={{ width: 118, height: 118, objectFit: 'contain' }}
              />
            </div>
            <div className="rpg-dialogue-box" style={{ padding: '12px 16px 12px 134px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <span className="rpg-speaker-tag">
                  {t(lang, currentCase.patientNameZh, currentCase.patientNameEn)}
                </span>
                <button
                  className="px-btn px-btn-sm"
                  onClick={() =>
                    playManagedVoiceAudio(currentCase.patientPulseIntroAudio, profile.sfx_volume, { force: true })
                  }
                  title={t(lang, '重听语音', 'Replay Voice')}
                >
                  <PixelIcon name="speaker" size={14} />
                </button>
              </div>
              <div style={{ fontSize: 18, fontWeight: 800, lineHeight: 1.5 }}>
                {t(
                  lang,
                  '「阿爷、两位后生仔，我最近唔系几舒服，伸手畀你哋把下脉先啦！」',
                  '"I have not been feeling well lately—here is my wrist, take my pulse!"'
                )}
              </div>
            </div>
          </div>

          {/* Center Variable-Speed 3-Zone Pulse Timing Bar (Green widest, Yellow medium, Red narrow!) */}
          <div
            className="px-card"
            style={{
              position: 'relative',
              zIndex: 12,
              maxWidth: 660,
              width: '100%',
              margin: '0 auto',
              background: 'rgba(255, 250, 236, 0.95)',
              borderColor: 'var(--wood-dark)',
              borderWidth: 4,
              padding: 16,
              textAlign: 'center',
            }}
          >
            <div style={{ fontWeight: 900, fontSize: 18, marginBottom: 4, color: 'var(--jade-dark)' }}>
              {t(lang, '中医切脉：指针经过红色脉门时按下「空格键」', 'Take the Pulse: Press SPACE on the Narrow RED Zone!')}
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700, marginBottom: 12 }}>
              {t(
                lang,
                '绿区（偏离）｜ 黄区（接近脉门）｜ 极小红区（精准脉搏点，指针会随脉象变速移动）',
                'Green (Miss) | Yellow (Close) | Narrow Red (Bullseye Pulse — variable speed!)'
              )}
            </div>

            {/* 3-Zone Visual Timing Track */}
            <div
              style={{
                position: 'relative',
                height: 40,
                borderRadius: 10,
                border: '4px solid var(--wood-dark)',
                background: '#3cb371', // Widest Green Zone (0..100%)
                overflow: 'hidden',
                marginBottom: 14,
                boxShadow: 'inset 0 3px 6px rgba(0,0,0,0.2)',
              }}
            >
              {/* Medium Yellow Zone (28%..72%) */}
              <div
                style={{
                  position: 'absolute',
                  left: `${YELLOW_MIN}%`,
                  width: `${YELLOW_MAX - YELLOW_MIN}%`,
                  top: 0,
                  bottom: 0,
                  background: '#f7c948',
                  borderLeft: '2px solid rgba(78,47,28,0.45)',
                  borderRight: '2px solid rgba(78,47,28,0.45)',
                }}
              />
              {/* Narrow Red Core Pulse Zone (44%..56%) */}
              <div
                style={{
                  position: 'absolute',
                  left: `${RED_MIN}%`,
                  width: `${RED_MAX - RED_MIN}%`,
                  top: 0,
                  bottom: 0,
                  background: '#e03c31',
                  borderLeft: '2px solid #fff',
                  borderRight: '2px solid #fff',
                  boxShadow: '0 0 12px rgba(224, 60, 49, 0.85)',
                }}
              />
              {/* Variable-Speed Moving Pointer Needle */}
              <div
                style={{
                  position: 'absolute',
                  left: `calc(${pointerPos}% - 4px)`,
                  top: -2,
                  bottom: -2,
                  width: 8,
                  background: '#ffffff',
                  border: '2px solid #1b2632',
                  borderRadius: 3,
                  boxShadow: '0 0 8px rgba(0,0,0,0.5)',
                }}
              />
            </div>

            {pulseResult === 'red' && (
              <div style={{ fontSize: 18, fontWeight: 900, color: '#154c3b', marginBottom: 8 }}>
                {t(lang, '精准命中红心脉门！阿爷这就来断脉象…', 'Bullseye Pulse Caught! Grandpa is reading the pulse...')}
              </div>
            )}
            {pulseResult === 'green' && (
              <div style={{ fontSize: 12, fontWeight: 900, color: 'var(--red-alert)', marginBottom: 8 }}>
                {t(lang, '按在绿区偏了一点！盯紧红区再来一次！', 'Missed in the green zone—watch the red core and try again!')}
              </div>
            )}
            {pulseResult === 'yellow' && (
              <div style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 900, color: '#9c5700', marginBottom: 8 }}>
                  {t(lang, '按在黄区摸到脉象轮廓啦！想挑战正中红区拿奖金，还是直接请阿爷断脉？', 'Hit the yellow zone! Retry for the red bullseye bonus, or let Grandpa diagnose now?')}
                </div>
                <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
                  <button
                    className="px-btn px-btn-sm"
                    onClick={() => {
                      setPulseResult('none');
                      setPulseRunning(true);
                    }}
                  >
                    {t(lang, '再瞄一次红区', 'Retry Red Zone')}
                  </button>
                  <button
                    className="px-btn px-btn-sm px-btn-jade"
                    onClick={() => {
                      setDiagTurn(0);
                      setStep('diagnosis');
                    }}
                  >
                    {t(lang, '请阿爷断脉象 →', 'Hear Diagnosis →')}
                  </button>
                </div>
              </div>
            )}

            {pulseRunning && (
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <button className="px-btn px-btn-primary" onClick={handleLockPulse}>
                  <PixelIcon name="heart" size={18} />
                  {t(lang, '按空格 / 点击精准把脉！', 'Press SPACE / Tap to Take Pulse!')}
                </button>
                {currentCase.id === 'case_1' && (
                  <ZhihuTipCollectPill
                    tipId="ZH_10"
                    collectedTips={profile.collected_zhihu_tips}
                    lang={lang}
                    sfxVolume={profile.sfx_volume}
                    onCollect={onCollectZhihuTip}
                    compact
                  />
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* STEP B: GRANDPA TCM PULSE DIAGNOSIS + PATIENT SYMPTOMS + PHARMACOPOEIA PRESCRIPTION */}
      {step === 'diagnosis' && (
        <div
          className="stage-viewport pixel-img stage-bg-transition"
          style={{
            backgroundImage: `url(${activeBgUrl})`,
            minHeight: 470,
            maxHeight: 540,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: 18,
          }}
        >
          <div className="stage-overlay-dim" />
          {wellnessToast && (
            <div
              className="peek-flash"
              style={{ top: 14, zIndex: 25, background: '#fff7dd', borderColor: '#d68910' }}
            >
              <div style={{ fontSize: 12, fontWeight: 900, color: '#7a4500' }}>{wellnessToast}</div>
            </div>
          )}
          <div style={{ position: 'relative', zIndex: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="hud-pill">
              {diagTurn === 0
                ? t(lang, '阿爷断脉象', 'Pulse Reading by Grandpa')
                : diagTurn === 1
                  ? t(lang, '听街坊说说哪不舒服', 'Patient Symptoms')
                  : t(lang, '辨证开出岭南凉茶方', 'TCM Prescription')}
            </span>
          </div>

          {/* When on Turn 2 (Prescription), show the clean TCM Formula Scroll right in the center! */}
          {diagTurn === 2 && (
            <div
              className="px-card"
              style={{
                position: 'relative',
                zIndex: 10,
                maxWidth: 660,
                width: '100%',
                margin: '6px auto',
                background: 'rgba(255, 250, 236, 0.96)',
                borderColor: 'var(--jade-dark)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                <strong style={{ fontSize: 18, color: 'var(--jade-dark)' }}>
                  {t(lang, currentCase.formulaNameZh, currentCase.formulaNameEn)}
                </strong>
                <span className="dev-badge" style={{ background: '#e3f7eb', color: 'var(--jade-dark)' }}>
                  {t(lang, currentCase.syndromeZh, currentCase.syndromeEn)}
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(150px, 1fr))', gap: 8, marginBottom: 6 }}>
                {currentCase.herbs.map((h) => (
                  <div key={h.id} style={{ padding: '7px 9px', background: '#fffdf7', border: '2px solid var(--wood-light)', borderRadius: 6 }}>
                    <div style={{ fontWeight: 900, fontSize: 18 }}>
                      {h.nameZh} <span style={{ fontSize: 12, color: 'var(--wood-mid)' }}>{h.dosage}</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3, lineHeight: 1.4 }}>
                      {t(lang, h.natureZh, h.natureEn)}
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                {t(lang, currentCase.formulaSourceZh, currentCase.formulaSourceEn)}
              </div>
            </div>
          )}

          {/* Bottom-Flush RPG Dialogue Box with Bust ABOVE Box */}
          <div className="rpg-dialogue-wrap-bottom rpg-customer-enter" key={`diag-${caseIdx}-${diagTurn}`} style={{ zIndex: 10 }}>
            <img
              src={diagTurn === 1 ? currentCase.portraitUrl : '/game-assets/sprites/npc/npc_grandpa_herb.png?v=kairo3'}
              alt="Speaker"
              className="pixel-img rpg-bust-stand-lg rpg-bust-waiting"
            />
            <div className="rpg-dialogue-box-story">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span className="rpg-speaker-tag">
                  {diagTurn === 1
                    ? t(lang, currentCase.patientNameZh, currentCase.patientNameEn)
                    : t(lang, '凉茶阿爷', 'Grandpa Herbalist')}
                </span>
                {diagTurn < 2 && (
                  <button
                    className="px-btn px-btn-sm"
                    onClick={() =>
                      playManagedVoiceAudio(
                        diagTurn === 0 ? currentCase.grandpaPulseAudio : currentCase.patientSymptomAudio,
                        profile.sfx_volume,
                        { force: true }
                      )
                    }
                  >
                    <PixelIcon name="speaker" size={14} />
                  </button>
                )}
              </div>
              <p style={{ margin: '0 0 12px', fontSize: 18, fontWeight: 800, lineHeight: 1.6 }}>
                {diagTurn === 0
                  ? t(lang, currentCase.grandpaPulseZh, currentCase.grandpaPulseEn)
                  : diagTurn === 1
                    ? lang === 'zh-CN' &&
                      currentCase.id === 'case_2' &&
                      !capturedWellnessIds.includes('C3_11') &&
                      !profile.learned_cards.includes('C3_11')
                      ? (
                        <>
                          系呀阿爷！呢两日回南天
                          <button
                            type="button"
                            onClick={() => handleCaptureWellnessTerm(true)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              margin: '0 4px',
                              padding: '1px 8px',
                              borderRadius: 6,
                              border: '2px solid #2b7a9b',
                              background: '#e6f6ff',
                              color: '#114d68',
                              fontWeight: 900,
                              fontSize: 18,
                              cursor: 'pointer',
                            }}
                            title="点击捕捉「湿气重」收录至图鉴"
                          >
                            湿气重
                          </button>
                          ，又食多咗烧腊，搞到成身重坠困倦、胸闷冇胃口！
                        </>
                      )
                      : t(lang, currentCase.patientSymptomZh, currentCase.patientSymptomEn)
                    : t(
                        lang,
                        `结合「${currentCase.pulseNameZh}」同症状，阿爷开呢剂「${currentCase.formulaNameZh}」——快逐味念出药名，让刘看山准确抓进砂锅现熬！`,
                        `Based on ${currentCase.pulseNameEn} and symptoms, let's brew ${currentCase.formulaNameEn}—speak each herb name to add it to the pot!`
                      )}
              </p>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <ZhihuTipCollectPill
                    tipId={currentCase.id === 'case_1' ? 'ZH_07' : currentCase.id === 'case_2' ? 'ZH_08' : 'ZH_09'}
                    collectedTips={profile.collected_zhihu_tips}
                    lang={lang}
                    sfxVolume={profile.sfx_volume}
                    onCollect={onCollectZhihuTip}
                    compact
                  />
                  {currentWellnessCapture ? (() => {
                    const captured =
                      capturedWellnessIds.includes(currentWellnessCapture.cardId) ||
                      profile.learned_cards.includes(currentWellnessCapture.cardId);
                    if (captured) return null;
                    return (
                      <button
                        type="button"
                        className="px-btn px-btn-sm px-btn-primary"
                        style={{
                          background: '#fff2cc',
                          borderColor: '#c97a16',
                          color: '#6b3700',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                        }}
                        onClick={() => handleCaptureWellnessTerm(true)}
                      >
                        <img
                          src={currentWellnessCapture.iconUrl}
                          alt={currentWellnessCapture.termZh}
                          className="pixel-img"
                          style={{ width: 20, height: 20, objectFit: 'contain' }}
                        />
                        {t(lang, `捕捉凉茶词条：${currentWellnessCapture.termZh}`, `Capture Term: ${currentWellnessCapture.termEn}`)}
                      </button>
                    );
                  })() : null}
                </div>
                {diagTurn < 2 ? (
                  <button
                    className="px-btn px-btn-primary px-btn-sm"
                    onClick={() => {
                      playSfx('click', profile.sfx_volume);
                      setDiagTurn((d) => (d + 1) as 0 | 1 | 2);
                    }}
                  >
                    {t(lang, '下一句 →', 'Next →')}
                  </button>
                ) : (
                  <button
                    className="px-btn px-btn-jade"
                    onClick={() => {
                      if (currentWellnessCapture) {
                        const already =
                          capturedWellnessIds.includes(currentWellnessCapture.cardId) ||
                          profile.learned_cards.includes(currentWellnessCapture.cardId);
                        if (!already) handleCaptureWellnessTerm(false);
                      }
                      stopAllVoiceAudio();
                      playSfx('click', profile.sfx_volume);
                      setStep('brewing');
                    }}
                  >
                    <PixelIcon name="flame" size={16} />
                    {t(lang, '按方念药入锅现熬 →', 'Brew Herbs by Voice →')}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP C: SPEAK EACH HERB IN THE PRESCRIPTION TO ADD TO THE CLAY POT */}
      {step === 'brewing' && (
        <div>
          <div className="stage-viewport pixel-img stage-bg-transition" style={{ backgroundImage: `url(${activeBgUrl})` }}>
            <div className="stage-overlay-dim" />

            {flameEggMsg && (
              <div className="peek-flash" style={{ top: 14, background: '#fff0d6', borderColor: '#d94336' }}>
                <div style={{ fontSize: 12, fontWeight: 900, color: '#b93118' }}>{flameEggMsg}</div>
              </div>
            )}

            {/* Top-Left Prescription Checklist Card with Crisp TCM Herb Pixel Icons */}
            <div
              className="px-card"
              style={{
                position: 'absolute',
                left: 14,
                top: 14,
                zIndex: 10,
                width: 'min(440px, 66%)',
                background: 'rgba(255, 250, 236, 0.95)',
                borderColor: 'var(--jade-dark)',
              }}
            >
              <div style={{ fontWeight: 900, fontSize: 12, color: 'var(--jade-dark)', marginBottom: 6 }}>
                {t(lang, currentCase.formulaNameZh, currentCase.formulaNameEn)} ({addedHerbs.length}/{currentCase.herbs.length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {currentCase.herbs.map((h) => {
                  const done = addedHerbs.includes(h.id);
                  const isNext = nextHerb?.id === h.id;
                  return (
                    <div
                      key={h.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        padding: '4px 8px',
                        borderRadius: 6,
                        background: done ? '#dff7e8' : isNext ? '#fff5d6' : '#fffdf7',
                        border: `2px solid ${done ? '#27735a' : isNext ? '#d68910' : '#d6b68a'}`,
                        fontSize: 12,
                        fontWeight: 800,
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        <div
                          style={{
                            width: 36,
                            height: 36,
                            flexShrink: 0,
                            border: `2px solid ${done ? '#27735a' : 'var(--wood-dark)'}`,
                            background: '#fffdf5',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <img
                            src={h.iconUrl}
                            alt={h.nameZh}
                            className="pixel-img"
                            style={{ width: 32, height: 32, objectFit: 'contain' }}
                          />
                        </div>
                        <div>
                          <div>
                            {h.nameZh} · {h.dosage}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>
                            {t(lang, h.natureZh, h.natureEn)}
                          </div>
                        </div>
                      </span>
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 900,
                          color: done ? '#154c3b' : isNext ? '#a05200' : 'var(--muted)',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {done ? t(lang, '✓ 已入锅', '✓ Added') : isNext ? t(lang, '请念药名', 'Speak') : t(lang, '待抓药', 'Next')}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Feedback Bubble */}
            {brewFeedback && (
              <div
                className="speech-bubble"
                style={{ position: 'absolute', right: 14, top: 14, zIndex: 10, maxWidth: 280, borderColor: 'var(--jade-mid)' }}
              >
                <div style={{ fontSize: 12, fontWeight: 800 }}>{brewFeedback}</div>
              </div>
            )}

            {/* Bubbling Clay Pot + Active TCM Herb Sprite Preview + Voice-Reactive Stove Flame */}
            <div className="morph-hotspot selected" style={{ left: '38%', bottom: '10%' }}>
              {nextHerb && (
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '3px 8px',
                    marginBottom: 4,
                    background: 'rgba(255, 250, 232, 0.96)',
                    border: '2px solid var(--wood-dark)',
                    boxShadow: '2px 2px 0 rgba(0,0,0,0.35)',
                  }}
                >
                  <img
                    src={nextHerb.iconUrl}
                    alt={nextHerb.nameZh}
                    className="pixel-img"
                    style={{ width: 38, height: 38, objectFit: 'contain' }}
                  />
                  <span style={{ fontSize: 12, fontWeight: 900, color: 'var(--ink)' }}>
                    {nextHerb.nameZh}
                  </span>
                </div>
              )}
              <div style={{ position: 'relative', display: 'inline-block' }}>
                <img
                  src={rms >= 0.35 ? '/game-assets/sprites/morph/flame_orange.png' : '/game-assets/sprites/morph/flame_blue.png'}
                  alt="Stove Flame"
                  className="pixel-img stove-flame-actor"
                  style={{
                    width: 68,
                    height: 68,
                    transform: `translateX(-50%) scale(${recording ? 0.85 + rms * 0.65 : 0.9}, ${recording ? 0.75 + rms * 1.35 : 0.9})`,
                  }}
                />
                <img
                  src="/game-assets/sprites/items/item_C3_04.png"
                  alt="Herbal Clay Pot"
                  className={`pixel-img ${recording && rms >= 0.4 ? 'pot-lid-bounce' : ''}`}
                  style={{ width: 98, height: 98, objectFit: 'contain', position: 'relative', zIndex: 6 }}
                />
              </div>
              <span className="morph-label">
                {nextHerb
                  ? t(lang, `待加入：${nextHerb.nameZh}`, `Next: ${nextHerb.nameEn}`)
                  : t(lang, '药材齐备，文火现熬中！', 'All Herbs Simmering!')}
              </span>
            </div>

            {/* Liu Kanshan (wearing equipped Shop outfit & hat!) */}
            <LiuAvatar
              pose={liuState}
              equippedOutfit={profile.equipped_outfit}
              equippedHat={profile.equipped_hat}
              height="52%"
              className="liu-actor anim-idle"
              style={{ position: 'absolute', right: '8%', bottom: '6%' }}
            />
          </div>

          {/* Bottom Voice / Text Herb Scoop Controls */}
          <div style={{ padding: 14, background: 'var(--cream-panel)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
              <div className="px-tooltip-wrap" style={{ alignItems: 'center', gap: 6 }}>
                <PixelIcon name="flame" size={18} />
                <span style={{ fontSize: 12, fontWeight: 800, cursor: 'help' }}>
                  {t(lang, '砂锅火候', 'Stove Flame')}
                </span>
                <div className="px-tooltip-bubble" style={{ left: 0, right: 'auto' }}>
                  {t(lang, '声量控制砂锅火苗：大喊可顶飞锅盖触发镬气彩蛋，轻念药名稳火入药！', 'Voice volume controls the flame—shout loud for the bouncing lid easter egg!')}
                </div>
              </div>
              <div className="meter-track" style={{ flex: 1, minWidth: 140 }}>
                <div className="meter-fill" style={{ width: `${Math.max(10, Math.round(rms * 100))}%` }} />
              </div>
              <ZhihuTipCollectPill
                tipId={currentCase.id === 'case_1' ? 'ZH_07' : currentCase.id === 'case_2' ? 'ZH_08' : 'ZH_09'}
                collectedTips={profile.collected_zhihu_tips}
                lang={lang}
                sfxVolume={profile.sfx_volume}
                onCollect={onCollectZhihuTip}
                compact
              />
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                className={`px-btn ${recording ? 'px-btn-danger' : 'px-btn-primary'}`}
                onClick={handleMicToggle}
              >
                <PixelIcon name="mic" size={18} />
                {recording
                  ? t(lang, '收音中（停顿自动入药）', 'Listening...')
                  : t(lang, '用粤语念药名入锅', 'Speak Herb in Cantonese')}
              </button>
              {recording && (
                <div
                  style={{
                    minWidth: 155,
                    fontSize: 11,
                    fontWeight: 800,
                    color: ambientNoiseHigh ? 'var(--red-alert)' : 'var(--jade-dark)',
                  }}
                >
                  {ambientNoiseHigh
                    ? t(lang, '检测到环境噪音，请保持安静', 'Noise detected — keep quiet')
                    : liveTranscript || t(lang, '已静音隔离 · 0 噪音收音中', 'Muted · 0-Noise Mic Active')}
                </div>
              )}
              <input
                value={spokenInput}
                onChange={(e) => setSpokenInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSayHerb();
                }}
                placeholder={
                  nextHerb
                    ? t(lang, `用粤语说药名，如：${nextHerb.nameZh}`, `Speak herb in Cantonese: ${nextHerb.nameZh}`)
                    : ''
                }
                style={{
                  flex: 1,
                  minWidth: 200,
                  padding: '8px 10px',
                  border: '3px solid var(--wood-dark)',
                  fontWeight: 700,
                }}
              />
              <button className="px-btn px-btn-sm" onClick={() => handleSayHerb()}>
                {t(lang, '加入砂锅', 'Add Herb')}
              </button>
            </div>

            {profile.role === 'developer' && (
              <div
                style={{
                  marginTop: 10,
                  paddingTop: 8,
                  borderTop: '2px dashed var(--wood-light)',
                  display: 'flex',
                  gap: 6,
                  alignItems: 'center',
                  flexWrap: 'wrap',
                }}
              >
                <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--muted)' }}>
                  {t(lang, 'DEV 调试空耳 CG（自动收录进美术馆）：', 'DEV Mishear CG Debug:')}
                </span>
                {(['C3_01', 'C3_02', 'C3_03', 'C3_04', 'C3_05'] as const).map((cid) => (
                  <button
                    key={cid}
                    className="px-btn px-btn-sm px-btn-danger"
                    style={{ fontSize: 12, padding: '3px 8px' }}
                    onClick={() => triggerFirstMishearCg(cid)}
                  >
                    {MISHEAR_CG_MAP[cid]?.mishearGagZh || cid}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* STEP D: FRESH-BREWED PROMISE — ASK CUSTOMER TO COME BACK TONIGHT TO PICK UP! */}
      {step === 'promise' && (
        <div
          className="stage-viewport pixel-img stage-bg-transition"
          style={{
            backgroundImage: `url(${activeBgUrl})`,
            minHeight: 470,
            maxHeight: 540,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: 18,
          }}
        >
          <div className="stage-overlay-dim" />
          <div className="golden-steam-fx" />

          <div className="rpg-dialogue-wrap rpg-customer-enter" style={{ zIndex: 10, maxWidth: 500, paddingTop: 22 }}>
            <div className="rpg-bust-stand">
              <img
                src={currentCase.portraitUrl}
                alt={currentCase.patientNameZh}
                className="pixel-img"
                style={{ width: 118, height: 118, objectFit: 'contain' }}
              />
            </div>
            <div className="rpg-dialogue-box" style={{ padding: '12px 16px 12px 134px' }}>
              <span className="rpg-speaker-tag" style={{ marginBottom: 6 }}>
                {t(lang, currentCase.patientNameZh, currentCase.patientNameEn)}
              </span>
              <div style={{ fontSize: 18, fontWeight: 800, marginTop: 4 }}>
                {t(lang, currentCase.patientAgreeZh, currentCase.patientAgreeEn)}
              </div>
            </div>
          </div>

          <div className="rpg-dialogue-wrap-bottom rpg-customer-enter" style={{ zIndex: 10 }}>
            <img
              src="/game-assets/sprites/npc/npc_grandpa_herb.png?v=kairo3"
              alt="Grandpa"
              className="pixel-img rpg-bust-stand-lg rpg-bust-waiting"
            />
            <div className="rpg-dialogue-box-story">
              <span className="rpg-speaker-tag" style={{ marginBottom: 6 }}>
                {t(lang, '凉茶阿爷', 'Grandpa Herbalist')}
              </span>
              <p style={{ margin: '6px 0 14px', fontSize: 18, fontWeight: 800, lineHeight: 1.6 }}>
                {t(lang, currentCase.eveningPromiseZh, currentCase.eveningPromiseEn)}
              </p>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div>
                  {currentCase.id === 'case_1' && (
                    <ZhihuTipCollectPill
                      tipId="ZH_10"
                      collectedTips={profile.collected_zhihu_tips}
                      lang={lang}
                      sfxVolume={profile.sfx_volume}
                      onCollect={onCollectZhihuTip}
                      compact
                    />
                  )}
                </div>
                <button
                  className="px-btn px-btn-primary"
                  onClick={() => {
                    triggerCoins(20, t(lang, '约定晚间现熬取茶！', 'Fresh Brew Reserved!'));
                    handleAdvancePatient();
                  }}
                >
                  {caseIdx + 1 < PATIENT_CASES.length
                    ? t(lang, '送走街坊，迎接下一位 →', 'Next Patient →')
                    : t(lang, '华灯初上，晚间街坊来取茶 →', 'Evening Pickup Finale →')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FINAL SCENE: EVENING PICKUP — ALL 3 NEIGHBORS RETURN AT DUSK FOR THEIR FRESHLY BREWED HERBAL TEA! */}
      {step === 'evening_pickup' && (
        <div style={{ padding: 22, background: 'var(--cream-bg)' }}>
          <div style={{ maxWidth: 780, margin: '0 auto' }}>
            <div style={{ textAlign: 'center', marginBottom: 16 }}>
              <LiuAvatar
                pose="liu_proud"
                equippedOutfit={profile.equipped_outfit}
                equippedHat={profile.equipped_hat}
                height={116}
                className="anim-success"
              />
              <h2 style={{ margin: '6px 0 4px', fontSize: 24, color: 'var(--jade-dark)' }}>
                {t(lang, '华灯初上，街坊陆续回来取现熬凉茶啦！', 'Evening Lights: Neighbors Return for Fresh Herbal Tea!')}
              </h2>
              <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>
                {t(lang, `精准红心把脉 ${perfectPulses}/3 次，三剂岭南古法现熬凉茶全数交付！`, `Bullseye Pulses: ${perfectPulses}/3 — All 3 fresh herbal brews delivered!`)}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
              {PATIENT_CASES.map((pc) => (
                <div
                  key={pc.id}
                  className="px-card"
                  style={{ display: 'flex', gap: 14, alignItems: 'center', background: '#fffdf7' }}
                >
                  <img
                    src={pc.portraitUrl}
                    alt={pc.patientNameZh}
                    className="pixel-img"
                    style={{ width: 68, height: 68, objectFit: 'contain', flexShrink: 0 }}
                  />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 900, fontSize: 18, color: 'var(--jade-dark)' }}>
                      {t(lang, `${pc.patientNameZh}取走了「${pc.formulaNameZh}」`, `${pc.patientNameEn} — ${pc.formulaNameEn}`)}
                    </div>
                    <div style={{ fontSize: 12, fontWeight: 700, marginTop: 3 }}>
                      {t(lang, pc.eveningPickupPraiseZh, pc.eveningPickupPraiseEn)}
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                      {pc.herbs.map((h) => (
                        <span
                          key={h.id}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '2px 6px',
                            background: '#fff8e6',
                            border: '2px solid var(--wood-dark)',
                            fontSize: 12,
                            fontWeight: 800,
                          }}
                        >
                          <img
                            src={h.iconUrl}
                            alt={h.nameZh}
                            className="pixel-img"
                            style={{ width: 22, height: 22, objectFit: 'contain' }}
                          />
                          {h.nameZh}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div
              style={{
                fontSize: 12,
                color: 'var(--muted)',
                textAlign: 'center',
                marginBottom: 16,
                lineHeight: 1.5,
              }}
            >
              {t(
                lang,
                '中医文化注：本关脉象与岭南凉茶配伍参考《中华人民共和国药典》与传统食疗文献，仅供文化体验；脾胃虚寒、孕妇及身体不适请遵专业医师指导。',
                'TCM Note: Formulas reference traditional Lingnan herbal tea pharmacopoeia for cultural education only; consult a physician for medical advice.'
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <ZhihuTipCollectPill
                tipId="ZH_09"
                collectedTips={profile.collected_zhihu_tips}
                lang={lang}
                sfxVolume={profile.sfx_volume}
                onCollect={onCollectZhihuTip}
              />
              <button
                className="px-btn px-btn-jade"
                onClick={() => {
                  stopAllVoiceAudio();
                  const avgBrew = brewScores.length
                    ? Math.round(brewScores.reduce((a, b) => a + b, 0) / brewScores.length)
                    : 95;
                  const finalScores = [avgBrew, avgBrew, avgBrew];
                  const stars = avgBrew < 60 ? 1 : perfectPulses >= 2 && avgBrew >= 85 ? 3 : 2;
                  onFinish({
                    chapterId: chapter.chapter_id,
                    scores: finalScores,
                    stars,
                    mishears,
                  });
                }}
              >
                {t(lang, '关灯收档，进入粤语安可结语 →', 'Close Shop & Enter Encore →')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BUG-42: First-Time Mishear CG Cutscene */}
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
        stageTitle={t(lang, '第三关 饮凉茶', 'Stage 3: Herbal Tea')}
        portraitUrl="/game-assets/sprites/npc/npc_grandpa_herb.png"
        portraitName="阿爷"
        onResume={() => setPaused(false)}
        onReturnHome={onReturnHome}
      />
    </div>
  );
};
