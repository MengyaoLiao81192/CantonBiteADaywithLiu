export type ZhihuTipCategory = 'dimsum' | 'market_lang' | 'herbal' | 'gba_travel';

export interface ZhihuTipHighlight {
  headingZh: string;
  headingEn: string;
  bodyZh: string;
  bodyEn: string;
}

export interface ZhihuTipEntry {
  id: string;
  category: ZhihuTipCategory;
  categoryZh: string;
  categoryEn: string;
  chapterId?: string;
  questionZh: string;
  questionEn: string;
  sourceBadgeZh: string;
  sourceBadgeEn: string;
  tagsZh: string[];
  tagsEn: string[];
  summaryZh: string;
  summaryEn: string;
  highlights: ZhihuTipHighlight[];
  consensusQuoteZh: string;
  consensusQuoteEn: string;
  relatedCardIds: string[];
  zhihuSearchQuery: string;
  zhihuUrl: string;
}

export const ZHIHU_TIP_CATEGORIES: Array<{
  id: 'all' | ZhihuTipCategory;
  labelZh: string;
  labelEn: string;
}> = [
  { id: 'all', labelZh: '全部锦囊', labelEn: 'All Digests' },
  { id: 'dimsum', labelZh: '早茶礼俗', labelEn: 'Dim Sum Lore' },
  { id: 'market_lang', labelZh: '街市与粤语', labelEn: 'Market & Yue' },
  { id: 'herbal', labelZh: '岭南本草', labelEn: 'Lingnan Herbs' },
  { id: 'gba_travel', labelZh: '湾区风物', labelEn: 'GBA Culture' },
];

