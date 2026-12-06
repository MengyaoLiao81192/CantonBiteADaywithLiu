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

type StallId = 'meat' | 'seafood' | 'tofu' | 'veg';

interface StallItemDef {
  id: string;
  codexCardId: string;
  nameZh: string;
  nameEn: string;
  stallId: StallId;
  basePrice: number;
  floorPrice: number;
  hasPriceTag: boolean;
  freeWithScallion?: boolean;
  iconUrl: string;
  pitchYue: string;
  pitchAudio: string;
}

interface StallDef {
  id: StallId;
  nameZh: string;
  nameEn: string;
  ownerNameZh: string;
  ownerNameEn: string;
  ownerRoleZh: string;
  ownerRoleEn: string;
  ownerGender: 'male' | 'female';
  npcId: string;
  bgUrl: string;
  portraitUrl: string;
  portraitHappyUrl?: string;
  portraitConfusedUrl?: string;
  greetingYue: string;
  greetingEn: string;
  descZh: string;
  descEn: string;
  /** Exact isometric stall silhouette polygon in 1376x768 SVG map space */
  mapPolygon: string;
  /** Signboard pin anchor in percentages of the isometric map */
  signPos: { x: number; y: number };
  /** Smart non-overlapping popover anchor inside the map stage */
  popoverStyle: React.CSSProperties;
  items: StallItemDef[];
}

interface CantoneseRecipeDef {
  id: string;
  nameZh: string;
  nameEn: string;
  imageUrl: string;
  pantryHomeZh: string[];
  pantryHomeEn: string[];
  neededItemIds: string[];
  rewardCoins: number;
  rewardTitleZh: string;
  rewardTitleEn: string;
  rewardLoreZh: string;
  rewardLoreEn: string;
  achievementId: string;
}

const STALLS: StallDef[] = [
  {
    id: 'meat',
    nameZh: '明哥肉档',
    nameEn: "Bro Ming's Butcher",
    ownerNameZh: '明哥',
    ownerNameEn: 'Bro Ming',
    ownerRoleZh: '肉档店主',
    ownerRoleEn: 'Butcher Owner',
    ownerGender: 'male',
    npcId: 'npc_bro_ming',
    bgUrl: '/game-assets/sprites/bg/bg_ch2_meat.jpg',
    portraitUrl: '/game-assets/sprites/npc/npc_bro_ming.png?v=kairo3',
    portraitHappyUrl: '/game-assets/sprites/npc/npc_bro_ming_happy.png?v=kairo3',
    portraitConfusedUrl: '/game-assets/sprites/npc/npc_bro_ming_confused.png?v=kairo3',
    greetingYue: '欢迎光临明哥肉档！今日新鲜猪骨同半肥瘦猪肉馅啱晒煲汤酿菜，想睇边样随便问！',
    greetingEn: 'Welcome to my butcher stall! Fresh soup bones & minced pork today—pick any item to ask!',
    descZh: '西关老字号肉档，挂满金黄烧腊，案板上现切煲汤猪骨和手工半肥瘦肉馅最抢手，嘴甜还能讲价。',
    descEn: "Xiguan's classic butcher stall—fresh soup pork bones and hand-minced pork sell fast, and sweet talk earns a discount.",
    mapPolygon: '248,118 572,118 572,197 570,339 559,401 226,401 226,339 239,298 239,203 215,200 215,178',
    signPos: { x: 28.5, y: 20.5 },
    popoverStyle: { left: '43.5%', top: '8%' },
    items: [
      {
        id: 'pork_bone',
        codexCardId: 'C2_06',
        nameZh: '煲汤猪骨',
        nameEn: 'Soup Pork Bones',
        stallId: 'meat',
        basePrice: 32,
        floorPrice: 22,
        hasPriceTag: true,
        iconUrl: '/game-assets/sprites/items/item_pork_bone.png?v=2',
        pitchYue: '靓扇骨 32 蚊一斤，冷水焯水煲青红萝卜汤最清甜！',
        pitchAudio: '/game-assets/audio/voicebank/npc_bro_ming/market_pitch_ming_bones.mp3',
      },
      {
        id: 'minced_pork',
        codexCardId: 'C2_07',
        nameZh: '半肥瘦猪肉馅',
        nameEn: 'Half-Fat Minced Pork',
        stallId: 'meat',
        basePrice: 24,
        floorPrice: 16,
        hasPriceTag: false,
        iconUrl: '/game-assets/sprites/items/item_minced_pork.png?v=2',
        pitchYue: '手工剁嘅半肥瘦脢头肉馅 24 蚊，买去整客家酿豆腐一流㗎！',
        pitchAudio: '/game-assets/audio/voicebank/npc_bro_ming/market_pitch_ming_mince.mp3',
      },
      {
        id: 'spare_ribs',
        codexCardId: 'C2_08',
        nameZh: '精选排骨',
        nameEn: 'Choice Pork Ribs',
        stallId: 'meat',
        basePrice: 36,
        floorPrice: 26,
        hasPriceTag: true,
        iconUrl: '/game-assets/sprites/items/item_spare_ribs.png?v=2',
        pitchYue: '呢份排骨 36 蚊，豉汁蒸排骨够晒嫩滑！',
        pitchAudio: '/game-assets/audio/voicebank/npc_bro_ming/market_pitch_ming_ribs.mp3',
      },
    ],
  },
  {
    id: 'seafood',
    nameZh: '海叔海鲜档',
    nameEn: "Uncle Hoi's Seafood",
    ownerNameZh: '海叔',
    ownerNameEn: 'Uncle Hoi',
    ownerRoleZh: '海鲜档店主',
    ownerRoleEn: 'Seafood Owner',
    ownerGender: 'male',
    npcId: 'npc_uncle_hai',
    bgUrl: '/game-assets/sprites/bg/bg_ch2_seafood.jpg',
    portraitUrl: '/game-assets/sprites/npc/npc_uncle_hai.png?v=kairo4',
    greetingYue: '生猛海鲜刚刚落货！海鲈鱼、大鱼头游水咁新鲜，拣中边条开口问老细啦！',
    greetingEn: 'Live seafood just arrived! Pick a sea bass, fish head, or shrimp and ask the boss!',
    descZh: '鱼缸打着氧、冰床铺满银亮海鲜，鲜活海鲈鱼、水库大鱼头和基围虾刚落货，清蒸滚汤都鲜掉眉毛。',
    descEn: 'Bubbling fish tanks and ice beds packed with live sea bass, big fish heads, and river shrimp fresh off the morning boat.',
    mapPolygon: '802,118 1137,118 1170,183 1170,206 1157,207 1157,352 1161,407 1068,416 993,422 798,412 787,359 806,307 806,204',
    signPos: { x: 71.5, y: 20.5 },
    popoverStyle: { right: '43.5%', top: '8%' },
    items: [
      {
        id: 'sea_bass',
        codexCardId: 'C2_09',
        nameZh: '鲜活海鲈鱼',
        nameEn: 'Live Sea Bass',
        stallId: 'seafood',
        basePrice: 34,
        floorPrice: 24,
        hasPriceTag: false,
        iconUrl: '/game-assets/sprites/items/item_sea_bass.png?v=2',
        pitchYue: '游水海鲈鱼 34 蚊一条，清蒸七分钟淋蒸鱼豉油鲜到掉眉毛！',
        pitchAudio: '/game-assets/audio/voicebank/npc_uncle_hai/market_pitch_hai_bass.mp3',
      },
      {
        id: 'fish_head',
        codexCardId: 'C2_10',
        nameZh: '水库大鱼头',
        nameEn: 'Big Fish Head',
        stallId: 'seafood',
        basePrice: 28,
        floorPrice: 20,
        hasPriceTag: true,
        iconUrl: '/game-assets/sprites/items/item_fish_head.png?v=2',
        pitchYue: '水库大鱼头 28 蚊，配嫩豆腐滚出奶白鱼汤最正！',
        pitchAudio: '/game-assets/audio/voicebank/npc_uncle_hai/market_pitch_hai_head.mp3',
      },
      {
        id: 'live_shrimp',
        codexCardId: 'C2_11',
        nameZh: '鲜甜基围虾',
        nameEn: 'Live River Shrimp',
        stallId: 'seafood',
        basePrice: 38,
        floorPrice: 28,
        hasPriceTag: false,
        iconUrl: '/game-assets/sprites/items/item_live_shrimp.png?v=2',
        pitchYue: '活蹦乱跳基围虾 38 蚊半斤，白灼蘸蒜蓉生抽最鲜甜！',
        pitchAudio: '/game-assets/audio/voicebank/npc_uncle_hai/market_pitch_hai_shrimp.mp3',
      },
    ],
  },
  {
    id: 'tofu',
    nameZh: '豆姨豆腐档',
    nameEn: "Auntie Dau's Tofu",
    ownerNameZh: '豆姨',
    ownerNameEn: 'Auntie Dau',
    ownerRoleZh: '豆腐档店主',
    ownerRoleEn: 'Tofu Stall Owner',
    ownerGender: 'female',
    npcId: 'npc_auntie_dou',
    bgUrl: '/game-assets/sprites/bg/bg_ch2_tofu.jpg',
    portraitUrl: '/game-assets/sprites/npc/npc_auntie_dou.png?v=kairo4',
    greetingYue: '晨早石磨现做嘅手工豆腐！水豆腐啱酿肉，嫩豆腐啱滚鱼汤，睇中边盒同豆姨讲！',
    greetingEn: 'Fresh stone-ground tofu made at dawn! Water tofu for stuffing, silky tofu for fish soup!',
    descZh: '豆姨凌晨推石磨现做的豆腐档，水豆腐紧实最适合酿肉，滑溜嫩豆腐配大鱼头滚奶白汤绝配。',
    descEn: "Auntie Dau's dawn stone-ground tofu stall—firm water tofu for stuffing and silky tofu for milky fish-head soup.",
    mapPolygon: '190,458 542,458 542,535 548,584 564,654 564,751 429,754 396,728 173,728 143,690 143,651 171,649 187,538 165,536 165,513',
    signPos: { x: 26.2, y: 64.5 },
    popoverStyle: { left: '43%', bottom: '8%' },
    items: [
      {
        id: 'water_tofu',
        codexCardId: 'C2_12',
        nameZh: '手工水豆腐',
        nameEn: 'Handmade Water Tofu',
        stallId: 'tofu',
        basePrice: 12,
        floorPrice: 8,
        hasPriceTag: true,
        iconUrl: '/game-assets/sprites/items/item_water_tofu.png?v=2',
        pitchYue: '老石磨水豆腐 12 蚊一大板，实净唔散，酿猪肉煎到金黄最香！',
        pitchAudio: '/game-assets/audio/voicebank/npc_auntie_dou/market_pitch_dou_firm.mp3',
      },
      {
        id: 'silky_tofu',
        codexCardId: 'C2_13',
        nameZh: '滑溜嫩豆腐',
        nameEn: 'Silky Soft Tofu',
        stallId: 'tofu',
        basePrice: 10,
        floorPrice: 6,
        hasPriceTag: false,
        iconUrl: '/game-assets/sprites/items/item_silky_tofu.png?v=2',
        pitchYue: '入口即化滑嫩豆腐 10 蚊，落锅配大鱼头滚汤滑捋捋！',
        pitchAudio: '/game-assets/audio/voicebank/npc_auntie_dou/market_pitch_dou_soft.mp3',
      },
      {
        id: 'tofu_puffs',
        codexCardId: 'C2_14',
        nameZh: '黄金油豆泡',
        nameEn: 'Golden Tofu Puffs',
        stallId: 'tofu',
        basePrice: 14,
        floorPrice: 10,
        hasPriceTag: true,
        iconUrl: '/game-assets/sprites/items/item_tofu_puffs.png?v=2',
        pitchYue: '现炸金黄豆泡 14 蚊一袋，吸满汤汁一口爆汁！',
        pitchAudio: '/game-assets/audio/voicebank/npc_auntie_dou/market_pitch_dou_puff.mp3',
      },
    ],
  },
  {
    id: 'veg',
    nameZh: '芳姐蔬菜档',
    nameEn: "Auntie Fang's Greens",
    ownerNameZh: '芳姐',
    ownerNameEn: 'Auntie Fang',
    ownerRoleZh: '蔬菜档店主',
    ownerRoleEn: 'Veggie Owner',
    ownerGender: 'female',
    npcId: 'npc_auntie_fang',
    bgUrl: '/game-assets/sprites/bg/bg_ch2_veg.jpg',
    portraitUrl: '/game-assets/sprites/npc/npc_auntie_fang.png?v=kairo3',
    portraitHappyUrl: '/game-assets/sprites/npc/npc_auntie_fang_happy.png?v=kairo3',
    portraitConfusedUrl: '/game-assets/sprites/npc/npc_auntie_fang_confused.png?v=kairo3',
    greetingYue: '带露水嘅靓青菜刚刚运到！菜心、青红萝卜玉米、香葱样样齐，拣中边样尽管问价！',
    greetingEn: 'Dewy fresh Cantonese greens just arrived! Pick any veggie and ask the price!',
    descZh: '满架带露水的靓青菜，青红萝卜玉米和增城迟菜心都在这儿，懂行讲句「搭条葱」还能白送一把香葱。',
    descEn: 'Dewy green racks loaded with soup veggies and choy sum—say "daap3 tiu4 cung1" for free scallions!',
    mapPolygon: '837,458 1189,458 1211,518 1208,539 1238,590 1244,703 1211,740 1117,754 1084,730 894,734 842,741 834,667 820,576 839,535',
    signPos: { x: 74.2, y: 64.5 },
    popoverStyle: { right: '43%', bottom: '8%' },
    items: [
      {
        id: 'corn_carrot',
        codexCardId: 'C2_15',
        nameZh: '玉米青红萝卜',
        nameEn: 'Corn & Carrots',
        stallId: 'veg',
        basePrice: 16,
        floorPrice: 10,
        hasPriceTag: false,
        iconUrl: '/game-assets/sprites/items/item_corn_carrot.png?v=2',
        pitchYue: '甜玉米配青红萝卜 16 蚊一份，同猪骨煲老火汤甜到入心！',
        pitchAudio: '/game-assets/audio/voicebank/npc_auntie_fang/market_pitch_fang_soup.mp3',
      },
      {
        id: 'choy_sum',
        codexCardId: 'C2_16',
        nameZh: '增城迟菜心',
        nameEn: 'Guangdong Choy Sum',
        stallId: 'veg',
        basePrice: 12,
        floorPrice: 8,
        hasPriceTag: true,
        iconUrl: '/game-assets/sprites/items/item_choy_sum.png?v=2',
        pitchYue: '正宗增城迟菜心 12 蚊，滚水白灼一分钟清甜爽脆！',
        pitchAudio: '/game-assets/audio/voicebank/npc_auntie_fang/market_pitch_fang_choy.mp3',
      },
      {
        id: 'scallion',
        codexCardId: 'C2_17',
        nameZh: '新鲜香葱',
        nameEn: 'Fresh Scallions',
        stallId: 'veg',
        basePrice: 4,
        floorPrice: 0,
        hasPriceTag: false,
        freeWithScallion: true,
        iconUrl: '/game-assets/sprites/items/item_scallion.png?v=2',
        pitchYue: '靓香葱平时 4 蚊一把——不过你识用粤语喊句「搭条葱」，芳姐免费送你！',
        pitchAudio: '/game-assets/audio/voicebank/npc_auntie_fang/market_pitch_fang_scallion.mp3',
      },
    ],
  },
];

