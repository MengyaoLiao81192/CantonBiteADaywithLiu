/**
 * Pure Client-Side Static Browser Trial Engine (VITE_STATIC_TRIAL=1)
 *
 * Powers the 100% full game embedded inside `site/play/` with ZERO backend server,
 * using browser Web Speech API + gentle/lenient Cantonese evaluation while preserving:
 * - All 3 full acts, 12 NPCs, 42 cards, 12 Zhihu tips, 126 wardrobe sprites, 15 achievements, KTV & Poster Studio
 * - All 20 Mishear CG cutscenes (threshold-gated via mishearMatcher.ts)
 * - Cross-object free combos, retention rescue, hidden price reveals, and Act 3 loud-volume volcano
 * - Lenient browser-speech scoring so players glide smoothly through the web demo
 */

import { matchMishearScene } from '../data/mishearMatcher';
import {
  CardItem,
  ChapterConfig,
  ChaptersPayload,
  HotEventResult,
  LangCode,
  VoiceEvalResult,
  ZhihuHintResult,
} from '../types';
import type { JevModelStatusPayload } from './client';

let cachedPayload: ChaptersPayload | null = null;

const RESCUE_KEYWORDS = ['唔好', '等阵'];
const SWEET_TALK = ['老板', '老闆', '老细', '老細', '老板娘', '靓仔', '靓女', '靚仔', '靚女', 'lousai', 'lengzai', 'lengneoi'];
const ASK_PRICE = ['几多钱', '幾多錢', '几钱', '幾錢', '多少钱', 'geidocin', 'howmuch'];
const RETENTION_KEYS = ['等阵', '等陣', '唔好走', '唔好', '等一下', '别走', 'wait', 'holdon'];

const CURATED_HOT_EVENTS: Record<string, HotEventResult> = {
  ch1_dimsum: {
    topic_title_zh: '为什么广东人说『得闲饮茶』不一定真去喝茶，但去早茶一定要敲桌子？',
    topic_title_en: "Why do Cantonese say 'Let's get tea' as goodbye, yet always tap the table at Dim Sum?",
    guest_line_zh: '刚刷知乎热榜都在聊『广东早茶暗语』，靓仔快教教刘看山点虾饺行叩指礼！',
    guest_line_en: 'Zhihu Hot List is buzzing about Cantonese Dim Sum codes—teach Liu to order Har Gow and tap the table!',
    recommended_card_id: 'C1_01',
    zhihu_url: 'https://www.zhihu.com/search?type=content&q=%E5%B9%BF%E4%B8%9C%E6%97%A9%E8%8C%B6%20%E5%8F%A9%E6%8C%87%E7%A4%BC',
    source: 'fixture_fallback',
  },
  ch2_market: {
    topic_title_zh: '在广东菜市场喊『靓女』和『搭条葱』到底有多神奇？',
    topic_title_en: "How magical are 'Leng Neoi' and 'Daap Tiu Cung' in a Cantonese wet market?",
    guest_line_zh: '知乎热榜刚看到有人实测广东菜市场白嫖大葱，今日我也来试试嘴甜砍价！',
    guest_line_en: "Just saw a viral Zhihu post testing free scallions in Canton markets—let's try sweet-talk haggling today!",
    recommended_card_id: 'C2_05',
    zhihu_url: 'https://www.zhihu.com/search?type=content&q=%E5%B9%BF%E4%B8%9C%E8%8F%9C%E5%B8%82%E5%9C%BA%20%E6%90%AD%E6%9D%A1%E8%91%B1',
    source: 'fixture_fallback',
  },
  ch3_herbal: {
    topic_title_zh: '熬夜上火与回南天湿气重，广东老字号凉茶铺到底怎么对症抓药？',
    topic_title_en: 'Late-night heat vs. humid dampness—how do traditional Canton herbal shops prescribe tea?',
    guest_line_zh: '知乎热榜正在热议岭南凉茶配方，快跟林阿爷把脉抓几味草药慢火熬一煲！',
    guest_line_en: 'Zhihu Hot List is debating Lingnan herbal tea formulas—check pulses with Grandpa Lin and brew a pot!',
    recommended_card_id: 'C3_01',
    zhihu_url: 'https://www.zhihu.com/search?type=content&q=%E5%B9%BF%E4%B8%9C%E5%87%89%E8%8C%B6%20%E5%A4%8F%E6%A1%91%E8%8F%8A',
    source: 'fixture_fallback',
  },
};

