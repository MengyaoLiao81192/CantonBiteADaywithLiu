import React, { useEffect, useRef, useState } from 'react';
import { ChapterConfig, NpcProfile, PlayerProfile } from '../types';
import { bgm8bit, BgmTheme } from '../audio/bgm8bit';
import { playSfx, stopAllVoiceAudio } from '../audio/sfx';
import { PixelIcon } from '../components/PixelIcon';
import { MishearCgCutscene } from '../components/MishearCgCutscene';
import { MISHEAR_CG_LIST, MishearCgScene } from '../data/mishearCgs';
import { ALL_WARDROBE_ITEMS } from '../data/wardrobe';
import { t } from '../i18n/text';

interface Props {
  profile: PlayerProfile;
  npcs: NpcProfile[];
  chapters?: ChapterConfig[];
  onWatchIntro: () => void;
  onWatchEncore: () => void;
  onBack: () => void;
}

interface GalleryImage {
  url: string;
  zh: string;
  en: string;
  tagZh?: string;
  tagEn?: string;
}

// 1. ALL 13 Unique Maps & Scene Pixel Artworks
const SCENE_AND_MAP_CGS: GalleryImage[] = [
  { url: '/game-assets/sprites/bg/bg_three_times.jpg', zh: '西关一日三景总览地图', en: 'Xiguan 3-Act Overview Map', tagZh: '总览地图', tagEn: 'World Map' },
  { url: '/game-assets/sprites/bg/bg_ch1.jpg', zh: '清晨 · 西关茶楼满洲花窗', en: 'Morning · Xiguan Dim Sum House', tagZh: '第 1 幕', tagEn: 'Act 1' },
  { url: '/game-assets/sprites/bg/bg_ch2_market_map.jpg', zh: '午市 · 广东街市四大档口鸟瞰地图', en: 'Noon · Wet Market 4-Stall Map', tagZh: '街市地图', tagEn: 'Market Map' },
  { url: '/game-assets/sprites/bg/bg_ch2_meat.jpg', zh: '午市 · 明哥猪肉烧腊档', en: 'Noon · Bro Ming Roast Meat Stall', tagZh: '烧腊档', tagEn: 'Meat Stall' },
  { url: '/game-assets/sprites/bg/bg_ch2_seafood.jpg', zh: '午市 · 海叔游水海鲜档', en: 'Noon · Uncle Hai Live Seafood Stall', tagZh: '海鲜档', tagEn: 'Seafood Stall' },
  { url: '/game-assets/sprites/bg/bg_ch2_tofu.jpg', zh: '午市 · 豆姨老石磨豆腐档', en: 'Noon · Auntie Dou Stone-Mill Tofu Stall', tagZh: '豆腐档', tagEn: 'Tofu Stall' },
  { url: '/game-assets/sprites/bg/bg_ch2_veg.jpg', zh: '午市 · 芳姐新鲜蔬菜档', en: 'Noon · Auntie Fang Fresh Veggie Stall', tagZh: '蔬菜档', tagEn: 'Veggie Stall' },
  { url: '/game-assets/sprites/bg/bg_ch2_feast_table.jpg', zh: '隐藏剧情 · 西关大圆桌广府满汉家宴', en: 'Hidden Feast · Xiguan Grand Round Table', tagZh: '隐藏家宴', tagEn: 'Grand Feast' },
  { url: '/game-assets/sprites/bg/bg_ch3.jpg', zh: '午后 · 西关老字号凉茶铺全景', en: 'Afternoon · Xiguan Herbal Shop Panorama', tagZh: '第 3 幕', tagEn: 'Act 3' },
  { url: '/game-assets/sprites/bg/bg_ch3_afternoon.jpg', zh: '午后 · 阿爷百子柜把脉凉茶铺', en: 'Afternoon · Herbal Shop Apothecary', tagZh: '第 3 幕', tagEn: 'Act 3' },
  { url: '/game-assets/sprites/bg/bg_ch3_sunset.jpg', zh: '黄昏 · 橘金夕阳砂锅煎药时刻', en: 'Sunset · Golden Hour Claypot Brewing', tagZh: '黄昏光影', tagEn: 'Sunset' },
  { url: '/game-assets/sprites/bg/bg_ch3_dusk.jpg', zh: '暮色 · 晚灯初上西关老街夜色', en: 'Dusk · Twilight Old Xiguan Alley', tagZh: '暮色光影', tagEn: 'Dusk' },
  { url: '/game-assets/sprites/bg/bg_ch3_ktv_room.jpg', zh: '夜场安可 · 西关复古霓虹 KTV 包厢', en: 'Encore Night · Retro Xiguan Neon KTV Lounge', tagZh: 'KTV 舞台', tagEn: 'KTV Lounge' },
];

// 2. ALL 4 Guangdong Travel CG Postcards
const TRAVEL_CGS: GalleryImage[] = [
  { url: '/game-assets/cg/travel/travel_chaoshan.jpg', zh: '潮州 · 广济桥灯光秀 & 潮汕牛肉火锅', en: 'Chaozhou · Guangji Bridge & Beef Hotpot' },
  { url: '/game-assets/cg/travel/travel_zhongshan.jpg', zh: '中山 · 孙文西路南洋骑楼 & 石岐红烧乳鸽', en: 'Zhongshan · Qilou Arcade & Roasted Squab' },
  { url: '/game-assets/cg/travel/travel_shunde.jpg', zh: '顺德 · 清晖园岭南名园 & 双皮奶捞鱼生', en: 'Shunde · Qinghui Garden & Double-Skin Milk' },
  { url: '/game-assets/cg/travel/travel_kaiping.jpg', zh: '开平 · 世界遗产稻田碉楼 & 瓦煲黄鳝饭', en: 'Kaiping · Diaolou Towers & Claypot Eel Rice' },
];

