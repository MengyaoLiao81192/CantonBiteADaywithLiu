import crypto from 'node:crypto';
import { matchMishearScene } from './mishearRules.js';

export const RESCUE_KEYWORDS = ['唔好', '等阵'];
export const RETENTION_KEYWORDS = ['等阵', '唔好走住'];

const SWEET_TALK_PATTERNS = [
  '老板',
  '老闆',
  '老细',
  '老細',
  '老板娘',
  '老闆娘',
  'lou5 sai3',
  'lou sai',
  'lousai',
  '靓仔',
  '靓女',
  '靚仔',
  '靚女',
  'leng3 zai2',
  'leng3 neoi2',
  'leng zai',
  'leng neoi',
  'lengzai',
  'lengneoi',
];

const ASK_PRICE_PATTERNS = [
  '几多钱',
  '幾多錢',
  '几多钱呀',
  '幾多錢呀',
  '几钱',
  '幾錢',
  'gei2 do1 cin2',
  'gei2 do1 cin4',
  'gei do cin',
  'gei do chin',
  'geidocin',
];

const STRICT_MANDARIN_ONLY_TRAPS = [
  '下饺子',
  '水饺',
  '饺子',
  '喝茶',
  '喝早茶',
  '吃早饭',
  '谢谢',
  '谢谢你',
  '不好意思',
  '麻烦你',
  '帅哥',
  '美女',
  '阿姨',
  '大姐',
  '多少钱',
  '怎么卖',
  '几块钱',
  '什么价',
  '便宜点',
  '便宜一点',
  '便宜点啦',
  '便宜吧',
  '少点钱',
  '打个折',
  '送根葱',
  '送把葱',
  '送点葱',
  '给根葱',
  '免费葱',
  '小火',
  '微火',
  '文火',
  '慢火',
  '猛火',
  '武火',
  'xie xie',
  'xiexie',
  'duo shao qian',
  'duoshaoqian',
  'pian yi',
  'pianyidian',
  'xiao huo',
  'xiaohuo',
  'he cha',
  'hecha',
  'shuai ge',
  'mei nv',
  'song cong',
];

const RESCUE_PATTERNS = [
  '唔好',
  '唔好啊',
  '唔好呀',
  '等阵',
  '等陣',
  '等阵先',
  '等陣先',
  '咪住',
  '停手',
  'm4 hou2',
  'm hou',
  'mhou',
  'dang2 zan6',
  'dang zan',
  'stop',
];

const RETENTION_PATTERNS = [
  '等阵',
  '等陣',
  '等阵先',
  '等陣先',
  '唔好走住',
  '唔好走',
  '唔好走呀',
  '唔好行住',
  '唔好',
  '唔好啊',
  '唔好呀',
  '等一下',
  '等一等',
  '别走',
  '別走',
  'dang2 zan6',
  'dang zan',
  'm4 hou2 zau2 zyu6',
  'm hou zau zyu',
  'm4 hou2',
  'm hou',
  'wait',
  'hold on',
];

/**
 * Cross-object free-combo easter egg rules.
 * Allows players to shout any collected Cantonese word at any interactive object
 * for hilarious physical morphs & reactions!
 */
const OBJECT_COMBO_RULES = {
  obj_dough: [
    {
      sourceCardId: 'C3_04',
      patterns: ['大火', '开大火', '開大火', 'daai6 fo2', 'dai6 fo2', 'daai fo', 'dai fo'],
      jyutping: 'daai6 fo2',
      morphState: 'burnt',
      score: 88,
      tier: 1,
      liuState: 'liu_panic',
      liuReplyYue: '你对着生面团喊「大火」？！面团啪一声烤成黑炭砖头啦！',
      liuReplyEn: "Shouting 'High Flame' at raw dough?! It just charred into a pixel charcoal brick!",
      misheardJoke: '隐藏变形彩蛋：对着生面团喊「大火」——黑炭虾饺诞生！',
    },
    {
      sourceCardId: 'C2_03',
      patterns: ['平啲啦', '平啲', '平少少', 'peng4 di1 laa1', 'peng4 di1', 'peng di laa', 'peng di'],
      jyutping: 'peng4 di1 laa1',
      morphState: 'flat',
      score: 88,
      tier: 1,
      liuState: 'liu_unsure',
      liuReplyYue: '你对着面团喊「平啲啦」？！面团真系啪一声压成纸片薄饼啦！',
      liuReplyEn: "Telling dough 'Cheaper/Flatter please'?! It literally squished flat like a pancake!",
      misheardJoke: '隐藏变形彩蛋：对着面团喊「平啲啦」——物理压扁成薄饼！',
    },
    {
      sourceCardId: 'C2_05',
      patterns: ['搭条葱', '搭條蔥', 'daap3 tiu4 cung1', 'daap tiu cung'],
      jyutping: 'daap3 tiu4 cung1',
      morphState: 'giant',
      score: 88,
      tier: 1,
      liuState: 'liu_proud',
      liuReplyYue: '对着面团喊「搭条葱」？！面团里瞬间长出一棵巨型香葱！',
      liuReplyEn: "Shouting 'Free Scallion' at dough?! A giant scallion sprouted right out of it!",
      misheardJoke: '隐藏变形彩蛋：面团发芽长出巨型香葱！',
    },
    {
      sourceCardId: 'C3_01',
      patterns: ['鸡骨草', '雞骨草', 'gai1 gwat1 cou2', 'gai gwat cou'],
      jyutping: 'gai1 gwat1 cou2',
      morphState: 'purple_smoke',
      score: 86,
      tier: 1,
      liuState: 'liu_panic',
      liuReplyYue: '面团加鸡骨草？！蒸笼飘出一团神秘凉茶紫烟！',
      liuReplyEn: 'Abrus herb in dumpling dough?! Mysterious purple herbal smoke fills the steamer!',
      misheardJoke: '隐藏变形彩蛋：凉茶暗黑虾饺冒出神秘紫烟！',
    },
  ],
  obj_bun: [
    {
      sourceCardId: 'C3_04',
      patterns: ['大火', '开大火', '開大火', 'daai6 fo2', 'dai6 fo2', 'daai fo', 'dai fo'],
      jyutping: 'daai6 fo2',
      morphState: 'burnt',
      score: 88,
      tier: 1,
      liuState: 'liu_panic',
      liuReplyYue: '对着蒸笼叉烧包喊「大火」？！开花包直接变成黑炭包啦！',
      liuReplyEn: "Shouting 'High Flame' at the Char Siu Bao?! It charred into a charcoal bun!",
      misheardJoke: '隐藏变形彩蛋：猛火蒸笼烤出黑炭叉烧包！',
    },
    {
      sourceCardId: 'C2_03',
      patterns: ['平啲啦', '平啲', '平少少', 'peng4 di1 laa1', 'peng4 di1', 'peng di laa', 'peng di'],
      jyutping: 'peng4 di1 laa1',
      morphState: 'flat',
      score: 88,
      tier: 1,
      liuState: 'liu_unsure',
      liuReplyYue: '对着叉烧包喊「平啲啦」？！蓬松开花包直接压扁成烧饼啦！',
      liuReplyEn: "Telling the fluffy bun 'Flat/Cheaper'?! It squished into a flat flatbread!",
      misheardJoke: '隐藏变形彩蛋：叉烧包被喊成扁扁烧饼！',
    },
  ],
  npc_uncle_bing: [
    {
      sourceCardId: 'C2_01',
      alwaysEasterEgg: true,
      patterns: ['靓仔', '靚仔', '靓仔靓女', 'leng3 zai2', 'leng zai', 'lengzai'],
      jyutping: 'leng3 zai2',
      morphState: 'blush',
      score: 96,
      tier: 1,
      liuState: 'liu_proud',
      liuReplyYue: '70 岁嘅炳叔听到你叫佢「靓仔」，即刻面红红笑到见牙唔见眼：识做喎后生仔！',
      liuReplyEn: "70-year-old Uncle Bing blushes bright red when called 'Handsome': 'What a sweet-talking kid!'",
      misheardJoke: null,
    },
    {
      sourceCardId: 'C2_03',
      alwaysEasterEgg: true,
      patterns: ['平啲啦', '平啲', 'peng4 di1 laa1', 'peng di laa', 'peng di'],
      jyutping: 'peng4 di1 laa1',
      morphState: 'blush',
      score: 86,
      tier: 1,
      liuState: 'liu_proud',
      liuReplyYue: '炳叔笑到面红红：我系茶客唔系老板呀，不过我帮你同阿妈讲情免茶位费！',
      liuReplyEn: "Uncle Bing blushes and chuckles: 'I'm a regular, not the boss—I'll ask Mom to waive your tea fee!'",
      misheardJoke: null,
    },
  ],
  obj_pricetag: [
    {
      sourceCardId: 'C2_01',
      alwaysEasterEgg: true,
      patterns: ['靓仔', '靚仔', '靓女', '靚女', 'leng3 zai2', 'leng3 neoi2', 'leng zai', 'leng neoi', 'lengzai', 'lengneoi'],
      jyutping: 'leng3 neoi2',
      morphState: 'wings',
      score: 92,
      tier: 1,
      liuState: 'liu_proud',
      liuReplyYue: '你对着红价签嘴甜喊「靓女/靓仔」？！红价签长出粉红爱心小翅膀飘飘降价啦！',
      liuReplyEn: "Sweet-talking the price tag with 'Leng Neoi/Leng Zai'?! It grew cute pink heart wings and floated down!",
      misheardJoke: null,
    },
    {
      sourceCardId: 'C3_04',
      patterns: ['大火', '开大火', '開大火', 'daai6 fo2', 'dai6 fo2', 'daai fo', 'dai fo'],
      jyutping: 'daai6 fo2',
      morphState: 'burnt',
      score: 88,
      tier: 1,
      liuState: 'liu_panic',
      liuReplyYue: '对着红价签喊「大火」？！价签直接烤焦卷边，档主吓到自动抹零！',
      liuReplyEn: "Shouting 'High Flame' at the price tag?! It singed crisp and the vendor panicked into a discount!",
      misheardJoke: '隐藏变形彩蛋：红价签被大火喊到冒烟烤焦！',
    },
    {
      sourceCardId: 'C2_05',
      patterns: ['搭条葱', '搭條蔥', 'daap3 tiu4 cung1', 'daap tiu cung'],
      jyutping: 'daap3 tiu4 cung1',
      morphState: 'giant',
      score: 88,
      tier: 1,
      liuState: 'liu_proud',
      liuReplyYue: '对着价签喊「搭条葱」？！价签上直接长出一把绿油油巨型大葱！',
      liuReplyEn: "Shouting 'Free Scallion' at the price tag?! A giant scallion sprouted right off the sign!",
      misheardJoke: '隐藏变形彩蛋：红价签发芽长出巨无霸大葱！',
    },
  ],
  obj_scallion: [
    {
      sourceCardId: 'C3_05',
      patterns: ['细火', '細火', '转细火', '轉細火', 'sai3 fo2', 'sai fo', 'saifo'],
      jyutping: 'sai3 fo2',
      morphState: 'sleepy',
      score: 88,
      tier: 1,
      liuState: 'liu_unsure',
      liuReplyYue: '对着香葱轻声念「细火」？！小葱听得睡意来袭，软绵绵低头打瞌睡啦~',
      liuReplyEn: "Whispering 'Low Simmer' at the scallion?! It droops softly and nods off for a cozy nap!",
      misheardJoke: '隐藏变形彩蛋：轻柔「细火」把香葱哄睡着啦！',
    },
    {
      sourceCardId: 'C3_04',
      patterns: ['大火', '开大火', '開大火', 'daai6 fo2', 'dai6 fo2', 'daai fo', 'dai fo'],
      jyutping: 'daai6 fo2',
      morphState: 'burnt',
      score: 88,
      tier: 1,
      liuState: 'liu_panic',
      liuReplyYue: '对着葱篮喊「大火」？！小葱原地变成铁板烤葱黑炭！',
      liuReplyEn: "Shouting 'High Flame' at the scallion basket?! Instant charred grilled scallions!",
      misheardJoke: '隐藏变形彩蛋：免费小葱被大火烤成葱炭！',
    },
    {
      sourceCardId: 'C2_03',
      patterns: ['平啲啦', '平啲', '平少少', 'peng4 di1 laa1', 'peng4 di1', 'peng di laa', 'peng di'],
      jyutping: 'peng4 di1 laa1',
      morphState: 'flat',
      score: 88,
      tier: 1,
      liuState: 'liu_unsure',
      liuReplyYue: '本身都免费搭送仲喊「平啲啦」？！小葱啪一声压扁成葱油饼啦！',
      liuReplyEn: "It's already free—shouting 'Cheaper' flattened it into a scallion pancake!",
      misheardJoke: '隐藏变形彩蛋：免费小葱被压扁成葱油饼！',
    },
  ],
  obj_window: [
    {
      sourceCardId: null,
      alwaysEasterEgg: true,
      matchAnyCantonese: true,
      patterns: [],
      jyutping: 'mun5 zau1 coeng1',
      morphState: 'glow',
      score: 90,
      tier: 1,
      liuState: 'liu_success',
      liuReplyYue: '西关彩色满洲花窗听到你嘅粤语，瞬间折射出七彩琉璃光芒！好靓呀！',
      liuReplyEn: 'The Xiguan Manchurian stained-glass window hears your Cantonese and glows in radiant rainbow colors!',
      misheardJoke: null,
    },
  ],
  obj_pot: [
    {
      sourceCardId: 'C2_01',
      patterns: ['靓仔', '靚仔', '靓女', '靚女', 'leng3 zai2', 'leng3 neoi2', 'leng zai', 'leng neoi'],
      jyutping: 'leng3 zai2',
      morphState: 'blush',
      score: 90,
      tier: 1,
      liuState: 'liu_proud',
      liuReplyYue: '对着凉茶老砂锅喊「靓仔」？！砂锅竟然害羞冒出粉红泡泡！',
      liuReplyEn: "Calling the herbal clay pot 'Handsome'?! The pot is blushing pink bubbles!",
      misheardJoke: '隐藏变形彩蛋：老砂锅被夸到害羞冒粉红泡泡！',
    },
    {
      sourceCardId: 'C2_03',
      patterns: ['平啲啦', '平啲', '平少少', 'peng4 di1 laa1', 'peng4 di1', 'peng di laa', 'peng di'],
      jyutping: 'peng4 di1 laa1',
      morphState: 'flat',
      score: 86,
      tier: 1,
      liuState: 'liu_unsure',
      liuReplyYue: '对着凉茶砂锅喊「平啲啦」？！砂锅噗一声压扁变平底锅啦！',
      liuReplyEn: 'Haggling with the herbal pot?! It squished flat into a frying pan!',
      misheardJoke: '隐藏变形彩蛋：老砂锅被砍价压成平底锅！',
    },
  ],
};

