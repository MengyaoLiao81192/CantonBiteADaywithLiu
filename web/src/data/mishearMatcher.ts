// Threshold-gated Cantonese Mishear CG Matcher (BUG-50)
// Strictly recalibrates all 15 mishear pairings (C1_01-05, C2_01-05, C3_01-05)
// and ONLY triggers / records a Mishear CG scene when match confidence >= threshold (0.65).

export interface MishearMatchRule {
  cardId: string;
  chapterId: 'ch1_dimsum' | 'ch2_market' | 'ch3_herbal';
  gagLabelZh: string;
  gagLabelEn: string;
  /** Minimum similarity confidence [0..1] required to mark & trigger this mishear CG scene */
  threshold: number;
  /** Canonical mishear gag phrases (confidence 0.94 - 1.00) */
  exactGags: string[];
  /** Close ASR homophone / near-gag variants (confidence 0.78 - 0.90) */
  nearGags: string[];
  /** Romanized / Pinyin ASR forms (confidence 0.86 - 0.95) */
  pinyinGags: string[];
  /** Authentic target Cantonese phrases — if present, NEVER trigger this card's mishear CG */
  excludeNative: string[];
}

export interface MishearMatchResult {
  cardId: string;
  chapterId: 'ch1_dimsum' | 'ch2_market' | 'ch3_herbal';
  confidence: number;
  threshold: number;
  matchedPhrase: string;
  gagLabelZh: string;
  gagLabelEn: string;
}

export const MISHEAR_DEFAULT_THRESHOLD = 0.65;