// 3. ALL 15 Special Achievement & Event CGs
const EVENT_CGS: GalleryImage[] = [
  { url: '/game-assets/cg/cg_ach01_giant_scallion.jpg', zh: '成就 CG · 巨无霸翡翠大葱传奇', en: 'Event CG · Giant Jade Scallion' },
  { url: '/game-assets/cg/cg_ach02_dimsum_ritual.jpg', zh: '成就 CG · 西关茶楼叩指礼', en: 'Event CG · Teahouse Finger Kowtow' },
  { url: '/game-assets/cg/cg_ach03_dark_potion.jpg', zh: '成就 CG · 暗黑紫色凉茶大危机', en: 'Event CG · Neon Dark Herbal Potion' },
  { url: '/game-assets/cg/cg_ach04_comedy_king.jpg', zh: '成就 CG · 空耳喜剧之王', en: 'Event CG · Mishear Comedy King' },
  { url: '/game-assets/cg/cg_ach05_clutch_rescue.jpg', zh: '成就 CG · 绝地反杀救场王', en: 'Event CG · Clutch Rescue' },
  { url: '/game-assets/cg/cg_ach06_sweet_talker.jpg', zh: '成就 CG · 街市嘴甜砍价王', en: 'Event CG · Market Sweet Talker' },
  { url: '/game-assets/cg/cg_ach07_cheat_scholar.jpg', zh: '成就 CG · 偷瞄小抄状元郎', en: 'Event CG · Quick-Peek Scholar' },
  { url: '/game-assets/cg/cg_ach08_culture_scholar.jpg', zh: '成就 CG · 广府饮食文化通', en: 'Event CG · Canton Culture Scholar' },
  { url: '/game-assets/cg/cg_ach09_budget_master.jpg', zh: '成就 CG · 精打细算买餸王', en: 'Event CG · Budget Master' },
  { url: '/game-assets/cg/cg_ach10_retention_master.jpg', zh: '成就 CG · 挽留街坊热心肠', en: 'Event CG · Neighbor Retention Pro' },
  { url: '/game-assets/cg/cg_ach11_sunset_keeper.jpg', zh: '成就 CG · 日落西关守炉人', en: 'Event CG · Sunset Stove Keeper' },
  { url: '/game-assets/cg/cg_ach12_mandarin_assassin.jpg', zh: '成就 CG · 普语刺客奇遇记', en: 'Event CG · Mandarin Assassin' },
  { url: '/game-assets/cg/cg_ach13_flawless_master.jpg', zh: '成就 CG · 一字不差粤语大师', en: 'Event CG · Flawless Cantonese Master' },
  { url: '/game-assets/cg/cg_ach14_iron_stomach.jpg', zh: '成就 CG · 铁胃硬汉干苦茶', en: 'Event CG · Iron Stomach Hero' },
  { url: '/game-assets/cg/cg_ach15_canton_sage.jpg', zh: '成就 CG · 揾食广东终极大满贯', en: 'Event CG · Grand Canton Sage' },
];

// 4. ALL 9 Souvenir Poster Artworks
const POSTER_ARTS: GalleryImage[] = [
  { url: '/game-assets/posters/gold_canton.jpg', zh: '广府金箔 · 广州塔与西关印象', en: 'Gold Foil · Canton Impression', tagZh: '金箔', tagEn: 'Gold' },
  { url: '/game-assets/posters/gold_lion.jpg', zh: '广府金箔 · 岭南醒狮贺岁', en: 'Gold Foil · Lingnan Lion Dance', tagZh: '金箔', tagEn: 'Gold' },
  { url: '/game-assets/posters/gold_qilou.jpg', zh: '广府金箔 · 百年骑楼老街', en: 'Gold Foil · Heritage Qilou Street', tagZh: '金箔', tagEn: 'Gold' },
  { url: '/game-assets/posters/pop_dimsum.jpg', zh: '港风波普 · 一盅两件点心派对', en: 'HK Pop · Dim Sum Party', tagZh: '波普', tagEn: 'Pop' },
  { url: '/game-assets/posters/pop_herbal.jpg', zh: '港风波普 · 铜葫芦清热凉茶', en: 'HK Pop · Copper Gourd Herbal Tea', tagZh: '波普', tagEn: 'Pop' },
  { url: '/game-assets/posters/pop_lemontea.jpg', zh: '港风波普 · 暴打手摇柠檬茶', en: 'HK Pop · Iced Lemon Tea', tagZh: '波普', tagEn: 'Pop' },
  { url: '/game-assets/posters/voxel_hargow.jpg', zh: '体素像素 · 水晶虾饺微缩景观', en: 'Voxel 3D · Crystal Har Gow', tagZh: '体素', tagEn: 'Voxel' },
  { url: '/game-assets/posters/voxel_charsiu.jpg', zh: '体素像素 · 蜜汁叉烧饭微缩景观', en: 'Voxel 3D · Char Siu Rice', tagZh: '体素', tagEn: 'Voxel' },
  { url: '/game-assets/posters/voxel_eggtart.jpg', zh: '体素像素 · 酥皮蛋挞微缩景观', en: 'Voxel 3D · Crispy Egg Tart', tagZh: '体素', tagEn: 'Voxel' },
];

// 5. Liu Kanshan 6 Poses
const LIU_POSES = [
  { url: '/game-assets/sprites/liu/liu_idle.png', zh: '待机', en: 'Idle' },
  { url: '/game-assets/sprites/liu/liu_listen.png', zh: '侧耳倾听', en: 'Listening' },
  { url: '/game-assets/sprites/liu/liu_success.png', zh: '地道冒星', en: 'Starry Success' },
  { url: '/game-assets/sprites/liu/liu_unsure.png', zh: '半生不熟', en: 'Unsure' },
  { url: '/game-assets/sprites/liu/liu_panic.png', zh: '空耳翻车', en: 'Mishear Panic' },
  { url: '/game-assets/sprites/liu/liu_proud.png', zh: '得意举笼', en: 'Proud' },
];

// 6. Alternate NPC Expression Busts + Corner Peekers
const ALT_NPC_BUSTS = [
  { url: '/game-assets/sprites/npc/npc_auntie_fang_happy.png?v=kairo3', zh: '芳姐 · 开心大笑', en: 'Auntie Fang · Happy' },
  { url: '/game-assets/sprites/npc/npc_auntie_fang_confused.png?v=kairo3', zh: '芳姐 · 满脸疑惑', en: 'Auntie Fang · Confused' },
  { url: '/game-assets/sprites/npc/npc_bro_ming_happy.png?v=kairo3', zh: '明哥 · 识食点赞', en: 'Bro Ming · Happy' },
  { url: '/game-assets/sprites/npc/npc_bro_ming_confused.png?v=kairo3', zh: '明哥 · 石化疑惑', en: 'Bro Ming · Confused' },
];

const PEEKER_SPRITES = [
  { url: '/game-assets/sprites/peekers/peek_mama.png', zh: '探头阿妈', en: 'Peeking Mom' },
  { url: '/game-assets/sprites/peekers/peek_grandpa.png', zh: '探头阿爷', en: 'Peeking Grandpa' },
  { url: '/game-assets/sprites/peekers/peek_bing.png', zh: '探头炳叔', en: 'Peeking Uncle Bing' },
  { url: '/game-assets/sprites/peekers/peek_fang.png', zh: '探头芳姐', en: 'Peeking Auntie Fang' },
  { url: '/game-assets/sprites/peekers/peek_ajie.png', zh: '探头阿杰', en: 'Peeking Ajie' },
  { url: '/game-assets/sprites/peekers/peek_hao.png', zh: '探头阿豪', en: 'Peeking Hao' },
];

// 7. Cooked Dishes & All Pixel Items / Herbs / Ingredients
const COOKED_DISHES = [
  { url: '/game-assets/sprites/items/dish_pork_soup.png', zh: '青红萝卜玉米猪骨老火汤', en: 'Cantonese Pork Bone Soup' },
  { url: '/game-assets/sprites/items/dish_steamed_fish.png', zh: '广式清蒸鲜活海鲈鱼', en: 'Steamed Sea Bass' },
  { url: '/game-assets/sprites/items/dish_stuffed_tofu.png', zh: '金黄客家煎酿豆腐', en: 'Hakka Stuffed Tofu' },
  { url: '/game-assets/sprites/items/dish_fish_tofu_soup.png', zh: '奶白大鱼头滚嫩豆腐汤', en: 'Fish Head & Silky Tofu Soup' },
  { url: '/game-assets/sprites/items/dish_choy_sum.png', zh: '白灼增城迟菜心', en: 'Blanched Choy Sum' },
  { url: '/game-assets/sprites/items/dish_claypot_rice.png', zh: '腊味焦香煲仔饭', en: 'Cured Meat Claypot Rice' },
];