/**
 * Per-card Cantonese matching rules.
 * Designed so genuine Cantonese & Jyutping pass reliably, while Mandarin-only
 * substitutions or mishears reliably trigger Tier 3 (<50) comedy chaos!
 */
const CARD_RULES = {
  C1_01: {
    native: ['虾饺', '蝦餃', '虾饺皇', '蝦餃皇'],
    jyutping: ['haa1 gaau2', 'ha1 gau2'],
    untoned: ['haa gaau', 'ha gau', 'har gow', 'hargow'],
    englishDirect: ['shrimp dumpling', 'shrimp dumplings', 'prawn dumpling', 'prawn dumplings'],
    nearMiss: ['哈交', '哈饺', '虾交', '哈高', '吓饺'],
    mandarinTraps: ['下饺子', '水饺', '饺子', '虾仁饺', 'xia jiao', 'xiajiao', 'xia jiao zi'],
  },
  C1_02: {
    native: ['烧卖', '燒賣', '干蒸烧卖', '乾蒸燒賣', '蟹籽烧卖'],
    jyutping: ['siu1 maai2', 'siu1 mai2'],
    untoned: ['siu maai', 'siu mai', 'siumai'],
    englishDirect: ['pork dumpling', 'pork dumplings', 'steamed pork dumpling'],
    nearMiss: ['小买', '烧买', '少卖', '笑卖'],
    mandarinTraps: ['收麦', '烧麦', '糯米烧麦', 'shao mai', 'shaomai', 'shou mai'],
  },
  C1_03: {
    native: ['叉烧包', '叉燒包'],
    jyutping: ['caa1 siu1 baau1', 'ca1 siu1 bau1'],
    untoned: ['caa siu baau', 'cha siu bao', 'char siu bao', 'charsiubao'],
    englishDirect: ['bbq pork bun', 'roast pork bun', 'barbecue pork bun', 'pork bun'],
    nearMiss: ['茶烧包', '差烧包', '擦烧包', '叉小包'],
    mandarinTraps: ['擦扫把', '扫把', '烤肉包', '肉包子', 'cha shao bao', 'chashaobao'],
  },
  C1_04: {
    native: ['饮茶', '飲茶', '去饮茶', '得闲饮茶', '嘆早茶', '叹早茶'],
    jyutping: ['jam2 caa4', 'yam2 caa4'],
    untoned: ['jam caa', 'yam cha', 'yamcha', 'yum cha', 'yumcha'],
    englishDirect: ['drink tea', 'morning tea', 'dim sum', 'have tea'],
    nearMiss: ['音差', '饮差', '任茶', '暗茶'],
    mandarinTraps: ['喝茶', '喝早茶', '吃早饭', '阴查', 'he cha', 'hecha', 'yin cha'],
  },
  C1_05: {
    native: ['唔该', '唔該', '唔该晒', '唔該晒', '唔该你'],
    jyutping: ['m4 goi1', 'ng4 goi1'],
    untoned: ['m goi', 'mgoi', 'm-goi', 'ng goi'],
    englishDirect: ['excuse me', 'thank you', 'thanks', 'please'],
    nearMiss: ['嗯盖', '嗯该', '唔盖', '吾该'],
    mandarinTraps: ['谢谢', '谢谢你', '多谢', '不好意思', '麻烦你', '唔改', '锅盖', 'xie xie', 'xiexie'],
  },
  C1_06: {
    native: ['艇仔粥', '西关艇仔粥', '荔湾艇仔粥', '一碗艇仔粥'],
    jyutping: ['teng5 zai2 zuk1', 'ting5 zai2 zuk1'],
    untoned: ['teng zai zuk', 'ting zai zuk', 'tengzaizuk'],
    englishDirect: ['sampan congee', 'boat congee', 'congee', 'porridge'],
    nearMiss: ['听仔粥', '挺仔粥', '停仔粥', '挺仔足', '艇子粥'],
    mandarinTraps: ['停载舟', '皮蛋瘦肉粥', '白粥', 'ting zai zhou', 'tingzaizhou'],
  },
  C1_07: {
    native: ['肠粉', '腸粉', '布拉肠粉', '鲜虾肠粉', '鮮蝦腸粉', '一碟肠粉', '叉烧肠粉'],
    jyutping: ['coeng4 fan2', 'cheung4 fan2'],
    untoned: ['coeng fan', 'cheung fan', 'cheung fun', 'cheungfun'],
    englishDirect: ['rice noodle roll', 'rice roll', 'steamed rice roll'],
    nearMiss: ['长粉', '常粉', '尝粉', '肠分', '强粉'],
    mandarinTraps: ['唱粉', '凉皮', '河粉', '米皮', 'chang fen', 'changfen'],
  },
  C1_08: {
    native: ['马蹄糕', '馬蹄糕', '泮塘马蹄糕', '香煎马蹄糕', '煎马蹄糕', '一碟马蹄糕'],
    jyutping: ['maa5 tai4 gou1', 'ma5 tai4 gou1'],
    untoned: ['maa tai gou', 'ma tai gou', 'mataigou'],
    englishDirect: ['water chestnut cake', 'chestnut cake'],
    nearMiss: ['麻提糕', '马提糕', '马蹄高', '玛蹄糕', '马太糕'],
    mandarinTraps: ['马踢高', '发糕', '年糕', '萝卜糕', 'ma ti gao', 'matigao'],
  },
  C2_01: {
    native: [
      '老板',
      '老闆',
      '老细',
      '老細',
      '老板好',
      '老细好',
      '老细恭喜发财',
      '老板娘',
      '老闆娘',
      '靓仔',
      '靚仔',
      '靓女',
      '靚女',
      '靓仔靓女',
      '靚仔靚女',
    ],
    jyutping: ['lou5 sai3', 'leng3 zai2', 'leng3 neoi2', 'leng3 zai2 / neoi2'],
    untoned: ['lou sai', 'lousai', 'leng zai', 'leng neoi', 'lengzai', 'lengneoi', 'leng lui'],
    englishDirect: ['boss', 'handsome', 'pretty'],
    mandarinDirect: ['lao ban', 'laoban'],
    nearMiss: ['老赛', '劳细', '令女', '令仔', '灵女', '灵仔', '亮仔', '亮女'],
    mandarinTraps: ['帅哥', '美女', '阿姨', '大姐', '两蚊', '两块', 'shuai ge', 'mei nv', 'liang zai', 'liang nv'],
  },
  C2_02: {
    native: ['几多钱', '幾多錢', '几多钱呀', '幾多錢呀', '几钱', '幾錢'],
    jyutping: ['gei2 do1 cin2', 'gei2 do1 cin4'],
    untoned: ['gei do cin', 'gei do chin', 'geidocin'],
    englishDirect: ['how much', 'what price', 'price please'],
    nearMiss: ['给多钱', '几多千', '几多前', '记多钱'],
    mandarinTraps: ['多少钱', '怎么卖', '几块钱', '什么价', '鸡多前', 'duo shao qian', 'duoshaoqian'],
  },
  C2_03: {
    native: ['平啲啦', '平啲', '平少少', '平少少啦', '平啲啦靓女', '平啲啦阿姨'],
    jyutping: ['peng4 di1 laa1', 'peng4 di1 la1', 'peng4 di1'],
    untoned: ['peng di laa', 'peng di la', 'pengdilaa', 'peng di'],
    englishDirect: ['cheaper', 'discount', 'cheaper please', 'lower price'],
    nearMiss: ['平的啦', '平地啦', '平啦', '评啲啦'],
    mandarinTraps: ['便宜点', '便宜一点', '便宜点啦', '便宜吧', '少点钱', '打个折', 'pian yi', 'pianyidian', 'ping di la'],
  },
  C2_04: {
    native: ['叉烧饭', '叉燒飯', '一盒叉烧饭', '黯然销魂饭'],
    jyutping: ['caa1 siu1 faan6', 'ca1 siu1 fan6'],
    untoned: ['caa siu faan', 'cha siu fan', 'charsiu fan'],
    englishDirect: ['char siu rice', 'bbq pork rice', 'roast pork rice'],
    nearMiss: ['茶烧饭', '擦烧饭', '叉烧范', '叉小饭'],
    mandarinTraps: ['烤肉饭', '插手翻', '烧腊饭', '卤肉饭', 'cha shao fan', 'chashaofan'],
  },
  C2_05: {
    native: ['搭条葱', '搭條蔥', '搭棵葱', '搭把葱', '搭条葱啦', '搭條蔥啦'],
    jyutping: ['daap3 tiu4 cung1', 'dap3 tiu4 cung1'],
    untoned: ['daap tiu cung', 'dap tiu chung', 'daaptiucung'],
    englishDirect: ['free scallion', 'scallion', 'green onion'],
    nearMiss: ['大条葱', '答条葱', '搭条冲'],
    mandarinTraps: ['送根葱', '送把葱', '送点葱', '给根葱', '免费葱', '打条虫', '大条虫', '搭条虫', 'song cong', 'da tiao cong'],
  },
  C3_01: {
    native: ['鸡骨草', '雞骨草', '一碗鸡骨草'],
    jyutping: ['gai1 gwat1 cou2', 'gai1 gwat1 chou2'],
    untoned: ['gai gwat cou', 'gai gwat chou', 'gaigwatcou'],
    englishDirect: ['abrus', 'canton abrus', 'chicken bone grass'],
    nearMiss: ['鸡古草', '鸡骨炒', '街骨草', '鸡骨早'],
    mandarinTraps: ['鸡屁股草', '下火茶', '王老吉', '凉茶', 'ji gu cao', 'jigucao'],
  },
  C3_02: {
    native: ['罗汉果', '羅漢果', '罗汉果茶', '羅漢果茶'],
    jyutping: ['lo4 hon3 gwo2', 'lo4 hon3 go2'],
    untoned: ['lo hon gwo', 'lo hon guo', 'lohongwo'],
    englishDirect: ['monk fruit', 'monk fruit tea'],
    nearMiss: ['老汗果', '罗汉过', '劳汉果', '落汉果'],
    mandarinTraps: ['罗汉锅', '胖大海', '润喉糖', '止咳糖浆', 'luo han guo', 'luohanguo'],
  },
  C3_03: {
    native: ['菊花茶', '菊花涼茶', '菊花凉茶'],
    jyutping: ['guk1 faa1 caa4', 'guk1 fa1 ca4'],
    untoned: ['guk faa caa', 'guk fa cha', 'gukfaacaa'],
    englishDirect: ['chrysanthemum', 'chrysanthemum tea'],
    nearMiss: ['谷花茶', '菊发茶', '局花茶', '菊花差'],
    mandarinTraps: ['焗花蟹', '绿茶', '茉莉花茶', '花茶', 'ju hua cha', 'juhuacha'],
  },
  C3_04: {
    native: ['大火', '开大火', '開大火', '转大火', '轉大火'],
    jyutping: ['daai6 fo2', 'dai6 fo2'],
    untoned: ['daai fo', 'dai fo', 'daaifo'],
    englishDirect: ['high heat', 'high flame', 'big fire'],
    nearMiss: ['大货', '大火呀', '太火', '大伙'],
    mandarinTraps: ['带货', '猛火', '武火', '大火力', 'da huo', 'dahuo'],
  },
  C3_05: {
    native: ['细火', '細火', '转细火', '轉細火', '细火慢熬', '細火慢熬'],
    jyutping: ['sai3 fo2'],
    untoned: ['sai fo', 'saifo'],
    englishDirect: ['low heat', 'low flame', 'simmer', 'small fire'],
    nearMiss: ['洗火', '西火', '细货', '晒火'],
    mandarinTraps: ['小火', '微火', '文火', '慢火', '喷火', 'xiao huo', 'xiaohuo', 'xi huo'],
  },
};