function compactNorm(s: string): string {
  return String(s || '')
    .toLowerCase()
    .replace(/[\s，。！？、,.!?'"“”‘’()（）【】\-_/]/g, '');
}

function hasAny(norm: string, list: string[]): boolean {
  return list.some((k) => {
    const kn = compactNorm(k);
    return kn.length > 0 && norm.includes(kn);
  });
}

function detectGenderGreeting(norm: string): 'male' | 'female' | 'boss' | null {
  if (/老细|老細|老板|老闆|lousai/.test(norm)) return 'boss';
  if (/靓女|靚女|lengneoi/.test(norm)) return 'female';
  if (/靓仔|靚仔|lengzai/.test(norm)) return 'male';
  return null;
}

export async function staticFetchChapters(): Promise<ChaptersPayload> {
  if (cachedPayload) return cachedPayload;
  const embedded = (window as unknown as { __CANTON_CHAPTERS__?: ChaptersPayload }).__CANTON_CHAPTERS__;
  if (embedded && Array.isArray(embedded.chapters)) {
    cachedPayload = embedded;
    return cachedPayload;
  }
  const res = await fetch('./chapters.json', { cache: 'no-store' });
  if (!res.ok) throw new Error(`Failed to load static chapters.json: ${res.status}`);
  cachedPayload = (await res.json()) as ChaptersPayload;
  return cachedPayload;
}

function findCardAndChapter(
  payload: ChaptersPayload,
  chapterId: string,
  targetCardId: string
): { chapter?: ChapterConfig; card?: CardItem } {
  const ch = payload.chapters.find((c) => c.chapter_id === chapterId);
  const card =
    ch?.cards.find((c) => c.card_id === targetCardId) ||
    payload.chapters.flatMap((c) => c.cards).find((c) => c.card_id === targetCardId);
  return { chapter: ch, card };
}

export async function staticEvaluateVoice(params: {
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
}): Promise<VoiceEvalResult> {
  const payload = await staticFetchChapters();
  const { card } = findCardAndChapter(payload, params.chapterId, params.targetCardId);
  const wordYue = card?.word_yue || '虾饺';
  const jyutping = card?.jyutping || '';
  const spoken = (params.spokenText || '').trim();
  const norm = compactNorm(spoken);
  const rms = typeof params.avgRms === 'number' ? params.avgRms : 0;
  const isSweet = hasAny(norm, SWEET_TALK);
  const genderGreeting = detectGenderGreeting(norm);

  // 1. Retention rescue (customer patience low)
  if (params.isRetention) {
    const retained = params.mockTier === 1 || hasAny(norm, RETENTION_KEYS) || rms >= 0.012 || norm.length > 0;
    return {
      score: retained ? 90 : 30,
      tier: retained ? 1 : 3,
      recognized_text: spoken || '等阵！唔好走住！',
      recognized_jyutping: 'dang2 zan6 · m4 hou2 zau2 zyu6',
      misheard_joke: retained ? null : '客人已经转身走出档口啦！',
      liu_state: retained ? 'liu_success' : 'liu_panic',
      liu_reply_yue: retained ? '好啦，畀多十秒你！快啲讲清楚要乜啦！' : '听唔清呀，客人走远咗！',
      liu_reply_en: retained ? 'Okay, 10 more seconds! Tell me quick!' : 'Customer walked off!',
      needs_rescue: false,
      rescue_keywords: RESCUE_KEYWORDS,
      retention_success: retained,
      morph_state: retained ? 'perfect' : 'wobbly',
      is_sweet_talk: isSweet,
      gender_greeting: genderGreeting,
      mode: 'web_trial_lenient',
    };
  }

  // 2. Explicit mockTier (quick demo/debug buttons)
  if (params.mockTier === 1) {
    return {
      score: 94,
      tier: 1,
      recognized_text: wordYue,
      recognized_jyutping: jyutping,
      misheard_joke: null,
      liu_state: 'liu_success',
      liu_reply_yue: card?.reactions?.tier1?.liu_reply_yue || `好嘢！「${wordYue}」发音好地道！`,
      liu_reply_en: card?.reactions?.tier1?.liu_reply_en || `Awesome! Spot-on Cantonese "${wordYue}"!`,
      needs_rescue: false,
      rescue_keywords: RESCUE_KEYWORDS,
      morph_state: 'perfect',
      is_sweet_talk: isSweet,
      gender_greeting: genderGreeting,
      price_revealed_action: params.objectId === 'obj_pricetag',
      mode: 'web_trial_lenient',
    };
  }

  if (params.mockTier === 3) {
    const cgUrl = card?.reactions?.tier3?.cg_url || `./game-assets/cg/mishear/cg_mishear_${params.targetCardId}.jpg`;
    return {
      score: 28,
      tier: 3,
      recognized_text: card?.reactions?.tier3?.recognized_sample || `${wordYue}（空耳）`,
      recognized_jyutping: jyutping,
      misheard_joke: card?.reactions?.tier3?.misheard_joke || `哎呀，街坊把「${wordYue}」听成爆笑谐音啦！`,
      liu_state: 'liu_panic',
      liu_reply_yue: card?.reactions?.tier3?.liu_reply_yue || `哎呀听岔啦！试下慢少少读「${wordYue}」！`,
      liu_reply_en: card?.reactions?.tier3?.liu_reply_en || `Hilarious mishear! Try "${wordYue}" (${jyutping})!`,
      mishear_cg_url: cgUrl,
      mishear_cg_card_id: params.targetCardId,
      mishear_confidence: 0.92,
      mishear_cg_triggered: true,
      needs_rescue: true,
      rescue_keywords: RESCUE_KEYWORDS,
      morph_state: 'monster',
      mandarin_trap: true,
      mode: 'web_trial_lenient',
    };
  }

  if (params.mockTier === 2) {
    return {
      score: 76,
      tier: 2,
      recognized_text: spoken || wordYue,
      recognized_jyutping: jyutping,
      misheard_joke: null,
      liu_state: 'liu_unsure',
      liu_reply_yue: `差少少就满分啦！「${wordYue}」（${jyutping}）再试一次更地道！`,
      liu_reply_en: `So close! Try "${wordYue}" (${jyutping}) once more!`,
      needs_rescue: false,
      rescue_keywords: RESCUE_KEYWORDS,
      morph_state: 'wobbly',
      mode: 'web_trial_lenient',
    };
  }

  // 3. Cross-object free combos (Act 1 dough easter eggs!)
  if (params.objectId === 'obj_dough' && norm) {
    if (/大火|开大火|daai6fo2|daaifo/.test(norm)) {
      return {
        score: 90,
        tier: 1,
        recognized_text: spoken,
        recognized_jyutping: 'daai6 fo2',
        misheard_joke: '隐藏变形彩蛋：对着生面团喊「大火」——黑炭虾饺诞生！',
        liu_state: 'liu_panic',
        liu_reply_yue: '你对着生面团喊「大火」？！面团啪一声烤成黑炭砖头啦！',
        liu_reply_en: "Shouting 'High Flame' at raw dough?! It charred into a pixel brick!",
        needs_rescue: false,
        rescue_keywords: RESCUE_KEYWORDS,
        morph_state: 'burnt',
        combo_easter_egg: true,
        mode: 'web_trial_lenient',
      };
    }
    if (/平啲|平d|peng4di1|pengdi/.test(norm)) {
      return {
        score: 90,
        tier: 1,
        recognized_text: spoken,
        recognized_jyutping: 'peng4 di1 laa1',
        misheard_joke: '隐藏变形彩蛋：对着面团喊「平啲啦」——物理压扁成薄饼！',
        liu_state: 'liu_unsure',
        liu_reply_yue: '你对着面团喊「平啲啦」？！面团真系啪一声压成纸片薄饼啦！',
        liu_reply_en: "Telling dough 'Cheaper/Flatter please'?! It squished flat like a pancake!",
        needs_rescue: false,
        rescue_keywords: RESCUE_KEYWORDS,
        morph_state: 'flat',
        combo_easter_egg: true,
        mode: 'web_trial_lenient',
      };
    }
  }

  // 4. Act 3 C3_05 high-volume volcano easter egg (RMS >= 0.42)
  if (params.targetCardId === 'C3_05' && rms >= 0.42) {
    return {
      score: 30,
      tier: 3,
      recognized_text: spoken || '猛火喊麦爆表！',
      recognized_jyutping: 'daai6 fo2!',
      misheard_joke: '火山爆发！嗓门太大（猛火），砂锅盖直接顶飞上天花板！',
      liu_state: 'liu_panic',
      liu_reply_yue: '哗！你把声太大啦，猛火直接顶飞砂锅盖！细声啲念「细火」呀！',
      liu_reply_en: 'Whoa, too loud! High flame blew the claypot lid off—whisper "sai3 fo2"!',
      mishear_cg_url: './game-assets/cg/mishear/cg_mishear_C3_05.jpg',
      mishear_cg_card_id: 'C3_05',
      mishear_confidence: 0.95,
      mishear_cg_triggered: true,
      needs_rescue: true,
      rescue_keywords: RESCUE_KEYWORDS,
      morph_state: 'purple_smoke',
      mode: 'web_trial_lenient',
    };
  }

  // 5. Check explicit Mishear CG match (keeps the signature comedy alive!)
  if (spoken) {
    const mishear = matchMishearScene(spoken, {
      targetCardId: params.targetCardId,
      chapterId: params.chapterId as 'ch1_dimsum' | 'ch2_market' | 'ch3_herbal',
    });
    if (mishear && mishear.cardId === params.targetCardId) {
      return {
        score: 32,
        tier: 3,
        recognized_text: spoken,
        recognized_jyutping: jyutping,
        misheard_joke: `空耳翻车名场面：${mishear.gagLabelZh}！`,
        liu_state: 'liu_panic',
        liu_reply_yue: card?.reactions?.tier3?.liu_reply_yue || `哎呀，听成「${mishear.gagLabelZh}」啦！笑完再读「${wordYue}」！`,
        liu_reply_en: card?.reactions?.tier3?.liu_reply_en || `Mishear gag: ${mishear.gagLabelEn}!`,
        mishear_cg_url: `./game-assets/cg/mishear/cg_mishear_${mishear.cardId}.jpg`,
        mishear_cg_card_id: mishear.cardId,
        mishear_confidence: mishear.confidence,
        mishear_cg_triggered: true,
        needs_rescue: true,
        rescue_keywords: RESCUE_KEYWORDS,
        morph_state: 'monster',
        mandarin_trap: true,
        mode: 'web_trial_lenient',
      };
    }
  }

  // 6. Check explicit Mandarin / English bargain or direct-accent notice (still authentic!)
  const isExplicitEnglish = /^[a-z0-9\s'".,!?-]+$/i.test(spoken) && !compactNorm(jyutping).includes(norm.slice(0, 4));
  const isExplicitMandarinBargain = /便宜点|便宜一点|打折|打个折|多少钱|送根葱|送点葱|谢谢/.test(norm);

  if (isExplicitEnglish || isExplicitMandarinBargain) {
    const langTag = isExplicitEnglish ? 'english' : 'mandarin';
    return {
      score: 58, // Lenient bump in web trial (vs strict 46)
      tier: 2,
      recognized_text: spoken,
      recognized_jyutping: jyutping,
      misheard_joke: null,
      liu_state: 'liu_unsure',
      liu_reply_yue: `街坊听明你讲${isExplicitEnglish ? '英文' : '普通话'}（网页试玩宽松放行 58 分），试下用粤语「${wordYue}」拿满分！`,
      liu_reply_en: `Understood your ${langTag} (Web Trial lenient pass: 58 pts) — try Cantonese "${wordYue}" for full marks!`,
      needs_rescue: false,
      rescue_keywords: RESCUE_KEYWORDS,
      morph_state: 'wobbly',
      accent_penalty: true,
      spoken_lang: langTag,
      is_sweet_talk: isSweet,
      gender_greeting: genderGreeting,
      price_revealed_action: params.objectId === 'obj_pricetag' && hasAny(norm, ASK_PRICE),
      mode: 'web_trial_lenient',
    };
  }

  // 7. LENIENT BROWSER SPEECH MATCHING — generous pass for Web Speech API quirks!
  const targetChars = Array.from(compactNorm(wordYue).replace(/[a-z0-9/·]/g, ''));
  const jyutNorm = compactNorm(jyutping).replace(/[0-9]/g, '');
  const charHits = targetChars.filter((ch) => norm.includes(ch)).length;
  const partialHit =
    charHits >= 1 ||
    (jyutNorm.length >= 3 && norm.includes(jyutNorm.slice(0, 3))) ||
    (params.objectId === 'obj_pricetag' && hasAny(norm, ASK_PRICE)) ||
    isSweet;

  if (partialHit || norm.length > 0 || rms >= 0.01 || Boolean(params.audioBlob)) {
    const score = charHits >= Math.max(1, targetChars.length - 1) ? 95 : partialHit ? 89 : 84;
    return {
      score,
      tier: 1,
      recognized_text: spoken || wordYue,
      recognized_jyutping: jyutping,
      misheard_joke: null,
      liu_state: 'liu_success',
      liu_reply_yue: card?.reactions?.tier1?.liu_reply_yue || `好嘢！听得出你讲「${wordYue}」，网页试玩轻松过关！`,
      liu_reply_en: card?.reactions?.tier1?.liu_reply_en || `Nice! Clear Cantonese "${wordYue}" — passed!`,
      needs_rescue: false,
      rescue_keywords: RESCUE_KEYWORDS,
      morph_state: 'perfect',
      spoken_lang: 'cantonese',
      is_sweet_talk: isSweet,
      gender_greeting: genderGreeting,
      price_revealed_action:
        params.objectId === 'obj_pricetag' && (hasAny(norm, ASK_PRICE) || params.targetCardId === 'C2_02'),
      mode: 'web_trial_lenient',
    };
  }

  // Empty silence fallback (gentle nudge)
  return {
    score: 68,
    tier: 2,
    recognized_text: wordYue,
    recognized_jyutping: jyutping,
    misheard_joke: null,
    liu_state: 'liu_unsure',
    liu_reply_yue: `声音有少少细，再靠近麦克风讲声「${wordYue}」啦！`,
    liu_reply_en: `A bit quiet — try saying "${wordYue}" closer to the mic!`,
    needs_rescue: false,
    rescue_keywords: RESCUE_KEYWORDS,
    morph_state: 'wobbly',
    mode: 'web_trial_lenient',
  };
}

export async function staticFetchZhihuHint(params: {
  chapterId: string;
  query: string;
  lang: LangCode;
}): Promise<ZhihuHintResult> {
  const payload = await staticFetchChapters();
  const ch = payload.chapters.find((c) => c.chapter_id === params.chapterId);
  const allCards = ch ? ch.cards : payload.chapters.flatMap((c) => c.cards);
  const q = compactNorm(params.query);
  const card =
    allCards.find((c) => q && (compactNorm(c.word_yue).includes(q) || q.includes(compactNorm(c.word_yue)))) ||
    allCards[0];

  if (!card) {
    return {
      answer_zh: '知乎锦囊：试着大声念出地道粤语词卡，街坊听见都会笑逐颜开！',
      answer_en: 'Zhihu Tip: Try speaking the Cantonese phrase aloud—locals will love it!',
      source: 'fixture_fallback',
      zhihu_url: 'https://www.zhihu.com/search?type=content&q=%E5%B9%BF%E4%B8%9C%E7%B2%A4%E8%AF%AD',
    };
  }

  const zhihuUrl =
    card.zhihu_links?.[0]?.url ||
    `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(card.bridge_seed_text || card.word_yue)}`;

  return {
    answer_zh: `知乎锦囊：${card.zhihu_lore_zh || card.word_yue} 试着对刘看山喊「${card.word_yue}」（${card.jyutping}）！`,
    answer_en: `Zhihu Hint: ${card.zhihu_lore_en || card.meaning_en || ''} Try telling Liu "${card.word_yue}" (${card.jyutping})!`,
    recommended_card_id: card.card_id,
    source: 'fixture_fallback',
    zhihu_url: zhihuUrl,
  };
}

export async function staticFetchHotEvent(chapterId: string): Promise<HotEventResult> {
  return CURATED_HOT_EVENTS[chapterId] || CURATED_HOT_EVENTS.ch1_dimsum;
}

export function staticJevModelStatus(): JevModelStatusPayload {
  return {
    ok: true,
    ready: true,
    state: 'ready',
    files_ready: true,
    engine_loaded: true,
    external_service_online: false,
    repo: 'web-browser-speech-api',
    mirror_url: '',
    active_endpoint: 'browser',
    model_dir: 'browser-web-speech',
    current_file: '',
    completed_files: 1,
    total_files: 1,
    downloaded_bytes: 0,
    total_bytes: 0,
    downloaded_mb: 0,
    total_mb: 0,
    percent: 100,
    speed_bps: 0,
    speed_mbps: 0,
    eta_seconds: 0,
    error: null,
    auto_download_enabled: false,
  };
}