const PIXEL_ITEMS = [
  { url: '/game-assets/sprites/items/item_C1_01.png', zh: '水晶虾饺', en: 'Har Gow' },
  { url: '/game-assets/sprites/items/item_C1_02.png', zh: '蟹籽烧卖', en: 'Siu Mai' },
  { url: '/game-assets/sprites/items/item_C1_03.png', zh: '开花叉烧包', en: 'Char Siu Bao' },
  { url: '/game-assets/sprites/items/item_C1_04.png', zh: '早茶普洱', en: 'Yum Cha Tea' },
  { url: '/game-assets/sprites/items/item_C1_05.png', zh: '茶楼叩指礼', en: 'M-goi Tea Bow' },
  { url: '/game-assets/sprites/items/item_C1_06.png', zh: '西关艇仔粥', en: 'Sampan Congee' },
  { url: '/game-assets/sprites/items/item_C1_07.png', zh: '鲜虾布拉肠粉', en: 'Shrimp Rice Roll' },
  { url: '/game-assets/sprites/items/item_C1_08.png', zh: '泮塘马蹄糕', en: 'Water Chestnut Cake' },
  { url: '/game-assets/sprites/items/item_C2_01.png', zh: '靓仔 / 靓女', en: 'Leng Zai / Neoi' },
  { url: '/game-assets/sprites/items/item_C2_02.png', zh: '几多钱（讲价牌）', en: 'How Much Sign' },
  { url: '/game-assets/sprites/items/item_C2_03.png', zh: '平啲啦（砍价券）', en: 'Cheaper Please' },
  { url: '/game-assets/sprites/items/item_C2_04.png', zh: '黯然销魂叉烧饭', en: 'Char Siu Rice' },
  { url: '/game-assets/sprites/items/item_C2_05.png', zh: '搭条葱（街市彩蛋）', en: 'Free Scallion Bonus' },
  { url: '/game-assets/sprites/items/item_pork_bone.png', zh: '煲汤猪扇骨', en: 'Soup Pork Bones' },
  { url: '/game-assets/sprites/items/item_minced_pork.png', zh: '半肥瘦脢头肉馅', en: 'Minced Pork' },
  { url: '/game-assets/sprites/items/item_spare_ribs.png', zh: '精选猪排骨', en: 'Pork Spare Ribs' },
  { url: '/game-assets/sprites/items/item_sea_bass.png', zh: '游水海鲈鱼', en: 'Live Sea Bass' },
  { url: '/game-assets/sprites/items/item_fish_head.png', zh: '水库大鱼头', en: 'Big Fish Head' },
  { url: '/game-assets/sprites/items/item_live_shrimp.png', zh: '鲜甜基围虾', en: 'Live Fresh Shrimp' },
  { url: '/game-assets/sprites/items/item_water_tofu.png', zh: '手工石磨水豆腐', en: 'Stone-Mill Firm Tofu' },
  { url: '/game-assets/sprites/items/item_silky_tofu.png', zh: '滑溜嫩豆腐', en: 'Silky Soft Tofu' },
  { url: '/game-assets/sprites/items/item_tofu_puffs.png', zh: '黄金油豆泡', en: 'Golden Tofu Puffs' },
  { url: '/game-assets/sprites/items/item_corn_carrot.png', zh: '甜玉米青红萝卜', en: 'Corn & Carrots' },
  { url: '/game-assets/sprites/items/item_choy_sum.png', zh: '增城迟菜心', en: 'Zengcheng Choy Sum' },
  { url: '/game-assets/sprites/items/item_scallion.png', zh: '免费搭条香葱', en: 'Free Scallion' },
  { url: '/game-assets/sprites/items/item_C3_01.png', zh: '祛湿鸡骨草', en: 'Abrus Herb' },
  { url: '/game-assets/sprites/items/item_C3_02.png', zh: '润肺罗汉果', en: 'Monk Fruit' },
  { url: '/game-assets/sprites/items/item_C3_03.png', zh: '清润菊花茶', en: 'Chrysanthemum Tea' },
  { url: '/game-assets/sprites/items/item_herb_juhua.png', zh: '明目杭白菊', en: 'Chrysanthemum' },
  { url: '/game-assets/sprites/items/item_herb_xiakucao.png', zh: '清肝夏枯草', en: 'Prunella Herb' },
  { url: '/game-assets/sprites/items/item_herb_sangye.png', zh: '疏风老桑叶', en: 'Mulberry Leaf' },
  { url: '/game-assets/sprites/items/item_herb_mumianhua.png', zh: '广州红木棉花', en: 'Red Kapok Flower' },
  { url: '/game-assets/sprites/items/item_herb_jidanhua.png', zh: '清香鸡蛋花', en: 'Frangipani' },
  { url: '/game-assets/sprites/items/item_herb_jinyinhua.png', zh: '解毒金银花', en: 'Honeysuckle' },
  { url: '/game-assets/sprites/items/item_C3_04.png', zh: '大火猛煮', en: 'High Flame' },
  { url: '/game-assets/sprites/items/item_C3_05.png', zh: '细火慢熬', en: 'Low Simmer' },
  { url: '/game-assets/sprites/items/item_C3_11.png', zh: '湿气重（诊断徽章）', en: 'Heavy Dampness' },
  { url: '/game-assets/sprites/items/item_C3_12.png', zh: '上火热气（诊断徽章）', en: 'Internal Heat' },
];

// 8. Music Box: Vocal & KTV Songs (incl. 《月光光》 & Guangdong Rock Medley!) + 8-Bit BGM Album
interface SongTrack {
  id: string;
  url: string;
  zh: string;
  en: string;
  noteZh: string;
  noteEn: string;
  badgeZh: string;
  badgeEn: string;
}