const TRAD_TO_SIMP_MAP = {
  蝦: '虾', 餃: '饺', 燒: '烧', 賣: '卖', 飲: '饮', 該: '该', 腸: '肠', 馬: '马',
  雞: '鸡', 羅: '罗', 漢: '汉', 細: '细', 錢: '钱', 幾: '几', 飯: '饭', 條: '条',
  蔥: '葱', 涼: '凉', 湯: '汤', 豬: '猪', 餡: '馅', 鮮: '鲜', 鱸: '鲈', 魚: '鱼',
  庫: '库', 頭: '头', 圍: '围', 黃: '黄', 紅: '红', 蘿: '萝', 蔔: '卜', 廣: '广',
  東: '东', 葉: '叶', 銀: '银', 濕: '湿', 氣: '氣', 熱: '热', 老闆: '老板', 闆: '板',
  靚: '靓', 幫: '帮', 襯: '衬', 買: '买', 曬: '晒', 嘆: '叹', 點: '点', 乾: '干',
  開: '开', 轉: '转', 陣: '阵', 掃: '扫', 陰: '阴', 鍋: '锅', 牆: '墙', 長: '长',
  兩: '两', 塊: '块', 蟲: '虫', 鐵: '铁', 嚇: '吓', 沒: '没', 話: '话', 語: '语',
  粵: '粤', 講: '讲', 聽: '听', 聲: '声', 調: '调', 學: '学', 實: '实', 價: '价',
  貴: '贵', 便: '便', 宜: '宜', 謝: '谢', 嗎: '吗', 麼: '么', 這: '这', 個: '个',
  來: '来', 給: '给', 問: '问', 煩: '烦', 師: '师', 帥: '帅', 爺: '爷', 媽: '妈',
  別: '别', 還: '还', 過: '过', 進: '进', 關: '关', 門: '门', 邊: '边', 裡: '里',
  麵: '面', 雲: '云', 雜: '杂', 雙: '双', 撻: '挞', 龜: '龟', 陳: '陈', 鳳: '凤',
  鵝: '鹅', 臘: '腊', 鹽: '盐', 薑: '姜', 蠔: '蚝', 蘭: '兰', 盤: '盘', 籠: '笼',
};
TRAD_TO_SIMP_MAP['氣'] = '气';

function tradToSimp(input) {
  let out = '';
  for (const ch of String(input || '')) {
    out += TRAD_TO_SIMP_MAP[ch] || ch;
  }
  return out;
}