export const MISHEAR_MATCH_RULES: MishearMatchRule[] = [
  // ===================== 第 1 幕 · 早上叹早茶 =====================
  {
    cardId: 'C1_01',
    chapterId: 'ch1_dimsum',
    gagLabelZh: '虾饺 → 下饺子',
    gagLabelEn: 'Har Gow → Boiling Dumplings',
    threshold: 0.65,
    exactGags: ['下饺子', '下餃子', '煮饺子', '水饺', '水餃', '东北水饺'],
    nearGags: ['虾饺子', '蝦餃子', '瞎搅', '瞎饺', '饺子', '餃子', '下交子', '吓饺子'],
    pinyinGags: ['xiajiaozi', 'xia jiao zi', 'shuijiao', 'shui jiao'],
    excludeNative: ['虾饺', '蝦餃', '虾饺皇', '蝦餃皇', 'haagaau', 'hagau', 'hargow'],
  },
  {
    cardId: 'C1_02',
    chapterId: 'ch1_dimsum',
    gagLabelZh: '烧卖 → 收麦',
    gagLabelEn: 'Siu Mai → Harvesting Wheat',
    threshold: 0.65,
    exactGags: ['收麦', '收麥', '收麦子', '割麦', '割麦子', '收小麦'],
    nearGags: ['烧麦', '燒麥', '糯米烧麦', '收买', '修麦', '手麦', '受麦'],
    pinyinGags: ['shoumai', 'shou mai', 'shaomai', 'shao mai'],
    excludeNative: ['烧卖', '燒賣', '干蒸烧卖', '蟹籽烧卖', 'siumaai', 'siumai'],
  },
  {
    cardId: 'C1_03',
    chapterId: 'ch1_dimsum',
    gagLabelZh: '叉烧包 → 擦扫把',
    gagLabelEn: 'Char Siu Bao → Wipe Broom',
    threshold: 0.65,
    exactGags: ['擦扫把', '擦掃把', '大扫把', '扫把', '掃把', '拿扫把'],
    nearGags: ['擦扫', '差扫把', '插扫把', '茶扫把', '扫帚', '拿扫帚'],
    pinyinGags: ['casaoba', 'ca sao ba', 'saoba', 'sao ba'],
    excludeNative: ['叉烧包', '叉燒包', 'caasiubaau', 'chasiubao', 'charsiubao'],
  },
  {
    cardId: 'C1_04',
    chapterId: 'ch1_dimsum',
    gagLabelZh: '饮茶 → 阴查',
    gagLabelEn: 'Yum Cha → Secret Investigation',
    threshold: 0.65,
    exactGags: ['阴查', '陰查', '暗查', '严查', '盤查', '盘查', '查案'],
    nearGags: ['印查', '音查', '因查', '银查', '饮查', '引查'],
    pinyinGags: ['yincha', 'yin cha', 'yancha', 'yan cha'],
    excludeNative: ['饮茶', '飲茶', '叹早茶', '嘆早茶', 'jamcaa', 'yamcha', 'yumcha'],
  },
  {
    cardId: 'C1_05',
    chapterId: 'ch1_dimsum',
    gagLabelZh: '唔该 → 唔改 / 锅盖',
    gagLabelEn: 'M-goi → Pot Lid Shield',
    threshold: 0.65,
    exactGags: ['唔改', '唔够', '不改', '锅盖', '鍋蓋', '蒸笼盖', '大锅盖', '五盖'],
    nearGags: ['无改', '吴改', '吾改', '嗯改', '过盖', '锅盖子', '拿锅盖', '唔该死'],
    pinyinGags: ['wugai', 'wu gai', 'guogai', 'guo gai', 'bugai', 'mgoi2', 'mgai'],
    excludeNative: ['唔该', '唔該', '唔该晒', '唔該晒', 'mgoi', 'nggoi'],
  },
  {
    cardId: 'C1_06',
    chapterId: 'ch1_dimsum',
    gagLabelZh: '艇仔粥 → 停在竹 / 听载猪',
    gagLabelEn: 'Sampan Congee → Balancing on Bamboo',
    threshold: 0.65,
    exactGags: ['停在竹', '听载猪', '停仔竹', '庭在竹', '听在竹', '亭仔竹', '艇载猪', '听仔猪'],
    nearGags: ['停竹', '停在柱', '听再煮', '挺在竹', '艇仔猪', '听仔粥'],
    pinyinGags: ['tingzaizhu', 'ting zai zhu', 'tingzaizuk', 'ting zai zuk'],
    excludeNative: ['艇仔粥', '荔湾艇仔粥', 'tengzaizuk', 'teng zai zuk'],
  },
  {
    cardId: 'C1_07',
    chapterId: 'ch1_dimsum',
    gagLabelZh: '肠粉 → 长粉 / 墙粉',
    gagLabelEn: 'Cheung Fun → 3-Meter Wall Paint Roll',
    threshold: 0.65,
    exactGags: ['墙粉', '牆粉', '长粉', '長粉', '强粉', '枪粉', '墙壁粉', '刷墙粉', '唱粉'],
    nearGags: ['尝粉', '场粉', '常粉', '成分', '长长的粉', '墙灰粉'],
    pinyinGags: ['qiangfen', 'qiang fen', 'changfen', 'chang fen'],
    excludeNative: ['肠粉', '腸粉', '鲜虾肠粉', '拉肠', '布拉肠', 'coengfan', 'cheungfun', 'cheung fun'],
  },
  {
    cardId: 'C1_08',
    chapterId: 'ch1_dimsum',
    gagLabelZh: '马蹄糕 → 马踢高 / 麻提锅',
    gagLabelEn: 'Water Chestnut Cake → Pony High-Kick',
    threshold: 0.65,
    exactGags: ['马踢高', '馬踢高', '麻提锅', '马提锅', '马踢锅', '马蹄锅', '小马踢高'],
    nearGags: ['麻梯高', '马梯高', '妈踢高', '骂踢高', '马踢糕'],
    pinyinGags: ['matiguo', 'ma ti guo', 'matiga', 'ma ti ga', 'matigao'],
    excludeNative: ['马蹄糕', '馬蹄糕', '煎马蹄糕', '泮塘马蹄糕', 'maataigou', 'mataigou'],
  },

  // ===================== 第 2 幕 · 中午行午市 =====================
  {
    cardId: 'C2_01',
    chapterId: 'ch2_market',
    gagLabelZh: '靓仔/靓女 → 两蚊',
    gagLabelEn: 'Leng Zai/Neoi → Two Dollars',
    threshold: 0.65,
    exactGags: ['两蚊', '兩蚊', '两块钱', '兩塊錢', '两块', '兩塊', '2蚊', '2块', '二蚊'],
    nearGags: ['亮蚊', '良蚊', '凉蚊', '两文', '两闻', '两分钱', '给两蚊'],
    pinyinGags: ['liangwen', 'liang wen', 'leungman', 'leung man', 'twodollars'],
    excludeNative: ['老板', '老闆', '老细', '老細', 'laoban', 'lousai', '靓仔', '靓女', '靚仔', '靚女', 'lengzai', 'lengneoi'],
  },
  {
    cardId: 'C2_02',
    chapterId: 'ch2_market',
    gagLabelZh: '几多钱 → 鸡多前',
    gagLabelEn: 'Gei Do Cin → Giant Rooster Ahead',
    threshold: 0.65,
    exactGags: ['鸡多前', '雞多前', '鸡多钱', '雞多錢', '好多鸡', '大公鸡'],
    nearGags: ['机多前', '寄多钱', '记多前', '鸡多千', '鸡前', '几多鸡'],
    pinyinGags: ['jiduoqian', 'ji duo qian', 'gaidocin', 'gai do cin'],
    excludeNative: ['几多钱', '幾多錢', '几钱', '幾錢', 'geidocin', 'geidochin'],
  },
  {
    cardId: 'C2_03',
    chapterId: 'ch2_market',
    gagLabelZh: '平啲啦 → 游客价签 ×2',
    gagLabelEn: 'Peng Di Laa → Tourist Price ×2',
    threshold: 0.65,
    exactGags: ['游客价', '遊客價', '拼低啦', '拼低', '平底啦', '贵一倍', '价签翻倍'],
    nearGags: ['评低啦', '瓶低啦', '凭低啦', '游客价格', '翻倍价'],
    pinyinGags: ['youkejia', 'you ke jia', 'pingdila', 'ping di la', 'pindila'],
    excludeNative: ['平啲啦', '平啲', '平少少', 'pengdilaa', 'pengdila', 'pengdi'],
  },
  {
    cardId: 'C2_04',
    chapterId: 'ch2_market',
    gagLabelZh: '叉烧饭 → 插手翻',
    gagLabelEn: 'Char Siu Rice → Hand-Flip Chaos',
    threshold: 0.65,
    exactGags: ['插手翻', '叉手翻', '插手饭', '插手', '掀案板', '翻案板'],
    nearGags: ['叉烧翻', '擦手翻', '差手翻', '炒手翻', '茶手翻'],
    pinyinGags: ['chashoufan', 'cha shou fan', 'cashoufan'],
    excludeNative: ['叉烧饭', '叉燒飯', '黯然销魂饭', 'caasiufaan', 'charsiurice'],
  },
  {
    cardId: 'C2_05',
    chapterId: 'ch2_market',
    gagLabelZh: '搭条葱 → 打条虫',
    gagLabelEn: 'Free Scallion → Whack a Giant Bug',
    threshold: 0.65,
    exactGags: ['打条虫', '打條蟲', '大条虫', '大條蟲', '搭条虫', '打虫', '打蟲'],
    nearGags: ['大虫子', '一条虫', '拍条虫', '打条葱', '达条虫'],
    pinyinGags: ['datiaochong', 'da tiao chong', 'dachong', 'da chong'],
    excludeNative: ['搭条葱', '搭條蔥', '搭棵葱', '搭把葱', 'daaptiucung', 'daptiucung'],
  },

  // ===================== 第 3 幕 · 下午饮凉茶 =====================
  {
    cardId: 'C3_01',
    chapterId: 'ch3_herbal',
    gagLabelZh: '鸡骨草 → 鸡屁股草',
    gagLabelEn: 'Canton Abrus → Chicken Butt Herb',
    threshold: 0.65,
    exactGags: ['鸡屁股草', '雞屁股草', '鸡屁股', '雞屁股', '屁股草'],
    nearGags: ['鸡屁草', '记屁股', '基屁股', '鸡屁股茶', '鸡股屁'],
    pinyinGags: ['jipigucao', 'ji pi gu cao', 'jipigu', 'ji pi gu'],
    excludeNative: ['鸡骨草', '雞骨草', 'gaigwatcou', 'gaigwatchou'],
  },
  {
    cardId: 'C3_02',
    chapterId: 'ch3_herbal',
    gagLabelZh: '罗汉果 → 罗汉锅',
    gagLabelEn: 'Monk Fruit → Giant Iron Wok',
    threshold: 0.65,
    exactGags: ['罗汉锅', '羅漢鍋', '大铁锅', '大鐵鍋', '铁锅', '鐵鍋'],
    nearGags: ['落汉锅', '老汉锅', '卤汉锅', '炖铁锅', '巨铁锅', '汉锅'],
    pinyinGags: ['tieguo', 'tie guo', 'datieguo', 'da tie guo', 'luohanguopot'],
    excludeNative: ['罗汉果', '羅漢果', 'lohongwo', 'lohongo'],
  },
  {
    cardId: 'C3_03',
    chapterId: 'ch3_herbal',
    gagLabelZh: '菊花茶 → 焗花蟹',
    gagLabelEn: 'Chrysanthemum Tea → Baked Flower Crab',
    threshold: 0.65,
    exactGags: ['焗花蟹', '局花蟹', '菊花蟹', '红花蟹', '大花蟹', '花蟹'],
    nearGags: ['橘花蟹', '举花蟹', '烤花蟹', '炒花蟹', '焗花'],
    pinyinGags: ['juhuaxie', 'ju hua xie', 'huaxie', 'hua xie'],
    excludeNative: ['菊花茶', '菊花涼茶', '菊花凉茶', 'gukfaacaa', 'gukfacha'],
  },
  {
    cardId: 'C3_04',
    chapterId: 'ch3_herbal',
    gagLabelZh: '大火 → 带货',
    gagLabelEn: 'High Flame → Livestream Selling',
    threshold: 0.65,
    exactGags: ['带货', '帶貨', '直播带货', '直播帶貨', '卖货', '上链接', '三二一上链接'],
    nearGags: ['大货', '待货', '代货', '开直播', '带火'],
    pinyinGags: ['daihuo', 'dai huo', 'zhibodaihuo', 'zhibo daihuo'],
    excludeNative: ['大火', '开大火', '開大火', '转大火', 'daaifo', 'daifo'],
  },
  {
    cardId: 'C3_05',
    chapterId: 'ch3_herbal',
    gagLabelZh: '细火 → 小火 / 喷火火山',
    gagLabelEn: 'Low Simmer → Herbal Tea Volcano',
    threshold: 0.65,
    exactGags: ['喷火火山', '噴火火山', '喷火', '噴火', '火山爆发', '火山', '小火'],
    nearGags: ['凉茶火山', '喷水火山', '西火', '洗火', '凉茶喷泉'],
    pinyinGags: ['penhuo', 'pen huo', 'huoshan', 'huo shan', 'xiaohuo', 'xiao huo'],
    excludeNative: ['细火', '細火', '转细火', '轉細火', '细火慢熬', 'saifo'],
  },
  {
    cardId: 'C3_06',
    chapterId: 'ch3_herbal',
    gagLabelZh: '夏枯草 → 吓哭草 / 下苦草',
    gagLabelEn: 'Prunella Spike → Crying Herb',
    threshold: 0.65,
    exactGags: ['吓哭草', '嚇哭草', '下苦草', '虾哭草', '瞎哭草', '吓哭了'],
    nearGags: ['下枯草', '夏哭草', '吓苦草', '下库草', '夏库草'],
    pinyinGags: ['xiakucao', 'xia ku cao', 'xiakuc'],
    excludeNative: ['夏枯草', 'haafucou', 'haa fu cou', 'prunella'],
  },
  {
    cardId: 'C3_08',
    chapterId: 'ch3_herbal',
    gagLabelZh: '木棉花 → 没棉花 / 目瞪花',
    gagLabelEn: 'Kapok Blossom → Pillow Cotton Pot',
    threshold: 0.65,
    exactGags: ['没棉花', '沒棉花', '目瞪花', '木棉画', '没棉话', '塞棉花', '白棉花'],
    nearGags: ['牧棉花', '母棉花', '幕棉花', '莫棉花', '没绵花'],
    pinyinGags: ['meimianhua', 'mei mian hua', 'mudeng'],
    excludeNative: ['木棉花', '木棉', 'mukminfaa', 'muk min faa', 'kapok'],
  },
];