const KTV_SONG_ALBUM: SongTrack[] = [
  {
    id: 'ygg_hao',
    url: '/game-assets/audio/ktv/ktv_yueguangguang_hao_duet.m4a',
    zh: '《月光光》· 阿豪粤语演唱版',
    en: 'Moonlight (Jyut Gwong Gwong) · Hao Vocal',
    noteZh: '岭南经典童谣 · 阿豪温柔粤语领唱合唱版',
    noteEn: 'Classic Cantonese folk lullaby sung by Hao',
    badgeZh: '经典粤语歌',
    badgeEn: 'Cantonese Folk',
  },
  {
    id: 'ygg_ajie',
    url: '/game-assets/audio/ktv/ktv_yueguangguang_ajie_duet.m4a',
    zh: '《月光光》· 阿杰少年合唱版',
    en: 'Moonlight (Jyut Gwong Gwong) · Ajie Vocal',
    noteZh: '岭南经典童谣 · 深圳少年阿杰清爽粤语合唱版',
    noteEn: 'Classic Cantonese folk lullaby sung by Ajie',
    badgeZh: '少年合唱',
    badgeEn: 'Youth Vocal',
  },
  {
    id: 'ygg_inst',
    url: '/game-assets/audio/ktv/ktv_yueguangguang_inst.m4a',
    zh: '《月光光》· 纯伴奏音乐版',
    en: 'Moonlight (Jyut Gwong Gwong) · Instrumental',
    noteZh: '温暖舒缓纯伴奏 · 随时清唱怀旧西关夜色',
    noteEn: 'Warm instrumental accompaniment for solo singing',
    badgeZh: '纯伴奏',
    badgeEn: 'Instrumental',
  },
  {
    id: 'rock_duet',
    url: '/game-assets/audio/ktv/ktv_guangdong_rock_duet.m4a?v=planA',
    zh: '《步步高 × 彩云追月 × 月光光》· 阿豪港乐摇滚合唱版',
    en: 'Guangdong Classic Rock Medley · Hao Duet',
    noteZh: '112 BPM 复古 KTV 串烧 · 方案 A 磁性港乐男声演唱混音',
    noteEn: '112 BPM retro KTV rock medley with Hao warm baritone vocals',
    badgeZh: '安可主打',
    badgeEn: 'Encore Single',
  },
  {
    id: 'rock_guide',
    url: '/game-assets/audio/ktv/ktv_guangdong_rock_guide.m4a',
    zh: '《步步高 × 彩云追月 × 月光光》· 旋律导唱版',
    en: 'Guangdong Classic Rock Medley · Guide Melody',
    noteZh: '主旋律合成器导唱 · 轻松跟准岭南三曲节拍',
    noteEn: 'Lead melody guide track for practice',
    badgeZh: '导唱版',
    badgeEn: 'Guide',
  },
  {
    id: 'rock_inst',
    url: '/game-assets/audio/ktv/ktv_guangdong_rock_inst.m4a',
    zh: '《步步高 × 彩云追月 × 月光光》· 纯摇滚伴奏版',
    en: 'Guangdong Classic Rock Medley · Instrumental',
    noteZh: '纯粹电吉他与鼓点摇滚伴奏 · KTV 独唱高光',
    noteEn: 'Pure electric guitar & drums backing track',
    badgeZh: '纯伴奏',
    badgeEn: 'Instrumental',
  },
];

const BGM_ALBUM: Array<{ scene: BgmTheme; zh: string; en: string; noteZh: string; noteEn: string }> = [
  { scene: 'title', zh: '01 · 揾食广东主题曲', en: '01 · Canton Bite Main Theme', noteZh: '明快 F 大调 · 西关晨光', noteEn: 'Bright F Major · Xiguan Dawn' },
  { scene: 'ch1', zh: '02 · 一盅两件叹早茶', en: '02 · Morning Dim Sum', noteZh: '轻快 G 大调 · 茶楼点心车', noteEn: 'Lively G Major · Dim Sum Trolley' },
  { scene: 'ch2', zh: '03 · 街市讲价进行曲', en: '03 · Wet Market Bargain March', noteZh: '活力 C 大调 · 热闹午市', noteEn: 'Upbeat C Major · Wet Market Hustle' },
  { scene: 'ch3', zh: '04 · 午后百子柜慢熬', en: '04 · Herbal Shop Afternoon', noteZh: '温暖 D 大调 · 砂锅细火', noteEn: 'Warm D Major · Claypot Simmer' },
  { scene: 'encore', zh: '05 · 寻味广东安可曲', en: '05 · Canton Encore Finale', noteZh: '欢庆 G 大调 · 尾声圆舞', noteEn: 'Festive G Major · Encore Waltz' },
];

const CHAPTER_LABELS: Record<MishearCgScene['chapterId'], { zh: string; en: string }> = {
  ch1_dimsum: { zh: '第 1 幕 · 早茶', en: 'Act 1 · Dim Sum' },
  ch2_market: { zh: '第 2 幕 · 街市', en: 'Act 2 · Market' },
  ch3_herbal: { zh: '第 3 幕 · 凉茶', en: 'Act 3 · Herbal' },
};

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