// Researched Iconic Cantonese Home-Cooked Dishes & Soups (each unlocks a unique hidden reward!)
const CANTONESE_RECIPES: CantoneseRecipeDef[] = [
  {
    id: 'recipe_soup',
    nameZh: '青红萝卜玉米猪骨汤',
    nameEn: 'Pork Bone, Corn & Carrot Soup',
    imageUrl: '/game-assets/sprites/items/dish_pork_soup.png?v=1',
    pantryHomeZh: ['蜜枣', '老姜'],
    pantryHomeEn: ['Candied Date', 'Ginger'],
    neededItemIds: ['pork_bone', 'corn_carrot'],
    rewardCoins: 50,
    rewardTitleZh: '隐藏称号：老火靓汤传承人',
    rewardTitleEn: 'Hidden Reward: Old-Fire Soup Master',
    rewardLoreZh: '“宁可食无菜，不可食无汤”！广府老火汤讲究冷水焯骨、大火滚起转细火慢煲两小时，清甜滋润！',
    rewardLoreEn: 'In Canton, soup is the soul of dinner—blanch bones in cold water, then slow-simmer 2 hours!',
    achievementId: 'ACH_09',
  },
  {
    id: 'recipe_fish',
    nameZh: '清蒸海鲈鱼',
    nameEn: 'Cantonese Steamed Sea Bass',
    imageUrl: '/game-assets/sprites/items/dish_steamed_fish.png?v=1',
    pantryHomeZh: ['姜丝', '蒸鱼豉油'],
    pantryHomeEn: ['Ginger Strips', 'Seasoned Soy'],
    neededItemIds: ['sea_bass', 'scallion'],
    rewardCoins: 55,
    rewardTitleZh: '隐藏称号：鲜掉眉毛海鲜王',
    rewardTitleEn: 'Hidden Reward: Steamed Fish Virtuoso',
    rewardLoreZh: '粤菜清蒸鱼的灵魂在于蒸完倒掉腥水、铺满鲜葱丝后泼一勺滚烫热油，“刺啦”一声锁住极致鲜嫩！',
    rewardLoreEn: 'Drain steaming water, top with fresh scallions, and sizzle with smoking-hot oil for peak umami!',
    achievementId: 'ACH_06',
  },
  {
    id: 'recipe_tofu',
    nameZh: '客家酿豆腐',
    nameEn: 'Hakka Stuffed Tofu',
    imageUrl: '/game-assets/sprites/items/dish_stuffed_tofu.png?v=1',
    pantryHomeZh: ['蚝油', '生粉'],
    pantryHomeEn: ['Oyster Sauce', 'Cornstarch'],
    neededItemIds: ['water_tofu', 'minced_pork'],
    rewardCoins: 50,
    rewardTitleZh: '隐藏称号：岭南客家小厨神',
    rewardTitleEn: 'Hidden Reward: Hakka Culinary Star',
    rewardLoreZh: '客家菜“无酿不成席”！水豆腐挖小窝酿入半肥瘦肉馅，肉面朝下煎至金黄再焖收汁，外韧内嫩！',
    rewardLoreEn: 'Pan-fry stuffed water tofu meat-side down until golden, then braise gently in savory sauce!',
    achievementId: 'ACH_01',
  },
  {
    id: 'recipe_fish_soup',
    nameZh: '奶白鱼头豆腐汤',
    nameEn: 'Milky Fish Head & Tofu Soup',
    imageUrl: '/game-assets/sprites/items/dish_fish_tofu_soup.png?v=1',
    pantryHomeZh: ['白胡椒', '老姜'],
    pantryHomeEn: ['White Pepper', 'Ginger'],
    neededItemIds: ['fish_head', 'silky_tofu'],
    rewardCoins: 55,
    rewardTitleZh: '隐藏称号：奶白滚汤大师',
    rewardTitleEn: 'Hidden Reward: Milky Broth Alchemist',
    rewardLoreZh: '煎香大鱼头后冲入滚烫开水大火猛滚，鱼脂乳化成浓醇奶白色，再下嫩豆腐滑到入口即化！',
    rewardLoreEn: 'Pan-sear the fish head then pour boiling water to emulsify a rich milky broth with silky tofu!',
    achievementId: 'ACH_09',
  },
  {
    id: 'recipe_choysum',
    nameZh: '白灼广东菜心',
    nameEn: 'Blanched Cantonese Choy Sum',
    imageUrl: '/game-assets/sprites/items/dish_choy_sum.png?v=1',
    pantryHomeZh: ['蒜蓉', '白灼汁'],
    pantryHomeEn: ['Garlic', 'Light Soy'],
    neededItemIds: ['choy_sum'],
    rewardCoins: 35,
    rewardTitleZh: '隐藏称号：广东青菜尊严守护者',
    rewardTitleEn: 'Hidden Reward: Guardian of Greens',
    rewardLoreZh: '“无白灼，不青菜”！宽水加盐滴油大沸灼一分钟，出锅翠绿发亮，这是老广对青菜的最高礼赞！',
    rewardLoreEn: 'Blanch choy sum 60 seconds in salted oiled boiling water—bright emerald crunch!',
    achievementId: 'ACH_06',
  },
];

const RECIPE_CODEX_CARD_MAP: Record<string, string> = {
  recipe_soup: 'C2_18',
  recipe_fish: 'C2_19',
  recipe_tofu: 'C2_20',
  recipe_fish_soup: 'C2_21',
  recipe_choysum: 'C2_22',
};

const ALL_ITEMS_MAP: Record<string, StallItemDef> = Object.fromEntries(
  STALLS.flatMap((s) => s.items).map((it) => [it.id, it])
);

const MAMA_DEMO_SLIDES = [
  {
    speakerZh: '西关阿妈',
    speakerEn: 'Auntie Mei',
    portrait: '/game-assets/sprites/npc/npc_mama.png?v=kairo3',
    audio: '/game-assets/audio/voicebank/npc_mama/market_demo_0.mp3',
    textZh: '先点开右上角「粤菜食谱」睇下今晚想煮咩菜！家里已经有蜜枣、姜丝同豉油，我哋喺肉、海鲜、豆腐、蔬菜四个档口入面拣两处去逛就够啦！',
    textEn: 'Check the top-right Cantonese Recipe Book first! Our pantry already has ginger & sauces—pick any 2 of the 4 stalls to shop!',
  },
  {
    speakerZh: '西关阿妈',
    speakerEn: 'Auntie Mei',
    portrait: '/game-assets/sprites/npc/npc_mama.png?v=kairo3',
    audio: '/game-assets/audio/voicebank/npc_mama/market_demo_1.mp3',
    textZh: '买菜喊档主无论男女都可以直接叫「老板」或者粤语「老细（lou5 sai3）」！先笑住打声招呼「老板 / 老细恭喜发财」，再拣中意嘅食材问「XX 几多钱／怎么卖呀？」',
    textEn: 'At Guangdong wet markets, call every stall owner "Boss" (Laoban / Lou-sai) regardless of gender! Greet them warmly, pick an item, and ask how much it costs!',
  },
  {
    speakerZh: '我',
    speakerEn: 'Me',
    portrait: '/game-assets/sprites/npc/npc_player.png?v=kairo3',
    audio: '/game-assets/audio/voicebank/npc_player/sfx_player_tip.mp3',
    textZh: '讲价时可以说「平啲啦」「下次我会再来帮衬，便宜点啦」或者「我们全要了能不能便宜一点」！店主有时会爽快降价，也有可能摇头拒绝——买不买完全由我们自己决定！',
    textEn: 'Try bargaining with "Cheaper please", "I will come back next time", or "Discount if we take it all"—owners may accept or refuse, and you always choose whether to buy!',
  },
];

