import { LiuState } from '../types';

export type WardrobeSlot = 'outfit' | 'hat';

export interface WardrobeItem {
  id: string;
  slot: WardrobeSlot;
  nameZh: string;
  nameEn: string;
  price: number;
  tagZh: string;
  tagEn: string;
  descZh: string;
  descEn: string;
  imageUrl: string;
  hatOffsetYPct?: number;
}

export const OUTFIT_ITEMS: WardrobeItem[] = [
  {
    id: 'outfit_dimsum_waiter',
    slot: 'outfit',
    nameZh: '西关早茶堂倌马甲',
    nameEn: 'Xiguan Teahouse Waiter Vest',
    price: 40,
    tagZh: '早茶老字号',
    tagEn: 'Dim Sum Classic',
    descZh: '老西关酒楼传承三十年的酒红盘扣马甲，左肩自带白毛巾与小领结。穿上它推点心车，炳叔都会夸你像模像样！',
    descEn: 'Burgundy brocade waiter vest with gold frog buttons and shoulder towel—Uncle Bing immediately nods in approval.',
    imageUrl: '/game-assets/sprites/wardrobe/outfit_01.png?v=1',
  },
  {
    id: 'outfit_tangzhuang_gold',
    slot: 'outfit',
    nameZh: '岭南醒狮贺岁唐装',
    nameEn: 'Lingnan Festive Tangzhuang',
    price: 60,
    tagZh: '喜庆开运',
    tagEn: 'Festive Red',
    descZh: '正红金线绣祥云，领口滚一圈软糯白绒边。走过上下九拜年讨利是，自带「恭喜发财」BGM 气场。',
    descEn: 'Crimson silk Tangzhuang embroidered with golden clouds and fluffy trim—guaranteed to turn heads on Shangxiajiu.',
    imageUrl: '/game-assets/sprites/wardrobe/outfit_02.png?v=1',
  },
  {
    id: 'outfit_sz_uniform',
    slot: 'outfit',
    nameZh: '深圳标准蓝白校服',
    nameEn: 'Shenzhen School Uniform',
    price: 50,
    tagZh: '大湾区顶流',
    tagEn: 'Bay Area Icon',
    descZh: '按最新深圳校服男款标准裁制的深藏青＋纯白双肩大弧线运动外套，内搭白领深圳蓝长袖！阿杰强推：从中学穿到去英国逛博物馆都不过时。',
    descEn: 'Authentic male Shenzhen school uniform tracksuit jacket in deep navy with crisp white arched shoulders over a blue-and-white polo—Ajie swears it belongs in a museum.',
    imageUrl: '/game-assets/sprites/wardrobe/outfit_03.png?v=sz6',
  },
  {
    id: 'outfit_apron_butcher',
    slot: 'outfit',
    nameZh: '明哥同款烧腊围裙',
    nameEn: 'Bro Ming Market Apron',
    price: 45,
    tagZh: '街市讲价王',
    tagEn: 'Market Pro',
    descZh: '经典蓝白条纹帆布围裙，兜里还插着一本记满菜价的小账本。穿上它逛街市，档主一看就以为你是同行老行尊。',
    descEn: 'Blue-and-white striped canvas wet-market apron complete with a pocket ledger—vendors mistake you for a seasoned pro.',
    imageUrl: '/game-assets/sprites/wardrobe/outfit_04.png?v=1',
  },
  {
    id: 'outfit_herbal_robe',
    slot: 'outfit',
    nameZh: '百子柜老中医长衫',
    nameEn: 'Apothecary Linen Robe',
    price: 65,
    tagZh: '凉茶世家',
    tagEn: 'Herbal Master',
    descZh: '温润米麻对襟药师褂配碧玉滚边，腰间悬一枚小铜葫芦。凉茶阿爷说穿上这身把脉，指尖稳得像老法师。',
    descEn: 'Breathable linen herbalist robe with jade collar trim and a tiny brass gourd charm—blessed by Grandpa Herb.',
    imageUrl: '/game-assets/sprites/wardrobe/outfit_05.png?v=1',
  },
  {
    id: 'outfit_canton_opera',
    slot: 'outfit',
    nameZh: '粤剧文武生金蟒袍',
    nameEn: 'Cantonese Opera General Robe',
    price: 90,
    tagZh: '非遗华服',
    tagEn: 'Opera Heritage',
    descZh: '宝蓝缎面金线绣云肩蟒纹，气势直冲永庆坊粤剧艺术博物馆！念一句粤语都自带锣鼓铿锵余韵。',
    descEn: 'Royal sapphire silk opera robe with layered gold cloud shoulders—every Cantonese phrase rings like gongs and drums.',
    imageUrl: '/game-assets/sprites/wardrobe/outfit_06.png?v=1',
  },
  {
    id: 'outfit_neon_cyber',
    slot: 'outfit',
    nameZh: '赛博广州小蛮腰卫衣',
    nameEn: 'Cyber Canton Tower Hoodie',
    price: 80,
    tagZh: '珠江夜色',
    tagEn: 'Neon Streetwear',
    descZh: '深靛夜色卫衣配霓虹粉青光轨，胸前印着会发光的像素广州塔。珠江夜游最靓的北极狐潮人非刘看山莫属。',
    descEn: 'Midnight-indigo hoodie accented with neon magenta-cyan lines and a pixel Canton Tower glowing on the chest.',
    imageUrl: '/game-assets/sprites/wardrobe/outfit_07.png?v=1',
  },
  {
    id: 'outfit_lingnan_shirt',
    slot: 'outfit',
    nameZh: '花城木棉夏威夷花衫',
    nameEn: 'Kapok Blossom Aloha Shirt',
    price: 55,
    tagZh: '广府夏日',
    tagEn: 'Flower City Summer',
    descZh: '明黄底色开满火红木棉花与翠叶，清爽透气不闷热。广州三月到十一月都是夏天，穿它叹冻柠茶最啱心水！',
    descEn: 'Sunny yellow camp shirt covered in vibrant red Guangzhou kapok blossoms—made for endless subtropical summers.',
    imageUrl: '/game-assets/sprites/wardrobe/outfit_08.png?v=1',
  },
  {
    id: 'outfit_dragon_boat',
    slot: 'outfit',
    nameZh: '珠江扒龙舟冠军队服',
    nameEn: 'Pearl River Dragon Boat Jersey',
    price: 70,
    tagZh: '端午房东队',
    tagEn: 'Dragon Boat Racer',
    descZh: '明红白撞色速干无袖背心配金龙浪纹。听说穿这件在珠江扒龙舟赢了冠军，全村围吃龙船饭都不收钱！',
    descEn: 'Crimson-and-white dragon-boat racing jersey with golden wave stripes—rumor says winners feast on dragon boat rice for free.',
    imageUrl: '/game-assets/sprites/wardrobe/outfit_09.png?v=1',
  },
  {
    id: 'outfit_zhihu_hoodie',
    slot: 'outfit',
    nameZh: '知乎蓝极客联名卫衣',
    nameEn: 'Zhihu Blue Geek Hoodie',
    price: 35,
    tagZh: '黑客松限定',
    tagEn: 'Hackathon Edition',
    descZh: '2026 知乎黑客松 S3「湾区共创季」限定知乎蓝连帽卫衣！口袋里随时装着一万个广东冷知识与高赞回答。',
    descEn: '2026 Zhihu Hackathon S3 Bay Area special-edition royal blue hoodie packed with Cantonese lore in every pocket.',
    imageUrl: '/game-assets/sprites/wardrobe/outfit_10.png?v=1',
  },
];