function normCompact(text: string): string {
  return String(text || '')
    .toLowerCase()
    .replace(/[\s，。！？、,.!?;:~～"'“”‘’（）()【】[\]\-_/]+/g, '')
    .trim();
}

function normLatin(text: string): string {
  return String(text || '')
    .toLowerCase()
    .replace(/[1-6]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i += 1) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

/**
 * Similarity score [0..1] between compact normalized input and a target gag phrase.
 * Guards short inputs & long unrelated sentences from inflated false matches.
 */
function phraseSimilarity(input: string, gag: string, baseWeight: number): number {
  if (!input || !gag) return 0;
  if (input === gag) return baseWeight;

  // Direct containment: high confidence, gently scaled if wrapped in a very long sentence
  if (gag.length >= 2 && input.includes(gag)) {
    const lengthPenalty = input.length > gag.length + 10 ? 0.06 : 0;
    return Math.max(0, baseWeight - 0.02 - lengthPenalty);
  }

  // Sliding-window edit similarity for ASR 1-char substitutions (e.g. 虾饺子 / 下胶子)
  const gLen = gag.length;
  if (gLen < 2 || input.length < 2) return 0;

  let bestEditSim = 0;
  const minW = Math.max(2, gLen - 1);
  const maxW = Math.min(input.length, gLen + 1);
  if (input.length <= gLen + 2) {
    const dist = levenshtein(input, gag);
    bestEditSim = 1 - dist / Math.max(input.length, gLen);
  } else {
    for (let w = minW; w <= maxW; w += 1) {
      for (let start = 0; start + w <= input.length; start += 1) {
        const slice = input.slice(start, start + w);
        const dist = levenshtein(slice, gag);
        const sim = 1 - dist / Math.max(w, gLen);
        if (sim > bestEditSim) bestEditSim = sim;
      }
    }
  }

  // Require at least 2 matching chars for 3+ char gags, or exact 2-char match for 2-char gags
  const gagSet = new Set(gag.split(''));
  let overlap = 0;
  for (const ch of new Set(input.split(''))) {
    if (gagSet.has(ch)) overlap += 1;
  }
  if (gLen === 2 && overlap < 2) {
    // 2-char gags (e.g. 收麦 / 两蚊 / 带货) must NOT trigger from 1 shared character alone!
    return 0;
  }
  if (gLen >= 3 && overlap < 2) {
    return 0;
  }

  return bestEditSim * baseWeight;
}

export interface MatchMishearOptions {
  chapterId?: 'ch1_dimsum' | 'ch2_market' | 'ch3_herbal' | string;
  targetCardId?: string;
  /** Restrict candidates strictly to current target word (default: true when targetCardId provided) */
  isolateByTargetCard?: boolean;
  /** Restrict candidates strictly to current chapter (default: true when chapterId provided) */
  restrictToChapter?: boolean;
  /** Optional custom threshold override (defaults to rule.threshold = 0.65) */
  minThreshold?: number;
}

/**
 * Evaluate whether `rawText` genuinely matches a calibrated Mishear CG scene
 * with confidence >= threshold (default 0.65).
 * When `targetCardId` is provided, strictly evaluates ONLY that word's own independent mishear group!
 * Returns `null` for silence, noise, unrelated speech, valid Cantonese, or low-confidence misses.
 */
export function matchMishearScene(
  rawText: string,
  options: MatchMishearOptions = {}
): MishearMatchResult | null {
  const compact = normCompact(rawText);
  const latin = normLatin(rawText);
  const latinCompact = latin.replace(/\s+/g, '');

  // Ignore empty, silence markers, or single-character noise
  if (compact.length < 2 || compact.includes('无声') || compact.includes('没听清')) {
    return null;
  }

  const isolateByWord = options.isolateByTargetCard ?? Boolean(options.targetCardId);
  const restrict = options.restrictToChapter ?? Boolean(options.chapterId);
  const candidates =
    isolateByWord && options.targetCardId
      ? MISHEAR_MATCH_RULES.filter((r) => r.cardId === options.targetCardId)
      : restrict && options.chapterId
        ? MISHEAR_MATCH_RULES.filter((r) => r.chapterId === options.chapterId)
        : MISHEAR_MATCH_RULES;

  let best: MishearMatchResult | null = null;

  for (const rule of candidates) {
    // Hard exclusion: if the player spoke the authentic Cantonese target phrase, score is 0!
    const hitNative = rule.excludeNative.some((nat) => {
      const nComp = normCompact(nat);
      return nComp.length >= 2 && (compact.includes(nComp) || latinCompact.includes(nComp));
    });
    if (hitNative) continue;

    let bestScore = 0;
    let bestPhrase = '';

    for (const gag of rule.exactGags) {
      const gComp = normCompact(gag);
      const s = phraseSimilarity(compact, gComp, 0.98);
      if (s > bestScore) {
        bestScore = s;
        bestPhrase = gag;
      }
    }

    for (const gag of rule.nearGags) {
      const gComp = normCompact(gag);
      const s = phraseSimilarity(compact, gComp, 0.84);
      if (s > bestScore) {
        bestScore = s;
        bestPhrase = gag;
      }
    }

    if (latinCompact.length >= 4) {
      for (const pg of rule.pinyinGags) {
        const pComp = normCompact(pg);
        const s = phraseSimilarity(latinCompact, pComp, 0.92);
        if (s > bestScore) {
          bestScore = s;
          bestPhrase = pg;
        }
      }
    }

    // Small contextual bonus (+0.04) ONLY if already a meaningful partial match (>= 0.55)
    if (bestScore >= 0.55 && options.targetCardId && rule.cardId === options.targetCardId) {
      bestScore = Math.min(1, bestScore + 0.04);
    }

    const effectiveThreshold = options.minThreshold ?? rule.threshold ?? MISHEAR_DEFAULT_THRESHOLD;
    if (bestScore >= effectiveThreshold && (!best || bestScore > best.confidence)) {
      best = {
        cardId: rule.cardId,
        chapterId: rule.chapterId,
        confidence: Number(bestScore.toFixed(3)),
        threshold: effectiveThreshold,
        matchedPhrase: bestPhrase,
        gagLabelZh: rule.gagLabelZh,
        gagLabelEn: rule.gagLabelEn,
      };
    }
  }

  return best;
}