export const MarketChapter2: React.FC<Props> = ({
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
  const [phase, setPhase] = useState<'demo' | 'map' | 'stall' | 'cooking'>('demo');
  const [paused, setPaused] = useState(false);
  const [demoIdx, setDemoIdx] = useState(0);

  // Top-right Recipe Book drawer (auto-visible toggle)
  const [recipeOpen, setRecipeOpen] = useState(false);

  // Market state: ¥80 pocket cash, 4 stalls pick 2!
  const [budgetLeft, setBudgetLeft] = useState<number>(80);
  const [visitedStalls, setVisitedStalls] = useState<StallId[]>([]);
  const [activeStallId, setActiveStallId] = useState<StallId | null>(null);
  const [hoveredStallId, setHoveredStallId] = useState<StallId | null>(null);
  const [boughtIds, setBoughtIds] = useState<string[]>([]);

  // Per-stall active shopping state
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [revealedPrices, setRevealedPrices] = useState<Record<string, boolean>>({});
  const [itemPrices, setItemPrices] = useState<Record<string, number>>(() =>
    Object.fromEntries(Object.values(ALL_ITEMS_MAP).map((it) => [it.id, it.basePrice]))
  );
  const [bargainAttempts, setBargainAttempts] = useState<Record<string, number>>({});
  const [stallMood, setStallMood] = useState<number>(50);
  const [ownerExpr, setOwnerExpr] = useState<'normal' | 'happy' | 'confused'>('normal');
  const [ownerReply, setOwnerReply] = useState<string>('');
  const [liuReaction, setLiuReaction] = useState<string | null>(null);
  const [spokenInput, setSpokenInput] = useState('');
  const [peekOpen, setPeekOpen] = useState(false);
  const [peekCount, setPeekCount] = useState(0);
  const [momScold, setMomScold] = useState(false);
  const [coinBurst, setCoinBurst] = useState<{ amount: number; label: string; key: number } | null>(null);
  const [coinHudPop, setCoinHudPop] = useState(0);
  const [activeMishearCgId, setActiveMishearCgId] = useState<string | null>(null);
  const [llmCoach, setLlmCoach] = useState<LlmCoachFeedback | null>(null);
  const [mishears, setMishears] = useState<string[]>([]);
  const [cantoneseTalkCount, setCantoneseTalkCount] = useState(0);
  const [nonCantoneseTalkCount, setNonCantoneseTalkCount] = useState(0);
  const seenMishearLocalRef = useRef<Set<string>>(new Set(profile.mishear_history || []));
  const cookingRewardGivenRef = useRef(false);
  const usedPeekRef = useRef(false);
  const isOutOfTownShift =
    nonCantoneseTalkCount > 0 && nonCantoneseTalkCount >= cantoneseTalkCount;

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

  const activeStall = useMemo(
    () => STALLS.find((s) => s.id === activeStallId) || null,
    [activeStallId]
  );

  const selectedItem = useMemo(
    () => (selectedItemId ? ALL_ITEMS_MAP[selectedItemId] || null : null),
    [selectedItemId]
  );

  // Compute which recipes are currently completable!
  const completedRecipes = useMemo(
    () => CANTONESE_RECIPES.filter((r) => r.neededItemIds.every((id) => boughtIds.includes(id))),
    [boughtIds]
  );

  const triggerCoinFx = useCallback(
    (amount: number, label: string) => {
      if (amount <= 0) return;
      onAddCoins?.(amount);
      playSfx('cash', profile.sfx_volume);
      const key = Date.now();
      setCoinHudPop(key);
      setCoinBurst({ amount, label, key });
      window.setTimeout(() => {
        setCoinBurst((curr) => (curr?.key === key ? null : curr));
      }, 1500);
    },
    [onAddCoins, profile.sfx_volume]
  );

  useEffect(() => {
    return () => stopAllVoiceAudio();
  }, []);

  const sfxVolRef = useRef(profile.sfx_volume);
  sfxVolRef.current = profile.sfx_volume;

  // Auto-play Mom demo Cantonese voice ONCE per slide
  useEffect(() => {
    if (phase === 'demo') {
      const slide = MAMA_DEMO_SLIDES[demoIdx];
      if (slide?.audio) {
        playManagedVoiceAudio(slide.audio, sfxVolRef.current);
      } else {
        stopAllVoiceAudio();
      }
    }
  }, [phase, demoIdx]);

  // Trigger cooking hidden rewards OR Mom comfort audio when entering kitchen finale!
  useEffect(() => {
    if (phase !== 'cooking' || cookingRewardGivenRef.current) return;
    cookingRewardGivenRef.current = true;
    if (completedRecipes.length > 0) {
      const rawTotalCoins = completedRecipes.reduce((acc, r) => acc + r.rewardCoins, 0);
      const totalCoins = isOutOfTownShift
        ? Math.max(1, Math.floor(rawTotalCoins * 0.5))
        : rawTotalCoins;
      triggerCoinFx(
        totalCoins,
        isOutOfTownShift
          ? t(
              lang,
              `做成 ${completedRecipes.length} 道粤菜（普通话/英语逛市赏金对半）！`,
              `Cooked ${completedRecipes.length} Dishes (Non-Cantonese: Half Coins)!`
            )
          : t(lang, `做成 ${completedRecipes.length} 道经典粤菜！`, `Cooked ${completedRecipes.length} Classic Dishes!`)
      );
      if (budgetLeft >= 0) {
        onUnlockAchievement('ACH_09');
      }
      completedRecipes.forEach((r) => {
        onUnlockAchievement(r.achievementId);
        const dishCardId = RECIPE_CODEX_CARD_MAP[r.id];
        if (dishCardId) onRecordLearnedCard(dishCardId);
      });
    } else {
      playManagedVoiceAudio('/game-assets/audio/voicebank/npc_mama/mom_comfort_market.mp3', sfxVolRef.current);
    }
  }, [phase, completedRecipes, budgetLeft, isOutOfTownShift, triggerCoinFx, onUnlockAchievement, onRecordLearnedCard, lang]);

  const handleEnterStall = (stall: StallDef) => {
    if (visitedStalls.includes(stall.id) || visitedStalls.length >= 2) return;
    playSfx('click', profile.sfx_volume);
    onRecordMetNpc(stall.npcId);
    setActiveStallId(stall.id);
    setSelectedItemId(stall.items[0]?.id || null);
    setStallMood(50);
    setOwnerExpr('normal');
    setOwnerReply(t(lang, stall.greetingYue, stall.greetingEn));
    const stallGreetAudio: Record<string, string> = {
      meat: '/game-assets/audio/voicebank/npc_bro_ming/market_greet_ming.mp3',
      seafood: '/game-assets/audio/voicebank/npc_uncle_hai/market_greet_hai.mp3',
      tofu: '/game-assets/audio/voicebank/npc_auntie_dou/market_greet_dou.mp3',
      veg: '/game-assets/audio/voicebank/npc_auntie_fang/market_greet_fang.mp3',
    };
    if (stallGreetAudio[stall.id]) {
      playManagedVoiceAudio(stallGreetAudio[stall.id], profile.sfx_volume, stall.greetingYue);
    }
    setLiuReaction(null);
    setPhase('stall');
  };

  const handleLeaveStall = () => {
    if (!activeStall) return;
    playSfx('click', profile.sfx_volume);
    const nextVisited = visitedStalls.includes(activeStall.id)
      ? visitedStalls
      : [...visitedStalls, activeStall.id];
    setVisitedStalls(nextVisited);
    setActiveStallId(null);
    setSelectedItemId(null);
    if (nextVisited.length >= 2) {
      setPhase('cooking');
    } else {
      setPhase('map');
    }
  };

  // Process player's Cantonese / Mandarin / English speech (and real audio via Jev classifier) to the stall owner!
  const handleTalkToOwner = async (rawInput?: string, audioBlob?: Blob) => {
    if (!activeStall) return;
    let text = (rawInput ?? spokenInput).trim();
    if (!text && !audioBlob) return;
    setSpokenInput('');

    const resolveTargetPhrase = (hint: string): { cardId: string; wordZh: string } => {
      const h = hint.toLowerCase();
      if (/搭条葱|搭條蔥|葱|蔥|daap3?\s*tiu/.test(h)) return { cardId: 'C2_05', wordZh: '搭条葱' };
      if (/几多钱|幾多錢|多少钱|多少錢|点卖|點賣|咩价|咩價|gei2/.test(h)) return { cardId: 'C2_02', wordZh: '几多钱' };
      if (/平啲|平少少|平一平|便宜|少点|少點|减价|減價|打折|帮衬|幫襯|买晒|買晒|全要|下次|peng/.test(h)) {
        return { cardId: 'C2_03', wordZh: '平啲啦' };
      }
      if (/叉烧饭|叉燒飯/.test(h)) return { cardId: 'C2_04', wordZh: '叉烧饭' };
      if (/靓仔|靚仔|leng\s*zai/.test(h)) return { cardId: 'C2_01', wordZh: '靓仔' };
      if (/靓女|靚女|leng\s*neoi|leng\s*lui/.test(h)) return { cardId: 'C2_01', wordZh: '靓女' };
      if (/恭喜发财|恭喜發財/.test(h)) return { cardId: 'C2_01', wordZh: '恭喜发财' };
      if (/老细|老細|老板|老闆|lou\s*sai/.test(h)) return { cardId: 'C2_01', wordZh: '老细' };
      if (selectedItem?.id === 'scallion') return { cardId: 'C2_05', wordZh: '搭条葱' };
      if (selectedItem && !selectedItem.hasPriceTag && !revealedPrices[selectedItem.id]) {
        return { cardId: 'C2_02', wordZh: '几多钱' };
      }
      if (stallMood < 65) return { cardId: 'C2_01', wordZh: '老细' };
      return { cardId: 'C2_03', wordZh: '平啲啦' };
    };

    // Unified Scheme 1 (ALWAYS ON for recorded audio) + Scheme 1+2 (when Settings LLM switch is ON):
    // Runs BEFORE local market intent processing so Mandarin NEVER triggers local discounts or freebies!
    let llmPassedOverride = false;
    if (audioBlob && audioBlob.size > 0) {
      const targetPhrase = resolveTargetPhrase(text);
      setOwnerReply('等阵，听真啲你讲嘅粤语先…');
      const jev = await classifyAudioWithJev({
        playerId: profile.player_id,
        audioBlob,
        chapterId: 'ch2_market',
        targetCardId: targetPhrase.cardId,
        targetWord: targetPhrase.wordZh,
        spokenText: text,
        useLlmPrecision: Boolean(profile.llm_precision_mode),
      });

      // Primary Game Scoring Engine: Qwen3-ASR-1.7B API (>= 60 pass + accuracy-tiered coins);
      // centered popup only shows when Settings switch `llm_precision_mode` is ON!
      const primaryEval = jev?.llm_coach?.ok ? jev.llm_coach : jev?.qwen_eval?.ok ? jev.qwen_eval : null;
      if (primaryEval) {
        const coach = primaryEval;
        const reward = getLlmTieredCoins(coach, 'ch2');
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
          setOwnerExpr('confused');
          if (coach.verdict === 'mishear' && MISHEAR_CG_MAP[targetPhrase.cardId]) {
            const scene = MISHEAR_CG_MAP[targetPhrase.cardId];
            playSfx('panic', profile.sfx_volume);
            setOwnerReply(
              `哈？听着有点像「${scene.mishearGagZh}」喎（${coach.score} 分，需 ≥60 分合格）！试着再用粤语讲一次「${targetPhrase.wordZh}」吧！`
            );
            triggerFirstMishearCg(targetPhrase.cardId);
          } else {
            playSfx('unsure', profile.sfx_volume);
            if (!coach.is_mandarin) {
              playManagedVoiceAudio(getNpcConfusedAudioUrl(activeStall.npcId), profile.sfx_volume, { force: true });
            }
            setOwnerReply(
              coach.is_mandarin
                ? `听出你刚刚像是在讲普通话喎（${coach.score} 分，需 ≥60 分合格）！街市里用地道粤语喊「${targetPhrase.wordZh}」先有街坊价呀！`
                : `发音得分 ${coach.score} 分（需 ≥60 分合格），我仲未听得太清～试着再用粤语讲一次「${targetPhrase.wordZh}」啦！`
            );
          }
          logPlaytestMishear({
            playerId: profile.player_id,
            chapterId: 'ch2_market',
            targetCardId: targetPhrase.cardId,
            targetWord: targetPhrase.wordZh,
            spokenInput: coach.heard_text || text || '[audio-llm]',
            tier: 3,
            cgTriggered: coach.verdict === 'mishear' && Boolean(MISHEAR_CG_MAP[targetPhrase.cardId]),
            cgCardId: coach.verdict === 'mishear' ? targetPhrase.cardId : '',
            misheardJoke: coach.feedback_zh,
            source: 'ch2_market_llm',
          });
          return;
        }
        llmPassedOverride = true;
        triggerCoinFx(
          reward.coins,
          t(
            lang,
            `街市粤语${reward.gradeZh}（${coach.score}分）！`,
            `Market ${reward.gradeEn} (${coach.score}/100)!`
          )
        );
        if (!text) {
          text = coach.heard_text || targetPhrase.wordZh;
        }
      } else if (jev?.ok && jev.engine !== 'jev_unavailable') {
        // Mode 1 (Default Scheme 3 Audio Language Gate — rejects Mandarin & English):
        if (jev.is_mandarin || jev.choice === 'mandarin' || jev.is_english || jev.choice === 'english') {
          const isEn = Boolean(jev.is_english || jev.choice === 'english');
          setOwnerExpr('confused');
          playSfx('unsure', profile.sfx_volume);
          const marketStdMap: Record<string, string> = {
            C2_01: '/game-assets/audio/voicebank/npc_auntie_fang/card_C2_01.mp3',
            C2_02: '/game-assets/audio/voicebank/npc_auntie_fang/card_C2_02.mp3',
            C2_03: '/game-assets/audio/voicebank/npc_mama/card_C2_03.mp3',
            C2_04: '/game-assets/audio/voicebank/npc_bro_ming/card_C2_04.mp3',
            C2_05: '/game-assets/audio/voicebank/npc_auntie_fang/card_C2_05.mp3',
          };
          const stdUrl = marketStdMap[targetPhrase.cardId] || marketStdMap.C2_03;
          playCardAudio(stdUrl, targetPhrase.wordZh, profile.sfx_volume, true);
          setOwnerReply(
            isEn
              ? `听出你刚刚讲紧英文喎！先听一次标准粤语示范「${targetPhrase.wordZh}」，跟着念就有街坊价呀～`
              : `听出你刚刚像是在讲普通话喎！先听一次标准粤语示范「${targetPhrase.wordZh}」，跟着念就有街坊价呀～`
          );
          setLiuReaction(
            t(
              lang,
              isEn
                ? `检测到英文发音！请用地道粤语讲「${targetPhrase.wordZh}」再试一次～`
                : `检测到普通话发音！请用地道粤语讲「${targetPhrase.wordZh}」再试一次～`,
              isEn
                ? `English detected! Try speaking "${targetPhrase.wordZh}" in Cantonese!`
                : `Mandarin accent detected! Try speaking "${targetPhrase.wordZh}" in Cantonese!`
            )
          );
          logPlaytestMishear({
            playerId: profile.player_id,
            chapterId: 'ch2_market',
            targetCardId: targetPhrase.cardId,
            targetWord: targetPhrase.wordZh,
            spokenInput: text || (isEn ? '[audio-english]' : '[audio-mandarin]'),
            tier: 3,
            cgTriggered: false,
            misheardJoke: isEn ? '音频检验拦截英文发音' : '音频检验拦截普通话发音',
            source: 'ch2_market_lang_gate',
          });
          return;
        }

        const assignedId = jev.threshold_met && jev.assigned_card_id ? jev.assigned_card_id : '';
        if (assignedId && MISHEAR_CG_MAP[assignedId]) {
          const scene = MISHEAR_CG_MAP[assignedId];
          setOwnerExpr('confused');
          playSfx('panic', profile.sfx_volume);
          setOwnerReply(
            `哈？听着有点像「${scene.mishearGagZh}」喎！买菜直接喊「老板 / 老细」、问「几多钱」或讲「平啲啦」就啱晒！`
          );
          const confPct = Math.round(((jev.top_mishear_prob ?? 0) as number) * 100);
          const thrPct = Math.round(((jev.threshold ?? 0.14) as number) * 100);
          setLiuReaction(
            t(
              lang,
              `语音空耳命中「${scene.mishearGagZh}」（${confPct}% > 阈值 ${thrPct}%）！`,
              `Audio Mishear "${scene.mishearGagEn}" (${confPct}% > threshold ${thrPct}%)!`
            )
          );
          triggerFirstMishearCg(assignedId);
          logPlaytestMishear({
            playerId: profile.player_id,
            chapterId: 'ch2_market',
            targetCardId: targetPhrase.cardId,
            targetWord: targetPhrase.wordZh,
            spokenInput: text || '[audio-jev]',
            tier: 3,
            cgTriggered: true,
            cgCardId: assignedId,
            misheardJoke: scene.mishearGagZh,
            source: 'ch2_market_jev',
          });
          return;
        }

        if (
          (jev.choice === 'correct' ||
            (jev.choice === 'cantonese_ok' &&
              Number((jev as { dtw_yue?: number }).dtw_yue || 0) >= 0.86 &&
              Number((jev as { dtw_yue_minus_zh?: number }).dtw_yue_minus_zh || 0) >= 0.015)) &&
          !jev.is_mandarin
        ) {
          llmPassedOverride = true;
          if (!text) {
            text = targetPhrase.wordZh;
          }
        }
      }
    }

    if (!text) {
      setOwnerExpr('confused');
      const fallbackStdUrl =
        activeStall.id === 'veg'
          ? '/game-assets/audio/voicebank/npc_auntie_fang/card_C2_05.mp3'
          : '/game-assets/audio/voicebank/npc_auntie_fang/card_C2_02.mp3';
      playManagedVoiceAudio(getNpcConfusedAudioUrl(activeStall.npcId), profile.sfx_volume, {
        force: true,
        onEnd: () => playCardAudio(fallbackStdUrl, '几多钱', profile.sfx_volume, true),
      });
      setOwnerReply('嗯？靓仔你啱啱讲咩呀，我冇听明白喎～先听一次标准粤语示范，再喊「老细」问「几多钱」或讲「平啲啦」！');
      return;
    }

    const low = text.toLowerCase();
    const hasCantoneseCjk =
      /老细|老細|靓仔|靚仔|靓女|靚女|靓姐|靚姐|几多钱|幾多錢|点卖|點賣|咩价|咩價|平啲|平少少|平一平|帮衬|幫襯|搭条葱|搭條蔥|唔该|唔該|买晒|買晒|一齐买|一齊買|恭喜发财|恭喜發財|仲来|仲嚟|畀|喺|嘅|嘢/.test(
        text
      );
    const hasCantoneseJyutping =
      /lou\s*sai|lousai|leng\s*(zai|neoi|lui)|lengzai|lengneoi|gei2?\s*do|peng4?\s*di|daap3?\s*tiu|m4?\s*goi|bong\s*can|kung\s*hei/.test(
        low
      );
    const isCantonese = llmPassedOverride || hasCantoneseCjk || hasCantoneseJyutping;
    const hasEnglishWords = !/[\u4e00-\u9fff]/.test(text) && /[a-z]{3,}/.test(low) && !hasCantoneseJyutping;
    const hasMandarinOnlyWords =
      !isCantonese &&
      /便宜|少点|少點|减价|減價|打折|多少钱|多少錢|怎么卖|怎麼賣|帅哥|帥哥|美女|老板|老闆|全要|都要|下次|再来|再來|回头客|打包|送.*葱|免费.*葱|谢谢|謝謝|请问|請問|麻烦|麻煩|这个|這個|那个|那個|laoban|lao\s*ban/.test(
        low
      );
    const isOutOfTownAccent = !isCantonese && (hasEnglishWords || hasMandarinOnlyWords);

    const saidBossOrLucky = /老板|老闆|老细|老細|老板娘|老闆娘|恭喜发财|恭喜發財|boss|kung hei|lou\s*sai|laoban/.test(low);
    const saidFriendlyTitle = /靓仔|靚仔|leng\s*zai|靓女|靚女|leng\s*neoi|帅哥|帥哥|美女|阿叔|大哥|阿姨|靓姐|靚姐/.test(low);
    const askedPriceYue = /几多钱|幾多錢|点卖|點賣|咩价|咩價|gei2/.test(low);
    const askedPriceMandarin = /多少钱|多少錢|怎么卖|怎麼賣/.test(low);
    const askedPrice = askedPriceYue || askedPriceMandarin || /how much|price/.test(low);
    const askedFreeScallionYue = /搭条葱|搭條蔥|daap3?\s*tiu/.test(low) || (llmPassedOverride && /葱|蔥/.test(low));
    const askedFreeScallionNonYue = !askedFreeScallionYue && /送.*葱|免费.*葱|给.*葱|scallion|green onion/.test(low);
    const askedFreeScallion = askedFreeScallionYue || askedFreeScallionNonYue;
    const bargainBulk = /全要|都要|买晒|買晒|一起买|一齐买|一齊買|打包|all of/.test(low);
    const bargainRegular = /下次|再来|再來|帮衬|幫襯|回头客|熟客|come back|regular/.test(low);
    const bargainBase = /平啲|平少少|平一平|便宜|少点|少點|减价|減價|打折|cheaper|discount|peng/.test(low);
    const bargainCantonese =
      llmPassedOverride ||
      /平啲|平少少|平一平|帮衬|幫襯|买晒|買晒|一齐买|一齊買|仲来|仲嚟|老细|老細|靓仔|靚仔|靓女|靚女|唔该|唔該/.test(text) ||
      hasCantoneseJyutping;

    // BUG-50: Strictly threshold-gated (>= 0.65) Chapter 2 Mishear CG matching!
    // Only genuine phonetic/text mishears trigger & mark the paired CG — never normal bargaining or greetings.
    const marketMishear = llmPassedOverride ? null : matchMishearScene(text, { chapterId: 'ch2_market' });
    if (marketMishear) {
      setOwnerExpr('confused');
      playSfx('panic', profile.sfx_volume);
      const gagReplies: Record<string, string> = {
        C2_01: `哈？「${text}」？两蚊连一両猪骨都买唔到呀！买菜叫档主无论男女直接喊「老板 / 老细（lou5 sai3）」就啱晒啦！`,
        C2_02: `哗咩「${text}」啊！档口前面边有咁多公鸡，问价要讲地道粤语「几多钱（gei2 do1 cin2）」！`,
        C2_03: `哎呀讲成「${text}」差点给你贴上游客翻倍价签！砍价要讲地道粤语「平啲啦（peng4 di1 laa1）」！`,
        C2_04: `喂喂，咩「${text}」呀，唔好乱翻我个烧腊案板啊！点餐讲「叉烧饭（caa1 siu1 faan6）」先得！`,
        C2_05: `哈哈咩「${text}」啊！菜摊边有大条虫，要免费香葱要讲「搭条葱（daap3 tiu4 cung1）」！`,
      };
      setOwnerReply(gagReplies[marketMishear.cardId] || `哈哈「${text}」听岔啦，再用地道粤语讲一次啦！`);
      setLiuReaction(
        t(
          lang,
          `空耳触发「${marketMishear.gagLabelZh}」（匹配度 ${Math.round(marketMishear.confidence * 100)}%）！`,
          `Mishear triggered "${marketMishear.gagLabelEn}" (${Math.round(marketMishear.confidence * 100)}% match)!`
        )
      );
      triggerFirstMishearCg(marketMishear.cardId);
      logPlaytestMishear({
        playerId: profile.player_id,
        chapterId: 'ch2_market',
        targetCardId: selectedItem?.codexCardId || marketMishear.cardId,
        targetWord: selectedItem?.nameZh || '',
        spokenInput: text,
        tier: 3,
        cgTriggered: true,
        cgCardId: marketMishear.cardId,
        misheardJoke: marketMishear.gagLabelZh,
        source: 'ch2_market',
      });
      return;
    }

    let nextMood = stallMood;
    const replies: string[] = [];

    const hasRecognizedMarketIntent =
      saidBossOrLucky ||
      saidFriendlyTitle ||
      (askedPrice && Boolean(selectedItem)) ||
      (askedFreeScallion && activeStall.id === 'veg') ||
      ((bargainBase || bargainBulk || bargainRegular) && Boolean(selectedItem));
    if (hasRecognizedMarketIntent) {
      if (isCantonese) {
        setCantoneseTalkCount((c) => c + 1);
      } else if (isOutOfTownAccent) {
        setNonCantoneseTalkCount((c) => c + 1);
      }
    }

    // 1. Greeting check (Cantonese "老细 / 靓仔 / 靓女" gets full local warmth; Mandarin/English gets halved mood boost)
    if (saidBossOrLucky) {
      if (isCantonese) {
        nextMood = Math.min(100, nextMood + 25);
        setOwnerExpr('happy');
        onRecordLearnedCard('C2_01');
        onUnlockAchievement('ACH_06');
        replies.push(
          `哈哈多谢多谢，${activeStall.ownerNameZh}听见喊「老细」最开心！无论男女咁叫最地道，今日睇中咩都可以倾下价！`
        );
      } else {
        nextMood = Math.min(100, nextMood + 10);
        setOwnerExpr('normal');
        onRecordLearnedCard('C2_01');
        replies.push(
          `哈哈外地朋友你好呀～听你口音用普通话／英语打招呼（好感减半），街市里喊地道粤语「老细（lou5 sai3）」或者「靓仔 / 靓女」先似熟客，讲价先易平啲呀！`
        );
      }
    } else if (saidFriendlyTitle) {
      if (isCantonese) {
        nextMood = Math.min(100, nextMood + 18);
        setOwnerExpr('happy');
        onRecordLearnedCard('C2_01');
        replies.push(
          `哈哈后生仔嘴咁甜，${activeStall.ownerNameZh}多谢你！行街市买菜喊「老细」或者「靓仔 / 靓女」最地道，睇中咩同我讲啦！`
        );
      } else {
        nextMood = Math.min(100, nextMood + 9);
        setOwnerExpr('normal');
        replies.push(
          `哈哈听口音你似外地来逛街市喎～用粤语喊声「老细（lou5 sai3）」或者「靓仔 / 靓女」会更亲切，砍价先好商量呀！`
        );
      }
    }

    // 2. Price inquiry on selected item
    if (askedPrice && selectedItem) {
      setRevealedPrices((prev) => ({ ...prev, [selectedItem.id]: true }));
      onRecordLearnedCard('C2_02');
      playSfx('perfect', profile.sfx_volume);
      if (selectedItem.pitchAudio) {
        playManagedVoiceAudio(selectedItem.pitchAudio, profile.sfx_volume, { force: true });
      }
      const curP = itemPrices[selectedItem.id] ?? selectedItem.basePrice;
      replies.push(
        isCantonese
          ? `${selectedItem.pitchYue}（现价 ¥${curP}）`
          : `${selectedItem.pitchYue}（现价 ¥${curP}，外地朋友用粤语问「几多钱」更有街坊价feel呀～）`
      );
    }

    // 3. Free scallion Cantonese easter egg (ONLY authentic Cantonese 搭条葱 gets ¥0!)
    if (askedFreeScallion && activeStall.id === 'veg') {
      if (askedFreeScallionYue) {
        setSelectedItemId('scallion');
        setRevealedPrices((prev) => ({ ...prev, scallion: true }));
        setItemPrices((prev) => ({ ...prev, scallion: 0 }));
        setOwnerExpr('happy');
        onRecordLearnedCard('C2_05');
        onUnlockAchievement('ACH_01');
        playSfx('cash', profile.sfx_volume);
        replies.push('哈哈识讲「搭条葱」！呢把新鲜香葱 ¥0 免费送你，直接点买下带走啦！');
        setStallMood(100);
        setOwnerReply(replies.join(' '));
        setLiuReaction(t(lang, '哇！芳姐真把香葱免费送给我们啦！', 'Whoa! Auntie Fang made the scallions ¥0 free!'));
        return;
      } else {
        setOwnerExpr('confused');
        playSfx('unsure', profile.sfx_volume);
        replies.push(
          '哈哈外地口音讲普通话／英语唔白送㗎！识讲地道粤语「搭条葱（daap3 tiu4 cung1）」先免费送你一把新鲜香葱！'
        );
        setStallMood(nextMood);
        setOwnerReply(replies.join(' '));
        setLiuReaction(
          t(
            lang,
            '用普通话/英语要葱不免费！试试用地道粤语说「搭条葱（daap3 tiu4 cung1）」吧～',
            'Out-of-town accent will not get free scallions! Try Cantonese "Daap tiu cung"!'
          )
        );
        return;
      }
    }

    // 4. Multi-tactic bargaining: authentic Cantonese gets generous local discounts;
    //    out-of-town Mandarin/English accent ALMOST NEVER lowers the price!
    if ((bargainBase || bargainBulk || bargainRegular) && selectedItem) {
      setRevealedPrices((prev) => ({ ...prev, [selectedItem.id]: true }));
      onRecordLearnedCard('C2_03');
      const curP = itemPrices[selectedItem.id] ?? selectedItem.basePrice;
      const tries = bargainAttempts[selectedItem.id] || 0;
      setBargainAttempts((prev) => ({ ...prev, [selectedItem.id]: tries + 1 }));

      if (curP <= selectedItem.floorPrice) {
        setOwnerExpr('confused');
        playSfx('unsure', profile.sfx_volume);
        replies.push(`后生仔真系唔减得喇，¥${curP} 已经系成本底价，你睇啱就买，唔啱再行下都得！`);
      } else if (!bargainCantonese) {
        // Out-of-town Mandarin / English accent -> almost NEVER lowers price (5% first try, 0% repeat; max ¥1 off)
        const outOfTownChance = tries === 0 ? 0.05 : 0;
        const miracleAccepted = Math.random() < outOfTownChance;

        if (miracleAccepted) {
          const nextP = Math.max(selectedItem.floorPrice, curP - 1);
          setItemPrices((prev) => ({ ...prev, [selectedItem.id]: nextP }));
          setOwnerExpr('normal');
          playSfx('unsure', profile.sfx_volume);
          replies.push(
            `哎呀听你口音像外地朋友，破例最多只抹零减 ¥1（现价 ¥${nextP}）！想拿正宗街坊价记得讲粤语「平啲啦（peng4 di1 laa1）」喎！`
          );
          setLiuReaction(
            t(
              lang,
              `外地口音勉强只抹零减了 ¥1！用地道粤语「平啲啦」能砍得更狠哦～`,
              `Out-of-town accent barely shaved ¥1 off! Speak Cantonese "Peng di laa" for real discounts!`
            )
          );
        } else {
          setOwnerExpr('confused');
          playSfx('unsure', profile.sfx_volume);
          replies.push(
            `听你口音像外地朋友喎～讲普通话／英语街市基本唔会降价㗎！呢份「${selectedItem.nameZh}」¥${curP} 已经好实惠啦，想拿街坊价要讲地道粤语「平啲啦（peng4 di1 laa1）」或者「老细，下次仲来帮衬」先得！`
          );
          setLiuReaction(
            t(
              lang,
              '午市用外地口音（普通话/英语）基本不会降价！试试用地道粤语说「平啲啦」或「老细，帮衬多啲」吧～',
              'Out-of-town Mandarin/English almost never lowers wet-market prices! Try Cantonese "Peng di laa"!'
            )
          );
        }
      } else {
        // Authentic Cantonese bargaining -> generous local success rate & real discount!
        let chance = 0.74;
        if (nextMood >= 70) chance += 0.14;
        if (bargainBulk) chance += 0.12;
        if (bargainRegular) chance += 0.1;
        if (tries >= 1) chance -= 0.25;
        const accepted = Math.random() < Math.max(0.25, Math.min(0.94, chance));

        if (accepted) {
          const cut = 4 + (bargainBulk ? 3 : 0) + (bargainRegular ? 2 : 0);
          const nextP = Math.max(selectedItem.floorPrice, curP - cut);
          setItemPrices((prev) => ({ ...prev, [selectedItem.id]: nextP }));
          setOwnerExpr('happy');
          playSfx('perfect', profile.sfx_volume);
          if (bargainRegular) onUnlockAchievement('ACH_10');
          if (usedPeekRef.current) onUnlockAchievement('ACH_07');
          replies.push(
            bargainBulk
              ? `既然你哋全要晒，${activeStall.ownerNameZh}豪爽少少，呢份「${selectedItem.nameZh}」减到 ¥${nextP} 畀你！`
              : bargainRegular
                ? `见你话下次仲会来帮衬，收你熟客价 ¥${nextP} 啦！`
                : `听你讲地道粤语好有亲切感！平啲畀你，¥${nextP} 成交唔成交？`
          );
          setLiuReaction(
            t(
              lang,
              `粤语砍价成功！「${selectedItem.nameZh}」降到 ¥${nextP} 啦，现在可以决定买不买！`,
              `Cantonese bargain accepted! "${selectedItem.nameEn}" dropped to ¥${nextP}!`
            )
          );
        } else {
          // Owner genuinely refuses — no false Mishear CG!
          setOwnerExpr('confused');
          playSfx('unsure', profile.sfx_volume);
          replies.push(
            `哎呀今日来货价高呀，呢份「${selectedItem.nameZh}」¥${curP} 真系唔减得喇！你可以换句「下次仲来帮衬」再求下情，或者直接买／唔买都冇所谓！`
          );
          setLiuReaction(
            t(
              lang,
              `${activeStall.ownerNameZh}摇头拒绝了降价！试试夸「老细」或说「下次再来帮衬」，也可以不买换一家~`,
              `${activeStall.ownerNameEn} refused the discount! Try sweet-talking in Cantonese or skip buying.`
            )
          );
        }
      }
    }

    setStallMood(nextMood);
    if (replies.length > 0) {
      setOwnerReply(replies.join(' '));
    } else if (selectedItem) {
      logPlaytestMishear({
        playerId: profile.player_id,
        chapterId: 'ch2_market',
        targetCardId: selectedItem.codexCardId || '',
        targetWord: selectedItem.nameZh,
        spokenInput: text,
        tier: 3,
        cgTriggered: false,
        misheardJoke: `街市对「${selectedItem.nameZh}」未识别/未触发空耳CG`,
        source: 'ch2_market',
      });
      setOwnerExpr('confused');
      const stdDemoUrl =
        activeStall.id === 'veg'
          ? '/game-assets/audio/voicebank/npc_auntie_fang/card_C2_05.mp3'
          : '/game-assets/audio/voicebank/npc_mama/card_C2_03.mp3';
      playManagedVoiceAudio(getNpcConfusedAudioUrl(activeStall.npcId), profile.sfx_volume, {
        force: true,
        onEnd: () => playCardAudio(stdDemoUrl, '平啲啦', profile.sfx_volume, true),
      });
      setRevealedPrices((prev) => ({ ...prev, [selectedItem.id]: true }));
      const curP = itemPrices[selectedItem.id] ?? selectedItem.basePrice;
      setOwnerReply(`嗯？靓仔你啱啱讲咩呀，我冇听明白喎～你睇中呢份「${selectedItem.nameZh}」（¥${curP}）系咪？先听一次标准粤语示范，再讲「平啲啦」或者「几多钱」！`);
    } else {
      logPlaytestMishear({
        playerId: profile.player_id,
        chapterId: 'ch2_market',
        targetCardId: '',
        targetWord: activeStall.nameZh,
        spokenInput: text,
        tier: 3,
        cgTriggered: false,
        misheardJoke: '街市未识别/未触发空耳CG',
        source: 'ch2_market',
      });
      setOwnerExpr('confused');
      playManagedVoiceAudio(getNpcConfusedAudioUrl(activeStall.npcId), profile.sfx_volume, {
        force: true,
        onEnd: () =>
          playCardAudio(
            '/game-assets/audio/voicebank/npc_auntie_fang/card_C2_02.mp3',
            '几多钱',
            profile.sfx_volume,
            true
          ),
      });
      setOwnerReply(
        `嗯？靓仔你啱啱讲咩呀，我冇听明白喎～先听一次标准粤语示范，再喊「老细」问「几多钱」或讲「平啲啦」！`
      );
    }
  };

  const handleMicToggle = async () => {
    const handleRecordedClip = async (clip: { audioBlob?: Blob; spokenText: string; noiseRejected?: boolean }) => {
      if (clip.noiseRejected && !clip.spokenText) {
        setOwnerExpr('confused');
        playSfx('unsure', profile.sfx_volume);
        setOwnerReply('周围太吵啦！请保持 0 噪音安静环境再开麦同我讲粤语哦～');
        return;
      }
      if (clip.spokenText || clip.audioBlob) {
        await handleTalkToOwner(clip.spokenText || '', clip.audioBlob);
      } else {
        setOwnerExpr('confused');
        playSfx('unsure', profile.sfx_volume);
        setOwnerReply('未听到清晰人声，请保持安静环境并靠近麦克风再讲一次粤语！');
      }
    };

    if (recording) {
      const clip = await stopRecording();
      await handleRecordedClip(clip);
      return;
    }
    await startRecording({
      silenceMs: 1400,
      maxNoSpeechMs: 5500,
      onAutoStop: () => {
        stopRecording().then((clip) => {
          void handleRecordedClip(clip);
        });
      },
    });
  };

  const handleBuySelected = () => {
    if (!selectedItem || !activeStall) return;
    if (boughtIds.includes(selectedItem.id)) return;
    const isKnown = selectedItem.hasPriceTag || revealedPrices[selectedItem.id];
    const price = itemPrices[selectedItem.id] ?? selectedItem.basePrice;
    if (!isKnown) {
      setRevealedPrices((prev) => ({ ...prev, [selectedItem.id]: true }));
      setOwnerReply(`未问价就想买呀？呢份「${selectedItem.nameZh}」卖 ¥${price}，确认想买再点一次或者先讲下价啦！`);
      return;
    }
    if (budgetLeft < price) {
      playSfx('panic', profile.sfx_volume);
      setOwnerReply(`哎呀你菜篮得返 ¥${budgetLeft} 唔够买 ¥${price} 喎，讲下价平啲先或者睇下其他食材啦！`);
      return;
    }
    setBudgetLeft((b) => b - price);
    setBoughtIds((prev) => [...prev, selectedItem.id]);
    onRecordLearnedCard(selectedItem.codexCardId);
    if (usedPeekRef.current) onUnlockAchievement('ACH_07');
    setOwnerExpr('happy');
    playSfx('cash', profile.sfx_volume);
    setOwnerReply(`多谢帮衬！呢份新鲜「${selectedItem.nameZh}」帮你袋好啦！`);
    setLiuReaction(
      t(
        lang,
        `已买下「${selectedItem.nameZh}」(-¥${price})！食谱已打勾，并已收录至风味图鉴！`,
        `Bought "${selectedItem.nameEn}" (-¥${price})! Added to Recipe Book & Codex!`
      )
    );
  };

  const handleSkipSelected = () => {
    playSfx('click', profile.sfx_volume);
    setSelectedItemId(null);
    setOwnerExpr('normal');
    setOwnerReply('唔紧要，买卖自由！睇中档口其他靓货再叫我啦！');
    setLiuReaction(t(lang, '决定不买这件啦，看看别的或换下一家档口吧。', 'Skipped this item—check another or leave the stall.'));
  };

  const handlePeekClick = () => {
    playSfx('click', profile.sfx_volume);
    usedPeekRef.current = true;
    setPeekOpen((v) => !v);
    setPeekCount((prev) => {
      const next = prev + 1;
      if (next >= 3) {
        setMomScold(true);
        playManagedVoiceAudio('/game-assets/audio/voicebank/npc_mama/mom_peek_scold.mp3', profile.sfx_volume, { force: true });
        window.setTimeout(() => setMomScold(false), 4500);
      }
      return next;
    });
  };

  const activeOwnerPortrait = (() => {
    if (!activeStall) return '';
    if (ownerExpr === 'happy' && activeStall.portraitHappyUrl) return activeStall.portraitHappyUrl;
    if (ownerExpr === 'confused' && activeStall.portraitConfusedUrl) return activeStall.portraitConfusedUrl;
    return activeStall.portraitUrl;
  })();

  return (
    <div style={{ position: 'relative' }}>
      {/* Minimal Stage 2 HUD + Top-Right Cantonese Recipe Book Button! */}
      <div className="hud-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="hud-pill">{t(lang, '第二关 行午市', 'Stage 2: Wet Market')}</span>
          <span key={coinHudPop} className={`coin-hud-pill ${coinHudPop > 0 ? 'coin-pop' : ''}`}>
            <PixelIcon name="coin" size={18} />
            {profile.coins || 0}
          </span>
          <span className="hud-pill">
            {t(lang, `买菜预算 ¥${budgetLeft}`, `Budget ¥${budgetLeft}`)}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {/* BUG-40: Top-right Cantonese Recipe Book trigger */}
          <button
            className={`px-btn px-btn-sm ${recipeOpen ? 'px-btn-primary' : 'px-btn-jade'}`}
            onClick={() => {
              playSfx('click', profile.sfx_volume);
              setRecipeOpen((v) => !v);
            }}
          >
            <PixelIcon name="codex" size={16} />
            {t(lang, `粤菜食谱 (${completedRecipes.length}道可做)`, `Recipes (${completedRecipes.length})`)}
          </button>
          <button className="px-btn px-btn-sm" onClick={handlePeekClick}>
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

      {/* Top-Right Floating Cantonese Recipe Book Drawer (Home Pantry Pre-Checked + Market Items!) */}
      {recipeOpen && (
        <div
          className="px-card"
          style={{
            position: 'absolute',
            right: 12,
            top: 58,
            width: 'min(390px, 92vw)',
            maxHeight: 440,
            overflowY: 'auto',
            zIndex: 35,
            background: 'rgba(255, 250, 236, 0.97)',
            borderColor: 'var(--jade-dark)',
            boxShadow: '0 10px 24px rgba(0,0,0,0.35)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <strong style={{ fontSize: 18, color: 'var(--jade-dark)' }}>
              {t(lang, '今晚西关粤菜食谱（家里已有已勾选）', 'Cantonese Recipes (Home Pantry Checked)')}
            </strong>
            <button className="px-btn px-btn-sm" onClick={() => setRecipeOpen(false)}>
              X
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {CANTONESE_RECIPES.map((rec) => {
              const ready = rec.neededItemIds.every((id) => boughtIds.includes(id));
              return (
                <div
                  key={rec.id}
                  style={{
                    padding: '8px 10px',
                    background: ready ? '#e6f9ee' : '#fffdf7',
                    border: `2px solid ${ready ? 'var(--jade-dark)' : 'var(--wood-light)'}`,
                    borderRadius: 6,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <strong style={{ fontSize: 12 }}>{t(lang, rec.nameZh, rec.nameEn)}</strong>
                    {ready ? (
                      <span className="dev-badge" style={{ background: '#27735a', color: '#fff' }}>
                        {t(lang, '材料齐啦!', 'Ready!')}
                      </span>
                    ) : (
                      <span style={{ fontSize: 12, color: 'var(--wood-mid)', fontWeight: 800 }}>
                        +{rec.rewardCoins} {t(lang, '金币奖励', 'Coins')}
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, fontSize: 12 }}>
                    {rec.pantryHomeZh.map((p, i) => (
                      <span
                        key={p}
                        style={{
                          background: '#eef6ee',
                          color: '#2b6a48',
                          padding: '1px 6px',
                          borderRadius: 4,
                          fontWeight: 700,
                        }}
                      >
                        ✓ {t(lang, p, rec.pantryHomeEn[i] || p)} ({t(lang, '家里已有', 'At Home')})
                      </span>
                    ))}
                    {rec.neededItemIds.map((id) => {
                      const it = ALL_ITEMS_MAP[id];
                      const have = boughtIds.includes(id);
                      const stallName = STALLS.find((s) => s.id === it?.stallId)?.nameZh || '';
                      return (
                        <span
                          key={id}
                          style={{
                            background: have ? '#d8f5e3' : '#fff0dc',
                            color: have ? '#154c3b' : '#9c4300',
                            border: `1px solid ${have ? '#27735a' : '#d89b48'}`,
                            padding: '1px 6px',
                            borderRadius: 4,
                            fontWeight: 800,
                          }}
                        >
                          {have ? '✓' : '○'} {t(lang, it?.nameZh || id, it?.nameEn || id)}
                          {!have ? `（${stallName}）` : ''}
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Quick Peek Mini Cheat Sheet Popup */}
      {peekOpen && (
        <div
          className="px-card"
          style={{
            position: 'absolute',
            right: 12,
            top: 58,
            width: 350,
            maxWidth: 'calc(100% - 24px)',
            zIndex: 36,
            background: '#fffbe8',
            borderColor: 'var(--amber-btn-dark)',
            boxShadow: '0 8px 18px rgba(0,0,0,0.3)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <strong>{t(lang, '街市粤语小抄', 'Market Phrase Sheet')}</strong>
            <button className="px-btn px-btn-sm" onClick={() => setPeekOpen(false)}>
              X
            </button>
          </div>
          <div style={{ fontSize: 12, lineHeight: 1.75, fontWeight: 700 }}>
            <div>
              {t(
                lang,
                '• 喊人（男女通用）：老板 / 老细（lou5 sai3）/ 老细恭喜发财',
                '• Greet (any gender): "Laoban" / "Lou-sai" (lou5 sai3) / "Lou-sai, Kung Hei Fat Choy"'
              )}
            </div>
            <div>
              {t(
                lang,
                '• 问价：几多钱 (gei2 do1 cin2) / 怎么卖',
                '• Ask Price: "Gei do cin?" (gei2 do1 cin2) / "How much?"'
              )}
            </div>
            <div>
              {t(
                lang,
                '• 讲价：平啲啦 (peng4 di1 laa1)',
                '• Bargain: "Peng di laa!" (peng4 di1 laa1 — Cheaper please!)'
              )}
            </div>
            <div>
              {t(
                lang,
                '• 熟客：下次仲来帮衬你，便宜点啦',
                '• Regular: "I will come back next time, cheaper please!"'
              )}
            </div>
            <div>
              {t(
                lang,
                '• 打包：我们全要了能不能便宜一点',
                '• Bulk Buy: "Discount if we take all of them?"'
              )}
            </div>
            <div>
              {t(
                lang,
                '• 彩蛋：蔬菜档喊「搭条葱」白送香葱！',
                '• Easter Egg: Say "Daap tiu cung" (daap3 tiu4 cung1) at the Veggie Stall for FREE scallions!'
              )}
            </div>
          </div>
        </div>
      )}

      {/* Coin Burst VFX Overlay */}
      {coinBurst && (
        <div key={coinBurst.key} className="coin-burst-layer" style={{ left: '50%', top: '32%' }}>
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

      {/* PHASE 1: MOM FIRST-ROUND WALKTHROUGH DEMO */}
      {phase === 'demo' && (
        <div
          className="stage-viewport pixel-img stage-bg-transition"
          style={{
            backgroundImage: 'url(/game-assets/sprites/bg/bg_ch2_veg.jpg)',
            minHeight: 460,
            maxHeight: 540,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: 18,
          }}
        >
          <div className="stage-overlay-dim" />
          <div style={{ position: 'relative', zIndex: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="hud-pill">
              {t(lang, `阿妈带你逛第一轮 (${demoIdx + 1}/${MAMA_DEMO_SLIDES.length})`, `Mom's Walkthrough (${demoIdx + 1}/${MAMA_DEMO_SLIDES.length})`)}
            </span>
            <button
              className="px-btn px-btn-sm"
              onClick={() => {
                stopAllVoiceAudio();
                setPhase('map');
              }}
            >
              {t(lang, '直接去选档口 »', 'Go to Market Map »')}
            </button>
          </div>

          <div className="rpg-dialogue-wrap-bottom rpg-customer-enter" key={`m2demo-${demoIdx}`} style={{ zIndex: 10 }}>
            <img
              src={MAMA_DEMO_SLIDES[demoIdx].portrait}
              alt={MAMA_DEMO_SLIDES[demoIdx].speakerZh}
              className="pixel-img rpg-bust-stand-lg rpg-bust-waiting"
            />
            <div className="rpg-dialogue-box-story">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span className="rpg-speaker-tag">
                  {t(lang, MAMA_DEMO_SLIDES[demoIdx].speakerZh, MAMA_DEMO_SLIDES[demoIdx].speakerEn)}
                </span>
                {MAMA_DEMO_SLIDES[demoIdx].audio && (
                  <button
                    className="px-btn px-btn-sm"
                    onClick={() => playManagedVoiceAudio(MAMA_DEMO_SLIDES[demoIdx].audio, profile.sfx_volume, { force: true })}
                  >
                    <PixelIcon name="speaker" size={14} />
                  </button>
                )}
              </div>
              <p style={{ margin: '0 0 12px', fontSize: 18, fontWeight: 800, lineHeight: 1.65 }}>
                {t(lang, MAMA_DEMO_SLIDES[demoIdx].textZh, MAMA_DEMO_SLIDES[demoIdx].textEn)}
              </p>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div>
                  <ZhihuTipCollectPill
                    tipId="ZH_05"
                    collectedTips={profile.collected_zhihu_tips}
                    lang={lang}
                    sfxVolume={profile.sfx_volume}
                    onCollect={onCollectZhihuTip}
                    compact
                  />
                </div>
                {demoIdx < MAMA_DEMO_SLIDES.length - 1 ? (
                  <button
                    className="px-btn px-btn-primary px-btn-sm"
                    onClick={() => {
                      playSfx('click', profile.sfx_volume);
                      setDemoIdx((i) => i + 1);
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
                      setPhase('map');
                    }}
                  >
                    <PixelIcon name="play" size={16} />
                    {t(lang, '进入街市地图，4 选 2 开逛！', 'Pick 2 of 4 Stalls!')}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PHASE 2: INTERACTIVE ISOMETRIC PIXEL WET MARKET MAP (PICK 2 OF 4!) */}
      {phase === 'map' && (
        <div style={{ padding: '12px 16px', background: 'var(--cream-bg)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 8 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 18 }}>
                {t(
                  lang,
                  `西关街市逛逛，任选 2 家档口买菜（已逛 ${visitedStalls.length}/2）`,
                  `Explore Xiguan Wet Market — Pick 2 Stalls (${visitedStalls.length}/2)`
                )}
              </h2>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3, fontWeight: 700 }}>
                {t(
                  lang,
                  '把鼠标移到街市里的档口上即可查看店铺说明，点击直接走进去买菜！',
                  'Hover over any stall on the isometric market map to inspect it, then click to enter!'
                )}
              </div>
            </div>
            {boughtIds.length > 0 && (
              <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--jade-dark)' }}>
                {t(lang, `菜篮已买：${boughtIds.map((id) => ALL_ITEMS_MAP[id]?.nameZh).join('、')}`, `Basket: ${boughtIds.map((id) => ALL_ITEMS_MAP[id]?.nameEn).join(', ')}`)}
              </div>
            )}
          </div>

          {/* 3D Isometric Pixel Art Market Map with Golden Halo Highlight & Hover Shop Tooltip */}
          <div
            className="market-iso-wrap"
            onMouseLeave={() => setHoveredStallId(null)}
          >
            <img
              src="/game-assets/sprites/bg/bg_ch2_market_map.jpg"
              alt={t(lang, '西关街市立体像素地图', 'Xiguan Wet Market Isometric Map')}
              className="pixel-img market-iso-img"
            />

            {/* SVG Isometric Stall Hitboxes + Golden Halo Outlines */}
            <svg
              className="market-iso-svg"
              viewBox="0 0 1376 768"
              preserveAspectRatio="none"
              role="group"
              aria-label={t(lang, '西关街市可进入档口', 'Enterable market stalls')}
            >
              <defs>
                <filter id="market-gold-halo" x="-25%" y="-25%" width="150%" height="150%">
                  <feGaussianBlur in="SourceGraphic" stdDeviation="11" result="blurOuter" />
                  <feGaussianBlur in="SourceGraphic" stdDeviation="4" result="blurInner" />
                  <feMerge>
                    <feMergeNode in="blurOuter" />
                    <feMergeNode in="blurInner" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {STALLS.map((st) => {
                const visited = visitedStalls.includes(st.id);
                const disabled = visited || visitedStalls.length >= 2;
                const isHovered = hoveredStallId === st.id;
                return (
                  <g key={st.id}>
                    {/* Visited muted overlay */}
                    {visited && (
                      <polygon
                        points={st.mapPolygon}
                        fill="rgba(34, 24, 16, 0.34)"
                        stroke="rgba(255, 246, 226, 0.45)"
                        strokeWidth="3"
                        strokeDasharray="10 8"
                        pointerEvents="none"
                      />
                    )}

                    {/* Subtle warm breathing hint for enterable stalls when not hovered */}
                    {!disabled && !isHovered && (
                      <polygon
                        points={st.mapPolygon}
                        fill="rgba(255, 232, 130, 0.03)"
                        stroke="rgba(255, 222, 102, 0.35)"
                        strokeWidth="3"
                        strokeLinejoin="round"
                        pointerEvents="none"
                      />
                    )}

                    {/* Golden glowing halo around the hovered stall */}
                    {isHovered && (
                      <>
                        <polygon
                          points={st.mapPolygon}
                          fill={disabled ? 'rgba(255, 235, 170, 0.08)' : 'rgba(255, 224, 96, 0.16)'}
                          stroke={disabled ? '#d8c28a' : '#ffbf24'}
                          strokeWidth="15"
                          strokeLinejoin="round"
                          filter="url(#market-gold-halo)"
                          className="market-halo-outer"
                        />
                        <polygon
                          points={st.mapPolygon}
                          fill="none"
                          stroke={disabled ? '#f4ead2' : '#fff4b0'}
                          strokeWidth="5"
                          strokeLinejoin="round"
                          className="market-halo-inner"
                        />
                      </>
                    )}

                    {/* Interactive hitbox polygon */}
                    <polygon
                      points={st.mapPolygon}
                      fill="transparent"
                      className={`market-stall-hit ${disabled ? 'disabled' : ''}`}
                      tabIndex={disabled ? -1 : 0}
                      role="button"
                      aria-label={t(lang, `${st.nameZh}，${visited ? '已逛完' : '点击进入'}`, `${st.nameEn}`)}
                      onMouseEnter={() => {
                        setHoveredStallId(st.id);
                        if (!disabled) playSfx('click', Math.min(0.18, profile.sfx_volume * 0.4));
                      }}
                      onFocus={() => setHoveredStallId(st.id)}
                      onBlur={() => setHoveredStallId((cur) => (cur === st.id ? null : cur))}
                      onClick={() => {
                        if (!disabled) {
                          setHoveredStallId(null);
                          handleEnterStall(st);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault();
                          setHoveredStallId(null);
                          handleEnterStall(st);
                        }
                      }}
                    />
                  </g>
                );
              })}
            </svg>

            {/* Floating Pixel Signboard Pins on each of the 4 Enterable Stalls */}
            {STALLS.map((st) => {
              const visited = visitedStalls.includes(st.id);
              const isHovered = hoveredStallId === st.id;
              return (
                <div
                  key={`pin-${st.id}`}
                  className={`market-sign-pin ${visited ? 'visited' : isHovered ? 'hovered' : ''}`}
                  style={{ left: `${st.signPos.x}%`, top: `${st.signPos.y}%` }}
                >
                  {!visited && <span className="market-sign-dot" />}
                  <span>{t(lang, st.nameZh, st.nameEn)}</span>
                  {visited && (
                    <span
                      style={{
                        background: '#27735a',
                        color: '#fff',
                        fontSize: 12,
                        padding: '1px 5px',
                        marginLeft: 2,
                      }}
                    >
                      {t(lang, '已逛完', 'Done')}
                    </span>
                  )}
                </div>
              );
            })}

            {/* Hover Shop Info Popover (pops up cleanly next to the hovered stall) */}
            {hoveredStallId && (() => {
              const st = STALLS.find((s) => s.id === hoveredStallId);
              if (!st) return null;
              const visited = visitedStalls.includes(st.id);
              const disabled = visited || visitedStalls.length >= 2;
              return (
                <div className="market-stall-popover" style={st.popoverStyle}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                    <div
                      style={{
                        width: 58,
                        height: 58,
                        background: '#fff5dc',
                        border: '3px solid var(--wood-dark)',
                        flexShrink: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        overflow: 'hidden',
                      }}
                    >
                      <img
                        src={st.portraitUrl}
                        alt={st.ownerNameZh}
                        className="pixel-img"
                        style={{ width: 54, height: 54, objectFit: 'contain' }}
                      />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 18, color: 'var(--wood-dark)' }}>
                          {t(lang, st.nameZh, st.nameEn)}
                        </strong>
                        <span
                          style={{
                            fontSize: 12,
                            fontWeight: 900,
                            background: visited ? '#d8cfc0' : '#27735a',
                            color: visited ? '#5c4d3c' : '#fff5d0',
                            padding: '1px 6px',
                            border: '1px solid var(--wood-dark)',
                          }}
                        >
                          {visited
                            ? t(lang, '刚才逛过啦', 'Visited')
                            : t(lang, `店主：${st.ownerNameZh}`, st.ownerNameEn)}
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.45, marginTop: 4, fontWeight: 700 }}>
                        {t(lang, st.descZh, st.descEn)}
                      </div>
                    </div>
                  </div>

                  {/* Goods Preview Grid */}
                  <div
                    style={{
                      background: '#fff5dd',
                      border: '2px solid var(--wood-light)',
                      padding: '6px 8px',
                      marginBottom: 8,
                    }}
                  >
                    <div style={{ fontSize: 12, fontWeight: 900, color: 'var(--wood-mid)', marginBottom: 5 }}>
                      {t(lang, '档口在售食材：', 'Available Goods:')}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {st.items.map((item) => {
                        const alreadyBought = boughtIds.includes(item.id);
                        return (
                          <span
                            key={item.id}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              background: alreadyBought ? '#dff5e7' : '#fffdf7',
                              border: `2px solid ${alreadyBought ? '#27735a' : '#c88b54'}`,
                              padding: '2px 6px',
                              fontSize: 12,
                              fontWeight: 800,
                              color: 'var(--ink)',
                            }}
                          >
                            <img
                              src={item.iconUrl}
                              alt={item.nameZh}
                              className="pixel-img"
                              style={{ width: 18, height: 18, objectFit: 'contain' }}
                            />
                            {t(lang, item.nameZh, item.nameEn)}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 900,
                      textAlign: 'center',
                      padding: '4px 8px',
                      background: disabled ? '#e7dcc8' : 'linear-gradient(180deg, #ffcb52 0%, #f39c2b 100%)',
                      color: disabled ? '#6b5b4b' : '#2c1607',
                      border: '2px solid var(--wood-dark)',
                    }}
                  >
                    {visited
                      ? t(lang, '这家档口已经逛完啦，看看其他档口吧', 'Already visited — try another stall!')
                      : t(lang, `点击地图上的档口，走进${st.nameZh} →`, `Click stall to enter ${st.nameEn} →`)}
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Quick Status Legend Bar (also syncs hover golden halo & supports touch users!) */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, minmax(120px, 1fr))',
              gap: 8,
              marginTop: 10,
            }}
          >
            {STALLS.map((st) => {
              const visited = visitedStalls.includes(st.id);
              const disabled = visited || visitedStalls.length >= 2;
              const isHovered = hoveredStallId === st.id;
              return (
                <button
                  key={`chip-${st.id}`}
                  type="button"
                  className={`px-btn px-btn-sm ${isHovered && !disabled ? 'px-btn-primary' : ''}`}
                  disabled={disabled}
                  onMouseEnter={() => setHoveredStallId(st.id)}
                  onMouseLeave={() => setHoveredStallId((cur) => (cur === st.id ? null : cur))}
                  onClick={() => handleEnterStall(st)}
                  style={{
                    justifyContent: 'space-between',
                    padding: '6px 10px',
                    fontSize: 12,
                    borderColor: isHovered && !disabled ? '#f39c2b' : undefined,
                  }}
                >
                  <span>{t(lang, st.nameZh, st.nameEn)}</span>
                  <span style={{ fontSize: 12, opacity: 0.85 }}>
                    {visited ? t(lang, '已逛', 'Done') : '→'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* PHASE 3: INSIDE STALL — FACE THE SHOP OWNER, PICK ITEM, ASK PRICE, BARGAIN (MAY BE REFUSED!), BUY OR SKIP */}
      {phase === 'stall' && activeStall && (
        <div>
          <div
            className="stage-viewport pixel-img stage-bg-transition"
            style={{ backgroundImage: `url(${activeStall.bgUrl})` }}
          >
            <div className="stage-overlay-dim" />

            {/* Mom Scold Popup if peeking >= 3 times */}
            {momScold && (
              <div
                className="rpg-dialogue-box rpg-customer-enter"
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: 12,
                  transform: 'translateX(-50%)',
                  zIndex: 20,
                  display: 'flex',
                  gap: 10,
                  alignItems: 'center',
                  padding: '8px 14px',
                  borderColor: 'var(--red-alert)',
                }}
              >
                <img src="/game-assets/sprites/npc/npc_mama.png?v=kairo3" alt="Mom" className="pixel-img" style={{ width: 58, height: 58 }} />
                <div style={{ fontSize: 12, fontWeight: 900, color: 'var(--red-alert)' }}>
                  「哎呀！呢个都要偷睇？阿妈头先先教完你㗎，自己讲一次啦！」
                </div>
              </div>
            )}

            {/* Shop Owner RPG Bust ABOVE Translucent Rounded Box (Owner, NOT waiting customer!) */}
            <div
              className="rpg-dialogue-wrap rpg-customer-enter"
              style={{ position: 'absolute', left: 14, top: 8, zIndex: 10, width: 'min(520px, 70%)', paddingTop: 20 }}
            >
              <div className="rpg-bust-stand">
                <img
                  src={activeOwnerPortrait}
                  alt={activeStall.ownerNameZh}
                  className="pixel-img"
                  style={{ width: 118, height: 118, objectFit: 'contain' }}
                />
              </div>
              <div className="rpg-dialogue-box" style={{ padding: '10px 14px 10px 134px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 4, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className="rpg-speaker-tag">
                      {t(lang, `${activeStall.ownerRoleZh} ${activeStall.ownerNameZh}`, `${activeStall.ownerNameEn}, ${activeStall.ownerRoleEn}`)}
                    </span>
                    <span className="rpg-waiting-pill" style={{ background: '#e8f6ff', color: '#0f4ea8', borderColor: '#3288ff', animation: 'none' }}>
                      {t(lang, '营业中，欢迎询价', 'Open, Ask Price')}
                    </span>
                  </div>
                  <span style={{ fontSize: 12, fontWeight: 900, color: 'var(--red-alert)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                    <PixelIcon name="heart" size={14} /> {stallMood}%
                  </span>
                </div>
                <div style={{ fontSize: 12, fontWeight: 800, lineHeight: 1.45 }}>{ownerReply}</div>
              </div>
            </div>

            {/* Liu Reaction Bubble */}
            {liuReaction && (
              <div
                className="speech-bubble"
                style={{ position: 'absolute', right: 14, top: 14, zIndex: 10, maxWidth: 270, borderColor: 'var(--jade-mid)' }}
              >
                <div style={{ fontSize: 12, fontWeight: 800 }}>{liuReaction}</div>
              </div>
            )}

            {/* Physical Stall Counter Goods Shelf (3 selectable items, some with NO price tag!) */}
            <div
              style={{
                position: 'absolute',
                left: 16,
                right: 16,
                bottom: 14,
                zIndex: 12,
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(120px, 1fr))',
                gap: 10,
                maxWidth: 660,
              }}
            >
              {activeStall.items.map((item) => {
                const isSelected = selectedItemId === item.id;
                const isBought = boughtIds.includes(item.id);
                const priceVisible = item.hasPriceTag || Boolean(revealedPrices[item.id]);
                const curP = itemPrices[item.id] ?? item.basePrice;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      playSfx('click', profile.sfx_volume);
                      setSelectedItemId(item.id);
                      onRecordLearnedCard(item.codexCardId);
                      if (!priceVisible) {
                        setOwnerReply(`睇中呢份「${item.nameZh}」呀？呢样冇贴价签，开口问声老细「几多钱」啦！`);
                      } else {
                        setOwnerReply(`${item.pitchYue}（现价 ¥${curP}）`);
                        if (item.pitchAudio) {
                          playManagedVoiceAudio(item.pitchAudio, profile.sfx_volume, { force: true });
                        }
                      }
                    }}
                    style={{
                      cursor: 'pointer',
                      textAlign: 'left',
                      padding: '8px 10px',
                      borderRadius: 10,
                      border: `3px solid ${isSelected ? '#f39c2b' : isBought ? '#27735a' : '#4e2f1c'}`,
                      background: isBought
                        ? 'rgba(224, 248, 232, 0.94)'
                        : isSelected
                          ? 'rgba(255, 248, 214, 0.96)'
                          : 'rgba(255, 250, 236, 0.9)',
                      boxShadow: isSelected ? '0 0 0 3px rgba(243, 156, 43, 0.5)' : '0 4px 0 rgba(44,30,22,0.35)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <img src={item.iconUrl} alt={item.nameZh} className="pixel-img" style={{ width: 42, height: 42, flexShrink: 0 }} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 900, fontSize: 12, color: 'var(--ink)' }}>
                        {t(lang, item.nameZh, item.nameEn)}
                      </div>
                      <div style={{ fontSize: 12, fontWeight: 900, marginTop: 2, color: isBought ? 'var(--jade-dark)' : priceVisible ? '#c0392b' : 'var(--wood-mid)' }}>
                        {isBought
                          ? t(lang, '✓ 已放入菜篮', '✓ In Basket')
                          : priceVisible
                            ? curP === 0
                              ? t(lang, '¥0 免费送!', 'FREE ¥0!')
                              : `¥${curP}`
                            : t(lang, '无价签 · 询价', 'No Tag · Ask')}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Liu Kanshan standing right side (wearing equipped Shop outfit & hat!) */}
            <LiuAvatar
              pose={ownerExpr === 'happy' ? 'liu_success' : ownerExpr === 'confused' ? 'liu_unsure' : 'liu_idle'}
              equippedOutfit={profile.equipped_outfit}
              equippedHat={profile.equipped_hat}
              height="48%"
              className="liu-actor anim-idle"
              style={{ position: 'absolute', right: '4%', bottom: '6%' }}
            />
          </div>

          {/* Bottom Owner-Interaction & Buy/Skip Controls */}
          <div style={{ padding: 14, background: 'var(--cream-panel)', display: 'flex', flexDirection: 'column', gap: 10 }}>
            {/* Voice / Text Inquiry & Bargain Input */}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', flex: 1 }}>
                <button
                  className={`px-btn ${recording ? 'px-btn-danger' : 'px-btn-primary'}`}
                  onClick={handleMicToggle}
                >
                  <PixelIcon name="mic" size={18} />
                  {recording
                    ? t(lang, '收音中（停顿自动发送）', 'Listening...')
                    : t(lang, '用粤语同店主讲价', 'Speak Cantonese to Owner')}
                </button>
                {recording && (
                  <div style={{ width: 170 }}>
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
                        fontWeight: 800,
                      }}
                    >
                      {ambientNoiseHigh
                        ? t(lang, '检测到环境噪音，请保持安静', 'Noise detected — keep quiet')
                        : liveTranscript || t(lang, '已静音隔离 · 0 噪音收音中', 'Muted · 0-Noise Mic Active')}
                    </div>
                  </div>
                )}
                <input
                  value={spokenInput}
                  onChange={(e) => setSpokenInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleTalkToOwner();
                  }}
                  placeholder={t(
                    lang,
                    '用粤语说，如：老细几多钱？/ 平啲啦，下次再来帮衬',
                    'Speak Cantonese: e.g. Gei do cin? / Peng di laa!'
                  )}
                  style={{
                    flex: 1,
                    minWidth: 230,
                    padding: '8px 10px',
                    border: '3px solid var(--wood-dark)',
                    fontWeight: 700,
                  }}
                />
                <button className="px-btn px-btn-sm" onClick={() => handleTalkToOwner()}>
                  {t(lang, '发送', 'Ask')}
                </button>
              </div>
            </div>

            {/* Buy / Decline / Leave Stall Row + Contextual Manual-Collect Zhihu Tip */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <ZhihuTipCollectPill
                  tipId={activeStall.id === 'veg' ? 'ZH_04' : 'ZH_05'}
                  collectedTips={profile.collected_zhihu_tips}
                  lang={lang}
                  sfxVolume={profile.sfx_volume}
                  onCollect={onCollectZhihuTip}
                  compact
                />
                {selectedItem && !boughtIds.includes(selectedItem.id) && (
                  <>
                    <button className="px-btn px-btn-jade px-btn-sm" onClick={handleBuySelected}>
                      <PixelIcon name="coin" size={15} />
                      {selectedItem.hasPriceTag || revealedPrices[selectedItem.id]
                        ? t(
                            lang,
                            `买下「${selectedItem.nameZh}」(${(itemPrices[selectedItem.id] ?? selectedItem.basePrice) === 0 ? '免费' : `¥${itemPrices[selectedItem.id] ?? selectedItem.basePrice}`})`,
                            `Buy ${selectedItem.nameEn} (¥${itemPrices[selectedItem.id] ?? selectedItem.basePrice})`
                          )
                        : t(lang, `直接买「${selectedItem.nameZh}」`, `Buy ${selectedItem.nameEn}`)}
                    </button>
                    <button className="px-btn px-btn-sm" onClick={handleSkipSelected}>
                      {t(lang, '不买了', 'Skip Buying')}
                    </button>
                  </>
                )}
              </div>

              <button className="px-btn px-btn-primary px-btn-sm" onClick={handleLeaveStall}>
                {visitedStalls.length + 1 >= 2
                  ? t(lang, '逛完 2 家，提篮回家做饭 →', 'Done (2/2), Cook at Home →')
                  : t(lang, '逛完此档，回街市地图 →', 'Leave Stall, Back to Map →')}
              </button>
            </div>

            {profile.role === 'developer' && (
              <div
                style={{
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
                {(['C2_01', 'C2_02', 'C2_03', 'C2_04', 'C2_05'] as const).map((cid) => (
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

      {/* PHASE 4: KITCHEN FINALE — HIDDEN DISH REWARDS OR MOM'S WARM COMFORT ENDING! */}
      {phase === 'cooking' && (
        <div style={{ padding: 22, background: 'var(--cream-bg)' }}>
          {completedRecipes.length > 0 ? (
            <div style={{ maxWidth: 760, margin: '0 auto' }}>
              <div style={{ textAlign: 'center', marginBottom: 16 }}>
                <LiuAvatar
                  pose="liu_proud"
                  equippedOutfit={profile.equipped_outfit}
                  equippedHat={profile.equipped_hat}
                  height={118}
                  className="anim-success"
                />
                <h2 style={{ margin: '6px 0 4px', fontSize: 24, color: 'var(--jade-dark)' }}>
                  {t(lang, `西关厨房开饭啦！成功做出 ${completedRecipes.length} 道经典粤菜！`, `Dinner Ready! Cooked ${completedRecipes.length} Classic Cantonese Dishes!`)}
                </h2>
                <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>
                  {t(lang, `剩余买菜预算 ¥${budgetLeft}，每道成菜都触发了专属隐藏奖励！`, `Budget left ¥${budgetLeft} — every dish triggered a hidden reward!`)}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 18 }}>
                {completedRecipes.map((rec) => (
                  <div
                    key={rec.id}
                    className="px-card"
                    style={{
                      background: 'linear-gradient(180deg, #fffdf5 0%, #eaf9f0 100%)',
                      borderColor: 'var(--jade-dark)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 14,
                    }}
                  >
                    <div
                      style={{
                        width: 84,
                        height: 84,
                        flexShrink: 0,
                        border: '3px solid var(--wood-dark)',
                        background: '#fff8e6',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <img
                        src={rec.imageUrl}
                        alt={rec.nameZh}
                        className="pixel-img"
                        style={{ width: 74, height: 74, objectFit: 'contain' }}
                      />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                        <strong style={{ fontSize: 18 }}>{t(lang, rec.nameZh, rec.nameEn)}</strong>
                        <span className="coin-hud-pill">
                          <PixelIcon name="trophy" size={16} />
                          {t(lang, rec.rewardTitleZh, rec.rewardTitleEn)} (+{rec.rewardCoins})
                        </span>
                      </div>
                      <div style={{ fontSize: 12, lineHeight: 1.6, fontWeight: 700, color: 'var(--ink)' }}>
                        {t(lang, rec.rewardLoreZh, rec.rewardLoreEn)}
                      </div>
                      <div style={{ marginTop: 6 }}>
                        <span className="dev-badge" style={{ background: '#e3f7eb', color: 'var(--jade-dark)' }}>
                          {t(lang, '✓ 已收录至风味图鉴（午市名菜）', '✓ Added to Codex (Cantonese Dish)')}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* Empty-handed / Zero dishes completed -> Mom's Warm Comfort Cutscene! */
            <div
              className="stage-viewport pixel-img"
              style={{
                backgroundImage: 'url(/game-assets/sprites/bg/bg_ch1.jpg)',
                minHeight: 390,
                maxHeight: 450,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                padding: 18,
                marginBottom: 16,
                border: '4px solid var(--wood-dark)',
              }}
            >
              <div className="stage-overlay-dim" />
              <div
                className="px-card"
                style={{
                  position: 'relative',
                  zIndex: 10,
                  alignSelf: 'center',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '8px 14px',
                  background: 'rgba(255, 248, 226, 0.96)',
                  borderColor: 'var(--amber-btn-dark)',
                  maxWidth: 460,
                }}
              >
                <div
                  style={{
                    width: 70,
                    height: 70,
                    flexShrink: 0,
                    border: '3px solid var(--wood-dark)',
                    background: '#fffdf4',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <img
                    src="/game-assets/sprites/items/dish_claypot_rice.png?v=1"
                    alt="阿妈暖心腊味煲仔饭"
                    className="pixel-img"
                    style={{ width: 62, height: 62, objectFit: 'contain' }}
                  />
                </div>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 900, color: 'var(--amber-btn-dark)' }}>
                    {t(lang, '阿妈兜底特供，今晚加餐', "MOM'S WARM BACKUP DISH")}
                  </div>
                  <strong style={{ fontSize: 18, color: 'var(--ink)' }}>
                    {t(lang, '阿妈暖心腊味煲仔饭', "Mom's Lap Cheong Claypot Rice")}
                  </strong>
                </div>
              </div>
              <div className="rpg-dialogue-wrap-bottom rpg-customer-enter" style={{ zIndex: 10 }}>
                <img
                  src="/game-assets/sprites/npc/npc_mama.png?v=kairo3"
                  alt="Mom Comforting"
                  className="pixel-img rpg-bust-stand-lg rpg-bust-waiting"
                />
                <div className="rpg-dialogue-box-story">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <span className="rpg-speaker-tag">{t(lang, '西关阿妈', 'Auntie Mei')}</span>
                    <button
                      className="px-btn px-btn-sm"
                      onClick={() => playManagedVoiceAudio('/game-assets/audio/voicebank/npc_mama/mom_comfort_market.mp3', profile.sfx_volume, { force: true })}
                    >
                      <PixelIcon name="speaker" size={14} />
                    </button>
                  </div>
                  <p style={{ margin: 0, fontSize: 18, fontWeight: 800, lineHeight: 1.65 }}>
                    {t(
                      lang,
                      '「唔紧要啦傻仔！第一次行广东街市买唔齐食材好正常，阿妈雪柜仲有腊肠同鸡蛋，今晚照样有热腾腾嘅腊味煲仔饭食，下次再跟阿妈一齐逛！」',
                      '"No worries at all! Cantonese wet markets take practice. Mom still has lap cheong and eggs in the fridge—tonight we are having sizzling Claypot Rice together!"'
                    )}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <ZhihuTipCollectPill
              tipId="ZH_07"
              collectedTips={profile.collected_zhihu_tips}
              lang={lang}
              sfxVolume={profile.sfx_volume}
              onCollect={onCollectZhihuTip}
            />
            <button
              className="px-btn px-btn-primary"
              onClick={() => {
                stopAllVoiceAudio();
                const cookedDishes =
                  completedRecipes.length > 0
                    ? completedRecipes.map((r) => ({
                        id: r.id,
                        nameZh: r.nameZh,
                        nameEn: r.nameEn,
                        imageUrl: r.imageUrl,
                        rewardTitleZh: r.rewardTitleZh,
                        rewardTitleEn: r.rewardTitleEn,
                        rewardLoreZh: r.rewardLoreZh,
                        rewardLoreEn: r.rewardLoreEn,
                      }))
                    : [
                        {
                          id: 'comfort_claypot_rice',
                          nameZh: '阿妈暖心腊味煲仔饭',
                          nameEn: "Mom's Comfort Lap Cheong Claypot Rice",
                          imageUrl: '/game-assets/sprites/items/dish_claypot_rice.png?v=1',
                          rewardTitleZh: '阿妈兜底特供：家的味道',
                          rewardTitleEn: "Mom's Special: Taste of Home",
                          rewardLoreZh: '虽然街市买菜没凑齐食谱，阿妈用雪柜腊肠和鸡蛋端出一煲焦香流心煲仔饭！',
                          rewardLoreEn: 'Even without a full recipe, Mom cooked sizzling claypot rice with lap cheong & egg!',
                          isComfortBackup: true,
                        },
                      ];
                const rawScores = completedRecipes.length > 0 ? [95, 92, 95] : [65, 65, 65];
                const finalScores = isOutOfTownShift
                  ? rawScores.map((s) => Math.round(s * 0.5))
                  : rawScores;
                onFinish({
                  chapterId: chapter.chapter_id,
                  scores: finalScores,
                  stars: isOutOfTownShift
                    ? 1
                    : completedRecipes.length >= 2
                      ? 3
                      : completedRecipes.length === 1
                        ? 2
                        : 1,
                  mishears,
                  budgetLeft,
                  boughtBonusDish: completedRecipes.length >= 2,
                  cookedDishes,
                });
              }}
            >
              {t(lang, '结束午市，进入下一时段 →', 'Finish Market Shift →')}
            </button>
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
        stageTitle={t(lang, '第二关 行午市', 'Stage 2: Wet Market')}
        portraitUrl="/game-assets/sprites/npc/npc_mama.png"
        portraitName="阿妈"
        onResume={() => setPaused(false)}
        onReturnHome={onReturnHome}
      />
    </div>
  );
};
