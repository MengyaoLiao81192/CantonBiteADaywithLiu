import express from 'express';
import { getGameData, matchCardForHint } from '../lib/data.js';

const router = express.Router();

function stripHtml(raw) {
  return String(raw || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildFallbackHint(card) {
  const defaultZhihuUrl =
    card.zhihu_links?.[0]?.url ||
    `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(card.zhihu_query_seed || card.word_yue)}`;

  const answerZh = `知乎锦囊：${card.zhihu_lore_zh} 试着对刘看山喊「${card.word_yue}」（${card.jyutping}）！`;
  const answerEn = `Zhihu Hint: ${card.zhihu_lore_en} Try telling Liu "${card.word_yue}" (${card.jyutping})!`;

  return {
    answer_zh: answerZh,
    answer_en: answerEn,
    recommended_card_id: card.card_id,
    recommended_word_yue: card.word_yue,
    recommended_jyutping: card.jyutping,
    source: 'fixture_fallback',
    zhihu_url: defaultZhihuUrl,
  };
}

async function fetchLiveZhihuHint(query, card) {
  const liveEnabled = String(process.env.ZHIHU_LIVE_ENABLED || '').toLowerCase() === 'true';
  const accessSecret = (process.env.ZHIHU_ACCESS_SECRET || '').trim();
  if (!liveEnabled || !accessSecret) {
    return null;
  }

  const baseUrl = (process.env.ZHIHU_API_BASE || 'https://developer.zhihu.com').replace(/\/+$/, '');
  const searchPath = process.env.ZHIHU_SEARCH_PATH || '/api/v1/content/zhihu_search';
  const timeoutMs = Math.max(100, Number(process.env.ZHIHU_HINT_TIMEOUT_MS || 1500));

  const searchQuery = String(query || card.zhihu_query_seed || card.word_yue).trim();
  const url = `${baseUrl}${searchPath}?Query=${encodeURIComponent(searchQuery)}&Count=3`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessSecret}`,
        'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)),
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (!resp.ok) return null;
    const envelope = await resp.json();
    if (!envelope || envelope.Code !== 0) return null;

    const items = envelope?.Data?.Items;
    if (!Array.isArray(items) || items.length === 0) return null;

    const first = items.find((it) => it && (it.ContentText || it.Title)) || items[0];
    const cleanTitle = stripHtml(first.Title || '').replace(/\s*-\s*知乎\s*$/, '');
    const cleanSnippet = stripHtml(first.ContentText || '').slice(0, 72);
    const liveUrl =
      typeof first.Url === 'string' && first.Url.startsWith('https://')
        ? first.Url
        : card.zhihu_links?.[0]?.url ||
          `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(searchQuery)}`;

    const snippetPart = cleanSnippet || cleanTitle || card.zhihu_lore_zh;
    return {
      answer_zh: `知乎实时直答：${snippetPart}…… 记得对刘看山喊「${card.word_yue}」（${card.jyutping}）！`,
      answer_en: `Live Zhihu Tip: ${card.zhihu_lore_en} Say "${card.word_yue}" (${card.jyutping})!`,
      recommended_card_id: card.card_id,
      recommended_word_yue: card.word_yue,
      recommended_jyutping: card.jyutping,
      source: 'zhihu_live',
      zhihu_url: liveUrl,
      live_title: cleanTitle || undefined,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const HOT_TOPIC_KEYWORDS =
  /广东|粤语|广府|早茶|饮茶|虾饺|点心|叉烧|烧腊|菜市场|街市|买菜|大葱|凉茶|熬夜|加班|打工人|上火|下火|夜宵|美食|吃货|煲汤|餐厅|奶茶|咖啡|生活|大湾区|香港|澳门|深圳|广州/i;

const CURATED_HOT_EVENTS = {
  ch1_dimsum: {
    topic_title_zh: '为什么广东人说『得闲饮茶』不一定真去喝茶，但去早茶一定要敲桌子？',
    topic_title_en:
      "Why do Cantonese say 'Let's get tea' as goodbye, yet always tap the table at Dim Sum?",
    guest_line_zh: '刚刷知乎热榜都在聊『广东早茶暗语』，靓仔快教教刘看山点虾饺行叩指礼！',
    guest_line_en:
      'Zhihu Hot List is buzzing about Cantonese Dim Sum codes—teach Liu to order Har Gow and tap the table!',
    recommended_card_id: 'C1_01',
    zhihu_url:
      'https://www.zhihu.com/search?type=content&q=%E5%B9%BF%E4%B8%9C%E6%97%A9%E8%8C%B6%20%E5%BE%97%E9%97%B2%E9%A5%AE%E8%8C%B6%20%E5%8F%A9%E6%8C%87%E7%A4%BC',
    source: 'fixture_fallback',
  },
  ch2_market: {
    topic_title_zh: '在广东菜市场喊『靓女』和『搭条葱』到底有多神奇？',
    topic_title_en: "How magical are 'Leng Neoi' and 'Daap Tiu Cung' in a Cantonese wet market?",
    guest_line_zh: '知乎热榜刚看到有人实测广东菜市场白嫖大葱，今日我也来试试嘴甜砍价！',
    guest_line_en:
      "Just saw a viral Zhihu post testing free scallions in Canton markets—let's try sweet-talk haggling today!",
    recommended_card_id: 'C2_05',
    zhihu_url:
      'https://www.zhihu.com/search?type=content&q=%E5%B9%BF%E4%B8%9C%E8%8F%9C%E5%B8%82%E5%9C%BA%20%E9%9D%93%E5%A5%B3%20%E6%90%AD%E6%9D%A1%E8%91%B1',
    source: 'fixture_fallback',
  },
  ch3_herbal: {
    topic_title_zh: '当代打工人熬夜续命指南：广东凉茶铺到底怎么对症点单？',
    topic_title_en:
      'Late-Night Worker Survival Guide: How to order the right Cantonese Herbal Tea?',
    guest_line_zh: '刚刷知乎热榜都在聊『当代打工人熬夜续命指南』，阿爷快帮我配一碗最稳的下火凉茶！',
    guest_line_en:
      'Zhihu Hot List is talking about late-night recovery—Grandpa, brew me the best cooling herbal tea!',
    recommended_card_id: 'C3_01',
    zhihu_url:
      'https://www.zhihu.com/search?type=content&q=%E5%B9%BF%E4%B8%9C%E5%87%89%E8%8C%B6%20%E7%86%AC%E5%A4%9C%20%E4%B8%8B%E7%81%AB',
    source: 'fixture_fallback',
  },
};

function getHotEventFallback(chapterId) {
  const key = CURATED_HOT_EVENTS[chapterId] ? chapterId : 'ch1_dimsum';
  return { ...CURATED_HOT_EVENTS[key] };
}

function buildLiveHotGuestLine(chapterId, cleanTitle) {
  if (chapterId === 'ch2_market') {
    return {
      zh: `知乎热榜刚看到大家都在聊『${cleanTitle}』，顺手来菜市场试试嘴甜砍价搭条葱！`,
      en: `Zhihu Hot List is buzzing about "${cleanTitle}"—let's bring that energy to sweet-talk haggling at the market!`,
    };
  }
  if (chapterId === 'ch3_herbal') {
    return {
      zh: `刚刷知乎热榜都在聊『${cleanTitle}』，阿爷快帮我配一碗最稳的下火凉茶！`,
      en: `Zhihu Hot List is buzzing about "${cleanTitle}"—Grandpa, brew me a soothing herbal tea!`,
    };
  }
  return {
    zh: `刚刷知乎热榜都在聊『${cleanTitle}』，靓仔快教教刘看山点虾饺叹早茶！`,
    en: `Zhihu Hot List is buzzing about "${cleanTitle}"—teach Liu Cantonese to nail Dim Sum!`,
  };
}