function normalizeText(input) {
  return tradToSimp(String(input || ''))
    .toLowerCase()
    .replace(/[，。！？、,.!?;:~～"'“”‘’（）()【】\[\]\-_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripSpaces(input) {
  return normalizeText(input).replace(/\s+/g, '');
}

function stripToneNumbers(input) {
  return normalizeText(input).replace(/[1-6]/g, '').replace(/\s+/g, ' ').trim();
}

function hasStrongCantoneseCue(input) {
  const raw = String(input || '');
  return /唔该|唔該|老细|老細|靓仔|靚仔|靓女|靚女|平啲|平少少|几多钱|幾多錢|点卖|點賣|咩价|咩價|搭条葱|搭條蔥|饮茶|飲茶|嘆|叹|细火|細火|帮衬|幫襯|买晒|買晒|等阵|等陣|唔好|畀|啲|嘢|嚟|嘅|乜|喺|咁|喎/.test(
    raw
  );
}

function isMandarinFramedInput(input) {
  const raw = String(input || '');
  if (hasStrongCantoneseCue(raw)) return false;
  return /请问|請問|麻烦|麻煩|我要|给我|給我|来一份|來一份|来一笼|來一籠|来一碗|來一碗|来个|來個|来点|來點|这个|這個|那个|那個|怎么|怎麼|便宜|多少|谢谢|謝謝|喝茶|喝早茶|吃早饭|吃早飯|什么|什麼|可以吗|可以嗎|能不能|帮我|幫我|一下|一点|一點|帅哥|帥哥|美女|送根|送把|小火|微火|文火|慢火/.test(
    raw
  );
}

function isEnglishLikeText(input) {
  const norm = normalizeText(input);
  if (!norm) return false;
  const hasCjk = /[\u4e00-\u9fff]/.test(norm);
  const latinCount = (norm.match(/[a-z]/g) || []).length;
  return !hasCjk && latinCount >= 3;
}

function tierToLiuState(tier) {
  if (tier === 1) return 'liu_success';
  if (tier === 2) return 'liu_unsure';
  return 'liu_panic';
}

function scoreToTier(score) {
  if (score >= 85) return 1;
  if (score >= 50) return 2;
  return 3;
}

export function detectGenderGreeting(spokenText) {
  const norm = normalizeText(spokenText);
  const compact = stripSpaces(spokenText);
  if (!norm) return null;
  if (
    compact.includes('老板') ||
    compact.includes('老闆') ||
    compact.includes('老细') ||
    compact.includes('老細') ||
    norm.includes('lou sai') ||
    norm.includes('boss')
  ) {
    return 'boss';
  }
  if (
    compact.includes('靓仔') ||
    compact.includes('靚仔') ||
    compact.includes('帅哥') ||
    norm.includes('leng zai') ||
    norm.includes('handsome')
  ) {
    return 'male';
  }
  if (
    compact.includes('靓女') ||
    compact.includes('靚女') ||
    compact.includes('美女') ||
    norm.includes('leng neoi') ||
    norm.includes('pretty')
  ) {
    return 'female';
  }
  return null;
}

export function isSweetTalkPhrase(spokenText) {
  const norm = normalizeText(spokenText);
  const compact = stripSpaces(spokenText);
  const untoned = stripToneNumbers(spokenText);
  if (!norm) return false;
  return SWEET_TALK_PATTERNS.some((p) => {
    const pNorm = normalizeText(p);
    const pCompact = stripSpaces(p);
    const pUntoned = stripToneNumbers(p);
    return (
      norm.includes(pNorm) ||
      compact.includes(pCompact) ||
      untoned.includes(pUntoned)
    );
  });
}

export function isAskPricePhrase(spokenText) {
  const norm = normalizeText(spokenText);
  const compact = stripSpaces(spokenText);
  const untoned = stripToneNumbers(spokenText);
  if (!norm) return false;
  return ASK_PRICE_PATTERNS.some((p) => {
    const pNorm = normalizeText(p);
    const pCompact = stripSpaces(p);
    const pUntoned = stripToneNumbers(p);
    return (
      norm === pNorm ||
      compact === pCompact ||
      untoned === pUntoned ||
      (pCompact.length >= 2 && compact.includes(pCompact)) ||
      (pUntoned.length >= 6 && untoned.includes(pUntoned))
    );
  });
}

function isStrictMandarinTrap(spokenText) {
  const norm = normalizeText(spokenText);
  const compact = stripSpaces(spokenText);
  if (!norm) return false;
  return STRICT_MANDARIN_ONLY_TRAPS.some((trap) => {
    const trapNorm = normalizeText(trap);
    const trapCompact = stripSpaces(trap);
    return (
      norm === trapNorm ||
      compact === trapCompact ||
      (trapCompact.length >= 2 && compact.includes(trapCompact))
    );
  });
}

function matchesCardMandarinTrap(spokenText, card) {
  const norm = normalizeText(spokenText);
  const compact = stripSpaces(spokenText);
  if (!norm) return false;
  const rule = card?.card_id ? CARD_RULES[card.card_id] : null;
  if (rule && Array.isArray(rule.mandarinTraps)) {
    for (const trap of rule.mandarinTraps) {
      const trapNorm = normalizeText(trap);
      const trapCompact = stripSpaces(trap);
      if (
        norm === trapNorm ||
        compact === trapCompact ||
        (trapCompact.length >= 2 && compact.includes(trapCompact))
      ) {
        return true;
      }
    }
  }
  return isStrictMandarinTrap(spokenText);
}

function resolveDefaultMorphState(card, tier, objectId = '') {
  const cardId = card?.card_id || '';
  const obj = String(objectId || '').trim();

  if (obj === 'obj_bun' || (!obj && cardId === 'C1_03')) {
    if (tier === 1) return 'bloom';
    if (tier === 2) return 'wobbly';
    return 'shrunk';
  }

  if (obj === 'obj_pricetag' || (!obj && ['C2_02', 'C2_03'].includes(cardId))) {
    if (tier === 1) return cardId === 'C2_03' ? 'flat' : 'perfect';
    if (tier === 2) return 'wobbly';
    return 'inflated';
  }

  if (obj === 'obj_scallion' || (!obj && cardId === 'C2_05')) {
    if (tier === 1) return 'giant';
    if (tier === 2) return 'wobbly';
    return 'monster';
  }

  if (obj === 'obj_pot' || (!obj && cardId.startsWith('C3_'))) {
    if (tier === 1) return 'perfect';
    if (tier === 2) return 'wobbly';
    return 'purple_smoke';
  }

  if (obj === 'npc_uncle_bing') {
    if (tier === 1) return 'perfect';
    if (tier === 2) return 'wobbly';
    return 'monster';
  }

  // Default (obj_dough, obj_teapot, or generic)
  if (tier === 1) return 'perfect';
  if (tier === 2) return 'wobbly';
  return 'monster';
}

/**
 * Match a cross-object free-combo easter egg when player speaks another Cantonese word
 * at an interactive scene object or NPC.
 */
export function matchObjectCombo(objectId, card, spokenText) {
  const obj = String(objectId || '').trim();
  if (!obj || !OBJECT_COMBO_RULES[obj]) return null;

  const raw = String(spokenText || '').trim();
  const norm = normalizeText(raw);
  const compact = stripSpaces(raw);
  const untoned = stripToneNumbers(raw);
  if (!norm) return null;

  for (const combo of OBJECT_COMBO_RULES[obj]) {
    if (combo.matchAnyCantonese) {
      if (!isStrictMandarinTrap(raw)) {
        return combo;
      }
      continue;
    }
    if (!combo.alwaysEasterEgg && card?.card_id && combo.sourceCardId === card.card_id) {
      continue;
    }
    const matched = combo.patterns.some((p) => {
      const pNorm = normalizeText(p);
      const pCompact = stripSpaces(p);
      const pUntoned = stripToneNumbers(p);
      return (
        norm === pNorm ||
        compact === pCompact ||
        untoned === pUntoned ||
        (pCompact.length >= 2 && compact.includes(pCompact))
      );
    });
    if (matched) {
      return combo;
    }
  }
  return null;
}

function buildComboResponse(combo, { rawText, objectId, mode }) {
  return {
    score: combo.score,
    tier: combo.tier,
    recognized_text: rawText,
    recognized_jyutping: combo.jyutping,
    misheard_joke: combo.misheardJoke,
    liu_state: combo.liuState,
    liu_reply_yue: combo.liuReplyYue,
    liu_reply_en: combo.liuReplyEn,
    needs_rescue: false,
    rescue_keywords: RESCUE_KEYWORDS,
    morph_state: combo.morphState,
    combo_easter_egg: true,
    mandarin_trap: false,
    is_sweet_talk: isSweetTalkPhrase(rawText),
    gender_greeting: detectGenderGreeting(rawText),
    object_id: objectId,
    mode,
  };
}

function buildReactionResponse(
  card,
  {
    score,
    tier,
    recognizedText,
    recognizedJyutping,
    misheardJoke,
    liuReplyYue,
    liuReplyEn,
    objectId = '',
    morphState,
    comboEasterEgg = false,
    mandarinTrap = false,
    accentPenalty = false,
    spokenLang = null,
    isSweetTalk = false,
    mode,
    extra = {},
  }
) {
  const clampedScore = Math.max(0, Math.min(100, Math.round(score)));
  const resolvedTier = tier || scoreToTier(clampedScore);
  const tierKey = `tier${resolvedTier}`;
  const reaction = card?.reactions?.[tierKey] || {};
  const resolvedMorph = morphState || resolveDefaultMorphState(card, resolvedTier, objectId);

  const resolvedText = recognizedText ?? reaction.recognized_sample ?? card?.word_yue ?? '';
  const isMockT3 = mode === 'mock_tier' && resolvedTier === 3;
  const isLoudVolcanoT3 =
    mode === 'offline_demo' &&
    resolvedTier === 3 &&
    card?.card_id === 'C3_05' &&
    /喷火|火山|响/.test(String(liuReplyYue || misheardJoke || ''));

  // Only run threshold-gated mishear matching against REAL recognized speech (never synthetic fallback sample!)
  const realRecognizedForMishear = typeof recognizedText === 'string' ? recognizedText : '';
  const mishearMatch =
    resolvedTier === 3 && !isMockT3 && !isLoudVolcanoT3 && realRecognizedForMishear.trim().length > 0
      ? matchMishearScene(realRecognizedForMishear, { targetCardId: card?.card_id })
      : null;

  const mishearCgTriggered = Boolean(mishearMatch) || isMockT3 || isLoudVolcanoT3;
  const mishearCgCardId = mishearMatch
    ? mishearMatch.cardId
    : isMockT3 || isLoudVolcanoT3
      ? card?.card_id || null
      : null;
  const mishearConfidence = mishearMatch
    ? mishearMatch.confidence
    : isMockT3
      ? 1
      : isLoudVolcanoT3
        ? 0.95
        : 0;
  const resolvedMishearCgUrl = mishearMatch
    ? `/game-assets/cg/mishear/cg_mishear_${mishearMatch.cardId}.jpg`
    : isMockT3 || isLoudVolcanoT3
      ? reaction.cg_url || null
      : null;

  const isUnmatchedT3Miss = resolvedTier === 3 && !mishearCgTriggered;
  const fallbackMissYue = `嗯？街坊冇听清楚喎～再试着念一次「${card?.word_yue || '目标词'}」，或点右上角偷瞄小抄！`;
  const fallbackMissEn = `Hmm? The local didn't quite catch that — try saying "${card?.word_yue || 'the phrase'}" again or open Quick Peek!`;

  return {
    score: clampedScore,
    tier: resolvedTier,
    recognized_text: resolvedText,
    recognized_jyutping: recognizedJyutping ?? reaction.recognized_jyutping ?? card?.jyutping ?? '',
    misheard_joke:
      resolvedTier === 1
        ? null
        : misheardJoke !== undefined
          ? misheardJoke
          : isUnmatchedT3Miss
            ? null
            : reaction.misheard_joke ?? null,
    liu_state: tierToLiuState(resolvedTier),
    liu_reply_yue: liuReplyYue || (isUnmatchedT3Miss ? fallbackMissYue : reaction.liu_reply_yue || '收到！'),
    liu_reply_en: liuReplyEn || (isUnmatchedT3Miss ? fallbackMissEn : reaction.liu_reply_en || 'Got it!'),
    mishear_cg_url: resolvedMishearCgUrl,
    mishear_cg_card_id: mishearCgCardId,
    mishear_confidence: mishearConfidence,
    mishear_cg_triggered: mishearCgTriggered,
    needs_rescue: resolvedTier === 3,
    rescue_keywords: RESCUE_KEYWORDS,
    morph_state: resolvedMorph,
    combo_easter_egg: Boolean(comboEasterEgg),
    mandarin_trap: Boolean(mandarinTrap),
    accent_penalty: Boolean(accentPenalty),
    spoken_lang: spokenLang || (mandarinTrap ? 'mandarin' : null),
    is_sweet_talk: Boolean(isSweetTalk),
    gender_greeting: detectGenderGreeting(recognizedText ?? ''),
    ...(objectId ? { object_id: objectId } : {}),
    mode,
    ...extra,
  };
}

/**
 * Deterministic mock evaluation (mock_tier: 1 | 2 | 3).
 */
export function evaluateMockTier(
  card,
  mockTier,
  { objectId = '', isRescue = false, isRetention = false, hiddenPrice = false } = {}
) {
  const tier = Number(mockTier);
  const scoreMap = { 1: 93, 2: 68, 3: 24 };
  const resolvedTier = tier === 1 || tier === 2 || tier === 3 ? tier : 1;

  if (isRetention) {
    const retained = resolvedTier !== 3;
    return {
      score: scoreMap[resolvedTier],
      tier: resolvedTier,
      recognized_text: retained ? '等阵' : '???',
      recognized_jyutping: retained ? 'dang2 zan6' : '',
      misheard_joke: retained ? null : '客人已经转身走出档口啦！',
      liu_state: retained ? 'liu_success' : 'liu_panic',
      liu_reply_yue: retained ? '好啦，畀多十秒你！快啲讲清楚要乜啦！' : '听唔清呀，客人已经转身走咗啦！',
      liu_reply_en: retained
        ? 'Fine, 10 more seconds! Tell me what you want quick!'
        : "Didn't catch that—the customer walked off!",
      needs_rescue: false,
      rescue_keywords: RESCUE_KEYWORDS,
      retention_keywords: RETENTION_KEYWORDS,
      retention_success: retained,
      morph_state: retained ? 'perfect' : 'wobbly',
      combo_easter_egg: false,
      mandarin_trap: false,
      is_sweet_talk: false,
      ...(objectId ? { object_id: objectId } : {}),
      mode: 'mock_tier',
    };
  }

  const extra = {};
  if (isRescue) {
    extra.rescue_success = resolvedTier !== 3;
  }
  if (
    !isRescue &&
    objectId === 'obj_pricetag' &&
    resolvedTier === 1 &&
    (hiddenPrice || card?.card_id === 'C2_02')
  ) {
    extra.price_revealed_action = true;
  }

  return buildReactionResponse(card, {
    score: scoreMap[resolvedTier],
    tier: resolvedTier,
    objectId,
    mandarinTrap: false,
    isSweetTalk: false,
    mode: 'mock_tier',
    extra,
  });
}

/**
 * Check if spoken text matches rescue keywords (唔好 / 等阵).
 */
export function isRescuePhrase(spokenText) {
  const norm = normalizeText(spokenText);
  const compact = stripSpaces(spokenText);
  if (!norm) return false;
  return RESCUE_PATTERNS.some((p) => {
    const np = normalizeText(p);
    return norm.includes(np) || compact.includes(stripSpaces(p));
  });
}

/**
 * Check if spoken text matches customer-retention keywords (等阵 / 唔好走住 / 唔好 / 等一下).
 */
export function isRetentionPhrase(spokenText) {
  const norm = normalizeText(spokenText);
  const compact = stripSpaces(spokenText);
  if (!norm) return false;
  return RETENTION_PATTERNS.some((p) => {
    const np = normalizeText(p);
    return norm.includes(np) || compact.includes(stripSpaces(p));
  });
}

export function evaluateRetentionText(card, spokenText, { objectId = '', mode = 'spoken_text' } = {}) {
  const retained = isRetentionPhrase(spokenText);
  const sweetTalk = isSweetTalkPhrase(spokenText);
  if (retained) {
    return {
      score: 92,
      tier: 1,
      recognized_text: String(spokenText || '等阵').trim(),
      recognized_jyutping: 'dang2 zan6',
      misheard_joke: null,
      liu_state: 'liu_success',
      liu_reply_yue: '好啦，畀多十秒你！快啲讲清楚要乜啦！',
      liu_reply_en: 'Fine, 10 more seconds! Tell me what you want quick!',
      needs_rescue: false,
      rescue_keywords: RESCUE_KEYWORDS,
      retention_keywords: RETENTION_KEYWORDS,
      retention_success: true,
      morph_state: 'perfect',
      combo_easter_egg: false,
      mandarin_trap: false,
      is_sweet_talk: sweetTalk,
      ...(objectId ? { object_id: objectId } : {}),
      mode,
    };
  }
  return {
    score: 22,
    tier: 3,
    recognized_text: String(spokenText || '').trim() || '???',
    recognized_jyutping: '',
    misheard_joke: '客人已经转身走出档口啦！',
    liu_state: 'liu_panic',
    liu_reply_yue: '听唔清呀，客人已经转身走咗啦！',
    liu_reply_en: "Didn't catch that—the customer walked off!",
    needs_rescue: false,
    rescue_keywords: RESCUE_KEYWORDS,
    retention_keywords: RETENTION_KEYWORDS,
    retention_success: false,
    morph_state: 'wobbly',
    combo_easter_egg: false,
    mandarin_trap: isStrictMandarinTrap(spokenText),
    is_sweet_talk: sweetTalk,
    ...(objectId ? { object_id: objectId } : {}),
    mode,
  };
}

export function evaluateRescueText(card, spokenText, { objectId = '', mode = 'spoken_text' } = {}) {
  const rescued = isRescuePhrase(spokenText);
  const sweetTalk = isSweetTalkPhrase(spokenText);
  if (rescued) {
    return {
      score: 92,
      tier: 1,
      recognized_text: String(spokenText || '唔好').trim(),
      recognized_jyutping: 'm4 hou2',
      misheard_joke: null,
      liu_state: 'liu_success',
      liu_reply_yue: '好彩你喊住我！差少少就翻车啦，呼——',
      liu_reply_en: 'Phew! Good thing you shouted in time—disaster narrowly avoided!',
      needs_rescue: false,
      rescue_success: true,
      rescue_keywords: RESCUE_KEYWORDS,
      morph_state: 'perfect',
      combo_easter_egg: false,
      mandarin_trap: false,
      is_sweet_talk: sweetTalk,
      ...(objectId ? { object_id: objectId } : {}),
      mode,
    };
  }
  return buildReactionResponse(card, {
    score: 22,
    tier: 3,
    recognizedText: String(spokenText || '').trim() || '???',
    liuReplyYue: '听唔清楚呀！已经刹唔住车啦——轰！',
    liuReplyEn: "Didn't catch the stop word! Too late to brake—BOOM!",
    objectId,
    mandarinTrap: isStrictMandarinTrap(spokenText),
    isSweetTalk: sweetTalk,
    mode,
    extra: { rescue_success: false },
  });
}

/**
 * Compute character overlap ratio between two compact strings.
 */
function charOverlapRatio(a, b) {
  if (!a || !b) return 0;
  const setA = new Set([...a]);
  const setB = new Set([...b]);
  let common = 0;
  for (const ch of setA) {
    if (setB.has(ch)) common += 1;
  }
  return common / Math.max(setA.size, setB.size);
}

/**
 * Score spoken_text (from Web SpeechRecognition or text fallback) strictly for Cantonese closeness.
 * Penalizes Mandarin-only substitutions or unrelated phrases into Tier 3 (<50).
 */
export function evaluateSpokenText(
  card,
  spokenText,
  { isRescue = false, isRetention = false, objectId = '', hiddenPrice, expectedGender = '' } = {}
) {
  const genderT3Overrides =
    card?.card_id === 'C2_01'
      ? expectedGender === 'male'
        ? {
            liuReplyYue: '把打招呼喊成「两蚊」？明哥挥着斩骨刀满头问号：两蚊连猪骨边都买唔到呀！买菜无论男女直接喊「老板 / 老细」就啱啦！',
            liuReplyEn: 'Misheard as "Two dollars"?! Bro Ming raises his cleaver in confusion: ¥2 won\'t even buy a bone—just greet any vendor as Boss (Laoban / Lou-sai)!',
            misheardJoke: '空耳成「两蚊」——明哥挥着斩骨刀满头问号！',
          }
        : expectedGender === 'female'
          ? {
              liuReplyYue: '把打招呼喊成「两蚊」？芳姐笑着把菜篮往后挪：两蚊只够买半条葱啦！买菜无论男女直接喊「老板 / 老细」就啱啦！',
              liuReplyEn: 'Misheard as "Two dollars"?! Auntie Fang laughs and pulls back the basket: ¥2 only buys half a scallion—just greet any vendor as Boss (Laoban / Lou-sai)!',
              misheardJoke: '空耳成「两蚊」——芳姐笑着把菜篮挪远了！',
            }
          : {}
      : {};
  if (isRetention) {
    return evaluateRetentionText(card, spokenText, { objectId, mode: 'spoken_text' });
  }
  if (isRescue) {
    return evaluateRescueText(card, spokenText, { objectId, mode: 'spoken_text' });
  }

  const raw = String(spokenText || '').trim();
  const norm = normalizeText(raw);
  const compact = stripSpaces(raw);
  const untoned = stripToneNumbers(raw);
  const sweetTalk = isSweetTalkPhrase(raw);

  if (!norm) {
    return buildReactionResponse(card, {
      score: 12,
      tier: 3,
      recognizedText: '（无声 / 没听清）',
      objectId,
      mandarinTrap: false,
      isSweetTalk: false,
      mode: 'spoken_text',
    });
  }

  // 0. Check cross-object free-combo easter eggs FIRST when player targets an interactive object/NPC
  if (objectId) {
    const combo = matchObjectCombo(objectId, card, raw);
    if (combo) {
      return buildComboResponse(combo, { rawText: raw, objectId, mode: 'spoken_text' });
    }
  }

  // 0.5 Two-step hidden-price reveal on obj_pricetag when asking 几多钱/幾多錢/gei do cin
  const canRevealHiddenPrice =
    objectId === 'obj_pricetag' &&
    isAskPricePhrase(raw) &&
    (hiddenPrice === true || (hiddenPrice !== false && card?.card_id === 'C2_02'));

  if (canRevealHiddenPrice && card?.card_id !== 'C2_02') {
    return buildReactionResponse(card, {
      score: 93,
      tier: 1,
      recognizedText: raw,
      recognizedJyutping: 'gei2 do1 cin2',
      liuReplyYue: '阿姨即刻揭开街坊实价：唔呃你，快啲再讲「平啲啦」砍价！',
      liuReplyEn: 'Auntie reveals the honest local price! Now haggle with "Peng Di Laa"!',
      objectId,
      morphState: 'perfect',
      mandarinTrap: false,
      isSweetTalk: sweetTalk,
      mode: 'spoken_text',
      extra: { price_revealed_action: true },
    });
  }

  const priceRevealExtra = canRevealHiddenPrice ? { price_revealed_action: true } : {};

  const rule = CARD_RULES[card.card_id] || {
    native: [card.word_yue],
    jyutping: [card.jyutping],
    untoned: [stripToneNumbers(card.jyutping)],
    nearMiss: [],
    mandarinTraps: [],
  };

  // 1. Check Mandarin-only traps & classic mishears FIRST (strict referee prevents "too smart" guessing!)
  // Guard: never let a shorter trap substring (e.g. "花茶" inside "菊花茶") block an exact native target word!
  const matchesOwnNative = (rule.native || []).some((candidate) => {
    const candCompact = stripSpaces(candidate);
    return compact === candCompact || (candCompact.length >= 2 && compact.includes(candCompact));
  });
  // Note: If the player speaks a polite conversational sentence (e.g., "请问这个多少钱" / "下次还在这里买"),
  // allow it to fall through to Step 7.5 (Tier 2 communicative pass), while keeping bare traps as Tier 3!
  const hasPoliteSentenceFrame =
    compact.length >= 5 &&
    /请问|下次|再来|再买|老板|阿姨|大叔|麻烦|可以|能不能|please|thank|excuse/.test(norm);
  if (!hasPoliteSentenceFrame && !matchesOwnNative) {
    for (const trap of rule.mandarinTraps) {
      const trapNorm = normalizeText(trap);
      const trapCompact = stripSpaces(trap);
      if (
        norm === trapNorm ||
        compact === trapCompact ||
        (trapCompact.length >= 2 && compact.includes(trapCompact))
      ) {
        return buildReactionResponse(card, {
          score: 26,
          tier: 3,
          recognizedText: raw,
          recognizedJyutping: card.reactions?.tier3?.recognized_jyutping || card.jyutping,
          objectId,
          mandarinTrap: true,
          isSweetTalk: sweetTalk,
          mode: 'spoken_text',
          ...genderT3Overrides,
        });
      }
    }
  }

  // 2. Exact Cantonese native match (Simplified / Traditional / colloquial)
  for (const candidate of rule.native) {
    const candCompact = stripSpaces(candidate);
    if (compact === candCompact || (candCompact.length >= 2 && compact.includes(candCompact))) {
      // If wrapped in clearly Mandarin phrasing (e.g. "请问我要一份虾饺", "麻烦给我来笼烧卖"),
      // halve the score (accent_penalty) while letting communication succeed at Tier 2!
      if (isMandarinFramedInput(raw)) {
        const baseScore = 92;
        const halved = Math.round(baseScore * 0.5);
        return buildReactionResponse(card, {
          score: halved,
          tier: 2,
          recognizedText: raw,
          recognizedJyutping: card.jyutping,
          liuReplyYue: `听得明你讲普通话，不过直接用普通话念得分同赏金对半（${halved}分）！试下用地道粤语「${card.word_yue} (${card.jyutping})」拿满分啦！`,
          liuReplyEn: `Understood your Mandarin, but Mandarin/English halves your score & coins (${halved} pts)! Try Cantonese "${card.word_yue} (${card.jyutping})" for full marks!`,
          objectId,
          mandarinTrap: false,
          accentPenalty: true,
          spokenLang: 'mandarin',
          isSweetTalk: sweetTalk,
          mode: 'spoken_text',
          extra: priceRevealExtra,
        });
      }
      // Extra guard: if user said a much longer sentence wrapping just a generic word, cap slightly
      const ratio = candCompact.length / Math.max(compact.length, 1);
      const score = ratio >= 0.5 ? 95 : 88;
      return buildReactionResponse(card, {
        score,
        tier: 1,
        recognizedText: raw,
        recognizedJyutping: card.jyutping,
        objectId,
        mandarinTrap: false,
        accentPenalty: false,
        spokenLang: 'cantonese',
        isSweetTalk: sweetTalk,
        mode: 'spoken_text',
        extra: priceRevealExtra,
      });
    }
  }

  // 3. Exact Jyutping match with tone numbers
  for (const jp of rule.jyutping) {
    const jpNorm = normalizeText(jp);
    if (norm === jpNorm || compact === stripSpaces(jpNorm)) {
      return buildReactionResponse(card, {
        score: 92,
        tier: 1,
        recognizedText: raw,
        recognizedJyutping: card.jyutping,
        objectId,
        mandarinTrap: false,
        accentPenalty: false,
        spokenLang: 'cantonese',
        isSweetTalk: sweetTalk,
        mode: 'spoken_text',
        extra: priceRevealExtra,
      });
    }
  }

  // 4. Untoned Jyutping / Cantonese phonetic approximation
  for (const ut of rule.untoned) {
    const utNorm = normalizeText(ut);
    if (untoned === utNorm || compact === stripSpaces(utNorm)) {
      return buildReactionResponse(card, {
        score: 86,
        tier: 1,
        recognizedText: raw,
        recognizedJyutping: card.jyutping,
        objectId,
        mandarinTrap: false,
        accentPenalty: false,
        spokenLang: 'cantonese',
        isSweetTalk: sweetTalk,
        mode: 'spoken_text',
        extra: priceRevealExtra,
      });
    }
  }

  // 4.5 Direct English translation or Mandarin pinyin reading -> SCORE HALVED (对半分)!
  const englishDirectList = Array.isArray(rule.englishDirect) ? rule.englishDirect : [];
  const mandarinDirectList = Array.isArray(rule.mandarinDirect) ? rule.mandarinDirect : [];
  const matchedEnglishDirect = englishDirectList.some((en) => {
    const enNorm = normalizeText(en);
    const enCompact = stripSpaces(en);
    return norm === enNorm || compact === enCompact || (enNorm.length >= 4 && norm.includes(enNorm));
  });
  const matchedMandarinDirect = mandarinDirectList.some((md) => {
    const mdNorm = normalizeText(md);
    const mdCompact = stripSpaces(md);
    return norm === mdNorm || compact === mdCompact;
  });
  if (matchedEnglishDirect || matchedMandarinDirect) {
    const detectedLang = matchedEnglishDirect ? 'english' : 'mandarin';
    const halved = 46;
    return buildReactionResponse(card, {
      score: halved,
      tier: 2,
      recognizedText: raw,
      recognizedJyutping: card.jyutping,
      liuReplyYue:
        detectedLang === 'english'
          ? `街坊听得明你讲英语，不过直接用英语念得分同赏金对半（${halved}分）！试下用地道粤语「${card.word_yue} (${card.jyutping})」拿满分啦！`
          : `街坊听得明你讲普通话，不过直接用普通话念得分同赏金对半（${halved}分）！试下用地道粤语「${card.word_yue} (${card.jyutping})」拿满分啦！`,
      liuReplyEn: `Understood your ${detectedLang === 'english' ? 'English' : 'Mandarin'}, but score & coins are halved (${halved} pts)! Speak Cantonese "${card.word_yue} (${card.jyutping})" for full rewards!`,
      objectId,
      mandarinTrap: false,
      accentPenalty: true,
      spokenLang: detectedLang,
      isSweetTalk: sweetTalk,
      mode: 'spoken_text',
      extra: { ...priceRevealExtra, gender_greeting: detectGenderGreeting(raw) },
    });
  }

  // 5. Known Tier 2 near-misses
  for (const near of rule.nearMiss) {
    const nearCompact = stripSpaces(near);
    if (compact === nearCompact || (nearCompact.length >= 2 && compact.includes(nearCompact))) {
      return buildReactionResponse(card, {
        score: 69,
        tier: 2,
        recognizedText: raw,
        recognizedJyutping: card.reactions?.tier2?.recognized_jyutping || card.jyutping,
        objectId,
        mandarinTrap: false,
        isSweetTalk: sweetTalk,
        mode: 'spoken_text',
      });
    }
  }

  // 5.5 BUG-60: Check calibrated mishear gags BEFORE partial character overlap (Step 6),
  // so genuine gags like "墙粉" (sharing "粉" with "肠粉") or "吓哭草" (sharing "草" with "夏枯草")
  // trigger their dedicated Tier 3 Mishear CG instead of being swallowed by a 1-char overlap!
  if (!hasPoliteSentenceFrame) {
    const calibratedMishear = matchMishearScene(raw, { targetCardId: card.card_id });
    if (calibratedMishear) {
      return buildReactionResponse(card, {
        score: 26,
        tier: 3,
        recognizedText: raw,
        recognizedJyutping: card.reactions?.tier3?.recognized_jyutping || card.jyutping,
        objectId,
        mandarinTrap: true,
        isSweetTalk: sweetTalk,
        mode: 'spoken_text',
        ...genderT3Overrides,
      });
    }
  }

  // 6. Partial character overlap with native Cantonese variants (excluding single-char accidental hits on traps)
  let bestOverlap = 0;
  for (const candidate of rule.native) {
    const candCompact = stripSpaces(candidate);
    bestOverlap = Math.max(bestOverlap, charOverlapRatio(compact, candCompact));
  }

  if (bestOverlap >= 0.5) {
    const score = Math.round(56 + bestOverlap * 24);
    return buildReactionResponse(card, {
      score: Math.min(82, score),
      tier: 2,
      recognizedText: raw,
      recognizedJyutping: card.reactions?.tier2?.recognized_jyutping || card.jyutping,
      objectId,
      mandarinTrap: false,
      isSweetTalk: sweetTalk,
      mode: 'spoken_text',
    });
  }

  // 7. Partial romanization word overlap (e.g. player nailed 1 of 2 syllables in Jyutping)
  const targetTokens = stripToneNumbers(card.jyutping).split(' ').filter(Boolean);
  const inputTokens = untoned.split(' ').filter(Boolean);
  if (targetTokens.length > 0 && inputTokens.length > 0) {
    let matchedTokens = 0;
    for (const tk of targetTokens) {
      if (inputTokens.some((it) => it === tk || (tk.length >= 3 && it.startsWith(tk.slice(0, 3))))) {
        matchedTokens += 1;
      }
    }
    const tokenRatio = matchedTokens / targetTokens.length;
    if (tokenRatio >= 0.5) {
      return buildReactionResponse(card, {
        score: Math.round(58 + tokenRatio * 20),
        tier: 2,
        recognizedText: raw,
        objectId,
        mandarinTrap: false,
        isSweetTalk: sweetTalk,
        mode: 'spoken_text',
      });
    }
  }

  // 7.5 Polite English or conversational Mandarin fallback -> HALVED score & coins (对半分)!
  const meaningWords = normalizeText(card?.meaning_en || '')
    .split(' ')
    .filter((w) => w.length >= 4);
  const matchedEnglishMeaning =
    meaningWords.length > 0 && meaningWords.some((w) => norm.includes(w));
  const politeFreeTalk =
    /下次|再来|再买|多谢|麻烦|请问|便宜|多少|怎么卖|打折|少点|玉米|胡萝卜|猪骨|菜心|please|thank|cheaper|discount|how much|scallion|herbal|tea|soup/.test(
      norm
    );
  if (matchedEnglishMeaning || politeFreeTalk) {
    const detectedLang = matchedEnglishMeaning || isEnglishLikeText(raw) ? 'english' : 'mandarin';
    const halved = 46;
    return buildReactionResponse(card, {
      score: halved,
      tier: 2,
      recognizedText: raw,
      liuReplyYue:
        detectedLang === 'english'
          ? `街坊听懂你的英语意思啦，但直接用英语念得分同赏金对半（${halved}分）！试下讲地道粤语「${card.word_yue}」拿满分吧！`
          : `街坊听懂你的普通话啦，但直接用普通话念得分同赏金对半（${halved}分）！试下讲地道粤语「${card.word_yue}」拿满分吧！`,
      liuReplyEn: `The local understood your ${detectedLang === 'english' ? 'English' : 'Mandarin'}, but score & coins are halved (${halved} pts)! Speak Cantonese "${card.word_yue}" for full marks!`,
      objectId,
      mandarinTrap: false,
      accentPenalty: true,
      spokenLang: detectedLang,
      isSweetTalk: sweetTalk,
      mode: 'spoken_text',
      extra: { ...priceRevealExtra, gender_greeting: detectGenderGreeting(raw) },
    });
  }

  // 8. Unrelated / off-target text -> strict Tier 3 mishear chaos!
  return buildReactionResponse(card, {
    score: 28,
    tier: 3,
    recognizedText: raw,
    objectId,
    mandarinTrap: isStrictMandarinTrap(raw),
    isSweetTalk: sweetTalk,
    mode: 'spoken_text',
    ...genderT3Overrides,
  });
}

/**
 * Analyze uploaded audio buffer for basic duration and RMS energy.
 * Parses RIFF/WAVE PCM headers accurately; falls back to byte-size & entropy heuristics for WebM/OGG/MP4.
 */
export function analyzeAudioBuffer(buffer, { mimeType = '', durationMs, clientRms } = {}) {
  const bytes = Buffer.isBuffer(buffer) ? buffer.length : 0;
  let estDurationMs = Number.isFinite(Number(durationMs)) && Number(durationMs) > 0 ? Number(durationMs) : 0;
  let rms = Number.isFinite(Number(clientRms)) && Number(clientRms) >= 0 ? Number(clientRms) : null;

  if (Buffer.isBuffer(buffer) && bytes >= 44 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WAVE') {
    const channels = buffer.readUInt16LE(22) || 1;
    const sampleRate = buffer.readUInt32LE(24) || 16000;
    const bitsPerSample = buffer.readUInt16LE(34) || 16;

    // Locate 'data' subchunk
    let offset = 12;
    let dataStart = 44;
    let dataSize = bytes - 44;
    while (offset + 8 <= bytes) {
      const chunkId = buffer.toString('ascii', offset, offset + 4);
      const chunkSize = buffer.readUInt32LE(offset + 4);
      if (chunkId === 'data') {
        dataStart = offset + 8;
        dataSize = Math.min(chunkSize, bytes - dataStart);
        break;
      }
      offset += 8 + chunkSize;
    }

    const bytesPerSecond = sampleRate * channels * (bitsPerSample / 8);
    if (bytesPerSecond > 0 && !estDurationMs) {
      estDurationMs = Math.round((dataSize / bytesPerSecond) * 1000);
    }

    if (rms === null && bitsPerSample === 16 && dataSize >= 2) {
      let sumSq = 0;
      const sampleCount = Math.min(Math.floor(dataSize / 2), 48000);
      const step = Math.max(1, Math.floor(Math.floor(dataSize / 2) / sampleCount));
      let counted = 0;
      for (let i = 0; i + 1 < dataSize; i += step * 2) {
        const sample = buffer.readInt16LE(dataStart + i) / 32768;
        sumSq += sample * sample;
        counted += 1;
      }
      rms = counted > 0 ? Math.sqrt(sumSq / counted) : 0;
    }
  }

  if (!estDurationMs) {
    // Rough heuristic: ~6 KB/s for compressed WebM/Opus or M4A
    estDurationMs = bytes > 0 ? Math.max(150, Math.min(6000, Math.round((bytes / 6000) * 1000))) : 0;
  }

  if (rms === null) {
    if (bytes < 64) {
      rms = 0.005;
    } else {
      // Estimate signal variation from payload bytes
      let variance = 0;
      const sampleLen = Math.min(bytes, 2048);
      for (let i = 32; i < sampleLen; i += 1) {
        const diff = buffer[i] - 128;
        variance += diff * diff;
      }
      const normVar = Math.sqrt(variance / Math.max(1, sampleLen - 32)) / 128;
      rms = Math.min(0.95, Math.max(0.02, normVar * 0.45));
    }
  }

  return {
    bytes,
    mimeType,
    durationMs: estDurationMs,
    rms: Number(rms.toFixed(4)),
  };
}

/**
 * Offline deterministic demo evaluator when no live voice LLM is configured.
 * Uses audio duration/RMS heuristics + chapter-specific volume mechanics so it NEVER crashes.
 */
export function evaluateAudioOfflineDemo({
  card,
  audioBuffer,
  mimeType = '',
  durationMs,
  clientRms,
  isRescue = false,
  isRetention = false,
  objectId = '',
}) {
  const stats = analyzeAudioBuffer(audioBuffer, { mimeType, durationMs, clientRms });

  if (isRetention) {
    const retained = stats.bytes >= 256 && stats.rms >= 0.02;
    return {
      ...evaluateRetentionText(card, retained ? '等阵' : '', { objectId, mode: 'offline_demo' }),
      audio_stats: stats,
    };
  }

  if (isRescue) {
    const rescued = stats.bytes >= 256 && stats.rms >= 0.02;
    return {
      ...evaluateRescueText(card, rescued ? '唔好' : '', { objectId, mode: 'offline_demo' }),
      audio_stats: stats,
    };
  }

  // Silent or empty audio -> Tier 3
  if (stats.bytes < 200 || stats.rms < 0.012 || stats.durationMs < 180) {
    return buildReactionResponse(card, {
      score: 25,
      tier: 3,
      objectId,
      mode: 'offline_demo',
      extra: { audio_stats: stats },
    });
  }

  // Chapter 3 flame volume mechanics:
  // C3_05 (细火) requires a gentle voice; shouting (high RMS) causes a volcano eruption (T3)!
  if (card.card_id === 'C3_05' && stats.rms >= 0.48) {
    return buildReactionResponse(card, {
      score: 30,
      tier: 3,
      objectId,
      mode: 'offline_demo',
      extra: { audio_stats: stats },
    });
  }

  // C3_04 (大火) rewards loud/firm voice; whispering yields T2
  if (card.card_id === 'C3_04' && stats.rms < 0.08) {
    return buildReactionResponse(card, {
      score: 66,
      tier: 2,
      objectId,
      mode: 'offline_demo',
      extra: { audio_stats: stats },
    });
  }

  // Very short clip (< 450ms) -> Tier 2 (rushed pronunciation)
  if (stats.durationMs < 450) {
    return buildReactionResponse(card, {
      score: 71,
      tier: 2,
      objectId,
      mode: 'offline_demo',
      extra: { audio_stats: stats },
    });
  }

  // Deterministic demo scoring from audio hash + healthy speech signal
  const digest = Buffer.isBuffer(audioBuffer) && audioBuffer.length > 0
    ? crypto.createHash('sha256').update(audioBuffer.subarray(0, Math.min(audioBuffer.length, 4096))).digest()
    : Buffer.from([128]);
  const bucket = digest[0] % 10;

  // Healthy spoken clips mostly score T1 (86-96) or T2 (68-82) in offline demo mode
  if (bucket <= 6) {
    const score = 86 + (digest[0] % 10);
    return buildReactionResponse(card, {
      score,
      tier: 1,
      objectId,
      mode: 'offline_demo',
      extra: { audio_stats: stats },
    });
  }

  const score = 64 + (digest[0] % 18);
  return buildReactionResponse(card, {
    score,
    tier: 2,
    objectId,
    mode: 'offline_demo',
    extra: { audio_stats: stats },
  });
}

function guessAudioFormat(mimeType = '', filename = '') {
  const lower = `${mimeType} ${filename}`.toLowerCase();
  if (lower.includes('wav')) return 'wav';
  if (lower.includes('mp3') || lower.includes('mpeg')) return 'mp3';
  if (lower.includes('m4a') || lower.includes('mp4')) return 'mp4';
  if (lower.includes('ogg')) return 'ogg';
  return 'webm';
}

function extractJsonObject(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
}

/**
 * Live OpenAI-compatible / Qwen-Omni Cantonese audio judge.
 * Uses a strict Cantonese referee prompt so Mandarin or off-tone speech scores < 50 (T3).
 */
export async function evaluateAudioWithLLM({
  card,
  chapter,
  round,
  audioBuffer,
  mimeType = '',
  filename = '',
  isRescue = false,
  isRetention = false,
  objectId = '',
}) {
  const apiKey = process.env.VOICE_LLM_API_KEY;
  const baseUrl = (process.env.VOICE_LLM_BASE_URL || '').replace(/\/+$/, '');
  const model = process.env.VOICE_LLM_MODEL || 'qwen-omni-turbo';
  const timeoutMs = Number(process.env.VOICE_LLM_TIMEOUT_MS || 8000);

  if (!apiKey || !baseUrl || !Buffer.isBuffer(audioBuffer) || audioBuffer.length === 0) {
    return null;
  }

  const format = guessAudioFormat(mimeType, filename);
  const base64Audio = audioBuffer.toString('base64');

  const systemPrompt = isRetention
    ? [
        'You are a strict Cantonese pronunciation referee for the game "Canton Bite: A Day with Liu".',
        'A customer is about to walk away; the player must shout a Cantonese retention phrase ("等阵" dang2 zan6, "唔好走住" m4 hou2 zau2 zyu6, "唔好", or "等一下") to call them back.',
        'Return ONLY valid JSON with fields: score (0-100), tier (1|2|3), recognized_text, recognized_jyutping, retention_success (boolean), liu_reply_yue, liu_reply_en, misheard_joke (string or null).',
      ].join(' ')
    : isRescue
      ? [
          'You are a strict Cantonese pronunciation referee for the game "Canton Bite: A Day with Liu".',
          'The player is trying to SHOUT a Cantonese rescue keyword ("唔好" m4 hou2 OR "等阵" dang2 zan6) to stop Liu Kanshan from causing chaos.',
          'Return ONLY valid JSON with fields: score (0-100), tier (1|2|3), recognized_text, recognized_jyutping, rescue_success (boolean), liu_reply_yue, liu_reply_en, misheard_joke (string or null).',
        ].join(' ')
      : [
          'You are a STRICT Cantonese pronunciation referee for the comedy game "Canton Bite: A Day with Liu".',
          `Target Cantonese word: "${card.word_yue}" (Jyutping: "${card.jyutping}", meaning: "${card.meaning_en}").`,
          `Scene: ${chapter?.title_zh || ''} (${round?.customer_line_zh || ''}).`,
          objectId ? `Interactive target object: ${objectId}.` : '',
          'CRITICAL RULES:',
          '1. Do NOT give full Cantonese credit if the player speaks in Mandarin (普通话发音) or English (英语直接念)!',
          '2. If the player reads the target dish/word/meaning directly in Mandarin or English (understandable but NOT Cantonese pronunciation), set spoken_language to "mandarin" or "english", set tier to 2, and HALVE the score to 45-48 (half of a Cantonese pass) while reminding them in liu_reply_yue/liu_reply_en that Mandarin/English halves score & coins.',
          '3. Wrong vocabulary, classic Mandarin-only traps/mishears, mumbled/silent audio, or severely garbled tones MUST score < 50 (tier 3) with a hilarious Cantonese mishear joke.',
          '4. Partially understandable Cantonese with noticeable accent/tone drift scores 55-84 (tier 2, spoken_language "cantonese").',
          '5. Clear, authentic Cantonese matching the target word and tones scores 85-100 (tier 1, spoken_language "cantonese").',
          'Return ONLY valid JSON (no markdown) with keys: score (integer 0-100), tier (1|2|3), spoken_language ("cantonese"|"mandarin"|"english"|"other"), recognized_text (string), recognized_jyutping (string), misheard_joke (string or null), liu_reply_yue (string), liu_reply_en (string).',
        ]
          .filter(Boolean)
          .join(' ');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const endpoint = baseUrl.endsWith('/chat/completions')
      ? baseUrl
      : `${baseUrl}/chat/completions`;

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: isRetention
                  ? 'Did the player clearly say Cantonese "等阵", "唔好走住", "唔好", or "等一下" to stop the customer from leaving?'
                  : isRescue
                    ? 'Did the player clearly say Cantonese "唔好" or "等阵"?'
                    : `Grade the player's Cantonese pronunciation of "${card.word_yue}" (${card.jyutping}). Output strict JSON only.`,
              },
              {
                type: 'input_audio',
                input_audio: {
                  data: base64Audio,
                  format,
                },
              },
            ],
          },
        ],
      }),
      signal: controller.signal,
    });

    if (!resp.ok) {
      return null;
    }

    const payload = await resp.json();
    const content = payload?.choices?.[0]?.message?.content;
    const textContent = Array.isArray(content)
      ? content.map((part) => (typeof part === 'string' ? part : part?.text || '')).join('\n')
      : String(content || '');

    const parsed = extractJsonObject(textContent);
    if (!parsed || typeof parsed.score !== 'number') {
      return null;
    }

    const rawScore = Math.max(0, Math.min(100, Math.round(parsed.score)));
    const llmLang = String(parsed.spoken_language || '').toLowerCase();
    const isNonCantoneseDirect = llmLang === 'mandarin' || llmLang === 'english';
    // Enforce score halving (对半分) whenever live audio is spoken in Mandarin or English!
    const score =
      isNonCantoneseDirect && rawScore >= 50 ? Math.min(50, Math.round(rawScore * 0.5)) : rawScore;
    const tier = isNonCantoneseDirect
      ? parsed.tier === 3 || rawScore < 50
        ? 3
        : 2
      : scoreToTier(score);

    if (isRetention) {
      const retained = Boolean(
        parsed.retention_success ?? (isRetentionPhrase(parsed.recognized_text) || tier === 1)
      );
      return {
        score,
        tier: retained ? 1 : 3,
        recognized_text: parsed.recognized_text || (retained ? '等阵' : '???'),
        recognized_jyutping: parsed.recognized_jyutping || (retained ? 'dang2 zan6' : ''),
        misheard_joke: retained ? null : parsed.misheard_joke || '客人已经转身走出档口啦！',
        liu_state: retained ? 'liu_success' : 'liu_panic',
        liu_reply_yue:
          parsed.liu_reply_yue ||
          (retained ? '好啦，畀多十秒你！快啲讲清楚要乜啦！' : '听唔清呀，客人已经转身走咗啦！'),
        liu_reply_en:
          parsed.liu_reply_en ||
          (retained
            ? 'Fine, 10 more seconds! Tell me what you want quick!'
            : "Didn't catch that—the customer walked off!"),
        needs_rescue: false,
        rescue_keywords: RESCUE_KEYWORDS,
        retention_keywords: RETENTION_KEYWORDS,
        retention_success: retained,
        morph_state: retained ? 'perfect' : 'wobbly',
        combo_easter_egg: false,
        mandarin_trap: false,
        is_sweet_talk: isSweetTalkPhrase(parsed.recognized_text),
        ...(objectId ? { object_id: objectId } : {}),
        mode: 'live_llm',
      };
    }

    // Check if the player deliberately spoke a cross-object Cantonese combo word!
    if (!isRescue && objectId && parsed.recognized_text) {
      const combo = matchObjectCombo(objectId, card, parsed.recognized_text);
      if (combo) {
        return buildComboResponse(combo, {
          rawText: parsed.recognized_text,
          objectId,
          mode: 'live_llm',
        });
      }
    }

    const extra = isRescue
      ? { rescue_success: Boolean(parsed.rescue_success ?? tier === 1) }
      : {};
    if (
      !isRescue &&
      objectId === 'obj_pricetag' &&
      tier === 1 &&
      isAskPricePhrase(parsed.recognized_text) &&
      (round?.hidden_price === true || (round?.hidden_price !== false && card?.card_id === 'C2_02'))
    ) {
      extra.price_revealed_action = true;
    }

    const recognized = parsed.recognized_text || card.word_yue;
    const halvedReplyYue =
      isNonCantoneseDirect && tier === 2 && !/对半|减半/.test(String(parsed.liu_reply_yue || ''))
        ? `${parsed.liu_reply_yue ? `${parsed.liu_reply_yue} ` : ''}（用${llmLang === 'english' ? '英语' : '普通话'}直念，得分同赏金对半：${score}分，试下用粤语「${card.word_yue}」拿满分！）`
        : parsed.liu_reply_yue;
    const halvedReplyEn =
      isNonCantoneseDirect && tier === 2 && !/halv/i.test(String(parsed.liu_reply_en || ''))
        ? `${parsed.liu_reply_en ? `${parsed.liu_reply_en} ` : ''}(${llmLang === 'english' ? 'English' : 'Mandarin'} halves score & coins: ${score} pts — try Cantonese "${card.word_yue}"!)`
        : parsed.liu_reply_en;

    return buildReactionResponse(card, {
      score,
      tier,
      recognizedText: recognized,
      recognizedJyutping: parsed.recognized_jyutping || card.jyutping,
      misheardJoke: parsed.misheard_joke ?? undefined,
      liuReplyYue: halvedReplyYue,
      liuReplyEn: halvedReplyEn,
      objectId,
      mandarinTrap:
        Boolean(parsed.mandarin_trap) ||
        (tier === 3 && matchesCardMandarinTrap(recognized, card)),
      accentPenalty: isNonCantoneseDirect,
      spokenLang: isNonCantoneseDirect ? llmLang : 'cantonese',
      isSweetTalk: isSweetTalkPhrase(recognized),
      mode: 'live_llm',
      extra,
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