export const ZHIHU_TIPS: ZhihuTipEntry[] = [
  {
    id: 'ZH_01',
    category: 'dimsum',
    categoryZh: '早茶礼俗',
    categoryEn: 'Dim Sum Lore',
    chapterId: 'ch1_dimsum',
    questionZh: '广式早茶倒茶时为什么要行「叩指礼」？不同辈分怎么敲才不失礼？',
    questionEn: 'Why do Cantonese diners tap fingers when poured tea, and how does etiquette vary by seniority?',
    sourceBadgeZh: '知乎民俗高赞整理',
    sourceBadgeEn: 'Zhihu Etiquette Digest',
    tagsZh: ['叩指礼', '广府茶文化', '一盅两件'],
    tagsEn: ['Finger-Tap Etiquette', 'Tea Culture', 'Yum Cha'],
    summaryZh:
      '茶楼人声鼎沸，别人斟茶时轻叩桌面两三下，既不打断谈话，又能表达诚挚谢意；背后还藏着「以指代跪」的清代典故与辈分分寸。',
    summaryEn:
      'In bustling teahouses, tapping the table thanks the pourer without interrupting conversation—rooted in a Qing-era bow-by-hand legend and subtle seniority rules.',
    highlights: [
      {
        headingZh: '典故渊源：以指代跪的「屈指叩首」',
        headingEn: 'Origin: Fingers Standing In for a Bow',
        bodyZh:
          '知乎高赞回答普遍提到乾隆微服南巡的民间传说：皇帝亲手给随臣斟茶，随臣不便在茶肆行叩拜大礼暴露身份，便曲起手指轻敲桌面，以指节代膝盖行礼。久而久之演变为岭南茶楼通用谢礼。',
        bodyEn:
          'Popular Zhihu threads recount the Qianlong incognito-tour legend: unable to kneel in public when the Emperor poured tea, courtiers bent their fingers to tap the table as a discreet bow.',
      },
      {
        headingZh: '辈分分寸：单指、双指与五指握拳',
        headingEn: 'Seniority Rules: One, Two, or Five Fingers',
        bodyZh:
          '现代茶楼最实用的是三档手势：晚辈谢长辈常用五指并拢轻握拳敲桌面（五体投地之意）；平辈互谢用食指与中指并拢轻叩两三下；长辈谢晚辈或茶客谢茶童，只用食指或中指单指轻点一下即可。',
        bodyEn:
          'Practical etiquette uses three tiers: five curled fingers from juniors to elders, index-and-middle fingers for peers, and a single-finger tap from elders to juniors or servers.',
      },
      {
        headingZh: '老广实战贴士：壶盖半掀是「续水暗语」',
        headingEn: 'Local Tip: Propping the Lid Signals a Refill',
        bodyZh:
          '除了叩指礼，茶壶没水时不必高声吆喝，只需把壶盖轻轻半掀或斜靠在壶口边，走堂师傅一眼就会提着大铜壶过来免费添滚水。',
        bodyEn:
          'Need hot water? Simply prop the teapot lid slightly ajar—teahouse servers spot it immediately and bring a kettle without a word.',
      },
    ],
    consensusQuoteZh:
      '「高赞共识：叩指礼本质是把繁复礼数化进市井烟火里——安静、克制，又极有人情味。」',
    consensusQuoteEn:
      '"Top takeaway: finger tapping distills formal respect into a quiet, warm everyday teahouse gesture."',
    relatedCardIds: ['C1_04', 'C1_05'],
    zhihuSearchQuery: '广东 饮早茶 叩指礼 由来 辈分 怎么敲',
    zhihuUrl: 'https://www.zhihu.com/search?type=content&q=%E5%B9%BF%E4%B8%9C+%E9%A5%AE%E6%97%A9%E8%8C%B6+%E5%8F%A9%E6%8C%87%E7%A4%BC+%E7%94%B1%E6%9D%A5',
  },
  {
    id: 'ZH_02',
    category: 'dimsum',
    categoryZh: '早茶礼俗',
    categoryEn: 'Dim Sum Lore',
    chapterId: 'ch1_dimsum',
    questionZh: '为什么说「虾饺十三道褶」是检验广式点心师傅功力的硬标尺？',
    questionEn: 'Why is the "13-pleat Har Gow" considered the ultimate benchmark of a dim sum master?',
    sourceBadgeZh: '知乎美食科学整理',
    sourceBadgeEn: 'Zhihu Culinary Science',
    tagsZh: ['虾饺皇', '澄面工艺', '广式点心'],
    tagsEn: ['Har Gow', 'Wheat Starch Dough', 'Dim Sum Craft'],
    summaryZh:
      '虾饺皮不含面筋却要薄如蝉翼、蒸熟不破；十三道弯梳褶不只是为了好看，更是为鲜虾受热膨胀和锁住汁水留出立体空间。',
    summaryEn:
      'Gluten-free wheat starch skin must stay translucent yet unbroken; 13 comb-shaped pleats are structural engineering that locks in broth and gives shrimp room to expand.',
    highlights: [
      {
        headingZh: '无筋奇迹：沸水烫澄面配生粉的「生熟浆」',
        headingEn: 'Gluten-Free Engineering: Scalded Wheat Starch',
        bodyZh:
          '虾饺皮不用普通面粉，而是用去掉面筋的小麦澄面加马铃薯生粉，以 100°C 沸水冲烫糊化，再用拍皮刀一按一抹拍成圆片。比例差一点，蒸出来不是发硬发白就是一夹就烂。',
        bodyEn:
          'Using gluten-free wheat starch and potato starch scalded with boiling water, masters press thin skins with a flat cleaver—any misstep turns the wrapper opaque or fragile.',
      },
      {
        headingZh: '十三道褶的力学：立得住、撑得开、锁鲜汁',
        headingEn: 'The Physics of 13 Pleats',
        bodyZh:
          '知乎点心从业者答主指出，12 到 13 道褶让虾饺呈「弯梳形」，底部稳站笼屉不粘纸，上半部呈弧形拱起，刚好包住鲜虾仁、爽脆竹笋丝与少许猪肥膘融化后的清甜汤汁。',
        bodyEn:
          'Culinary pros on Zhihu note that 12–13 pleats form a crescent "comb" that stands upright without tearing while creating an airy dome for shrimp, bamboo shoots, and savory juices.',
      },
      {
        headingZh: '老广验收标准：皮糯、笋脆、虾弹、隐现淡红',
        headingEn: 'Tasting Checklist: Translucent Pink & Crisp Snap',
        bodyZh:
          '真正靓的虾饺出笼时透过晶莹澄面能隐约看见虾肉的绯红色，一口咬下先柔韧、再爽脆，绝不能靠过量碱水做出虚假的胶质感。',
        bodyEn:
          'A top-tier Har Gow reveals a faint rosy blush of shrimp through crystal skin, delivering tender skin, crisp bamboo, and bouncy prawn without excess alkaline bite.',
      },
    ],
    consensusQuoteZh:
      '「高赞共识：点心楼好不好吃，先叫一笼虾饺皇——皮不破、褶不断、不粘蒸笼纸，基本就稳了八成。」',
    consensusQuoteEn:
      '"Top takeaway: judge any dim sum house by its Har Gow—intact translucent pleats that lift cleanly off the steamer mean real kitchen mastery."',
    relatedCardIds: ['C1_01', 'C1_02'],
    zhihuSearchQuery: '广式 虾饺 十三道褶 澄面 为什么 考验 师傅功力',
    zhihuUrl: 'https://www.zhihu.com/search?type=content&q=%E5%B9%BF%E5%BC%8F+%E8%99%BE%E9%A5%BA+%E5%8D%81%E4%B8%89%E9%81%93%E8%A4%B6+%E6%BE%84%E9%9D%A2',
  },
  {
    id: 'ZH_03',
    category: 'dimsum',
    categoryZh: '早茶礼俗',
    categoryEn: 'Dim Sum Lore',
    chapterId: 'ch1_dimsum',
    questionZh: '广式布拉肠粉和潮汕抽屉肠粉，究竟是两种怎样的「米浆美学」？',
    questionEn: 'How do Cantonese cloth-pulled Cheung Fun and Chaoshan drawer rice rolls embody two distinct aesthetics?',
    sourceBadgeZh: '知乎风味对比整理',
    sourceBadgeEn: 'Zhihu Regional Flavor',
    tagsZh: ['布拉肠粉', '抽屉肠粉', '广府与潮汕'],
    tagsEn: ['Cloth-Pulled', 'Chaoshan Roll', 'Rice Batter'],
    summaryZh:
      '同样叫肠粉，在知乎美食区常年引发「神仙打架」：广式布拉肠粉做的是「减法」，追求薄滑爽口；潮汕肠粉做的是「加法」，堆满海鲜与浓郁酱汁。',
    summaryEn:
      'A perennial Zhihu culinary debate: Cantonese cloth-pulled Cheung Fun practices minimalism (silky thin skin & sweet soy), while Chaoshan rolls embrace maximalist fillings and rich sauces.',
    highlights: [
      {
        headingZh: '广式布拉肠：棉布透汽做「减法」，极致的爽滑弹',
        headingEn: 'Cantonese Cloth-Pulled: Steamed Minimalism',
        bodyZh:
          '用隔年粘米浆按比例兑入澄面与玉米淀粉，倒在绷紧的细密棉布上猛火急蒸。棉布能吸走多余冷凝水，拉出来的粉皮薄而透亮、带淡淡米香，配葱花鲜虾或牛肉，只淋一勺熬煮过的微甜头抽豉油。',
        bodyEn:
          'Aged rice batter blended with starch steams over taut cotton cloth that wicks away excess condensation, yielding glossy, bouncy sheets dressed only in fragrant sweet soy.',
      },
      {
        headingZh: '潮汕抽屉肠：纯米浆做「加法」，一口海鲜聚宝盆',
        headingEn: 'Chaoshan Drawer Roll: Abundant Treasure Parcel',
        bodyZh:
          '潮汕肠粉主打高含米量米浆配不锈钢抽屉，馅料极尽丰盛：生蚝、虾仁、猪肉糜、鸡蛋、豆芽、生菜与萝卜干统统包进去，出锅淋上蒜头油、卤汁甚至普宁风味花生芝麻酱，层次厚重。',
        bodyEn:
          'Steamed in metal trays with pure rice batter, Chaoshan rolls pack oysters, shrimp, pork, egg, sprouts, and pickled radish, finished with garlic oil, braised gravy, or peanut-sesame sauce.',
      },
      {
        headingZh: '隐藏第三派：罗定皱纱鱼腐肠与西关猪肠粉',
        headingEn: 'Bonus Fact: Plain Rolled "Pig-Intestine" Style',
        bodyZh:
          '知乎考据党补充，最古早的「猪肠粉」其实不包馅，是把蒸好的白米粉卷成长条剪段，因其外形酷似猪肠得名，蘸甜酱、辣酱、芝麻油与白芝麻，是几代老广的街头童年记忆。',
        bodyEn:
          'Food historians note the original "Cheung Fun" had no filling—plain rolled rice sheets snipped into bite-sized tubes dipped in hoisin, sesame oil, and toasted sesame.',
      },
    ],
    consensusQuoteZh:
      '「高赞共识：没有谁正宗谁山寨——早茶配普洱吃广式布拉肠的清雅，宵夜档大口炫潮汕肠粉的满足，广东人全都要！」',
    consensusQuoteEn:
      '"Top takeaway: both shine in their own arena—silky Cantonese rolls for morning tea, loaded Chaoshan parcels for hearty supper."',
    relatedCardIds: ['C1_07', 'C1_06', 'C1_08'],
    zhihuSearchQuery: '广式 布拉肠粉 潮汕 抽屉肠粉 区别 米浆',
    zhihuUrl: 'https://www.zhihu.com/search?type=content&q=%E5%B9%BF%E5%BC%8F+%E5%B8%83%E6%8B%89%E8%82%A0%E7%B2%89+%E6%BD%AE%E6%B1%95+%E8%82%A0%E7%B2%89+%E5%8C%BA%E5%88%AB',
  },
  {
    id: 'ZH_04',
    category: 'market_lang',
    categoryZh: '街市与粤语',
    categoryEn: 'Market & Yue',
    chapterId: 'ch2_market',
    questionZh: '在广东菜市场买菜为什么喊一声「搭条葱」真能白送？南北买菜差异有多大？',
    questionEn: 'Why do Guangdong market vendors happily toss in free scallions when you ask "Daap tiu cung"?',
    sourceBadgeZh: '知乎市井文化整理',
    sourceBadgeEn: 'Zhihu Street Culture',
    tagsZh: ['搭条葱', '广府街市', '南北差异'],
    tagsEn: ['Free Scallion', 'Wet Market', 'North vs South'],
    summaryZh:
      '知乎上「南北买菜体验差异」常年爆火：广东街市按顿精买，买两根排骨也能斩成小块，结账时随口问一句「老板搭条葱得唔得」，十有八九附赠香葱芫荽。',
    summaryEn:
      'A classic Zhihu North-vs-South thread: Guangdong markets cater to fresh single-meal portions, meticulous prep, and the warm custom of throwing in a complimentary sprig of scallion.',
    highlights: [
      {
        headingZh: '粤语「搭」字精髓：顺手捎带的人情味',
        headingEn: 'The Meaning of "Daap" (Toss Along)',
        bodyZh:
          '在粤语里，「搭」除了搭车，还有「顺带搭送、凑个彩头」的意思。菜档阿妈把小葱、芫荽（香菜）扎成迷你配料束放在秤旁，买完主菜顺手搭一棵，成本几毛钱却能留住十年回头客。',
        bodyEn:
          'In Cantonese, "daap" means tossing in a small extra for goodwill. Vendors keep tiny bundles of scallions and cilantro by the scale—pennies in cost, priceless for loyal regulars.',
      },
      {
        headingZh: '精致「一顿饭哲学」：连削皮切丝都包办',
        headingEn: 'Single-Meal Freshness & Prep Service',
        bodyZh:
          '知乎外地网友分享最震撼的广东街市体验：可以只买半根玉米、两朵香菇、十块钱烧肉；鱼档能按清蒸或滚汤帮你起片去骨，玉米甚至能现场剥粒，核心是岭南气候湿热、讲究食材「当餐现买现吃」。',
        bodyEn:
          'Visitors marvel that you can buy half a corn cob or two mushrooms, with fishmongers filleting to order—driven by humid southern weather favoring ultra-fresh, single-meal shopping.',
      },
      {
        headingZh: '街市黄金礼仪：先赞一句再开声',
        headingEn: 'Market Etiquette: Compliment First',
        bodyZh:
          '喊一句「靓姐今日啲菜心好嫩啵，顺手搭条葱唔该」，比生硬讨价还价管用十倍——广东街市最看重彼此给足「好意头」与体面。',
        bodyEn:
          'Praising the greens ("Auntie, your choy sum looks super tender today!") before asking for a free scallion works wonders in Cantonese market culture.',
      },
    ],
    consensusQuoteZh:
      '「高赞共识：那根免费的香葱，搭的不是菜价，而是广东街市延续了几十年的邻里温度。」',
    consensusQuoteEn:
      '"Top takeaway: that complimentary scallion isn\'t about saving dimes—it\'s the living warmth of neighborhood trust."',
    relatedCardIds: ['C2_03', 'C2_02', 'C2_04'],
    zhihuSearchQuery: '广东 菜市场 买菜 搭条葱 送葱 南北差异',
    zhihuUrl: 'https://www.zhihu.com/search?type=content&q=%E5%B9%BF%E4%B8%9C+%E8%8F%9C%E5%B8%82%E5%9C%BA+%E6%90%AD%E6%9D%A1%E8%91%B1+%E9%80%81%E8%91%B1',
  },
  {
    id: 'ZH_05',
    category: 'market_lang',
    categoryZh: '街市与粤语',
    categoryEn: 'Market & Yue',
    chapterId: 'ch2_market',
    questionZh: '为什么去广东每天被喊几十声「靓仔 / 靓女」？这背后有什么市井心理？',
    questionEn: 'Why does everyone in Guangdong get called "Leng-zai" or "Leng-neoi" dozens of times a day?',
    sourceBadgeZh: '知乎语言社会学整理',
    sourceBadgeEn: 'Zhihu Sociolinguistics',
    tagsZh: ['靓仔靓女', '广东称呼', '人情松弛感'],
    tagsEn: ['Leng-zai', 'Social Address', 'Cantonese Warmth'],
    summaryZh:
      '从菜市场大叔到茶楼点心姐，上至八十阿公下至三岁小孩统统都是「靓仔 / 靓女」——知乎高赞拆解了这句万能敬称如何消解陌生人社交防备。',
    summaryEn:
      'From toddlers to octogenarians, everyone is "handsome" or "pretty" in Guangdong—Zhihu linguists explain how this universal honorific dissolves urban awkwardness.',
    highlights: [
      {
        headingZh: '去年龄化的「零踩雷」社交润滑剂',
        headingEn: 'Age-Free, Zero-Awkwardness Greeting',
        bodyZh:
          '叫「大哥大姐」怕把人叫老，叫「同志、先生」又太疏离。广东人把「靓仔 / 靓女」泛化为通用礼貌称呼，既避开了猜测对方年龄的尴尬，又顺手送出一句无成本的情绪价值。',
        bodyEn:
          'Avoids guessing someone\'s age or sounding overly formal—turning a quick street interaction into a friendly micro-compliment.',
      },
      {
        headingZh: '粤语里的「靓」不止外貌，更是状态好、品质佳',
        headingEn: '"Leng" Means Quality & Good Energy',
        bodyZh:
          '在广东话里，汤熬得好叫「靓汤」，菜新鲜叫「靓菜」，茶叶好叫「靓茶」，声音清亮叫「把声好靓」。喊你「靓仔 / 靓女」，本质是祝你精神爽利、今日顺心。',
        bodyEn:
          'In Cantonese, "leng" praises great soup, crisp greens, and clear voices alike—calling you "leng-zai" wishes you good spirits and a bright day.',
      },
      {
        headingZh: '实用区分：老板喊你「靓仔/靓女」，你买菜无论男女喊「老板 / 老细」',
        headingEn: 'Practical Tip: Call Any Market Vendor "Boss (Laoban / Lou-sai)"',
        bodyZh:
          '知乎老广补充了一个常被游客搞混的细节：通常是店家、摊主招呼客人叫「靓仔 / 靓女」；而我们去菜市场买菜喊摊主时，无论男女一律喊一声「老板」或粤语「老细（lou5 sai3）」最地道自然！',
        bodyEn:
          'A key local nuance: vendors greet shoppers as "Leng-zai/Leng-neoi," while shoppers buying groceries address any stall owner—male or female—simply as "Boss" (Laoban / Lou-sai)!',
      },
    ],
    consensusQuoteZh:
      '「高赞共识：当你走出广州南站听见第一声『靓仔去边度呀』，你的广东治愈之旅就正式开机了。」',
    consensusQuoteEn:
      '"Top takeaway: the moment you hear your first \'Leng-zai!\' outside Guangzhou South Station, Guangdong hospitality officially begins."',
    relatedCardIds: ['C2_01', 'C2_05'],
    zhihuSearchQuery: '为什么 广东人 喜欢 叫 靓仔 靓女 称呼 文化',
    zhihuUrl: 'https://www.zhihu.com/search?type=content&q=%E4%B8%BA%E4%BB%80%E4%B9%88+%E5%B9%BF%E4%B8%9C%E4%BA%BA+%E9%9D%93%E4%BB%94+%E9%9D%93%E5%A5%B3',
  },
  {
    id: 'ZH_06',
    category: 'market_lang',
    categoryZh: '街市与粤语',
    categoryEn: 'Market & Yue',
    chapterId: 'ch2_market',
    questionZh: '为什么粤语常被称为「古汉语活化石」？入声韵尾和「食咗饭未」藏着什么渊源？',
    questionEn: 'Why is Cantonese called a "living fossil of Middle Chinese," and what hides inside entering tones and "Sik zo faan mei?"',
    sourceBadgeZh: '知乎汉语音韵整理',
    sourceBadgeEn: 'Zhihu Phonology Digest',
    tagsZh: ['古汉语入声', '粤语九声六调', '食咗饭未'],
    tagsEn: ['Entering Tones', 'Middle Chinese', 'Cantonese Grammar'],
    summaryZh:
      '用粤语读唐诗宋词常常比普通话更押韵，日常口语里的「食、行、走、寻日」更是直接沿用自唐宋文言；连问候语「食咗饭未」都留着古老的农耕温情。',
    summaryEn:
      'Tang poems often rhyme tighter in Cantonese thanks to preserved -p/-t/-k checked codas and classical vocabulary, while "Have you eaten?" carries centuries of agrarian care.',
    highlights: [
      {
        headingZh: '完整保留中古汉语 -p / -t / -k 入声韵尾',
        headingEn: 'Preserved -p / -t / -k Checked Codas',
        bodyZh:
          '知乎音韵学高赞指出，普通话已将中古入声派入平上去三声，而粤语仍保留短促急收的塞音韵尾（如「湿 sap1」「热 jit6」「食 sik6」）。因此用粤语念岳飞《满江红》「烈、歇、切、雪」等入声韵，铿锵节奏感瞬间拉满。',
        bodyEn:
          'Unlike Mandarin, Cantonese retains short checked endings (-p/-t/-k in words like "sap" damp, "jit" hot, "sik" eat), restoring the crisp rhythmic punch of classical Tang and Song poetry.',
      },
      {
        headingZh: '日常词汇直通文言：走是跑、食是吃、寻日是昨天',
        headingEn: 'Classical Verbs Alive in Daily Speech',
        bodyZh:
          '《礼记》与唐诗里的单音节词在粤语街巷里天天在用：走路叫「行（haang4）」，奔跑才叫「走（zau2）」，喝茶叫「饮茶」，吃东西叫「食嘢」，昨天叫「寻日（cam4 jat6）」，锅叫「镬（wok6）」。',
        bodyEn:
          'Everyday Cantonese still uses classical roots: "haang" (walk), "zau" (run), "jam" (drink), "sik" (eat), "cam-jat" (yesterday), and "wok" (cauldron/pan).',
      },
      {
        headingZh: '「食咗饭未」与体貌助词「咗」的温情问候',
        headingEn: '"Sik Zo Faan Mei?": Grammar & Warmth',
        bodyZh:
          '「咗（zo2）」相当于普通话完成体「了」，「未（mei6）」表「还没有」。在岭南人看来，见面不问薪水业绩，先问「食咗饭未」——人活着能好好吃上一顿饭，本身就是千般好。',
        bodyEn:
          '"Zo" marks completed action and "mei" asks "not yet?" Greeting neighbors with "Have you eaten?" reflects a grounded belief that sharing a good meal is life\'s deepest blessing.',
      },
    ],
    consensusQuoteZh:
      '「高赞共识：粤语并不是『奇怪的方言』，它是一条把唐宋音律与人间烟火一路流淌至今的文化大河。」',
    consensusQuoteEn:
      '"Top takeaway: Cantonese carries the cadence of Tang-Song poetry straight into today\'s teahouses and wet markets."',
    relatedCardIds: ['C1_04', 'C2_02', 'C3_01'],
    zhihuSearchQuery: '粤语 古汉语 活化石 入声 唐诗 押韵 食咗饭未',
    zhihuUrl: 'https://www.zhihu.com/search?type=content&q=%E7%B2%A4%E8%AF%AD+%E5%8F%A4%E6%B1%89%E8%AF%AD+%E6%B4%BB%E5%8C%96%E7%9F%B3+%E5%85%A5%E5%A3%B0',
  },
  {
    id: 'ZH_07',
    category: 'herbal',
    categoryZh: '岭南本草',
    categoryEn: 'Lingnan Herbs',
    chapterId: 'ch3_herbal',
    questionZh: '为什么广东人对「凉茶」和「老火靓汤」有这么深的执念？夏桑菊与廿四味有何区别？',
    questionEn: 'Why are Cantonese people devoted to herbal tea and slow-simmered soup, and how do Xia Sang Ju and 24-Herb Tea differ?',
    sourceBadgeZh: '知乎岭南养生整理',
    sourceBadgeEn: 'Zhihu Lingnan Wellness',
    tagsZh: ['广东凉茶非遗', '夏桑菊', '廿四味'],
    tagsEn: ['Herbal Tea ICH', 'Xia Sang Ju', '24-Herb Tea'],
    summaryZh:
      '岭南气候长夏湿热，外感暑湿与熬夜上火极易叠加；知乎中医科普指出，广东凉茶并非茶树叶，而是国家级非遗「药食同源」本草煎剂，且分温和派与猛药派。',
    summaryEn:
      'In Guangdong\'s long humid summers, "leung caa" (national intangible heritage herbal decoctions—not actual tea leaves) range from gentle daily refreshers to heavy-duty bitter brews.',
    highlights: [
      {
        headingZh: '气候密码：为什么岭南离不开「祛湿」与「降火」',
        headingEn: 'Climate Logic: Humid Subtropical Balance',
        bodyZh:
          '广东濒海多雨、回南天潮湿闷热，人容易头重倦怠、喉干口苦（老广统称「湿热」或「热气」）。于是顺应四时发展出「春夏祛湿清热、秋冬润燥滋阴」的老火汤与凉茶体系。',
        bodyEn:
          'Coastal humidity and damp springs easily cause sluggishness and throat dryness ("heatiness"), inspiring seasonal herbal soups and cooling infusions.',
      },
      {
        headingZh: '入门温和派 vs 硬核重手派：别一上来就挑战廿四味',
        headingEn: 'Gentle vs Heavyweight: Know Before You Sip',
        bodyZh:
          '夏桑菊（夏枯草、桑叶、野菊花）和竹蔗茅根水微甘清润，适合轻微熬夜、屏幕用眼过度；而癍痧与廿四味集结二十余味苦寒草药，苦到直冲天灵盖，通常只在严重积热实火时对症饮用。',
        bodyEn:
          'Xia Sang Ju (prunella, mulberry leaf, chrysanthemum) and sugar-cane imperata are mildly sweet for light fatigue; 24-Herb Tea and Ban Sha are intensely bitter remedies reserved for heavy heatiness.',
      },
      {
        headingZh: '知乎理性提醒：凉茶不是饮料，虚寒体质要忌口',
        headingEn: 'Balanced Note: Respect Your Constitution',
        bodyZh:
          '知乎医生答主特别强调，苦寒凉茶切忌当日常饮料天天灌；手脚冰凉、脾胃虚寒者更适合温和的陈皮红豆沙或淮山排骨汤。',
        bodyEn:
          'Medical contributors remind readers not to guzzle bitter herbal brews daily—those with cold constitutions fare better with aged tangerine peel or yam pork soup.',
      },
    ],
    consensusQuoteZh:
      '「高赞共识：外地朋友第一次喝廿四味怀疑人生，喝完第二天喉咙不痛了，才懂老广说的『苦尽甘来』。」',
    consensusQuoteEn:
      '"Top takeaway: newcomers gasp at their first cup of 24-Herb Tea—until their sore throat vanishes the next morning."',
    relatedCardIds: ['C3_01', 'C3_02', 'C3_03'],
    zhihuSearchQuery: '广东 凉茶 廿四味 夏桑菊 区别 祛湿 原理',
    zhihuUrl: 'https://www.zhihu.com/search?type=content&q=%E5%B9%BF%E4%B8%9C+%E5%87%89%E8%8C%B6+%E5%BB%BF%E5%9B%9B%E5%91%B3+%E5%A4%8F%E6%A1%91%E8%8F%8A',
  },
  {
    id: 'ZH_08',
    category: 'herbal',
    categoryZh: '岭南本草',
    categoryEn: 'Lingnan Herbs',
    chapterId: 'ch3_herbal',
    questionZh: '为什么广东人春天总在树下捡木棉花晒干？「五花茶」到底是哪五种花？',
    questionEn: 'Why do locals collect fallen red kapok blossoms every spring, and which five flowers make Five-Flower Tea?',
    sourceBadgeZh: '知乎本草民俗整理',
    sourceBadgeEn: 'Zhihu Botanical Lore',
    tagsZh: ['木棉花', '英雄花', '广东五花茶'],
    tagsEn: ['Kapok Flower', 'Hero Flower', 'Five-Flower Tea'],
    summaryZh:
      '每年三四月广州街头红棉坠地，阿公阿婆提篮捡花并非闲情逸致，而是遵循岭南「春祛湿」古法——晒干的木棉花正是老火祛湿汤与经典五花茶的灵魂主角。',
    summaryEn:
      'Every March and April in Guangzhou, locals gather fallen crimson kapok flowers to sun-dry—a spring anti-dampness ritual and key ingredient in Cantonese Five-Flower Tea.',
    highlights: [
      {
        headingZh: '广州「英雄花」：既是市花，也是天然祛湿宝藏',
        headingEn: 'Guangzhou\'s City Flower & Dampness Buster',
        bodyZh:
          '木棉树干笔直挺拔、花落时整朵完整坠地不萎靡，故称「英雄花」。干木棉花性凉味甘淡，归大肠经，老广春天常配薏米、赤小豆、陈皮与猪骨煲汤，帮身体扫清回南天的粘腻湿气。',
        bodyEn:
          'Known as the "Hero Flower" because blossoms drop whole in full crimson bloom, dried kapok is gently cooling and paired with coix seed, red adzuki beans, and tangerine peel against spring damp.',
      },
      {
        headingZh: '经典「五花茶」配方：五朵干花各司其职',
        headingEn: 'Inside Classic Five-Flower Tea',
        bodyZh:
          '知乎本草回答整理了最常见的岭南五花组合：木棉花（清热利湿）、鸡蛋花（润肺解暑）、金银花（清热解毒）、杭菊花（清肝明目）、槐花或葛花（凉血解郁），有时还会加一点绵茵陈增效。',
        bodyEn:
          'Classic recipes unite kapok (dampness), frangipani (summer heat), honeysuckle (soothing), chrysanthemum (bright eyes), and sophora/kudzu flower for a balanced amber infusion.',
      },
      {
        headingZh: '晒花避坑指南：捡新鲜花朵、切忌马路尾气污染',
        headingEn: 'Practical Tip: Pick Clean, Sun-Dry Thoroughly',
        bodyZh:
          '知乎生活达人提醒，路边机动车道旁掉落的木棉花易沾尾气灰尘，而且花蕊易发霉，真正入汤建议挑选公园干净落花彻底暴晒至脆干，或直接到正规中药铺购买炮制好的干木棉花。',
        bodyEn:
          'Avoid blossoms dropped next to heavy traffic and dry them completely to prevent mold—or pick up properly cured blossoms from a neighborhood herbal apothecary.',
      },
    ],
    consensusQuoteZh:
      '「高赞共识：别的城市春天在赏花拍照，广东人春天一边赏花一边已经想好怎么煲汤了！」',
    consensusQuoteEn:
      '"Top takeaway: while other cities photograph spring blossoms, Guangdong locals admire them while planning tonight\'s soup pot!"',
    relatedCardIds: ['C3_08', 'C3_09', 'C3_10'],
    zhihuSearchQuery: '广东人 捡 木棉花 晒干 煲汤 五花茶 哪五种花',
    zhihuUrl: 'https://www.zhihu.com/search?type=content&q=%E5%B9%BF%E4%B8%9C%E4%BA%BA+%E6%9C%A8%E6%A3%89%E8%8A%B1+%E4%BA%94%E8%8A%B1%E8%8C%B6',
  },
  {
    id: 'ZH_09',
    category: 'herbal',
    categoryZh: '岭南本草',
    categoryEn: 'Lingnan Herbs',
    chapterId: 'ch3_herbal',
    questionZh: '为什么广东老凉茶铺讲究「把脉配药、砂锅现熬」？苦口回甘的中医逻辑是什么？',
    questionEn: 'Why do old Cantonese herbal shops insist on pulse-checked blends and clay-pot decoctions?',
    sourceBadgeZh: '知乎中医药文化整理',
    sourceBadgeEn: 'Zhihu TCM Craft',
    tagsZh: ['百子柜', '君臣佐使', '先苦后甘'],
    tagsEn: ['Apothecary Chest', 'Herbal Pairing', 'Bitter-to-Sweet'],
    summaryZh:
      '走进西关老街的凉茶铺，满墙百子柜与咕嘟作响的瓦煲极具仪式感：这并非玄学，而是传统「辨证施治」的个性化配伍，连最后塞进嘴里的陈皮梅都是巧思。',
    summaryEn:
      'Walls of wooden apothecary drawers and bubbling clay pots aren\'t mere nostalgia—they embody personalized herbal pairing, topped off with a sweet dried plum to transform bitterness.',
    highlights: [
      {
        headingZh: '不是千人一方：看舌苔、问作息的对症加减',
        headingEn: 'Tailored Blends Over One-Size-Fits-All',
        bodyZh:
          '老牌凉茶铺师傅往往会先问你「系咪熬夜多、喉咙干定系胃口差」，再决定多抓一把罗汉果润喉，还是添一点绵茵陈、淡竹叶清湿热，这就是街巷版「辨证施治」。',
        bodyEn:
          'Veteran herbalists ask about late nights, dry throats, or heavy fatigue before balancing monk fruit, wormwood, or bamboo leaf for your exact state.',
      },
      {
        headingZh: '为什么用瓦煲砂锅？慢热稳温不与药材起反应',
        headingEn: 'Why Earthenware Clay Pots Matter',
        bodyZh:
          '知乎中药炮制答主解释，铁锅铝锅中的金属离子容易与本草里的鞣质、黄酮类成分发生反应变色减效；陶瓷砂锅化学性质稳定、保温均匀，先武火煮沸再文火慢煎，有效成分释放最充分。',
        bodyEn:
          'Unlike reactive metal pots that bind herbal tannins, earthenware heats evenly and stays chemically inert—first brisk boil, then gentle simmer.',
      },
      {
        headingZh: '灵魂收尾：那颗「送苦」的陈皮梅或话梅',
        headingEn: 'The Magic Chaser: Aged Tangerine Plum',
        bodyZh:
          '喝完苦茶立刻含一颗陈皮梅，酸咸生津与舌根苦味产生味觉对比效应，瞬间激发出清甜回甘——这也是老广从小喝凉茶最期待的小奖励。',
        bodyEn:
          'Popping a tangy tangerine-peel plum right after a bitter gulp triggers salivary contrast, turning bitterness into a lingering sweet aftertaste.',
      },
    ],
    consensusQuoteZh:
      '「高赞共识：凉茶铺门口那碗冒着热气的黑茶配一颗酸甜话梅，是广东人最朴素的『街头急诊室』。」',
    consensusQuoteEn:
      '"Top takeaway: a steaming bowl of dark herbal tea plus one tangy plum is Guangdong\'s humblest street-corner wellness clinic."',
    relatedCardIds: ['C3_04', 'C3_05', 'C3_06', 'C3_07'],
    zhihuSearchQuery: '广东 老凉茶铺 砂锅 煎药 原理 话梅 送苦',
    zhihuUrl: 'https://www.zhihu.com/search?type=content&q=%E5%B9%BF%E4%B8%9C+%E5%87%89%E8%8C%B6%E9%93%BA+%E7%A0%82%E9%94%85+%E5%8E%9F%E7%90%86',
  },
  {
    id: 'ZH_10',
    category: 'gba_travel',
    categoryZh: '湾区风物',
    categoryEn: 'GBA Culture',
    questionZh: '为什么深圳蓝白校服能火遍大湾区、甚至上大学和出国还在穿？',
    questionEn: 'Why did Shenzhen\'s blue-and-white school uniform become a beloved Greater Bay Area icon worn well into adulthood?',
    sourceBadgeZh: '知乎湾区生活高赞整理',
    sourceBadgeEn: 'Zhihu GBA Lifestyle',
    tagsZh: ['深圳校服', '大湾区青春', '松弛感穿搭'],
    tagsEn: ['Shenzhen Uniform', 'GBA Youth', 'Comfort Design'],
    summaryZh:
      '全城统一款式、十几块钱一条的深圳蓝白校服，不仅被英国 V&A 博物馆收藏，更在知乎被称为「地球上最舒服的睡衣、运动服与校友暗号」。',
    summaryEn:
      'Collected by London\'s V&A Museum, Shenzhen\'s city-wide blue-and-white uniform is celebrated on Zhihu as the ultimate loungewear, sportswear, and instant alumni beacon worldwide.',
    highlights: [
      {
        headingZh: '全城统一设计：消弭校际攀比的平等符号',
        headingEn: 'City-Wide Equality Since 2002',
        bodyZh:
          '2002 年起深圳全市中小学统一采用蓝白、藏青运动款校服，不按重点校与普通校区分版型。知乎校友感慨，无论家境如何，穿上同一套校服走在深南大道上，大家都是平等奔跑的少年。',
        bodyEn:
          'Adopted city-wide in 2002 across every school regardless of tier, the uniform erased status gaps and forged a shared city identity.',
      },
      {
        headingZh: '极致实用主义：透气、耐造、口袋能装半个世界',
        headingEn: 'Hyper-Practical Subtropical Engineering',
        bodyZh:
          '针对华南湿热气候，夏装采用轻薄高支棉涤速干面料，冬装宽松防风、裤脚微收，价格亲民到各大超市便利店都能单件补买，难怪毕业十年仍被当成居家与夜跑神装。',
        bodyEn:
          'Breathable quick-dry summer fabric, relaxed wind-resistant winter tracksuits, and supermarket availability at budget prices make graduates wear them for a decade.',
      },
      {
        headingZh: '走出国门的「湾区认亲密码」',
        headingEn: 'A Global Alumni Secret Handshake',
        bodyZh:
          '在海外大学图书馆或机场看见有人穿着那条经典蓝白杠校裤，根本不用开口问——眼神一对，十有八九能直接用一句粤语或「你哪个区毕业的」秒速破冰。',
        bodyEn:
          'Spot those signature blue-and-white side stripes in an overseas campus library and you\'ve almost certainly found a fellow Greater Bay Area local.',
      },
    ],
    consensusQuoteZh:
      '「高赞共识：你可以离开深圳，但行李箱角落里永远会有一条洗得发软的深圳校裤。」',
    consensusQuoteEn:
      '"Top takeaway: you can leave Shenzhen, yet a well-worn pair of Shenzhen uniform pants always stays in your suitcase."',
    relatedCardIds: ['C2_01'],
    zhihuSearchQuery: '为什么 深圳校服 火遍全国 舒服 大学 还在穿',
    zhihuUrl: 'https://www.zhihu.com/search?type=content&q=%E4%B8%BA%E4%BB%80%E4%B9%88+%E6%B7%B1%E5%9C%B3%E6%A0%A1%E6%9C%8D+%E8%88%92%E6%9C%8D',
  },
  {
    id: 'ZH_11',
    category: 'gba_travel',
    categoryZh: '湾区风物',
    categoryEn: 'GBA Culture',
    questionZh: '潮汕牛肉火锅的吊龙、匙柄、五花趾、脖仁怎么挑？为什么强调「鲜而不隔」？',
    questionEn: 'How do you navigate Chaoshan beef hotpot cuts (Diaolong, Shibing, Wuhuazhi, Boren), and why must the beef never be frozen?',
    sourceBadgeZh: '知乎潮汕寻味整理',
    sourceBadgeEn: 'Zhihu Chaoshan Guide',
    tagsZh: ['潮汕牛肉火锅', '精细解牛', '沙茶酱'],
    tagsEn: ['Chaoshan Beef', 'Precision Cuts', 'Shacha Sauce'],
    summaryZh:
      '一头牛按肌肉纹理细分十余个部位，不经冷冻直奔明档现切，清汤牛骨锅三起三落涮 8 秒——知乎吃货把潮汕牛肉火锅的「黄金点单顺序」彻底讲透了。',
    summaryEn:
      'Freshly butchered beef never sees a freezer; hand-sliced into a dozen distinct cuts and swished 8 seconds in clear bone broth—here is Zhihu\'s ultimate ordering map.',
    highlights: [
      {
        headingZh: '为什么绝不进冰箱？锁住「温体排酸前」的弹嫩鲜甜',
        headingEn: 'Unfrozen Freshness: From Butcher to Table in Hours',
        bodyZh:
          '冷冻会刺破牛肉细胞壁导致血水与鲜味流失。正宗潮汕牛肉店讲究现宰数小时内直达明档，切盘竖起甚至「挂盘不掉」，清汤涮熟后自带奶香与清甜。',
        bodyEn:
          'Freezing ruptures muscle fibers and drains sweetness. Authentic Chaoshan parlors serve ultra-fresh cuts within hours—clinging to upright plates and tasting naturally sweet.',
      },
      {
        headingZh: '新手必点四大金刚：肥瘦层次一眼看懂',
        headingEn: 'The Big Four Cuts Explained',
        bodyZh:
          '脖仁（雪花肩颈肉，稀缺柔嫩入口即化）；吊龙（牛脊背长条，肥瘦相间奶香浓郁）；匙柄（肩胛嫩肉带一条脆筋，嫩滑不腻）；五花趾（后腿腱子芯，筋纹如花、极度爽脆弹牙）。',
        bodyEn:
          'Boren (marbled neck, melt-in-mouth); Diaolong (ribeye strip, balanced rich aroma); Shibing (shoulder blade with crisp center tendon); Wuhuazhi (hind shank core, ultra-snappy crunch).',
      },
      {
        headingZh: '老饕涮肉法则：从瘦到肥，再配一勺灵魂沙茶酱',
        headingEn: 'Pro Sequence: Lean to Rich + Shacha Dip',
        bodyZh:
          '先喝一碗加芹菜粒的清炖牛骨汤，再按「嫩肉→匙柄→吊龙→肥胼→胸口朥→手打牛肉丸」从瘦到肥涮煮；蘸料只需现炒沙茶酱配少许普宁豆酱或炸蒜酥，绝不喧宾夺主。',
        bodyEn:
          'Start with celery-topped bone broth, cook from lean cuts to rich brisket fat and hand-pounded meatballs, and dip lightly in fragrant shacha sauce or Puning bean paste.',
      },
    ],
    consensusQuoteZh:
      '「高赞共识：吃潮汕牛肉火锅，切记『三起三落 8 秒捞出』——煮老一秒，都是对那头牛的辜负！」',
    consensusQuoteEn:
      '"Top takeaway: swish three times for 8 seconds total—overcooking even a few seconds wastes the butcher\'s craft!"',
    relatedCardIds: ['C2_06', 'C2_08'],
    zhihuSearchQuery: '潮汕 牛肉火锅 吊龙 匙柄 五花趾 脖仁 部位 怎么点',
    zhihuUrl: 'https://www.zhihu.com/search?type=content&q=%E6%BD%AE%E6%B1%95+%E7%89%9B%E8%82%89%E7%81%AB%E9%94%85+%E5%90%8A%E9%BE%99+%E4%BA%94%E8%8A%B1%E8%B6%BE',
  },
  {
    id: 'ZH_12',
    category: 'gba_travel',
    categoryZh: '湾区风物',
    categoryEn: 'GBA Culture',
    questionZh: '为什么说「食在广州，厨出凤城」？顺德双皮奶、中山石岐乳鸽与开平黄鳝饭有何绝活？',
    questionEn: 'Why is Shunde called the cradle of Cantonese chefs, and what makes Shunde milk custard, Zhongshan pigeon, and Kaiping eel rice legendary?',
    sourceBadgeZh: '知乎珠三角寻味整理',
    sourceBadgeEn: 'Zhihu Pearl River Food',
    tagsZh: ['食在广州厨出凤城', '顺德美食', '中山乳鸽'],
    tagsEn: ['Shunde Cuisine', 'Zhongshan Pigeon', 'Kaiping Eel Rice'],
    summaryZh:
      '走出广州老城区，珠三角一小时美食圈藏着整个粤菜江湖的压箱底绝活：顺德的水牛奶与鱼生刀工、中山的脆皮石岐乳鸽、开平碉楼旁的柴火瓦煲黄鳝饭。',
    summaryEn:
      'Within an hour of Guangzhou lies Cantonese cuisine\'s crown jewels: Shunde double-skin buffalo milk custard, Zhongshan glass-skin Shiqi pigeon, and Kaiping clay-pot eel rice.',
    highlights: [
      {
        headingZh: '顺德（凤城）：全民皆厨，水牛奶凝出两层「奶皮奇迹」',
        headingEn: 'Shunde: Double-Skin Buffalo Milk Alchemy',
        bodyZh:
          '联合国「世界美食之都」顺德，靠高乳脂水牛奶两次温火结皮做出「双皮奶」：先煮沸放凉结出第一层奶皮，倒出牛奶拌入蛋清白糖再沿碗边回灌复蒸，成品奶香醇厚、勺起不断。',
        bodyEn:
          'UNESCO City of Gastronomy Shunde uses rich water-buffalo milk cooled to form the first skin, mixed with egg white and sugar, then poured back underneath and steamed for a second silky layer.',
      },
      {
        headingZh: '中山石岐乳鸽：玻璃脆皮、一撕爆汁的火候美学',
        headingEn: 'Zhongshan Shiqi Pigeon: Glass Skin & Juicy Snap',
        bodyZh:
          '选用 20 余天本地优质石岐乳鸽，经秘制白卤入味、上皮水风干再热油反复淋炸。知乎老饕叮嘱：吃石岐乳鸽千万别用刀切，戴上手套趁热徒手撕开，滚烫鲜汁在指尖迸发才是灵魂。',
        bodyEn:
          'Young Shiqi pigeons are gently poached in aromatic master stock, glazed, air-dried, and basted with hot oil until crackling—always tear by hand while piping hot to keep every drop of juice.',
      },
      {
        headingZh: '开平黄鳝饭：丝苗米饭焦香，与侨乡碉楼相映成趣',
        headingEn: 'Kaiping Clay-Pot Eel Rice & Diaolou Heritage',
        bodyZh:
          '五邑侨乡开平的黄鳝饭选用鲜活本地黄鳝手撕去骨，与姜丝、陈皮丝炒香，拌入粒粒分明的台山丝苗米在瓦煲内焖出金黄锅巴，吃完去自力村漫步中西合璧碉楼，堪称湾区宝藏一日游。',
        bodyEn:
          'Hand-shredded local eel sautéed with ginger and tangerine peel steams over Taishan jasmine rice until a golden crust forms—pair it with a stroll among Kaiping\'s UNESCO Diaolou watchtowers.',
      },
    ],
    consensusQuoteZh:
      '「高赞共识：来广东玩千万别只盯网红打卡点——跟着一张珠三角城际车票一路吃下去，每站都是碳水与鲜味的暴击！」',
    consensusQuoteEn:
      '"Top takeaway: hop the Pearl River Delta intercity rail and eat your way stop by stop—every town holds a century-old culinary specialty."',
    relatedCardIds: ['C2_07', 'C1_06', 'C1_08'],
    zhihuSearchQuery: '食在广州 厨出凤城 顺德 双皮奶 中山 石岐乳鸽 开平 黄鳝饭',
    zhihuUrl: 'https://www.zhihu.com/search?type=content&q=%E9%A3%9F%E5%9C%A8%E5%B9%BF%E5%B7%9E+%E5%8E%A8%E5%87%BA%E5%87%A4%E5%9F%8E+%E9%A1%BA%E5%BE%B7+%E4%B8%AD%E5%B1%B1%E4%B9%B3%E9%B8%BD',
  },
];