export const GalleryScreen: React.FC<Props> = ({
  profile,
  npcs,
  onWatchIntro,
  onWatchEncore,
  onBack,
}) => {
  const lang = profile.lang;
  const isDev = profile.role === 'developer';
  const recordedMishearCount = MISHEAR_CG_LIST.filter((s) =>
    profile.mishear_history.includes(s.cardId)
  ).length;

  const [tab, setTab] = useState<'stories' | 'mishear' | 'scenes' | 'sprites' | 'music'>('stories');
  const [mishearFilter, setMishearFilter] = useState<'all' | MishearCgScene['chapterId']>('all');
  const [playingBgm, setPlayingBgm] = useState<BgmTheme | null>(null);
  const [playingSongId, setPlayingSongId] = useState<string | null>(null);
  const [songTime, setSongTime] = useState(0);
  const [songDur, setSongDur] = useState(0);
  const [zoomImg, setZoomImg] = useState<{ url: string; title: string } | null>(null);
  const [replayMishearId, setReplayMishearId] = useState<string | null>(null);

  const songAudioRef = useRef<HTMLAudioElement | null>(null);

  const stopSongAudio = () => {
    if (songAudioRef.current) {
      songAudioRef.current.pause();
      songAudioRef.current.currentTime = 0;
      songAudioRef.current.removeAttribute('src');
      songAudioRef.current.load();
      songAudioRef.current = null;
    }
    setPlayingSongId(null);
    setSongTime(0);
    setSongDur(0);
  };

  useEffect(() => {
    return () => {
      stopAllVoiceAudio();
      stopSongAudio();
    };
  }, []);

  const handlePlayBgm = (scene: BgmTheme) => {
    playSfx('click', profile.sfx_volume);
    stopSongAudio();
    if (playingBgm === scene) {
      bgm8bit.stop();
      setPlayingBgm(null);
      return;
    }
    bgm8bit.setVolume(Math.max(0.25, profile.bgm_volume || 0.35));
    bgm8bit.start(scene);
    setPlayingBgm(scene);
  };

  const handlePlaySong = (track: SongTrack) => {
    playSfx('click', profile.sfx_volume);
    bgm8bit.stop();
    setPlayingBgm(null);
    stopAllVoiceAudio();

    if (playingSongId === track.id) {
      stopSongAudio();
      return;
    }
    stopSongAudio();

    const audio = new Audio(track.url);
    audio.volume = Math.min(1, Math.max(0.35, profile.bgm_volume || profile.sfx_volume || 0.75));
    audio.onloadedmetadata = () => setSongDur(audio.duration || 0);
    audio.ontimeupdate = () => setSongTime(audio.currentTime || 0);
    audio.onended = () => {
      setPlayingSongId(null);
      setSongTime(0);
    };
    audio.onerror = () => {
      setPlayingSongId(null);
    };
    songAudioRef.current = audio;
    setPlayingSongId(track.id);
    audio.play().catch(() => setPlayingSongId(null));
  };

  const filteredMishearCgs =
    mishearFilter === 'all'
      ? MISHEAR_CG_LIST
      : MISHEAR_CG_LIST.filter((s) => s.chapterId === mishearFilter);

  const totalSceneAssets =
    SCENE_AND_MAP_CGS.length + TRAVEL_CGS.length + EVENT_CGS.length + POSTER_ARTS.length;

  return (
    <div style={{ padding: 18 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
          marginBottom: 14,
        }}
      >
        <h2 style={{ margin: 0, fontSize: 23, display: 'flex', alignItems: 'center', gap: 8 }}>
          <PixelIcon name="codex" size={24} />
          {t(lang, '美术馆 · 剧情 × 空耳 × 地图画廊 × 设定 × 原声', 'Gallery · Stories × Mishear × Maps & Art × Sprites × Music')}
        </h2>
        <button
          className="px-btn px-btn-sm"
          onClick={() => {
            playSfx('click', profile.sfx_volume);
            stopSongAudio();
            onBack();
          }}
        >
          ← {t(lang, '返回首页', 'Home')}
        </button>
      </div>

      {/* 5 Clean Gallery Tabs covering ALL game art, maps, CGs, sprites & music */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        <button
          className={`px-btn px-btn-sm ${tab === 'stories' ? 'px-btn-jade' : ''}`}
          onClick={() => {
            playSfx('click', profile.sfx_volume);
            setTab('stories');
          }}
        >
          <PixelIcon name="person" size={16} />
          {t(lang, '剧情回放', 'Stories')}
        </button>
        <button
          className={`px-btn px-btn-sm ${tab === 'mishear' ? 'px-btn-jade' : ''}`}
          onClick={() => {
            playSfx('click', profile.sfx_volume);
            setTab('mishear');
          }}
        >
          <PixelIcon name="play" size={16} />
          {t(lang, '空耳翻车 CG', 'Mishear CGs')} ({recordedMishearCount}/{MISHEAR_CG_LIST.length})
        </button>
        <button
          className={`px-btn px-btn-sm ${tab === 'scenes' ? 'px-btn-jade' : ''}`}
          onClick={() => {
            playSfx('click', profile.sfx_volume);
            setTab('scenes');
          }}
        >
          <PixelIcon name="codex" size={16} />
          {t(lang, `地图与 CG 画廊 (${totalSceneAssets})`, `Maps & CGs (${totalSceneAssets})`)}
        </button>
        <button
          className={`px-btn px-btn-sm ${tab === 'sprites' ? 'px-btn-jade' : ''}`}
          onClick={() => {
            playSfx('click', profile.sfx_volume);
            setTab('sprites');
          }}
        >
          <PixelIcon name="person" size={16} />
          {t(lang, '角色 · 美食 · 衣橱设定', 'Characters · Food · Wardrobe')}
        </button>
        <button
          className={`px-btn px-btn-sm ${tab === 'music' ? 'px-btn-jade' : ''}`}
          onClick={() => {
            playSfx('click', profile.sfx_volume);
            setTab('music');
          }}
        >
          <PixelIcon name="music" size={16} />
          {t(lang, `原声音乐盒 (${KTV_SONG_ALBUM.length + BGM_ALBUM.length})`, `Soundtrack (${KTV_SONG_ALBUM.length + BGM_ALBUM.length})`)}
        </button>
      </div>

      {/* TAB 1: STORIES */}
      {tab === 'stories' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 14 }}>
          <div className="px-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div
              className="pixel-img"
              style={{
                height: 160,
                backgroundImage: 'url(/game-assets/sprites/bg/bg_three_times.jpg)',
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                border: '3px solid var(--wood-dark)',
              }}
            />
            <div style={{ fontWeight: 900, fontSize: 18 }}>
              {t(lang, '开场剧情 · 初来广州西关', 'Opening · Arriving in Xiguan')}
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)', flex: 1 }}>
              {t(lang, '重温入住西关寄宿家庭、与刘看山开启一日粤语寻味之旅的序幕。', 'Replay the opening story arriving at the Cantonese host family with Liu Kanshan.')}
            </div>
            <button
              className="px-btn px-btn-primary"
              onClick={() => {
                stopSongAudio();
                onWatchIntro();
              }}
            >
              <PixelIcon name="play" size={16} />
              {t(lang, '播放开场剧情', 'Watch Opening')}
            </button>
          </div>

          <div className="px-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div
              className="pixel-img"
              style={{
                height: 160,
                backgroundImage: 'url(/game-assets/sprites/bg/bg_ch3_ktv_room.jpg)',
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                border: '3px solid var(--wood-dark)',
              }}
            />
            <div style={{ fontWeight: 900, fontSize: 18 }}>
              {t(lang, '结语安可 · 复古 KTV 与纪念海报工坊', 'Encore Finale · Retro KTV & Poster Studio')}
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)', flex: 1 }}>
              {t(lang, '重温阿豪的西关复古 KTV 之夜、粤语安可滚动致谢与多种风格寻味纪念海报定制。', 'Replay the retro KTV finale, Cantonese Encore credits, and custom souvenir poster studio.')}
            </div>
            <button
              className="px-btn px-btn-jade"
              onClick={() => {
                stopSongAudio();
                onWatchEncore();
              }}
            >
              <PixelIcon name="music" size={16} />
              {t(lang, '播放安可与定制海报', 'Watch Encore & Poster')}
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: MISHEAR CG ARCHIVE (ALL 20 SCENES) */}
      {tab === 'mishear' && (
        <div className="px-card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
              marginBottom: 12,
            }}
          >
            <div>
              <div style={{ fontWeight: 900, fontSize: 18 }}>
                {t(
                  lang,
                  `爆笑空耳翻车 CG 收录馆（已触发收录 ${recordedMishearCount}/${MISHEAR_CG_LIST.length}）`,
                  `Hilarious Mishear CG Archive (Recorded ${recordedMishearCount}/${MISHEAR_CG_LIST.length})`
                )}
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3 }}>
                {t(
                  lang,
                  '在关卡中触发空耳名场面后将自动收录于此，随时可重温带配音与对话的完整 CG 演出！',
                  'Triggered mishear cutscenes are automatically recorded here—click any unlocked CG to replay with full voice & dialogue!'
                )}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(
                [
                  { id: 'all', zh: `全部 (${MISHEAR_CG_LIST.length})`, en: `All (${MISHEAR_CG_LIST.length})` },
                  { id: 'ch1_dimsum', zh: '第 1 幕 · 早茶', en: 'Act 1' },
                  { id: 'ch2_market', zh: '第 2 幕 · 街市', en: 'Act 2' },
                  { id: 'ch3_herbal', zh: '第 3 幕 · 凉茶', en: 'Act 3' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  className={`px-btn px-btn-sm ${mishearFilter === f.id ? 'px-btn-primary' : ''}`}
                  style={{ fontSize: 12, padding: '4px 9px' }}
                  onClick={() => {
                    playSfx('click', profile.sfx_volume);
                    setMishearFilter(f.id);
                  }}
                >
                  {t(lang, f.zh, f.en)}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(225px, 1fr))', gap: 12 }}>
            {filteredMishearCgs.map((scene) => {
              const recorded = profile.mishear_history.includes(scene.cardId);
              const canView = recorded || isDev;
              const chLabel = CHAPTER_LABELS[scene.chapterId];
              return (
                <div
                  key={scene.cardId}
                  style={{
                    cursor: canView ? 'pointer' : 'default',
                    border: `3px solid ${recorded ? 'var(--jade-dark)' : 'var(--wood-dark)'}`,
                    background: '#fffdf7',
                    opacity: canView ? 1 : 0.72,
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                  onClick={() => {
                    if (!canView) return;
                    playSfx('click', profile.sfx_volume);
                    setReplayMishearId(scene.cardId);
                  }}
                >
                  <div style={{ position: 'relative', height: 124, background: '#261a14', overflow: 'hidden' }}>
                    <img
                      src={scene.cgUrl}
                      alt={scene.mishearGagZh}
                      className="pixel-img"
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        display: 'block',
                        filter: canView ? 'none' : 'brightness(0.18) grayscale(0.85)',
                      }}
                    />
                    <span
                      style={{
                        position: 'absolute',
                        top: 6,
                        left: 6,
                        background: 'rgba(36, 22, 12, 0.82)',
                        color: '#fff6e2',
                        fontSize: 12,
                        fontWeight: 800,
                        padding: '2px 6px',
                      }}
                    >
                      {t(lang, chLabel.zh, chLabel.en)}
                    </span>
                    {recorded ? (
                      <span
                        style={{
                          position: 'absolute',
                          top: 6,
                          right: 6,
                          background: '#1f7a58',
                          color: '#fff',
                          fontSize: 12,
                          fontWeight: 900,
                          padding: '2px 6px',
                        }}
                      >
                        ✓ {t(lang, '已收录', 'Recorded')}
                      </span>
                    ) : isDev ? (
                      <span
                        style={{
                          position: 'absolute',
                          top: 6,
                          right: 6,
                          background: '#b25b14',
                          color: '#fff',
                          fontSize: 12,
                          fontWeight: 900,
                          padding: '2px 6px',
                        }}
                      >
                        DEV
                      </span>
                    ) : (
                      <div
                        style={{
                          position: 'absolute',
                          inset: 0,
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 4,
                          color: '#ffde7a',
                          fontSize: 12,
                          fontWeight: 900,
                        }}
                      >
                        <PixelIcon name="lock" size={20} />
                        <span>{t(lang, '关卡中触发空耳收录', 'Trigger Mishear in Act')}</span>
                      </div>
                    )}
                  </div>

                  <div style={{ padding: '8px 10px', flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ fontSize: 12, fontWeight: 900, color: 'var(--wood-dark)' }}>
                      {canView
                        ? t(lang, scene.mishearGagZh, scene.mishearGagEn)
                        : `${scene.wordYue} → ???`}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>
                      {scene.wordYue} ({scene.jyutping})
                    </div>
                    {canView && (
                      <div style={{ display: 'flex', gap: 6, marginTop: 'auto', paddingTop: 2 }}>
                        <button
                          className="px-btn px-btn-sm px-btn-primary"
                          style={{ flex: 1, fontSize: 12, padding: '4px 6px' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            playSfx('click', profile.sfx_volume);
                            setReplayMishearId(scene.cardId);
                          }}
                        >
                          ▶ {t(lang, '重温剧情', 'Replay')}
                        </button>
                        <button
                          className="px-btn px-btn-sm"
                          style={{ fontSize: 12, padding: '4px 8px' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            playSfx('click', profile.sfx_volume);
                            setZoomImg({
                              url: scene.cgUrl,
                              title: `${t(lang, scene.mishearGagZh, scene.mishearGagEn)} · ${scene.wordYue} (${scene.jyutping})`,
                            });
                          }}
                        >
                          {t(lang, '原图', 'Art')}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: ALL MAPS, SCENES, TRAVEL POSTCARDS, EVENT CGS & POSTERS */}
      {tab === 'scenes' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* 3A. All 15 Maps & Scene Pixel Art */}
          <div className="px-card">
            <div style={{ fontWeight: 900, fontSize: 18, marginBottom: 10 }}>
              {t(lang, `地图与全场景像素画（${SCENE_AND_MAP_CGS.length} 张 · 点击放大）`, `Maps & Scene Pixel Art (${SCENE_AND_MAP_CGS.length} · Click to Zoom)`)}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(215px, 1fr))', gap: 10 }}>
              {SCENE_AND_MAP_CGS.map((cg) => (
                <div
                  key={cg.url}
                  style={{ cursor: 'pointer', border: '3px solid var(--wood-dark)', background: '#fffdf7', position: 'relative' }}
                  onClick={() => {
                    playSfx('click', profile.sfx_volume);
                    setZoomImg({ url: cg.url, title: t(lang, cg.zh, cg.en) });
                  }}
                >
                  <div style={{ position: 'relative' }}>
                    <img
                      src={cg.url}
                      alt={cg.zh}
                      className="pixel-img"
                      style={{ width: '100%', height: 118, objectFit: 'cover', display: 'block' }}
                    />
                    {cg.tagZh && (
                      <span
                        style={{
                          position: 'absolute',
                          top: 5,
                          left: 5,
                          background: 'rgba(32,18,10,0.82)',
                          color: '#ffe8a3',
                          fontSize: 11,
                          fontWeight: 800,
                          padding: '2px 6px',
                        }}
                      >
                        {t(lang, cg.tagZh, cg.tagEn || cg.tagZh)}
                      </span>
                    )}
                  </div>
                  <div style={{ padding: '6px 8px', fontSize: 12, fontWeight: 800 }}>
                    {t(lang, cg.zh, cg.en)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 3B. Guangdong Travel Postcards (4) */}
          <div className="px-card">
            <div style={{ fontWeight: 900, fontSize: 18, marginBottom: 10 }}>
              {t(lang, `广东周边寻味风景 CG（${TRAVEL_CGS.length} 张 · 潮汕/中山/顺德/开平）`, `Guangdong Food-Tour Scenery CGs (${TRAVEL_CGS.length})`)}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
              {TRAVEL_CGS.map((cg) => (
                <div
                  key={cg.url}
                  style={{ cursor: 'pointer', border: '3px solid var(--jade-dark)', background: '#fffdf7' }}
                  onClick={() => {
                    playSfx('click', profile.sfx_volume);
                    setZoomImg({ url: cg.url, title: t(lang, cg.zh, cg.en) });
                  }}
                >
                  <img src={cg.url} alt={cg.zh} className="pixel-img" style={{ width: '100%', height: 126, objectFit: 'cover', display: 'block' }} />
                  <div style={{ padding: '6px 8px', fontSize: 12, fontWeight: 800 }}>
                    {t(lang, cg.zh, cg.en)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 3C. Special Achievement & Event CGs (15) */}
          <div className="px-card">
            <div style={{ fontWeight: 900, fontSize: 18, marginBottom: 10 }}>
              {t(lang, `特殊成就与彩蛋剧情 CG（${EVENT_CGS.length} 张）`, `Special Achievement & Event CGs (${EVENT_CGS.length})`)}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(205px, 1fr))', gap: 10 }}>
              {EVENT_CGS.map((cg) => (
                <div
                  key={cg.url}
                  style={{ cursor: 'pointer', border: '3px solid var(--wood-dark)', background: '#fffdf7' }}
                  onClick={() => {
                    playSfx('click', profile.sfx_volume);
                    setZoomImg({ url: cg.url, title: t(lang, cg.zh, cg.en) });
                  }}
                >
                  <img src={cg.url} alt={cg.zh} className="pixel-img" style={{ width: '100%', height: 112, objectFit: 'cover', display: 'block' }} />
                  <div style={{ padding: '6px 8px', fontSize: 12, fontWeight: 800 }}>
                    {t(lang, cg.zh, cg.en)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 3D. Souvenir Poster Artworks (9) */}
          <div className="px-card">
            <div style={{ fontWeight: 900, fontSize: 18, marginBottom: 10 }}>
              {t(lang, `寻味广东纪念海报原画（${POSTER_ARTS.length} 张 · 金箔 / 波普 / 体素）`, `Souvenir Poster Artworks (${POSTER_ARTS.length})`)}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 10 }}>
              {POSTER_ARTS.map((p) => (
                <div
                  key={p.url}
                  style={{ cursor: 'pointer', border: '3px solid var(--wood-dark)', background: '#fffdf7' }}
                  onClick={() => {
                    playSfx('click', profile.sfx_volume);
                    setZoomImg({ url: p.url, title: t(lang, p.zh, p.en) });
                  }}
                >
                  <img src={p.url} alt={p.zh} className="pixel-img" style={{ width: '100%', height: 140, objectFit: 'cover', display: 'block' }} />
                  <div style={{ padding: '6px 8px', fontSize: 12, fontWeight: 800 }}>
                    {t(lang, p.zh, p.en)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: CHARACTERS, EXPRESSIONS, PEEKERS, DISHES, ITEMS & WARDROBE */}
      {tab === 'sprites' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* 4A. Liu Kanshan 6 Poses */}
          <div className="px-card">
            <div style={{ fontWeight: 900, fontSize: 18, marginBottom: 10 }}>
              {t(lang, '刘看山六态像素定妆设定', 'Liu Kanshan 6-Pose Sprite Sheet')}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 10 }}>
              {LIU_POSES.map((p) => (
                <div
                  key={p.url}
                  style={{ textAlign: 'center', padding: 8, background: '#fffdf7', border: '2px solid var(--wood-light)', cursor: 'pointer' }}
                  onClick={() => setZoomImg({ url: p.url, title: `刘看山 · ${t(lang, p.zh, p.en)}` })}
                >
                  <img src={p.url} alt={p.zh} className="pixel-img" style={{ width: 82, height: 82, objectFit: 'contain' }} />
                  <div style={{ fontSize: 12, fontWeight: 800, marginTop: 4 }}>{t(lang, p.zh, p.en)}</div>
                </div>
              ))}
            </div>
          </div>

          {/* 4B. All Character Busts + Alternate Expressions */}
          <div className="px-card">
            <div style={{ fontWeight: 900, fontSize: 18, marginBottom: 10 }}>
              {t(lang, `全角色半身立绘与情绪差分（${npcs.length + 1 + ALT_NPC_BUSTS.length} 张）`, `All Character Busts & Expressions (${npcs.length + 1 + ALT_NPC_BUSTS.length})`)}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(126px, 1fr))', gap: 10 }}>
              <div
                style={{ textAlign: 'center', padding: 8, background: '#fffdf7', border: '2px solid var(--wood-light)', cursor: 'pointer' }}
                onClick={() => setZoomImg({ url: '/game-assets/sprites/npc/npc_player.png?v=kairo3', title: t(lang, '我', 'Me') })}
              >
                <img src="/game-assets/sprites/npc/npc_player.png?v=kairo3" alt="Player" className="pixel-img" style={{ width: 84, height: 84, objectFit: 'contain' }} />
                <div style={{ fontSize: 12, fontWeight: 800, marginTop: 4 }}>{t(lang, '我', 'Me')}</div>
              </div>
              {[...npcs]
                .sort((a, b) => (a.npc_id === 'npc_cousin_hao' ? 1 : b.npc_id === 'npc_cousin_hao' ? -1 : 0))
                .map((n) => (
                  <div
                    key={n.npc_id}
                    style={{ textAlign: 'center', padding: 8, background: '#fffdf7', border: '2px solid var(--wood-light)', cursor: 'pointer' }}
                    onClick={() => setZoomImg({ url: `${n.portrait_url}?v=sz6`, title: t(lang, n.name_zh, n.name_en) })}
                  >
                    <img src={`${n.portrait_url}?v=sz6`} alt={n.name_zh} className="pixel-img" style={{ width: 84, height: 84, objectFit: 'contain' }} />
                    <div style={{ fontSize: 12, fontWeight: 800, marginTop: 4 }}>{t(lang, n.name_zh, n.name_en)}</div>
                  </div>
                ))}
              {ALT_NPC_BUSTS.map((alt) => (
                <div
                  key={alt.url}
                  style={{ textAlign: 'center', padding: 8, background: '#fff9ec', border: '2px dashed var(--wood-light)', cursor: 'pointer' }}
                  onClick={() => setZoomImg({ url: alt.url, title: t(lang, alt.zh, alt.en) })}
                >
                  <img src={alt.url} alt={alt.zh} className="pixel-img" style={{ width: 84, height: 84, objectFit: 'contain' }} />
                  <div style={{ fontSize: 11, fontWeight: 800, marginTop: 4 }}>{t(lang, alt.zh, alt.en)}</div>
                </div>
              ))}
            </div>
          </div>

          {/* 4C. Peeker Easter Egg Sprites (6) */}
          <div className="px-card">
            <div style={{ fontWeight: 900, fontSize: 18, marginBottom: 10 }}>
              {t(lang, `街坊探头小彩蛋设定（${PEEKER_SPRITES.length} 款）`, `Peeking Neighbor Sprites (${PEEKER_SPRITES.length})`)}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(116px, 1fr))', gap: 10 }}>
              {PEEKER_SPRITES.map((pk) => (
                <div
                  key={pk.url}
                  style={{ textAlign: 'center', padding: 8, background: '#fffdf7', border: '2px solid var(--wood-light)', cursor: 'pointer' }}
                  onClick={() => setZoomImg({ url: pk.url, title: t(lang, pk.zh, pk.en) })}
                >
                  <img src={pk.url} alt={pk.zh} className="pixel-img" style={{ width: 76, height: 76, objectFit: 'contain' }} />
                  <div style={{ fontSize: 12, fontWeight: 800, marginTop: 4 }}>{t(lang, pk.zh, pk.en)}</div>
                </div>
              ))}
            </div>
          </div>

          {/* 4D. 6 Signature Cantonese Dishes + 31 Pixel Food / Ingredient / Herb Icons */}
          <div className="px-card">
            <div style={{ fontWeight: 900, fontSize: 18, marginBottom: 10 }}>
              {t(lang, `广府名菜与点心食材药材像素图鉴（${COOKED_DISHES.length + PIXEL_ITEMS.length} 件）`, `Cantonese Dishes, Ingredients & Herbs (${COOKED_DISHES.length + PIXEL_ITEMS.length})`)}
            </div>
            <div style={{ fontSize: 13, fontWeight: 900, color: 'var(--jade-dark)', marginBottom: 8 }}>
              {t(lang, '🍲 午市拿手广府名菜（6 道）', '🍲 Signature Cooked Dishes (6)')}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(136px, 1fr))', gap: 10, marginBottom: 14 }}>
              {COOKED_DISHES.map((d) => (
                <div
                  key={d.url}
                  style={{ textAlign: 'center', padding: 8, background: '#fff9eb', border: '2px solid var(--jade-dark)', cursor: 'pointer' }}
                  onClick={() => setZoomImg({ url: d.url, title: t(lang, d.zh, d.en) })}
                >
                  <img src={d.url} alt={d.zh} className="pixel-img" style={{ width: 78, height: 78, objectFit: 'contain' }} />
                  <div style={{ fontSize: 11, fontWeight: 800, marginTop: 4 }}>{t(lang, d.zh, d.en)}</div>
                </div>
              ))}
            </div>
            <div style={{ fontSize: 13, fontWeight: 900, color: 'var(--wood-dark)', marginBottom: 8 }}>
              {t(lang, `🥟 点心 · 街市食材 · 岭南草药（${PIXEL_ITEMS.length} 件）`, `🥟 Dim Sum, Ingredients & Herbs (${PIXEL_ITEMS.length})`)}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))', gap: 8 }}>
              {PIXEL_ITEMS.map((it) => (
                <div
                  key={it.url}
                  style={{ textAlign: 'center', padding: 6, background: '#fffdf7', border: '2px solid var(--wood-light)', cursor: 'pointer' }}
                  onClick={() => setZoomImg({ url: it.url, title: t(lang, it.zh, it.en) })}
                >
                  <img src={it.url} alt={it.zh} className="pixel-img" style={{ width: 58, height: 58, objectFit: 'contain' }} />
                  <div style={{ fontSize: 11, fontWeight: 800, marginTop: 3 }}>{t(lang, it.zh, it.en)}</div>
                </div>
              ))}
            </div>
          </div>

          {/* 4E. Liu Kanshan Wardrobe Collection (20 items) */}
          <div className="px-card">
            <div style={{ fontWeight: 900, fontSize: 18, marginBottom: 10 }}>
              {t(lang, `刘看山粤潮衣橱全设定（${ALL_WARDROBE_ITEMS.length} 款服饰与头饰）`, `Liu Kanshan Wardrobe Collection (${ALL_WARDROBE_ITEMS.length})`)}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(118px, 1fr))', gap: 8 }}>
              {ALL_WARDROBE_ITEMS.map((w) => (
                <div
                  key={w.id}
                  style={{ textAlign: 'center', padding: 8, background: '#fffdf7', border: '2px solid var(--wood-light)', cursor: 'pointer' }}
                  onClick={() => setZoomImg({ url: w.imageUrl, title: `${t(lang, w.nameZh, w.nameEn)} · ${t(lang, w.tagZh, w.tagEn)}` })}
                >
                  <img src={w.imageUrl} alt={w.nameZh} className="pixel-img" style={{ width: 68, height: 68, objectFit: 'contain' }} />
                  <div style={{ fontSize: 11, fontWeight: 800, marginTop: 4 }}>{t(lang, w.nameZh, w.nameEn)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: FULL SOUNDTRACK & KTV MUSIC BOX (《月光光》 + ROCK MEDLEY + 5 BGM) */}
      {tab === 'music' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* 5A. Cantonese Vocal & KTV Album (including 《月光光》!) */}
          <div className="px-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div>
              <div style={{ fontWeight: 900, fontSize: 18 }}>
                {t(lang, '🎤 岭南粤语歌 & 复古 KTV 典藏专辑（含《月光光》）', '🎤 Cantonese Songs & Retro KTV Album (incl. Moonlight)')}
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                {t(lang, '收录《月光光》阿豪/阿杰合唱版与纯伴奏，以及《步步高 × 彩云追月 × 月光光》摇滚串烧全版本。', 'Features Moonlight (Hao / Ajie / Instrumental) and the Guangdong Classic Rock Medley.')}
              </div>
            </div>

            {KTV_SONG_ALBUM.map((tr) => {
              const active = playingSongId === tr.id;
              const pct = active && songDur > 0 ? Math.min(100, (songTime / songDur) * 100) : 0;
              return (
                <div
                  key={tr.id}
                  style={{
                    padding: '10px 12px',
                    border: `3px solid ${active ? 'var(--jade-dark)' : 'var(--wood-dark)'}`,
                    background: active ? '#edf9f2' : '#fffdf7',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <PixelIcon name="music" size={22} />
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 900, fontSize: 16 }}>{t(lang, tr.zh, tr.en)}</span>
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 900,
                              padding: '1px 6px',
                              background: '#fff0d1',
                              color: '#7a3400',
                              border: '1px solid #d4a359',
                            }}
                          >
                            {t(lang, tr.badgeZh, tr.badgeEn)}
                          </span>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>{t(lang, tr.noteZh, tr.noteEn)}</div>
                      </div>
                    </div>

                    <button
                      className={`px-btn px-btn-sm ${active ? 'px-btn-danger' : 'px-btn-primary'}`}
                      onClick={() => handlePlaySong(tr)}
                    >
                      {active ? t(lang, '停止', 'Stop') : t(lang, '播放', 'Play')}
                    </button>
                  </div>

                  {active && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, fontWeight: 800, color: 'var(--jade-dark)' }}>
                      <span>{fmtTime(songTime)}</span>
                      <div style={{ flex: 1, height: 8, background: '#d7ece0', border: '2px solid var(--jade-dark)', overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, height: '100%', background: 'var(--jade-dark)', transition: 'width 0.15s linear' }} />
                      </div>
                      <span>{songDur > 0 ? fmtTime(songDur) : '--:--'}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* 5B. 8-Bit Scene BGM Album */}
          <div className="px-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontWeight: 900, fontSize: 18 }}>
              {t(lang, '🎵 8-Bit 广府场景原声 BGM（5 首）', '🎵 8-Bit Canton Scene BGM (5 Tracks)')}
            </div>
            {BGM_ALBUM.map((tr) => {
              const active = playingBgm === tr.scene;
              return (
                <div
                  key={tr.scene}
                  style={{
                    padding: '10px 12px',
                    border: `3px solid ${active ? 'var(--jade-dark)' : 'var(--wood-dark)'}`,
                    background: active ? '#edf9f2' : '#fffdf7',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <PixelIcon name="music" size={20} />
                    <div>
                      <div style={{ fontWeight: 900, fontSize: 16 }}>{t(lang, tr.zh, tr.en)}</div>
                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>{t(lang, tr.noteZh, tr.noteEn)}</div>
                    </div>
                  </div>
                  <button
                    className={`px-btn px-btn-sm ${active ? 'px-btn-danger' : 'px-btn-primary'}`}
                    onClick={() => handlePlayBgm(tr.scene)}
                  >
                    {active ? t(lang, '停止', 'Stop') : t(lang, '试听', 'Play')}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Lightbox Zoom Modal */}
      {zoomImg && (
        <div className="modal-backdrop" onClick={() => setZoomImg(null)}>
          <div className="modal-box" style={{ maxWidth: 760, textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong>{zoomImg.title}</strong>
              <button className="px-btn px-btn-sm" onClick={() => setZoomImg(null)}>
                X
              </button>
            </div>
            <img
              src={zoomImg.url}
              alt={zoomImg.title}
              className="pixel-img"
              style={{ width: '100%', maxHeight: 460, objectFit: 'contain', border: '3px solid var(--wood-dark)', background: '#fff9eb' }}
            />
          </div>
        </div>
      )}
      {replayMishearId && (
        <MishearCgCutscene
          cardId={replayMishearId}
          lang={lang}
          sfxVolume={profile.sfx_volume}
          equippedOutfit={profile.equipped_outfit}
          equippedHat={profile.equipped_hat}
          onClose={() => setReplayMishearId(null)}
        />
      )}
    </div>
  );
};
