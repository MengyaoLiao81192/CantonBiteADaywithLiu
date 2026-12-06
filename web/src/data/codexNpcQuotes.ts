// Dedicated Character Codex persona Cantonese voice quotes (distinct from gameplay & story lines).
export interface CodexNpcQuote {
  url: string;
  text: string;
}

export const CODEX_NPC_QUOTES: Record<string, CodexNpcQuote[]> = {
  npc_mama: [
    { url: '/game-assets/audio/voicebank/npc_mama/codex_npc_mama_1.mp3', text: "朝早四点起身蒸虾饺系辛苦啲，不过见大家食得开心，阿妈就觉得乜都抵返晒啦！" },
    { url: '/game-assets/audio/voicebank/npc_mama/codex_npc_mama_2.mp3', text: "后生仔唔好成日叫外卖呀，有咩烦心事，返嚟饮碗青红萝卜猪骨汤就乜都冇事㗎啦。" },
    { url: '/game-assets/audio/voicebank/npc_mama/codex_npc_mama_3.mp3', text: "行街市买餸最紧要识睇秤，阿妈个心算快过计算机，边个档主都呃唔到我㗎！" },
    { url: '/game-assets/audio/voicebank/npc_mama/codex_npc_mama_4.mp3', text: "得闲记得返嚟饮茶呀，阿妈永远留定一笼热辣辣嘅水晶虾饺畀你哋！" },
  ],
  npc_grandpa_herb: [
    { url: '/game-assets/audio/voicebank/npc_grandpa_herb/codex_npc_grandpa_herb_1.mp3', text: "守住呢个铜葫芦四十年，街坊行过望一眼，我就大概知佢昨晚有冇熬夜上火啦。" },
    { url: '/game-assets/audio/voicebank/npc_grandpa_herb/codex_npc_grandpa_herb_2.mp3', text: "凉茶虽然苦口，不过良药苦口利于病，一啖饮落去，成个喉咙即刻舒爽晒。" },
    { url: '/game-assets/audio/voicebank/npc_grandpa_herb/codex_npc_grandpa_herb_3.mp3', text: "年轻人拼搏系好事，不过身体先系本钱，唔好成日捱夜到两三点先瞓呀。" },
    { url: '/game-assets/audio/voicebank/npc_grandpa_herb/codex_npc_grandpa_herb_4.mp3', text: "日落前阿爷总系会温住一壶靓凉茶，等晚归嘅老街坊经过顺手饮返杯暖暖胃。" },
  ],
  npc_sz_student: [
    { url: '/game-assets/audio/voicebank/npc_sz_student/codex_npc_sz_student_1.mp3', text: "边个话深圳校服土呀？又透气又耐脏，去到大学我都仲要着住佢行街㗎！" },
    { url: '/game-assets/audio/voicebank/npc_sz_student/codex_npc_sz_student_2.mp3', text: "放学搭高铁唔使一个钟就返到广州饮茶，大湾区呢种双城生活真系超方便！" },
    { url: '/game-assets/audio/voicebank/npc_sz_student/codex_npc_sz_student_3.mp3', text: "昨晚刷物理压轴题刷到凌晨两点，今日全靠阿爷杯冰糖菊花茶帮我回血续命！" },
    { url: '/game-assets/audio/voicebank/npc_sz_student/codex_npc_sz_student_4.mp3', text: "粤语同普通话我随时无缝切换㗎，不过同老广街坊吹水，梗系讲广东话最过瘾啦！" },
    { url: '/game-assets/audio/voicebank/npc_sz_student/chat_changfen.mp3', text: "看山兄！早茶点少得现拉鲜虾肠粉呀？趁热淋上秘制甜豉油，隔篱台都闻到香！" },
  ],
  npc_uncle_bing: [
    { url: '/game-assets/audio/voicebank/npc_uncle_bing/codex_npc_uncle_bing_1.mp3', text: "朝早八点坐喺满洲窗边，一份报纸一壶普洱，呢种叹慢板先系西关人生最高享受！" },
    { url: '/game-assets/audio/voicebank/npc_uncle_bing/codex_npc_uncle_bing_2.mp3', text: "正宗水晶虾饺一定要有十三道褶，皮薄透亮唔穿底，少一道我都食得出㗎！" },
    { url: '/game-assets/audio/voicebank/npc_uncle_bing/codex_npc_uncle_bing_3.mp3', text: "人哋帮手斟茶记得屈起两只手指敲台面，叩指礼呢啲老广规矩，几时都唔可以丢！" },
    { url: '/game-assets/audio/voicebank/npc_uncle_bing/codex_npc_uncle_bing_4.mp3', text: "哎呀……叫咩靓仔啫，阿叔都退休咁多年啦！不过……算你识做，今日呢壶茶我请！" },
    { url: '/game-assets/audio/voicebank/npc_uncle_bing/chat_tingzaizhou.mp3', text: "阿山，帮阿叔叫碗荔湾艇仔粥得唔得呀？落足鱼片、蛋丝同脆油条，暖胃又鲜甜！" },
    { url: '/game-assets/audio/voicebank/npc_uncle_bing/chat_matigaau.mp3', text: "最后仲要一碟煎到两面微黄嘅马蹄糕！泮塘马蹄做嘅先够爽脆清甜，一盅两件齐晒！" },
  ],
  npc_auntie_fang: [
    { url: '/game-assets/audio/voicebank/npc_auntie_fang/codex_npc_auntie_fang_1.mp3', text: "我呢档青菜朝早五点刚摘落嚟仲带着露水，唔贴价签系因为——老街坊讲心唔讲金嘛！" },
    { url: '/game-assets/audio/voicebank/npc_auntie_fang/codex_npc_auntie_fang_2.mp3', text: "嘴甜过蜜糖嗰啲后生仔，芳姐边会收贵你呀？顺手再塞多两棵靓香葱畀你返去滚汤！" },
    { url: '/game-assets/audio/voicebank/npc_auntie_fang/codex_npc_auntie_fang_3.mp3', text: "买菜梗系要讲两句价先有街市烟火气㗎嘛，唔好怕丑，大声喊句芳姐平啲啦！" },
    { url: '/game-assets/audio/voicebank/npc_auntie_fang/codex_npc_auntie_fang_4.mp3', text: "哎呀你睇你瘦到咁，呢把菜心唔收你钱啦，返去叫阿妈煮多两碗饭食肥啲！" },
  ],
  npc_bro_ming: [
    { url: '/game-assets/audio/voicebank/npc_bro_ming/codex_npc_bro_ming_1.mp3', text: "当年喺油麻地学斩烧味，练到落刀干脆利落、块块厚薄一样，唔会散皮先叫合格！" },
    { url: '/game-assets/audio/voicebank/npc_bro_ming/codex_npc_bro_ming_2.mp3', text: "广东人放工最浪漫嘅事，就系行过烧腊档斩半斤叉烧返屋企加餸，一屋人都笑晒！" },
    { url: '/game-assets/audio/voicebank/npc_bro_ming/codex_npc_bro_ming_3.mp3', text: "食叉烧梗系要拣半肥瘦脢头肉，咬落去焦香带蜜汁，全瘦嗰啲边够口感呀！" },
    { url: '/game-assets/audio/voicebank/npc_bro_ming/codex_npc_bro_ming_4.mp3', text: "见你咁识食，今日块靓位燶边叉烧特登留畀你，再浇多两壳秘制叉烧汁！" },
  ],
  npc_auntie_dou: [
    { url: '/game-assets/audio/voicebank/npc_auntie_dou/quote_npc_auntie_dou.mp3', text: "豆腐睇落平平无奇，其实最讲究火候同点卤，早起半个钟磨出嚟嘅豆香，街坊一食就知！" },
    { url: '/game-assets/audio/voicebank/npc_auntie_dou/market_greet_dou.mp3', text: "晨早石磨现做嘅手工豆腐！水豆腐啱酿肉，嫩豆腐啱滚鱼汤，睇中边盒同豆姨讲！" },
    { url: '/game-assets/audio/voicebank/npc_auntie_dou/market_pitch_dou_firm.mp3', text: "老石磨水豆腐 12 蚊一大板，实净唔散，酿猪肉煎到金黄最香！" },
    { url: '/game-assets/audio/voicebank/npc_auntie_dou/market_pitch_dou_soft.mp3', text: "入口即化滑嫩豆腐 10 蚊，落锅配大鱼头滚汤滑捋捋！" },
  ],
  npc_uncle_hai: [
    { url: '/game-assets/audio/voicebank/npc_uncle_hai/quote_npc_uncle_hai.mp3', text: "广府人食海鲜最紧要一个鲜字，游水生猛嘅鱼唔使太多花巧，清蒸就系最高礼遇！" },
    { url: '/game-assets/audio/voicebank/npc_uncle_hai/market_greet_hai.mp3', text: "生猛海鲜刚刚落货！海鲈鱼、大鱼头游水咁新鲜，拣中边条开口问老细啦！" },
    { url: '/game-assets/audio/voicebank/npc_uncle_hai/market_pitch_hai_bass.mp3', text: "游水海鲈鱼 34 蚊一条，清蒸七分钟淋蒸鱼豉油鲜到掉眉毛！" },
    { url: '/game-assets/audio/voicebank/npc_uncle_hai/market_pitch_hai_shrimp.mp3', text: "活蹦乱跳基围虾 38 蚊半斤，白灼蘸蒜蓉生抽最鲜甜！" },
  ],
  npc_cousin_hao: [
    { url: '/game-assets/audio/voicebank/npc_cousin_hao/codex_npc_cousin_hao_1.mp3', text: "表哥阿豪在此！无论饮早茶定行街市，最紧要食得开心、唱得尽兴，有空记得call表哥去唱K！" },
    { url: '/game-assets/audio/voicebank/npc_cousin_hao/codex_npc_cousin_hao_2.mp3', text: "广东好食好玩嘅地方多到数唔晒，潮汕牛肉、中山乳鸽、顺德双皮奶，跟住表哥走保证唔踩雷！" },
    { url: '/game-assets/audio/voicebank/npc_cousin_hao/codex_npc_cousin_hao_3.mp3', text: "喺广东见到熟人第一句永远系「食咗饭未呀」，呢句唔止问肚饿，仲系最实在嘅关心！" },
    { url: '/game-assets/audio/voicebank/npc_cousin_hao/codex_npc_cousin_hao_4.mp3', text: "步步高配摇滚电吉他，月光光全场大合唱——传统广东旋律玩起 KTV 一样燃爆全场！" },
  ],
  npc_granny_xia: [
    { url: '/game-assets/audio/voicebank/npc_granny_xia/codex_npc_granny_xia_1.mp3', text: "朝早六点去荔湾湖公园打完太极，坐低饮啖热茶食碗艇仔粥，成日都精神爽利！" },
    { url: '/game-assets/audio/voicebank/npc_granny_xia/codex_npc_granny_xia_2.mp3', text: "后生仔记得呀，正宗艇仔粥要趁滚烫捞匀油条同花生，又脆又绵先至系西关老味道！" },
    { url: '/game-assets/audio/voicebank/npc_granny_xia/codex_npc_granny_xia_3.mp3', text: "睇你同只小白狐狸咁乖仔，阿婆下次带埋手织平安结落茶楼送畀你哋！" },
    { url: '/game-assets/audio/voicebank/npc_granny_xia/codex_npc_granny_xia_4.mp3', text: "西关早茶唔系赶时间食饱就算，系老街坊倾下计、叹下生活嘅好时光呀！" },
  ],
  npc_hk_office: [
    { url: '/game-assets/audio/voicebank/npc_hk_office/codex_npc_hk_office_1.mp3', text: "朝早喺广州食完鲜虾布拉肠粉，搭四十分钟高铁返香港返工，大湾区双城通勤真系超爽！" },
    { url: '/game-assets/audio/voicebank/npc_hk_office/codex_npc_hk_office_2.mp3', text: "检验一碟布拉肠粉合唔合格，睇佢透唔透光、够唔够滑，同埋嗰勺秘制甜豉油够唔够香！" },
    { url: '/game-assets/audio/voicebank/npc_hk_office/codex_npc_hk_office_3.mp3', text: "返工再忙都要对自己好啲，一碟鲜虾肠配杯港式冻奶茶，成个上午即刻满血复活！" },
    { url: '/game-assets/audio/voicebank/npc_hk_office/codex_npc_hk_office_4.mp3', text: "阿山记粤语好快上手喎！下次嚟中环搵我，我请你饮正宗丝袜奶茶配菠萝油！" },
  ],
  npc_macao_jia: [
    { url: '/game-assets/audio/voicebank/npc_macao_jia/codex_npc_macao_jia_1.mp3', text: "我由澳门官也街过嚟广州西关打卡美食㗎！呢碟焦香泮塘马蹄糕晶莹剔透，影相超靓！" },
    { url: '/game-assets/audio/voicebank/npc_macao_jia/codex_npc_macao_jia_2.mp3', text: "马蹄糕最讲究「折而不裂、爽口弹牙」，煎到两面微黄，每一啖都咬到脆卜卜嘅马蹄粒！" },
    { url: '/game-assets/audio/voicebank/npc_macao_jia/codex_npc_macao_jia_3.mp3', text: "澳门同广州一样都系讲粤语嘅美食天堂，下次换你哋过嚟澳门，我带你食猪扒包同杏仁饼！" },
    { url: '/game-assets/audio/voicebank/npc_macao_jia/codex_npc_macao_jia_4.mp3', text: "咔嚓！同刘看山喺满洲窗前面合张影，呢趟粤港澳早茶之旅真系满分治愈！" },
  ],
};