export const HAT_ITEMS: WardrobeItem[] = [
  {
    id: 'hat_steamer_crown',
    slot: 'hat',
    nameZh: '一盅两件小蒸笼帽',
    nameEn: 'Dim Sum Steamer Hat',
    price: 40,
    tagZh: '茶楼萌物',
    tagEn: 'Steamer Cute',
    descZh: '迷你竹编蒸笼顶着晶莹剔透的十三褶虾饺，还冒着淡淡热气。戴上它走过茶楼，回头率百分百！',
    descEn: 'A miniature bamboo steamer perched on your head, topped with a steaming 13-pleat shrimp dumpling.',
    imageUrl: '/game-assets/sprites/wardrobe/hat_01.png?v=1',
    hatOffsetYPct: -1,
  },
  {
    id: 'hat_lion_head',
    slot: 'hat',
    nameZh: '佛山南狮醒狮头套',
    nameEn: 'Foshan Lion Dance Cap',
    price: 85,
    tagZh: '岭南雄风',
    tagEn: 'Lion Dance',
    descZh: '正红鎏金毛绒南狮小帽，自带圆滚滚大眼与喜庆绒球。晃晃脑袋仿佛听见佛山醒狮采青的震天鼓点！',
    descEn: 'Festive red-and-gold Foshan southern lion dance cap with big playful eyes and fluffy pom-poms.',
    imageUrl: '/game-assets/sprites/wardrobe/hat_02.png?v=1',
    hatOffsetYPct: 1,
  },
  {
    id: 'hat_bamboo_conical',
    slot: 'hat',
    nameZh: '岭南街市竹编斗笠',
    nameEn: 'Lingnan Bamboo Conical Hat',
    price: 35,
    tagZh: '遮阳挡雨',
    tagEn: 'Market Shade',
    descZh: '细密手工竹篾编织而成，缀一条喜庆红布带。无论广州午后烈日还是突如其来的过云雨，一顶全搞定。',
    descEn: 'Hand-woven bamboo sun hat trimmed with a red ribbon—shields Liu from blazing noon sun and sudden Canton showers.',
    imageUrl: '/game-assets/sprites/wardrobe/hat_03.png?v=1',
    hatOffsetYPct: -3,
  },
  {
    id: 'hat_chef_toque',
    slot: 'hat',
    nameZh: '五星粤菜大厨高帽',
    nameEn: 'Master Canton Chef Toque',
    price: 55,
    tagZh: '食在广州',
    tagEn: 'Master Chef',
    descZh: '挺括蓬松的雪白褶皱厨师高帽，帽檐滚一圈朱红缎带。戴上它仿佛瞬间掌握广府煲汤与猛火镬气秘诀！',
    descEn: 'Tall pleated snow-white chef toque with crimson trim—grants instant wok-hei confidence in any Cantonese kitchen.',
    imageUrl: '/game-assets/sprites/wardrobe/hat_04.png?v=1',
    hatOffsetYPct: -4,
  },
  {
    id: 'hat_melon_cap',
    slot: 'hat',
    nameZh: '西关大少瓜皮帽',
    nameEn: 'Xiguan Young Master Cap',
    price: 50,
    tagZh: '老城风雅',
    tagEn: 'Xiguan Vintage',
    descZh: '黑绒六瓣拼接、帽顶镶一颗朱红玛瑙结子。穿行西关骑楼下，摇身一变风度翩翩的西关大少爷！',
    descEn: 'Classic black velvet skullcap crowned with a crimson jade knot—pure old-town Xiguan arcade elegance.',
    imageUrl: '/game-assets/sprites/wardrobe/hat_05.png?v=1',
    hatOffsetYPct: 0,
  },
  {
    id: 'hat_opera_crown',
    slot: 'hat',
    nameZh: '粤剧金丝雉尾戏冠',
    nameEn: 'Cantonese Opera Feather Crown',
    price: 95,
    tagZh: '名伶压轴',
    tagEn: 'Grand Opera',
    descZh: '金丝镶宝珠的华丽粤剧武将戏冠，两侧飘扬一对长长的红金雉鸡翎。一亮相满堂街坊齐喊「好嘢」！',
    descEn: 'Jeweled golden Cantonese opera headpiece with twin sweeping pheasant plumes—guaranteed to bring down the house.',
    imageUrl: '/game-assets/sprites/wardrobe/hat_06.png?v=1',
    hatOffsetYPct: 0,
  },
  {
    id: 'hat_herbal_gourd',
    slot: 'hat',
    nameZh: '凉茶金葫芦发箍',
    nameEn: 'Golden Herbal Gourd Headband',
    price: 45,
    tagZh: '降火神器',
    tagEn: 'Cooling Charm',
    descZh: '阿爷亲手送的小金葫芦发箍，旁衬两片鲜嫩青翠的夏枯草嫩叶。熬夜上火时戴一戴，心里先凉快三分！',
    descEn: 'A tiny golden medicine gourd flanked by two fresh green herbal leaves—cool down any late-night fire.',
    imageUrl: '/game-assets/sprites/wardrobe/hat_07.png?v=1',
    hatOffsetYPct: -2,
  },
  {
    id: 'hat_bucket_lychee',
    slot: 'hat',
    nameZh: '增城挂绿荔枝渔夫帽',
    nameEn: 'Zengcheng Lychee Bucket Hat',
    price: 50,
    tagZh: '岭南佳果',
    tagEn: 'Sweet Lychee',
    descZh: '奶油白纯棉渔夫帽上别着两颗饱满鲜红的增城挂绿荔枝徽章。「日啖荔枝三百颗」，刘看山戴着都快流口水了！',
    descEn: 'Creamy cotton bucket hat pinned with two plump red Zengcheng lychees—Liu gets hungry just wearing it.',
    imageUrl: '/game-assets/sprites/wardrobe/hat_08.png?v=1',
    hatOffsetYPct: -1,
  },
  {
    id: 'hat_sunglasses_cap',
    slot: 'hat',
    nameZh: '大湾区潮酷鸭舌帽',
    nameEn: 'Bay Area Street Cap & Shades',
    price: 60,
    tagZh: '街头潮狐',
    tagEn: 'Street Cool',
    descZh: '知乎蓝配明黄撞色像素鸭舌帽，帽檐上架着一副酷炫像素墨镜。逛完东山口再去喝手打柠檬茶，潮到风湿！',
    descEn: 'Zhihu-blue and sunny-yellow pixel cap topped with tiny retro shades—ready for Dongshankou street snaps.',
    imageUrl: '/game-assets/sprites/wardrobe/hat_09.png?v=1',
    hatOffsetYPct: 0,
  },
  {
    id: 'hat_canton_tower',
    slot: 'hat',
    nameZh: '小蛮腰霓虹派对帽',
    nameEn: 'Canton Tower Neon Party Hat',
    price: 75,
    tagZh: '花城地标',
    tagEn: 'Landmark Fun',
    descZh: '把广州塔「小蛮腰」缩小成一顶霓虹紫青条纹尖顶派对帽，顶端还闪着一颗金色星星，夜色里一眼锁定刘看山！',
    descEn: 'A miniature neon-striped Canton Tower party hat crowned with a golden pixel star—impossible to miss at dusk.',
    imageUrl: '/game-assets/sprites/wardrobe/hat_10.png?v=1',
    hatOffsetYPct: -4,
  },
];

