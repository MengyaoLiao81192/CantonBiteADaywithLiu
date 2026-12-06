import fs from 'node:fs';
import path from 'node:path';
import { getGameRoot } from './env.js';

let cachedData = null;
let cachedMtimeMs = 0;

export function getGameData({ reload = false } = {}) {
  const dataPath = path.join(getGameRoot(), 'data', 'chapters.json');
  let mtimeMs = 0;
  try {
    mtimeMs = fs.statSync(dataPath).mtimeMs;
  } catch {
    mtimeMs = 0;
  }
  if (cachedData && !reload && mtimeMs > 0 && mtimeMs === cachedMtimeMs) {
    return cachedData;
  }
  const raw = fs.readFileSync(dataPath, 'utf8');
  cachedData = JSON.parse(raw);
  cachedMtimeMs = mtimeMs;
  return cachedData;
}

export function getChapter(chapterId) {
  if (!chapterId) return null;
  const data = getGameData();
  return data.chapters.find((c) => c.chapter_id === chapterId) || null;
}

export function getAllCards() {
  const data = getGameData();
  const cards = [];
  for (const ch of data.chapters) {
    for (const card of ch.cards) {
      cards.push({ ...card, chapter_id: ch.chapter_id });
    }
  }
  return cards;
}

export function getCard(cardId) {
  if (!cardId) return null;
  const data = getGameData();
  for (const ch of data.chapters) {
    const found = ch.cards.find((c) => c.card_id === cardId);
    if (found) {
      return { card: found, chapter: ch };
    }
  }
  return null;
}

export function getRound(chapterId, roundId) {
  if (!roundId) return null;
  const data = getGameData();
  const chaptersToSearch = chapterId
    ? data.chapters.filter((c) => c.chapter_id === chapterId)
    : data.chapters;

  for (const ch of chaptersToSearch) {
    const round = ch.rounds.find((r) => r.round_id === roundId);
    if (round) {
      return { round, chapter: ch };
    }
  }
  return null;
}

/**
 * Symptom / query matcher for Zhihu hint fallback & card recommendation.
 */
const HINT_KEYWORDS = [
  { card_id: 'C1_01', keywords: ['虾饺', '蝦餃', 'har gow', '十三道褶', '四大天王', 'shrimp dumpling', 'haa1'] },
  { card_id: 'C1_02', keywords: ['烧卖', '燒賣', 'siu mai', '蟹籽', '干蒸', 'siu1'] },
  { card_id: 'C1_03', keywords: ['叉烧包', '叉燒包', 'char siu bao', '开花', 'bbq pork bun', 'caa1 siu1 baau1'] },
  { card_id: 'C1_04', keywords: ['饮茶', '飲茶', 'yam cha', '一盅两件', '早茶', 'jam2'] },
  { card_id: 'C1_05', keywords: ['唔该', '唔該', 'm-goi', 'mgoi', '叩指礼', '倒茶', '敲桌', 'thank', 'tap'] },
  { card_id: 'C2_01', keywords: ['靓仔', '靓女', '靚仔', '靚女', 'leng', '夸', '叫', '称呼', 'handsome', 'pretty', 'flatter'] },
  { card_id: 'C2_02', keywords: ['几多钱', '幾多錢', '多少钱', 'how much', '价钱', '问价', 'gei2'] },
  { card_id: 'C2_03', keywords: ['平啲啦', '便宜', '砍价', '讲价', '打折', 'cheaper', 'bargain', 'haggle', 'peng4'] },
  { card_id: 'C2_04', keywords: ['叉烧饭', '叉燒飯', '烧腊', '午饭', '黯然销魂', 'bbq pork rice', 'faan6'] },
  { card_id: 'C2_05', keywords: ['搭条葱', '搭條蔥', '送葱', '小葱', '免费', 'scallion', 'daap3'] },
  { card_id: 'C3_01', keywords: ['鸡骨草', '雞骨草', '熬夜', '加班', '肝火', '口干', '上火', 'internal heat', 'overtime', 'gai1'] },
  { card_id: 'C3_02', keywords: ['罗汉果', '羅漢果', '喉咙', '嗓子', '沙哑', '干咳', '润喉', 'throat', 'hoarse', 'monk fruit', 'lo4'] },
  { card_id: 'C3_03', keywords: ['菊花茶', '菊花', '降燥', '燥热', '眼干', '刷题', '深圳', '温和', '不苦', '廿四味', 'chrysanthemum', 'floral', 'guk1'] },
  { card_id: 'C3_04', keywords: ['大火', '滚沸', '大声', 'high flame', 'boil', 'daai6'] },
  { card_id: 'C3_05', keywords: ['细火', '細火', '小火', '慢熬', '轻声', '焦', 'simmer', 'low flame', 'sai3'] },
];

export function matchCardForHint({ chapterId, query = '', targetCardId = '' }) {
  if (targetCardId) {
    const direct = getCard(targetCardId);
    if (direct) return direct;
  }

  const normalized = String(query || '').toLowerCase().trim();
  const chapter = getChapter(chapterId);

  let bestCardId = null;
  let bestScore = 0;

  for (const entry of HINT_KEYWORDS) {
    const info = getCard(entry.card_id);
    if (!info) continue;
    let score = 0;
    for (const kw of entry.keywords) {
      if (normalized.includes(kw.toLowerCase())) {
        score += kw.length >= 3 ? 3 : 2;
      }
    }
    // Slightly boost cards belonging to the requested chapter
    if (chapter && info.chapter.chapter_id === chapter.chapter_id && score > 0) {
      score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      bestCardId = entry.card_id;
    }
  }

  if (bestCardId) {
    return getCard(bestCardId);
  }

  // Fallback to first card of chapter, or C1_01
  if (chapter && chapter.cards.length > 0) {
    return { card: chapter.cards[0], chapter };
  }
  const data = getGameData();
  return { card: data.chapters[0].cards[0], chapter: data.chapters[0] };
}