async function fetchLiveZhihuHotEvent(chapterId) {
  const liveEnabled = String(process.env.ZHIHU_LIVE_ENABLED || '').toLowerCase() === 'true';
  const accessSecret = (process.env.ZHIHU_ACCESS_SECRET || '').trim();
  if (!liveEnabled || !accessSecret) {
    return null;
  }

  const baseUrl = (process.env.ZHIHU_API_BASE || 'https://developer.zhihu.com').replace(/\/+$/, '');
  const hotPath = process.env.ZHIHU_HOT_PATH || '/api/v1/content/hot_list';
  const timeoutMs = Math.max(
    100,
    Number(process.env.ZHIHU_HOT_TIMEOUT_MS || process.env.ZHIHU_HINT_TIMEOUT_MS || 1500)
  );
  const url = `${baseUrl}${hotPath}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessSecret}`,
        'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)),
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (!resp.ok) return null;
    const envelope = await resp.json();
    if (envelope && typeof envelope.Code === 'number' && envelope.Code !== 0) {
      return null;
    }

    const rawItems =
      envelope?.Data?.Items ||
      envelope?.Data?.List ||
      envelope?.Data?.HotList ||
      (Array.isArray(envelope?.Data) ? envelope.Data : null) ||
      (Array.isArray(envelope?.data) ? envelope.data : null);

    if (!Array.isArray(rawItems) || rawItems.length === 0) return null;

    const normalized = rawItems
      .map((it) => {
        const title = stripHtml(
          it?.Title || it?.title || it?.target?.title || it?.QuestionTitle || ''
        ).replace(/\s*-\s*知乎\s*$/, '');
        const itemUrl = it?.Url || it?.url || it?.target?.url || '';
        return { title, url: typeof itemUrl === 'string' ? itemUrl : '' };
      })
      .filter((it) => it.title.length > 0);

    if (normalized.length === 0) return null;

    const picked =
      normalized.find((it) => HOT_TOPIC_KEYWORDS.test(it.title)) || normalized[0];
    const fallback = getHotEventFallback(chapterId);
    const guestLine = buildLiveHotGuestLine(chapterId, picked.title);

    const liveUrl =
      picked.url.startsWith('https://') || picked.url.startsWith('http://')
        ? picked.url
        : `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(picked.title)}`;

    return {
      topic_title_zh: picked.title,
      topic_title_en: `Zhihu Trending: ${picked.title}`,
      guest_line_zh: guestLine.zh,
      guest_line_en: guestLine.en,
      recommended_card_id: fallback.recommended_card_id,
      zhihu_url: liveUrl,
      source: 'zhihu_live',
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * GET /api/game/chapters
 * Returns all 3 chapters, 15 bilingual cards, and 15 hidden achievements.
 */
router.get('/chapters', (_req, res) => {
  const data = getGameData();
  const bridgeBase = (process.env.BRIDGE_BASE_URL || '').trim().replace(/\/+$/, '');

  if (!bridgeBase) {
    return res.json(data);
  }

  // Optional env override for production AiWorks/CloudBase Bridge URL
  const cloned = {
    ...data,
    chapters: data.chapters.map((ch) => ({
      ...ch,
      cards: ch.cards.map((card) => ({
        ...card,
        bridge_jump_url: `${bridgeBase}/?from=game&card=${encodeURIComponent(card.card_id)}`,
      })),
    })),
  };
  return res.json(cloned);
});

/**
 * POST /api/game/zhihu-hint
 * In-round "Peek Cheat Sheet" Zhihu hint with strict 1.5s timeout and smooth fixture_fallback.
 */
router.post('/zhihu-hint', async (req, res) => {
  const {
    chapter_id: chapterId = '',
    symptom_or_query: symptomOrQuery = '',
    target_card_id: targetCardId = '',
  } = req.body || {};

  const matched = matchCardForHint({
    chapterId,
    query: symptomOrQuery,
    targetCardId,
  });

  const liveResult = await fetchLiveZhihuHint(symptomOrQuery, matched.card);
  if (liveResult) {
    return res.json(liveResult);
  }

  return res.json(buildFallbackHint(matched.card));
});

/**
 * GET /api/game/hot-event
 * Returns a Zhihu Hot List topic tailored to the active chapter, with strict 1.5s timeout
 * and curated GBA fixture fallback.
 */
router.get('/hot-event', async (req, res) => {
  const chapterId = typeof req.query?.chapter_id === 'string' ? req.query.chapter_id.trim() : '';

  const liveEvent = await fetchLiveZhihuHotEvent(chapterId);
  if (liveEvent) {
    return res.json(liveEvent);
  }

  return res.json(getHotEventFallback(chapterId));
});

export default router;