export const ALL_WARDROBE_ITEMS: WardrobeItem[] = [...OUTFIT_ITEMS, ...HAT_ITEMS];

export const WARDROBE_MAP: Record<string, WardrobeItem> = Object.fromEntries(
  ALL_WARDROBE_ITEMS.map((it) => [it.id, it])
);

// Per-pose exact alignment anchors (% relative to Liu Kanshan's rendered sprite box)
// Measured directly from the actual PNG dimensions & torso/head pixels of all 6 Liu sprites!
export interface PoseAnchor {
  outfitLeftPct: number;
  outfitTopPct: number;
  outfitWidthPct: number;
  outfitHeightPct: number;
  hatLeftPct: number;
  hatTopPct: number;
  hatWidthPct: number;
  hatHeightPct: number;
}

export const LIU_POSE_ANCHORS: Record<LiuState, PoseAnchor> = {
  liu_idle: {
    outfitLeftPct: 50,
    outfitTopPct: 50,
    outfitWidthPct: 100,
    outfitHeightPct: 100,
    hatLeftPct: 47,
    hatTopPct: -6,
    hatWidthPct: 62,
    hatHeightPct: 29,
  },
  liu_listen: {
    outfitLeftPct: 50,
    outfitTopPct: 50,
    outfitWidthPct: 100,
    outfitHeightPct: 100,
    hatLeftPct: 37,
    hatTopPct: -6,
    hatWidthPct: 51,
    hatHeightPct: 29,
  },
  liu_success: {
    outfitLeftPct: 50,
    outfitTopPct: 50,
    outfitWidthPct: 100,
    outfitHeightPct: 100,
    hatLeftPct: 41,
    hatTopPct: -6,
    hatWidthPct: 54,
    hatHeightPct: 29,
  },
  liu_unsure: {
    outfitLeftPct: 50,
    outfitTopPct: 50,
    outfitWidthPct: 100,
    outfitHeightPct: 100,
    hatLeftPct: 53,
    hatTopPct: -5,
    hatWidthPct: 55,
    hatHeightPct: 28,
  },
  liu_panic: {
    outfitLeftPct: 50,
    outfitTopPct: 50,
    outfitWidthPct: 100,
    outfitHeightPct: 100,
    hatLeftPct: 49,
    hatTopPct: 1,
    hatWidthPct: 56,
    hatHeightPct: 28,
  },
  liu_proud: {
    outfitLeftPct: 50,
    outfitTopPct: 50,
    outfitWidthPct: 100,
    outfitHeightPct: 100,
    hatLeftPct: 42,
    hatTopPct: -6,
    hatWidthPct: 52,
    hatHeightPct: 29,
  },
};