export const ZHIHU_TIP_MAP: Record<string, ZhihuTipEntry> = Object.fromEntries(
  ZHIHU_TIPS.map((tip) => [tip.id, tip])
);

export const ZHIHU_TIP_META: Record<
  string,
  { shortZh: string; shortEn: string; clueZh: string; clueEn: string }
> = {
  ZH_01: {
    shortZh: '广式早茶「叩指礼」',
    shortEn: 'Finger-Tap Tea Etiquette',
    clueZh: '线索：第一关·早茶炳叔斟茶（叩指礼回合）中手动点击收集',
    clueEn: 'Clue: Collect during Chapter 1 Uncle Bing tea-pouring round',
  },
  ZH_02: {
    shortZh: '「虾饺十三道褶」功力标尺',
    shortEn: '13-Pleat Har Gow Craft',
    clueZh: '线索：第一关·早茶开场或炳叔点虾饺回合中手动点击收集',
    clueEn: 'Clue: Collect during Chapter 1 Har Gow story or round',
  },
  ZH_03: {
    shortZh: '广式布拉肠 vs 潮汕抽屉肠',
    shortEn: 'Guangzhou vs Chaoshan Cheung Fun',
    clueZh: '线索：第一关·湾区白领阿琳点鲜虾肠粉回合中手动点击收集',
    clueEn: 'Clue: Collect during Chapter 1 Alin Cheung Fun round',
  },
  ZH_04: {
    shortZh: '菜市场「搭条葱」南北差异',
    shortEn: 'Wet Market Free Scallion Culture',
    clueZh: '线索：第二关·逛进芳姐菜档买菜时手动点击收集',
    clueEn: 'Clue: Collect at Auntie Fang veggie stall in Chapter 2',
  },
  ZH_05: {
    shortZh: '广东天天喊「靓仔/靓女」心理',
    shortEn: 'Why Everyone is "Leng-zai/Leng-neoi"',
    clueZh: '线索：第二关·阿妈街市示范或档口讲价互动中手动点击收集',
    clueEn: 'Clue: Collect during Chapter 2 market demo or stall haggling',
  },
  ZH_06: {
    shortZh: '粤语「古汉语活化石」与食咗饭未',
    shortEn: 'Cantonese Ancient Roots & Greeting',
    clueZh: '线索：开场寄宿阿妈剧情或表哥 KTV 问候「食咗饭未」时手动点击收集',
    clueEn: 'Clue: Collect in Host Family intro or Hao KTV greeting',
  },
  ZH_07: {
    shortZh: '凉茶老火汤 · 夏桑菊与廿四味',
    shortEn: 'Herbal Tea & Old-Fire Soup Lore',
    clueZh: '线索：第三关·阿杰夏桑菊问诊或第二关厨房老火汤出锅时手动点击收集',
    clueEn: 'Clue: Collect in Chapter 3 Case 1 (Xia-Sang-Ju) or Chapter 2 soup finale',
  },
  ZH_08: {
    shortZh: '春天捡木棉花晒干与「五花茶」',
    shortEn: 'Sun-Dried Kapok & Five-Flower Tea',
    clueZh: '线索：第三关·明哥湿气重五花祛湿方问诊抓药时手动点击收集',
    clueEn: 'Clue: Collect in Chapter 3 Case 2 (Bro Ming Five-Flower Tea)',
  },
  ZH_09: {
    shortZh: '老凉茶铺「把脉配药、砂锅现熬」',
    shortEn: 'TCM Pulse Reading & Clay-Pot Brew',
    clueZh: '线索：第三关·芳姐问诊抓药或傍晚街坊取茶剧情中手动点击收集',
    clueEn: 'Clue: Collect in Chapter 3 Case 3 or evening pickup cutscene',
  },
  ZH_10: {
    shortZh: '深圳蓝白校服为何火遍大湾区',
    shortEn: 'Why Shenzhen School Uniform Went Viral',
    clueZh: '线索：第三关·阿杰穿深圳校服来凉茶铺把脉时手动点击收集',
    clueEn: 'Clue: Collect when Ajie arrives in Chapter 3 pulse stage',
  },
  ZH_11: {
    shortZh: '潮汕牛肉火锅吊龙/匙柄/脖仁指南',
    shortEn: 'Chaoshan Beef Hotpot Cuts Guide',
    clueZh: '线索：表哥满汉宴聊潮汕牛肉或表哥 KTV 选模式界面手动点击收集',
    clueEn: 'Clue: Collect during Hao Feast or KTV mode selection',
  },
  ZH_12: {
    shortZh: '食在广州厨出凤城 · 顺德中山开平',
    shortEn: 'Shunde, Zhongshan & Kaiping Specialties',
    clueZh: '线索：表哥满汉宴、KTV 演出落幕或安可致谢幕中手动点击收集',
    clueEn: 'Clue: Collect in Hao Feast, KTV summary, or Encore Credits',
  },
};
