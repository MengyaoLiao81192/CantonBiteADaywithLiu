import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CardItem, ChapterConfig, NpcProfile, PlayerProfile } from '../types';
import { isCardUnlockedInCodex, isNpcUnlockedInCodex, isZhihuTipUnlockedInCodex } from '../state/profile';
import { playCardAudio, playManagedVoiceAudio, playSfx, stopAllVoiceAudio } from '../audio/sfx';
import { PixelIcon } from '../components/PixelIcon';
import { CODEX_NPC_QUOTES } from '../data/codexNpcQuotes';
import {
  ZHIHU_TIPS,
  ZHIHU_TIP_CATEGORIES,
  ZHIHU_TIP_META,
  ZhihuTipCategory,
  ZhihuTipEntry,
} from '../data/zhihuTips';
import { t } from '../i18n/text';

const REAL_CLIP_META_OVERRIDE: Record<
  string,
  {
    film_title_zh: string;
    film_title_en: string;
    quote_yue: string;
    quote_jyutping: string;
    quote_en: string;
  }
> = {
  C1_01: {
    film_title_zh: 'TVB 茶楼实拍 · 街市游乐团',
    film_title_en: 'TVB Dim Sum Clip · Har Gow',
    quote_yue: '所以我而家系可以食虾饺！',
    quote_jyutping: 'so2 ji5 ngo5 ji4 gaa1 hai6 ho2 ji5 sik6 haa1 gaau2!',
    quote_en: 'So I can finally eat Har Gow right now!',
  },
  C1_02: {
    film_title_zh: 'TVB《香港原味道》· 鲜制烧卖',
    film_title_en: 'TVB Homegrown Flavours · Fresh Siu Mai',
    quote_yue: '你呢度嘅烧卖同出面嘅烧卖最唔同系咩？我哋系新鲜！',
    quote_jyutping: 'nei5 ni1 dou6 ge3 siu1 maai2 tung4 ceot1 min6 ge3 siu1 maai2 zeoi3 m4 tung4 hai6 me1? ngo5 dei6 hai6 san1 sin1!',
    quote_en: 'What makes your Siu Mai different from everywhere else? Ours are made fresh!',
  },
  C1_03: {
    film_title_zh: '广东传统点心 · 芬姐叉烧包',
    film_title_en: 'Cantonese Dim Sum · Auntie Fan Char Siu Bao',
    quote_yue: '好多朋友整完芬姐个叉烧之后，都问叉烧包点整！',
    quote_jyutping: 'hou2 do1 pang4 jau5 zing2 jyun4 fan1 ze2 go3 caa1 siu1 zi1 hau6, dou1 man6 caa1 siu1 baau1 dim2 zing2!',
    quote_en: "After making Auntie Fan's char siu, so many friends asked how to make Char Siu Bao!",
  },
  C1_04: {
    film_title_zh: 'TVB 茶楼实拍 · 点心师傅',
    film_title_en: 'TVB Dim Sum Clip · Yum Cha Craft',
    quote_yue: '做法真系好决定佢嘅好唔好味，钟意饮茶嘅朋友一定要试！',
    quote_jyutping: 'zou6 faat3 zan1 hai6 hou2 kyut3 ding6 keoi5 ge3 hou2 m4 hou2 mei6, zung1 ji3 jam2 caa4 ge3 pang4 jau5 jat1 ding6 jiu3 si3!',
    quote_en: 'Technique truly decides the flavor—anyone who loves Yum Cha must try it!',
  },
  C1_05: {
    film_title_zh: '港片茶餐厅实拍 · 粤语点餐',
    film_title_en: 'HK Cha Chaan Teng Clip · M-goi',
    quote_yue: '好嘅，唔该！',
    quote_jyutping: 'hou2 ge3, m4 goi1!',
    quote_en: 'Sounds good, thank you!',
  },
  C1_06: {
    film_title_zh: 'TVB《搭上高铁爱旅游》· 荔湾艇仔粥',
    film_title_en: 'TVB Travel · Liwan Sampan Congee',
    quote_yue: '你知唔知艇仔粥最出名係荔灣㗎嘛，食艇仔粥梗係要有講究啦！',
    quote_jyutping: 'nei5 zi1 m4 zi1 teng5 zai2 zuk1 zeoi3 ceot1 meng2 hai6 lai6 waan1 gaa3 maa3, sik6 teng5 zai2 zuk1 gang2 hai6 jiu3 jau5 gong2 gau3 laa1!',
    quote_en: 'You know Sampan Congee is most famous in Liwan—eating it properly is an art!',
  },
  C1_07: {
    film_title_zh: '周星驰《新精武门》· 茶楼肠粉',
    film_title_en: 'Stephen Chow Classic · Cheung Fun',
    quote_yue: '腸粉好熱同埋好滑，一定要趁熱食先至正㗎嘛！',
    quote_jyutping: 'coeng4 fan2 hou2 jit6 tung4 maai4 hou2 waat6, jat1 ding6 jiu3 can3 jit6 sik6 sin1 zi3 zeng3 gaa3 maa3!',
    quote_en: 'These rice noodle rolls are piping hot and silky smooth—always eat them fresh!',
  },
  C1_08: {
    film_title_zh: '粤语点心教学 · 黄金马蹄糕',
    film_title_en: 'Cantonese Dim Sum · Water Chestnut Cake',
    quote_yue: '洗到乾乾淨淨，噉你個馬蹄糕就會清啲、靚仔啲喇！',
    quote_jyutping: 'sai2 dou3 gon1 gon1 zeng6 zeng6, gam2 nei5 go3 maa5 tai4 gou1 zau6 wui5 cing1 di1, leng3 zai2 di1 laa3!',
    quote_en: 'Rinse it super clean so your Water Chestnut Cake turns out crystal-clear and glossy!',
  },
  C2_01: {
    film_title_zh: '周星驰经典港片 · 靓仔名场面',
    film_title_en: 'Stephen Chow Classic · Leng-zai',
    quote_yue: '沟女嚟讲两个字嘅啫——靓仔！咪恃住你自己靓仔又有才华！',
    quote_jyutping: 'kau1 neoi5 lai4 gong2 loeng5 go3 zi6 ge3 ze1 — leng3 zai2! mai5 ci5 zyu6 nei5 zi6 gei2 leng3 zai2 jau6 jau5 coi4 waa4!',
    quote_en: "It only takes two words — Leng-zai (handsome)! Don't get cocky just because you're handsome and talented!",
  },
  C2_02: {
    film_title_zh: '香港街市实录 ·《街市早晨》',
    film_title_en: 'HK Wet Market · Morning at the Market',
    quote_yue: '几钱呀？你买我咪平啲畀你啰！次次都系呢句！',
    quote_jyutping: 'gei2 cin2 aa3? nei5 maai5 ngo5 mai6 peng4 di1 bei2 nei5 lo1! ci3 ci3 dou1 hai6 ni1 geoi3!',
    quote_en: "How much? Buy from me and I'll give you a discount! You say that every time!",
  },
  C2_03: {
    film_title_zh: '香港街市实录 ·《街市早晨》',
    film_title_en: 'HK Wet Market · Bargaining',
    quote_yue: '平啲咪要啰！又嚟！',
    quote_jyutping: 'peng4 di1 mai6 jiu3 lo1! jau6 lai4!',
    quote_en: "If it's cheaper, I'll take it! Here we go again!",
  },
  C2_04: {
    film_title_zh: '周星驰《食神》· 黯然销魂叉烧饭',
    film_title_en: 'Stephen Chow God of Cookery · Char Siu Rice',
    quote_yue: '点解？点解可以整到咁好味嘅叉烧（黯然销魂叉烧饭）！',
    quote_jyutping: 'dim2 gaai2? dim2 gaai2 ho2 ji5 zing2 dou3 gam3 hou2 mei6 ge3 caa1 siu1!',
    quote_en: 'Why?! How can Char Siu Rice possibly taste this unbelievably good?!',
  },
  C2_05: {
    film_title_zh: '香港街市实录 ·《街市早晨》',
    film_title_en: 'HK Wet Market · Scallions',
    quote_yue: '你啲葱啊喂！等阵落啊！',
    quote_jyutping: 'nei5 di1 cung1 aa3 wai3! dang2 zan6 lok6 aa3!',
    quote_en: 'Hey, your scallions! Wait a sec, coming right down!',
  },
  C2_06: {
    film_title_zh: '粤语老火汤 · 青红萝卜猪骨汤',
    film_title_en: 'Cantonese Soup · Pork Bones',
    quote_yue: '材料有青蘿蔔一大個、紅蘿蔔兩個，鹹豬骨一磅已經飛水！',
    quote_jyutping: 'coi4 liu2 jau5 cing1 lo4 baak6 jat1 daai6 go3, hung4 lo4 baak6 loeng5 go3, haam4 zyu1 gwat1 jat1 bong6 ji5 ging1 fei1 seoi2!',
    quote_en: 'We have one big green radish, two carrots, and a pound of blanched pork soup bones!',
  },
  C2_07: {
    film_title_zh: '粤语家常菜 · 客家煎酿豆腐',
    film_title_en: 'Cantonese Cooking · Minced Pork',
    quote_yue: '剁好晒喇！如果嫌麻煩，亦可以直接買街市絞碎嘅豬肉！',
    quote_jyutping: 'doek3 hou2 saai3 laa3! jyu4 gwo2 jim4 maa4 faan4, jik6 ho2 ji5 zik6 zip3 maai5 gaai1 si5 gaau2 seoi3 ge3 zyu1 juk6!',
    quote_en: 'All minced! If you want to save time, just buy fresh ground pork right at the wet market!',
  },
  C2_08: {
    film_title_zh: 'TVB《女人必学100道菜》· 豉汁蒸排骨',
    film_title_en: 'TVB Cooking · Steamed Pork Ribs',
    quote_yue: '我哋揀排骨嘅時候就要揀肉排，最緊要揀六四黃金比例！',
    quote_jyutping: 'ngo5 dei6 gaan2 paai4 gwat1 ge3 si4 hau6 zau6 jiu3 gaan2 juk6 paai4, zeoi3 gan2 jiu3 gaan2 luk6 sei3 wong4 gam1 bei2 lai6!',
    quote_en: 'When picking spare ribs, choose meaty ribs with that golden 60/40 lean-to-fat ratio!',
  },
  C2_09: {
    film_title_zh: '粤语家常菜 · 清蒸姜葱海鲈鱼',
    film_title_en: 'Cantonese Cooking · Steamed Sea Bass',
    quote_yue: '材料有黑鱸魚一條，呢條一磅多少少，薑一細嚿、蔥兩樖！',
    quote_jyutping: 'coi4 liu2 jau5 hak1 lou4 jyu2 jat1 tiu4, ni1 tiu4 jat1 bong6 do1 siu2 siu2, goeng1 jat1 sai3 gau6, cung1 loeng5 po1!',
    quote_en: 'Ingredients: one fresh black sea bass just over a pound, a piece of ginger, and two scallions!',
  },
  C2_10: {
    film_title_zh: '粤语煲仔菜 · 鱼头豆腐煲',
    film_title_en: 'Cantonese Claypot · Fish Head & Tofu',
    quote_yue: '之後將魚頭切件，佢本身買返嚟已經開咗半！',
    quote_jyutping: 'zi1 hau6 zoeng1 jyu2 tau4 cit3 gin6, keoi5 bun2 san1 maai5 faan1 lai4 ji5 ging1 hoi1 zo2 bun3!',
    quote_en: 'Next chop the big fish head into chunks—it already comes halved from the market!',
  },
  C2_11: {
    film_title_zh: 'TVB《阿爷厨房》· 鼎爷白灼虾',
    film_title_en: 'TVB The Ahistoric Grandpa · Poached Shrimp',
    quote_yue: '白灼蝦千祈唔好貪大隻，細隻啲嘅蝦肉先至爽甜彈牙！',
    quote_jyutping: 'baak6 zoek3 haa1 cin1 kei4 m4 hou2 taam1 daai6 zek3, sai3 zek3 di1 ge3 haa1 juk6 sin1 zi3 song2 tim4 daan6 ngaa4!',
    quote_en: 'Never chase giant prawns for poached shrimp—smaller ones are far sweeter and snappier!',
  },
  C2_12: {
    film_title_zh: 'TVB《三餸一汤》· 硬豆腐选材',
    film_title_en: 'TVB 3 Dishes 1 Soup · Firm Water Tofu',
    quote_yue: '呢個係硬豆腐，點樣切都唔容易散，煲湯同煎釀都啱晒！',
    quote_jyutping: 'ni1 go3 hai6 ngaang6 dau6 fu6, dim2 joeng2 cit3 dou1 m4 jung4 ji6 saan2, bou1 tong1 tung4 zin1 joeng6 dou1 ngaam1 saai3!',
    quote_en: 'This is firm water tofu—holds its shape cleanly however you cut it, great for soup or stuffing!',
  },
  C2_13: {
    film_title_zh: '粤语煲仔菜 · 滑溜嫩豆腐',
    film_title_en: 'Cantonese Claypot · Silky Soft Tofu',
    quote_yue: '呢度有一盒十六安士嘅滑豆腐，我哋輕手將佢一開六！',
    quote_jyutping: 'ni1 dou6 jau5 jat1 hap6 sap6 luk6 on1 si2 ge3 waat6 dau6 fu6, ngo5 dei6 heng1 sau2 zoeng1 keoi5 jat1 hoi1 luk6!',
    quote_en: 'Here is a box of silky soft tofu—gently slice it into six tender blocks!',
  },
  C2_14: {
    film_title_zh: '粤语家常菜 · 爆汁炒豆腐卜',
    film_title_en: 'Cantonese Cooking · Tofu Puffs',
    quote_yue: '呢啲豆卜細細粒，用手搣一搣，等陣間炒起上嚟入味啲！',
    quote_jyutping: 'ni1 di1 dau6 buk1 sai3 sai3 lap1, jung6 sau2 mit1 jat1 mit1, dang2 zan6 gaan1 caau2 hei2 soeng5 lai4 jap6 mei6 di1!',
    quote_en: 'Tear these bite-sized tofu puffs slightly by hand so they soak up every drop of flavor!',
  },
  C2_15: {
    film_title_zh: '粤语老火汤 · 青红萝卜比例',
    film_title_en: 'Cantonese Soup · Green & Red Carrots',
    quote_yue: '青蘿蔔刨皮切件，煲湯青紅蘿蔔嘅比例多數係一比一！',
    quote_jyutping: 'cing1 lo4 baak6 paau4 pei4 cit3 gin6, bou1 tong1 cing1 hung4 lo4 baak6 ge3 bei2 lai6 do1 sou3 hai6 jat1 bei2 jat1!',
    quote_en: 'Peel and chop the green radish—for Cantonese soup, keep green radish and carrots 1-to-1!',
  },
  C2_16: {
    film_title_zh: '职人吹水 · 拍姜生炒增城菜心',
    film_title_en: 'Cantonese Wok · Zengcheng Choy Sum',
    quote_yue: '其實菜心都好出名，噉呢隻就叫做增城菜心呀！',
    quote_jyutping: 'kei4 sat6 coi3 sam1 dou1 hou2 ceot1 meng2, gam2 ni1 zek3 zau6 giu3 zou6 zang1 sing4 coi3 sam1 aa3!',
    quote_en: 'Choy Sum is already famous, and this prized variety is authentic Zengcheng Choy Sum!',
  },
  C2_17: {
    film_title_zh: '粤语家常菜 · 猛火爆香葱段',
    film_title_en: 'Cantonese Cooking · Fresh Scallions',
    quote_yue: '放埋綠色嘅蔥段落去兜炒廿秒，好快熟又夠晒香！',
    quote_jyutping: 'fong3 maai4 luk6 sik1 ge3 cung1 dyun6 lok6 heoi3 dau1 caau2 jaa6 miu5, hou2 faai3 suk6 jau6 gau3 saai3 hoeng1!',
    quote_en: 'Toss in the fresh green scallion stalks for twenty seconds—quick-cooked and wonderfully fragrant!',
  },
  C2_18: {
    film_title_zh: '粤语老火汤 · 青红萝卜玉米猪骨汤',
    film_title_en: 'Cantonese Soup · Pork Bone & Carrot Soup',
    quote_yue: '呢個青紅蘿蔔豬骨湯就煲好晒啦，滋陰潤肺又清甜！',
    quote_jyutping: 'ni1 go3 cing1 hung4 lo4 baak6 zyu1 gwat1 tong1 zau6 bou1 hou2 saai3 laa1, zi1 jam1 jeon6 fai3 jau6 cing1 tim4!',
    quote_en: 'This green radish, carrot & pork bone soup is ready—nourishing and naturally sweet!',
  },
  C2_19: {
    film_title_zh: '粤语家常菜 · 清蒸海鲈鱼出锅',
    film_title_en: 'Cantonese Cooking · Steamed Sea Bass',
    quote_yue: '條清蒸海鱸魚蒸好之後，筷子一插即入就啱啱熟嘞！',
    quote_jyutping: 'tiu4 cing1 zing1 hoi2 lou4 jyu2 zing1 hou2 zi1 hau6, faai3 zi2 jat1 caap3 zik1 jap6 zau6 ngaam1 ngaam1 suk6 laak3!',
    quote_en: 'Once the steamed sea bass is done, a chopstick glides straight through the thickest meat!',
  },
  C2_20: {
    film_title_zh: '粤语家常菜 · 客家煎酿豆腐',
    film_title_en: 'Cantonese Cooking · Hakka Stuffed Tofu',
    quote_yue: '唔使心急，用中火慢慢煎，等每件客家釀豆腐都平均受熱！',
    quote_jyutping: 'm4 sai2 sam1 gap1, jung6 zung1 fo2 maan6 maan6 zin1, dang2 mui5 gin6 haak3 gaa1 joeng6 dau6 fu6 dou1 ping4 gwan1 sau6 jit6!',
    quote_en: 'Take it slow on medium heat so every piece of Hakka Stuffed Tofu browns evenly!',
  },
  C2_21: {
    film_title_zh: '粤语滚汤 · 奶白鱼头豆腐汤',
    film_title_en: 'Cantonese Soup · Milky Fish Head & Tofu Soup',
    quote_yue: '用中大火將魚頭煎到金黃色，再滾奶白魚頭豆腐湯就最香濃！',
    quote_jyutping: 'jung6 zung1 daai6 fo2 zoeng1 jyu2 tau4 zin1 dou3 gam1 wong4 sik1, zoi3 gwan2 naai5 baak6 jyu2 tau4 dau6 fu6 tong1 zau6 zeoi3 hoeng1 nung4!',
    quote_en: 'Sear the fish head golden on medium-high heat for the richest milky fish-head tofu soup!',
  },
  C2_22: {
    film_title_zh: '职人吹水 · 翠绿广东菜心',
    film_title_en: 'Cantonese Greens · Choy Sum',
    quote_yue: '分好晒啲靚菜心梗同菜葉，猛水灼熟翠綠爽甜最正！',
    quote_jyutping: 'fan1 hou2 saai3 di1 leng3 coi3 sam1 gang2 tung4 coi3 jip6, maang5 seoi2 zoek3 suk6 ceoi3 luk6 song2 tim4 zeoi3 zeng3!',
    quote_en: 'Prep the tender Cantonese choy sum stems and leaves—vibrant emerald and sweet!',
  },
  C3_01: {
    film_title_zh: '广东凉茶实拍 · 鸡骨草罗汉果茶',
    film_title_en: 'Cantonese Herbal Tea · Gai Gwat Cou',
    quote_yue: '部分体质嘅朋友，都要避免饮罗汉果同埋鸡骨草㗎。',
    quote_jyutping: 'bou6 fan6 tai2 zat1 ge3 pang4 jau5, dou1 jiu3 bei6 min5 jam2 lo4 hon3 gwo2 tung4 maai4 gai1 gwat1 cou2 gaa3.',
    quote_en: 'Friends with certain body constitutions should avoid drinking Monk Fruit and Gai Gwat Cou.',
  },
  C3_02: {
    film_title_zh: '广东凉茶实拍 · 鸡骨草罗汉果茶',
    film_title_en: 'Cantonese Herbal Tea · Monk Fruit',
    quote_yue: '罗汉果系有清热润肺、化痰止咳嘅功效。',
    quote_jyutping: 'lo4 hon3 gwo2 hai6 jau5 cing1 jit6 jeon6 fai3, faa3 taam4 zi2 kat1 ge3 gung1 haau6.',
    quote_en: 'Monk Fruit clears heat, moistens the lungs, resolves phlegm, and relieves cough.',
  },
  C3_03: {
    film_title_zh: '广东凉茶实拍 · 芬姐菊花茶',
    film_title_en: 'Cantonese Herbal Tea · Chrysanthemum',
    quote_yue: '好香呀，嗰啲菊花味！',
    quote_jyutping: 'hou2 hoeng1 aa3, go2 di1 guk1 faa1 mei6!',
    quote_en: 'So fragrant—that lovely chrysanthemum aroma!',
  },
  C3_04: {
    film_title_zh: '广东凉茶火候 · 煲汤实战',
    film_title_en: 'Cantonese Herbal Tea · High Heat',
    quote_yue: '大火十五分钟，转返个中细火再煲两个钟头。',
    quote_jyutping: 'daai6 fo2 sap6 ng5 fan1 zung1, zyun3 faan1 go3 zung1 sai3 fo2 zoi3 bou1 loeng5 go3 zung1 tau4.',
    quote_en: 'Boil on high heat for 15 minutes, then turn to medium-low heat and simmer for 2 hours.',
  },
  C3_05: {
    film_title_zh: '广东凉茶火候 · 煲汤实战',
    film_title_en: 'Cantonese Herbal Tea · Low Simmer',
    quote_yue: '大火十五分钟，转返个中细火再煲两个钟头。',
    quote_jyutping: 'daai6 fo2 sap6 ng5 fan1 zung1, zyun3 faan1 go3 zung1 sai3 fo2 zoi3 bou1 loeng5 go3 zung1 tau4.',
    quote_en: 'Boil on high heat for 15 minutes, then turn to medium-low heat and simmer for 2 hours.',
  },
  C3_06: {
    film_title_zh: '张妈妈厨房 · 广东凉茶夏枯草',
    film_title_en: 'Mama Cheung · Prunella Herbal Tea',
    quote_yue: '呢啲就係夏枯草呀，佢有清肝熱、明目同埋去濕清熱嘅作用！',
    quote_jyutping: 'ni1 di1 zau6 hai6 haa6 fu1 cou2 aa3, keoi5 jau5 cing1 gon1 jit6, ming4 muk6 tung4 maai4 heoi3 sap1 cing1 jit6 ge3 zok3 jung6!',
    quote_en: 'This is Prunella Spike—it clears liver heat, brightens tired eyes, and dispels dampness!',
  },
  C3_07: {
    film_title_zh: '煮靓餸 · 广东夏桑菊凉茶',
    film_title_en: 'Cantonese Herbal · Mulberry Leaf Tea',
    quote_yue: '夏枯草、桑葉同埋菊花，所以就叫夏桑菊，個名就係噉樣嚟！',
    quote_jyutping: 'haa6 fu1 cou2, song1 jip6 tung4 maai4 guk1 faa1, so2 ji5 zau6 giu3 haa6 song1 guk1, go3 meng2 zau6 hai6 gam2 joeng2 lai4!',
    quote_en: "Prunella, Mulberry Leaf, and Chrysanthemum—that's where the classic Ha Song Guk gets its name!",
  },
  C3_08: {
    film_title_zh: '张妈妈厨房 · 广东去湿五花茶',
    film_title_en: 'Mama Cheung · Kapok Five-Flower Tea',
    quote_yue: '木棉花、金銀花、杭菊花、雞蛋花同綿茵陳，全部都係去濕好料！',
    quote_jyutping: 'muk6 min4 faa1, gam1 ngan4 faa1, hong4 guk1 faa1, gai1 daan2 faa1 tung4 min4 jan1 can4, cyun4 bou6 dou1 hai6 heoi3 sap1 hou2 liu2!',
    quote_en: 'Kapok, Honeysuckle, Chrysanthemum, Frangipani, and Wormwood—all classic dampness-clearing herbs!',
  },
  C3_09: {
    film_title_zh: '张妈妈厨房 · 广东去湿五花茶',
    film_title_en: 'Mama Cheung · Frangipani Five-Flower Tea',
    quote_yue: '木棉花、金銀花、杭菊花、雞蛋花同綿茵陳，五花茶清熱又解暑！',
    quote_jyutping: 'muk6 min4 faa1, gam1 ngan4 faa1, hong4 guk1 faa1, gai1 daan2 faa1 tung4 min4 jan1 can4, ng5 faa1 caa4 cing1 jit6 jau6 gaai2 syu2!',
    quote_en: 'Kapok, Honeysuckle, Chrysanthemum, Frangipani, and Wormwood—Five-Flower Tea cools summer heat!',
  },
  C3_10: {
    film_title_zh: '张妈妈厨房 · 五花茶之金银花',
    film_title_en: 'Mama Cheung · Honeysuckle Buds',
    quote_yue: '睇下呢個金銀花，藥性溫和，平時煲五花茶清熱解毒最啱！',
    quote_jyutping: 'tai2 haa5 ni1 go3 gam1 ngan4 faa1, joek6 sing3 wan1 wo4, ping4 si4 bou1 ng5 faa1 caa4 cing1 jit6 gaai2 duk6 zeoi3 ngaam1!',
    quote_en: 'Look at these gentle Honeysuckle buds—perfect for brewing heat-clearing Five-Flower Tea!',
  },
  C3_11: {
    film_title_zh: '张妈妈厨房 · 岭南湿气重与祛湿茶',
    film_title_en: 'Mama Cheung · Dampness & Herbal Tea',
    quote_yue: '春天潮濕濕氣重、身體有啲攰，飲返杯去濕涼茶就舒服啲啦！',
    quote_jyutping: 'ceon1 tin1 ciu4 sap1 sap1 hei3 cung5, san1 tai2 jau5 di1 gui6, jam2 faan1 bui1 heoi3 sap1 loeng4 caa4 zau6 syu1 fuk6 di1 laa1!',
    quote_en: 'When spring humidity brings heavy dampness and fatigue, a cup of herbal tea refreshes your body!',
  },
  C3_12: {
    film_title_zh: '香港中医馆 · 广东热气上火与凉茶',
    film_title_en: 'HK TCM Clinic · Internal Heat (Yit Hei)',
    quote_yue: '喉嚨發炎好痛或者好熱氣上火嗰陣，飲涼茶就係針對體內熱邪！',
    quote_jyutping: 'hau4 lung4 faat3 jim4 hou2 tung3 waak6 ze2 hou2 jit6 hei3 soeng5 fo2 go2 zan6, jam2 loeng4 caa4 zau6 hai6 zam1 deoi3 tai2 noi6 jit6 ce4!',
    quote_en: 'When your throat hurts or internal heat (Yit Hei) flares up, Cantonese herbal tea clears the heat!',
  },
};

const LUNCH_DISH_CARD_IDS = new Set(['C2_18', 'C2_19', 'C2_20', 'C2_21', 'C2_22']);

interface Props {
  chapters: ChapterConfig[];
  npcs: NpcProfile[];
  profile: PlayerProfile;
  initialCardId?: string | null;
  onBack: () => void;
  onRecordHeardCard?: (cardId: string) => void;
  onUnlockAchievement: (id: string) => void;
}

export const CodexScreen: React.FC<Props> = ({
  chapters,
  npcs,
  profile,
  initialCardId,
  onBack,
  onRecordHeardCard,
  onUnlockAchievement,
}) => {
  const lang = profile.lang;
  const [codexTab, setCodexTab] = useState<'words' | 'npcs' | 'zhihu'>('words');
  const [filter, setFilter] = useState<string>('all');
  const [selectedCard, setSelectedCard] = useState<{ card: CardItem; chapterTitle: string } | null>(
    null
  );
  const [selectedNpc, setSelectedNpc] = useState<NpcProfile | null>(null);
  const [selectedZhihuTip, setSelectedZhihuTip] = useState<ZhihuTipEntry | null>(null);
  const [zhihuCategoryFilter, setZhihuCategoryFilter] = useState<'all' | ZhihuTipCategory>('all');
  const [zhihuExpandQuery, setZhihuExpandQuery] = useState<string>('');
  const [customSearchQuery, setCustomSearchQuery] = useState<string>('');

  // BUG-13: Real HTML5 <video> cinema clip player (Play / Pause / Replay + Progress)
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [clipPlaying, setClipPlaying] = useState(false);
  const [clipProgress, setClipProgress] = useState(0);
  const [clipTimeText, setClipTimeText] = useState('0:00 / 0:00');

  // BUG-36: NPC Character Codex single-play random quote player (NEVER infinite loop!)
  const npcQuoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const lastQuoteUrlRef = useRef<string>('');
  const [npcQuotePlaying, setNpcQuotePlaying] = useState(false);
  const [hasPlayedNpcQuote, setHasPlayedNpcQuote] = useState(false);
  const [activeNpcQuoteText, setActiveNpcQuoteText] = useState<string>('');

  const stopMediaPlayers = () => {
    if (videoRef.current) {
      try {
        videoRef.current.pause();
        videoRef.current.currentTime = 0;
      } catch {
        // ignore
      }
    }
    setClipPlaying(false);
    setClipProgress(0);
    setClipTimeText('0:00 / 0:00');

    if (npcQuoteAudioRef.current) {
      try {
        npcQuoteAudioRef.current.pause();
        npcQuoteAudioRef.current.currentTime = 0;
        npcQuoteAudioRef.current.src = '';
      } catch {
        // ignore
      }
      npcQuoteAudioRef.current = null;
    }
    setNpcQuotePlaying(false);
  };

  useEffect(() => {
    return () => {
      stopMediaPlayers();
      stopAllVoiceAudio();
    };
  }, []);

  useEffect(() => {
    stopMediaPlayers();
    stopAllVoiceAudio();
    if (selectedCard) {
      setCustomSearchQuery(selectedCard.card.word_yue);
    }
  }, [selectedCard?.card.card_id]);

  useEffect(() => {
    if (npcQuoteAudioRef.current) {
      npcQuoteAudioRef.current.pause();
      npcQuoteAudioRef.current = null;
    }
    setNpcQuotePlaying(false);
    setHasPlayedNpcQuote(false);
    lastQuoteUrlRef.current = '';
    setActiveNpcQuoteText(selectedNpc?.catchphrase_zh || '');
  }, [selectedNpc?.npc_id, selectedNpc?.catchphrase_zh]);

  const formatSec = (s: number) => {
    if (!Number.isFinite(s) || s < 0) return '0:00';
    const m = Math.floor(s / 60);
    const r = Math.floor(s % 60);
    return `${m}:${r < 10 ? '0' : ''}${r}`;
  };

  const handleVideoPlayPause = () => {
    const v = videoRef.current;
    if (!v || !selectedCard) return;
    stopAllVoiceAudio();
    v.volume = Math.min(1, Math.max(0.15, profile.sfx_volume || 0.8));
    if (!v.paused) {
      v.pause();
    } else {
      if (v.ended || (v.duration > 0 && v.currentTime >= v.duration - 0.05)) {
        v.currentTime = 0;
      }
      onRecordHeardCard?.(selectedCard.card.card_id);
      v.play().catch(() => setClipPlaying(false));
    }
  };

  const handleVideoReplay = () => {
    const v = videoRef.current;
    if (!v || !selectedCard) return;
    stopAllVoiceAudio();
    v.volume = Math.min(1, Math.max(0.15, profile.sfx_volume || 0.8));
    v.currentTime = 0;
    onRecordHeardCard?.(selectedCard.card.card_id);
    v.play().catch(() => setClipPlaying(false));
  };

  // Dedicated Character Codex persona quotes (strictly separate from level & story dialogue)
  const npcQuotePool = useMemo(() => {
    if (!selectedNpc) return [];
    const dedicated =
      selectedNpc.codex_quotes && selectedNpc.codex_quotes.length > 0
        ? selectedNpc.codex_quotes
        : CODEX_NPC_QUOTES[selectedNpc.npc_id] || [];
    if (dedicated.length > 0) {
      return dedicated.map((q) => ({ url: q.url, text: q.text }));
    }
    if (selectedNpc.quote_audio_url && selectedNpc.catchphrase_zh) {
      return [{ url: selectedNpc.quote_audio_url, text: selectedNpc.catchphrase_zh }];
    }
    return [];
  }, [selectedNpc]);

  // BUG-36: Pick ONE random quote from this NPC's pool & play ONCE through unified monophonic voice channel
  const handlePlayRandomNpcQuote = () => {
    if (npcQuotePool.length === 0) return;

    let candidates = npcQuotePool;
    if (npcQuotePool.length > 1 && lastQuoteUrlRef.current) {
      const filtered = npcQuotePool.filter((q) => q.url !== lastQuoteUrlRef.current);
      if (filtered.length > 0) candidates = filtered;
    }
    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    lastQuoteUrlRef.current = picked.url;
    setHasPlayedNpcQuote(true);
    setActiveNpcQuoteText(picked.text);

    playManagedVoiceAudio(picked.url, Math.max(0.15, profile.sfx_volume || 0.8), {
      force: true,
      onStart: () => setNpcQuotePlaying(true),
      onEnd: () => setNpcQuotePlaying(false),
    });
  };

  const flatCards = useMemo(() => {
    const raw = chapters.flatMap((ch) =>
      ch.cards.map((card) => ({
        card,
        chapterId: ch.chapter_id,
        chapterTitle: t(lang, ch.title_zh, ch.title_en),
      }))
    );
    // Keep the 5 cooked lunch dishes at the very end of the Codex!
    return [
      ...raw.filter((x) => !LUNCH_DISH_CARD_IDS.has(x.card.card_id)),
      ...raw.filter((x) => LUNCH_DISH_CARD_IDS.has(x.card.card_id)),
    ];
  }, [chapters, lang]);

  useEffect(() => {
    if (!initialCardId) return;
    const hit = flatCards.find((x) => x.card.card_id === initialCardId);
    if (hit) {
      setCodexTab('words');
      setSelectedCard({ card: hit.card, chapterTitle: hit.chapterTitle });
    }
  }, [initialCardId, flatCards]);

  const visibleCards =
    filter === 'all' ? flatCards : flatCards.filter((item) => item.chapterId === filter);

  const unlockedCardCount = flatCards.filter((x) =>
    isCardUnlockedInCodex(profile, x.card.card_id)
  ).length;

  const unlockedNpcCount = npcs.filter((n) => isNpcUnlockedInCodex(profile, n.npc_id)).length;

  const visibleZhihuTips = useMemo(
    () =>
      zhihuCategoryFilter === 'all'
        ? ZHIHU_TIPS
        : ZHIHU_TIPS.filter((tip) => tip.category === zhihuCategoryFilter),
    [zhihuCategoryFilter]
  );

  const unlockedZhihuTipCount = ZHIHU_TIPS.filter((tip) =>
    isZhihuTipUnlockedInCodex(profile, tip.id)
  ).length;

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
        <div>
          <h2 style={{ margin: 0, fontSize: 24, display: 'flex', alignItems: 'center', gap: 8 }}>
            <PixelIcon name={codexTab === 'words' ? 'codex' : codexTab === 'npcs' ? 'person' : 'zhihu'} size={24} />
            {t(lang, '广府风味图鉴：词卡 × 街坊 × 知乎锦囊', 'Canton Codex: Words × Locals × Zhihu Tips')}
          </h2>
          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
            {profile.role === 'developer'
              ? t(
                  lang,
                  `开发者模式：全部 ${flatCards.length} 张词卡、${npcs.length} 位街坊与 ${ZHIHU_TIPS.length} 篇知乎锦囊已开放。`,
                  `Developer Mode: All ${flatCards.length} cards, ${npcs.length} NPCs & ${ZHIHU_TIPS.length} Zhihu digests unlocked.`
                )
              : t(
                  lang,
                  `词汇已收录 ${unlockedCardCount}/${flatCards.length} · 人物已结识 ${unlockedNpcCount}/${npcs.length} · 知乎锦囊已收集 ${unlockedZhihuTipCount}/${ZHIHU_TIPS.length}`,
                  `Words ${unlockedCardCount}/${flatCards.length} · Locals ${unlockedNpcCount}/${npcs.length} · Zhihu Tips ${unlockedZhihuTipCount}/${ZHIHU_TIPS.length}`
                )}
          </div>
        </div>
        <button
          className="px-btn px-btn-sm"
          onClick={() => {
            stopMediaPlayers();
            stopAllVoiceAudio();
            playSfx('click', profile.sfx_volume);
            onBack();
          }}
        >
          ← {t(lang, '返回首页', 'Home')}
        </button>
      </div>

      {/* Main Dual Codex Switcher */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <button
          className={`px-btn ${codexTab === 'words' ? 'px-btn-jade' : ''}`}
          onClick={() => {
            playSfx('click', profile.sfx_volume);
            setCodexTab('words');
          }}
        >
          <PixelIcon name="codex" size={18} />
          {t(lang, '风味词汇图鉴', 'Cantonese Word Cards')} ({unlockedCardCount}/{flatCards.length})
        </button>
        <button
          className={`px-btn ${codexTab === 'npcs' ? 'px-btn-jade' : ''}`}
          onClick={() => {
            playSfx('click', profile.sfx_volume);
            setCodexTab('npcs');
          }}
        >
          <PixelIcon name="person" size={18} />
          {t(lang, '街坊人物图鉴', 'Guangdong-HK-SZ Locals')} ({unlockedNpcCount}/{npcs.length})
        </button>
        <button
          className={`px-btn ${codexTab === 'zhihu' ? 'px-btn-zhihu' : ''}`}
          onClick={() => {
            playSfx('click', profile.sfx_volume);
            setCodexTab('zhihu');
          }}
        >
          <PixelIcon name="zhihu" size={18} />
          {t(lang, '知乎锦囊精选', 'Zhihu Q&A Digests')} ({unlockedZhihuTipCount}/{ZHIHU_TIPS.length})
        </button>
      </div>

      {/* TAB 1: WORD CARDS */}
      {codexTab === 'words' && (
        <>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
            <button
              className={`px-btn px-btn-sm ${filter === 'all' ? 'px-btn-primary' : ''}`}
              onClick={() => setFilter('all')}
            >
              {t(lang, '全部', 'All')} ({flatCards.length})
            </button>
            {chapters.map((ch) => (
              <button
                key={ch.chapter_id}
                className={`px-btn px-btn-sm ${filter === ch.chapter_id ? 'px-btn-primary' : ''}`}
                onClick={() => setFilter(ch.chapter_id)}
              >
                {t(lang, ch.title_zh, ch.title_en)}
              </button>
            ))}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))',
              gap: 12,
            }}
          >
            {visibleCards.map(({ card, chapterTitle }) => {
              const unlocked = isCardUnlockedInCodex(profile, card.card_id);
              const isSearchCard = card.zhihu_links?.[0]?.kind === 'search';
              return (
                <div
                  key={card.card_id}
                  className={`px-card-antique ${unlocked ? '' : 'px-card-locked'}`}
                  style={{
                    cursor: unlocked ? 'pointer' : 'default',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    textAlign: 'center',
                    gap: 6,
                    position: 'relative',
                  }}
                  onClick={() => {
                    if (!unlocked) return;
                    playSfx('click', profile.sfx_volume);
                    setSelectedCard({ card, chapterTitle });
                  }}
                >
                  <span style={{ position: 'absolute', top: 6, right: 6 }}>
                    {unlocked ? (
                      <span style={{ fontSize: 12, fontWeight: 900, color: isSearchCard ? 'var(--zhihu-blue)' : 'var(--jade-dark)' }}>
                        {isSearchCard ? t(lang, '知乎直搜', 'SEARCH') : t(lang, '知乎精选', 'POST')}
                      </span>
                    ) : (
                      <PixelIcon name="lock" size={16} />
                    )}
                  </span>
                  <img
                    src={card.icon_url}
                    alt={card.word_yue}
                    className="pixel-img"
                    style={{
                      width: 68,
                      height: 68,
                      objectFit: 'contain',
                      filter: unlocked ? 'none' : 'brightness(0) opacity(0.3)',
                    }}
                  />
                  <div style={{ fontWeight: 900, fontSize: 18 }}>
                    {unlocked ? card.word_yue : '？？？'}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                    {unlocked ? card.jyutping : chapterTitle}
                  </div>
                  {unlocked && (
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--jade-dark)' }}>
                      {card.meaning_en}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* TAB 2: CHARACTER CODEX */}
      {codexTab === 'npcs' && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))',
            gap: 14,
          }}
        >
          {[...npcs]
            .sort((a, b) =>
              a.npc_id === 'npc_cousin_hao' ? 1 : b.npc_id === 'npc_cousin_hao' ? -1 : 0
            )
            .map((npc) => {
            const unlocked = isNpcUnlockedInCodex(profile, npc.npc_id);
            return (
              <div
                key={npc.npc_id}
                className={`px-card-antique ${unlocked ? '' : 'px-card-locked'}`}
                style={{
                  cursor: unlocked ? 'pointer' : 'default',
                  display: 'flex',
                  gap: 12,
                  alignItems: 'center',
                }}
                onClick={() => {
                  if (!unlocked) return;
                  playSfx('click', profile.sfx_volume);
                  setSelectedNpc(npc);
                }}
              >
                <div className="npc-portrait-frame" style={{ width: 72, height: 72 }}>
                  <img
                    src={`/game-assets/sprites/npc/thumb_${npc.npc_id}.png?v=px7`}
                    alt={npc.name_zh}
                    className="pixel-img"
                    style={{
                      width: 64,
                      height: 64,
                      objectFit: 'contain',
                      filter: unlocked ? 'none' : 'brightness(0) opacity(0.32)',
                    }}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 900, fontSize: 18 }}>
                    {unlocked ? t(lang, npc.name_zh.replace(/^麦霸表哥·/, ''), npc.name_en) : '？？？'}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--jade-dark)', fontWeight: 700, marginTop: 2 }}>
                    {unlocked
                      ? t(lang, npc.role_zh, npc.role_en)
                      : t(lang, '在老街中遇见后收录', 'Meet in town to unlock')}
                  </div>
                  {unlocked && (
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 6 }}>
                      {(lang === 'en-US' ? npc.tags_en : npc.tags_zh).map((tag, i) => (
                        <span key={i} className="dev-badge" style={{ fontSize: 12 }}>
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: BUG-53 DEDICATED PRE-COLLECTED ZHIHU Q&A DIGESTS (知乎锦囊精选 — 独立于词汇图鉴，先看站内整理，最后上知乎拓展) */}
      {codexTab === 'zhihu' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div
            className="px-card"
            style={{
              background: 'linear-gradient(180deg, #eef6ff 0%, #e1eeff 100%)',
              borderColor: 'var(--zhihu-blue-dark)',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <PixelIcon name="zhihu" size={26} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 12, fontWeight: 900, color: '#0f3d85', marginBottom: 3 }}>
                {t(
                  lang,
                  `知乎精选问答锦囊库（已手动收集 ${unlockedZhihuTipCount}/${ZHIHU_TIPS.length} 篇）`,
                  `Zhihu Cultural Digests (Collected ${unlockedZhihuTipCount}/${ZHIHU_TIPS.length})`
                )}
              </div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#274c77', lineHeight: 1.55 }}>
                {t(
                  lang,
                  '全游戏共 12 篇知乎高赞广东文化深挖锦囊——在过剧情或实际关卡中遇到对应场景时会弹出「发现知乎锦囊」提示，需要你手动点击收集后在此解锁细读！',
                  '12 Zhihu cultural Q&A digests hidden across stories and levels! Spot the glowing Zhihu Tip pill during matching scenes and click to manually collect each one.'
                )}
              </div>
            </div>
          </div>

          {/* Category Filter Bar */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {ZHIHU_TIP_CATEGORIES.map((cat) => {
              const count =
                cat.id === 'all'
                  ? ZHIHU_TIPS.length
                  : ZHIHU_TIPS.filter((tip) => tip.category === cat.id).length;
              return (
                <button
                  key={cat.id}
                  className={`px-btn px-btn-sm ${zhihuCategoryFilter === cat.id ? 'px-btn-zhihu' : ''}`}
                  onClick={() => {
                    playSfx('click', profile.sfx_volume);
                    setZhihuCategoryFilter(cat.id);
                  }}
                >
                  {t(lang, cat.labelZh, cat.labelEn)} ({count})
                </button>
              );
            })}
          </div>

          {/* Curated Zhihu Q&A Digest Cards Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(295px, 1fr))',
              gap: 14,
            }}
          >
            {visibleZhihuTips.map((tip, idx) => {
              const unlocked = isZhihuTipUnlockedInCodex(profile, tip.id);
              const collectedManually = (profile.collected_zhihu_tips || []).includes(tip.id);
              const tipMeta = ZHIHU_TIP_META[tip.id];
              return (
                <div
                  key={tip.id}
                  className={`px-card-antique px-card-antique-zhihu ${unlocked ? '' : 'px-card-locked'}`}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    cursor: unlocked ? 'pointer' : 'default',
                    opacity: unlocked ? 1 : 0.78,
                  }}
                  onClick={() => {
                    if (!unlocked) return;
                    playSfx('click', profile.sfx_volume);
                    setSelectedZhihuTip(tip);
                    onUnlockAchievement('ACH_08');
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 900,
                        color: unlocked ? '#0f3d85' : 'var(--muted)',
                        background: unlocked ? '#e4f0ff' : '#ede7d8',
                        border: `1px solid ${unlocked ? '#93c5fd' : '#c9beaa'}`,
                        padding: '2px 7px',
                      }}
                    >
                      {t(lang, `${tip.categoryZh} · ${tip.sourceBadgeZh}`, `${tip.categoryEn} · ${tip.sourceBadgeEn}`)}
                    </span>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 900,
                        color: unlocked ? 'var(--jade-dark)' : 'var(--muted)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      {unlocked ? (
                        collectedManually
                          ? t(lang, `✓ 已手动收集 #${String(idx + 1).padStart(2, '0')}`, `✓ Collected #${String(idx + 1).padStart(2, '0')}`)
                          : t(lang, `DEV 预览 #${String(idx + 1).padStart(2, '0')}`, `DEV #${String(idx + 1).padStart(2, '0')}`)
                      ) : (
                        <>
                          <PixelIcon name="lock" size={14} />
                          {t(lang, `待收集 #${String(idx + 1).padStart(2, '0')}`, `Locked #${String(idx + 1).padStart(2, '0')}`)}
                        </>
                      )}
                    </span>
                  </div>

                  <div style={{ fontWeight: 900, fontSize: 18, lineHeight: 1.45, color: unlocked ? 'var(--ink)' : 'var(--muted)' }}>
                    {unlocked
                      ? t(lang, tip.questionZh, tip.questionEn)
                      : t(lang, `？？？待在关卡/剧情中手动收集`, '??? Discover & collect in gameplay')}
                  </div>

                  <div style={{ fontSize: 12, lineHeight: 1.6, color: 'var(--muted)' }}>
                    {unlocked
                      ? t(lang, tip.summaryZh, tip.summaryEn)
                      : tipMeta
                        ? t(lang, tipMeta.clueZh, tipMeta.clueEn)
                        : t(lang, '在剧情或实际关卡中点击弹出的「知乎锦囊」即可解锁阅读。', 'Click the Zhihu Tip badge during story or gameplay to unlock.')}
                  </div>

                  {unlocked && (
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      {(lang === 'en-US' ? tip.tagsEn : tip.tagsZh).map((tag, i) => (
                        <span key={i} className="dev-badge" style={{ fontSize: 12 }}>
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}

                  <div
                    style={{
                      marginTop: 'auto',
                      paddingTop: 8,
                      borderTop: '1px dashed var(--wood-light)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <span style={{ fontSize: 12, fontWeight: 800, color: unlocked ? 'var(--zhihu-blue-dark)' : 'var(--muted)' }}>
                      {unlocked
                        ? t(lang, `内含 ${tip.highlights.length} 条高赞要点整理`, `${tip.highlights.length} Key Takeaways Inside`)
                        : t(lang, '需在对应场景手动点击收集', 'Manual collection required')}
                    </span>
                    {unlocked ? (
                      <span className="px-btn px-btn-sm px-btn-zhihu" style={{ pointerEvents: 'none' }}>
                        <PixelIcon name="zhihu" size={13} />
                        {t(lang, '阅读锦囊详情', 'Read Digest')}
                      </span>
                    ) : (
                      <span className="px-btn px-btn-sm" style={{ pointerEvents: 'none', opacity: 0.65 }}>
                        <PixelIcon name="lock" size={13} />
                        {t(lang, '未收集', 'Locked')}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* BOTTOM SECTION: External Zhihu Expansion (placed LAST after all pre-collected digests) */}
          <div
            className="px-card"
            style={{
              background: 'linear-gradient(180deg, #f3f8ff 0%, #e6f0ff 100%)',
              borderColor: 'var(--zhihu-blue-dark)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              marginTop: 4,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <PixelIcon name="zhihu" size={20} />
              <div style={{ fontSize: 18, fontWeight: 900, color: '#0f3d85' }}>
                {t(lang, '还想深挖更多？上知乎拓展阅读', 'Want to Go Deeper? Expand on Zhihu')}
              </div>
            </div>
            <div style={{ fontSize: 12, color: '#274c77', lineHeight: 1.55 }}>
              {t(
                lang,
                '以上 12 篇锦囊均已为您提前整理成站内精华读本。如果想浏览更多网友亲历故事、老广私藏店铺或语言学原帖，可在下方直接上知乎拓展搜索：',
                'All 12 digests above are ready offline inside the game. To explore more stories, local spots, or full community threads, expand directly on Zhihu below:'
              )}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {[
                { zh: '广式早茶礼仪与点心', en: 'Cantonese Yum Cha Etiquette' },
                { zh: '粤语古汉语入声', en: 'Cantonese Middle Chinese' },
                { zh: '广东凉茶与老火靓汤', en: 'Guangdong Herbal Tea' },
                { zh: '潮汕牛肉火锅部位指南', en: 'Chaoshan Beef Hotpot' },
                { zh: '顺德与中山寻味攻略', en: 'Shunde & Zhongshan Food' },
              ].map((topic, i) => (
                <button
                  key={i}
                  className="px-btn px-btn-sm"
                  onClick={() => {
                    playSfx('click', profile.sfx_volume);
                    setZhihuExpandQuery(topic.zh);
                  }}
                >
                  {t(lang, topic.zh, topic.en)}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                type="text"
                value={zhihuExpandQuery}
                onChange={(e) => setZhihuExpandQuery(e.target.value)}
                placeholder={t(
                  lang,
                  '输入想上知乎拓展的广东文化关键词（如：叩指礼、布拉肠粉、木棉花）',
                  'Enter any Guangdong topic to expand on Zhihu...'
                )}
                style={{
                  flex: '1 1 240px',
                  padding: '7px 10px',
                  border: '2px solid var(--zhihu-blue-dark)',
                  background: '#ffffff',
                  fontSize: 12,
                  fontWeight: 700,
                }}
              />
              <a
                href={`https://www.zhihu.com/search?type=content&q=${encodeURIComponent(
                  zhihuExpandQuery.trim() || '广东 早茶 粤语 岭南文化'
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-btn px-btn-zhihu"
                onClick={() => onUnlockAchievement('ACH_08')}
              >
                <PixelIcon name="zhihu" size={16} />
                {t(lang, '上知乎拓展搜索 ↗', 'Expand on Zhihu ↗')}
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Word Card Detail Modal (BUG-13 Real HTML5 <video> Cinema Clip below image!) */}
      {selectedCard && (
        <div
          className="modal-backdrop"
          onClick={() => {
            stopMediaPlayers();
            setSelectedCard(null);
          }}
        >
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 12 }}>
              <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                <div
                  style={{
                    width: 84,
                    height: 84,
                    background: '#fff8e6',
                    border: '3px solid var(--wood-dark)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <img
                    src={selectedCard.card.icon_url}
                    alt={selectedCard.card.word_yue}
                    className="pixel-img"
                    style={{ width: 68, height: 68, objectFit: 'contain' }}
                  />
                </div>
                <div>
                  <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>
                    {selectedCard.chapterTitle} · {selectedCard.card.card_id}
                  </div>
                  <h3 style={{ margin: '2px 0', fontSize: 24 }}>{selectedCard.card.word_yue}</h3>
                  <div style={{ fontWeight: 700, color: 'var(--jade-dark)', marginBottom: 6 }}>
                    {selectedCard.card.jyutping} · {selectedCard.card.meaning_en}
                  </div>
                  <button
                    className="px-btn px-btn-primary px-btn-sm"
                    onClick={() => {
                      stopMediaPlayers();
                      onRecordHeardCard?.(selectedCard.card.card_id);
                      playCardAudio(
                        selectedCard.card.audio_url,
                        selectedCard.card.word_yue,
                        profile.sfx_volume
                      );
                    }}
                  >
                    <PixelIcon name="speaker" size={15} />
                    {t(lang, '听标准单词发音', 'Play Word')}
                  </button>
                </div>
              </div>
              <button
                className="px-btn px-btn-sm"
                onClick={() => {
                  stopMediaPlayers();
                  setSelectedCard(null);
                }}
              >
                X
              </button>
            </div>

            {/* BUG-13: Real Playable HTML5 <video> Cantonese Cinema Short Clip placed RIGHT BELOW the Card Image! */}
            {selectedCard.card.media_clip && (() => {
              const override = REAL_CLIP_META_OVERRIDE[selectedCard.card.card_id];
              const clipMeta = {
                ...selectedCard.card.media_clip,
                ...(override || {}),
              };
              const clipVideoSrc = clipMeta.video_url
                ? `${clipMeta.video_url}${clipMeta.video_url.includes('?') ? '' : '?v=real4'}`
                : '';
              return (
              <div
                className="px-card"
                style={{
                  marginTop: 12,
                  background: 'linear-gradient(180deg, #fff5dc 0%, #f8e5bd 100%)',
                  borderColor: 'var(--wood-dark)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 900, color: 'var(--wood-dark)' }}>
                    <PixelIcon name="music" size={16} />
                    {t(lang, '粤语影视名场面视频片段', 'Cantonese Cinema Video Clip')} ·{' '}
                    {t(lang, clipMeta.film_title_zh, clipMeta.film_title_en)}
                  </span>
                  <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--muted)' }}>
                    {clipTimeText}
                  </span>
                </div>

                {clipVideoSrc && (
                  <div
                    style={{
                      width: '100%',
                      border: '3px solid var(--wood-dark)',
                      background: '#1a120d',
                      marginBottom: 8,
                      overflow: 'hidden',
                    }}
                  >
                    <video
                      key={clipVideoSrc}
                      ref={videoRef}
                      src={clipVideoSrc}
                      playsInline
                      preload="metadata"
                      onClick={handleVideoPlayPause}
                      onLoadedMetadata={(e) => {
                        const v = e.currentTarget;
                        setClipTimeText(`0:00 / ${formatSec(v.duration || 0)}`);
                      }}
                      onTimeUpdate={(e) => {
                        const v = e.currentTarget;
                        const dur = v.duration || 0;
                        const cur = v.currentTime || 0;
                        setClipProgress(dur > 0 ? Math.min(100, (cur / dur) * 100) : 0);
                        setClipTimeText(`${formatSec(cur)} / ${formatSec(dur)}`);
                      }}
                      onPlay={() => setClipPlaying(true)}
                      onPause={() => setClipPlaying(false)}
                      onEnded={() => {
                        setClipPlaying(false);
                        setClipProgress(100);
                      }}
                      style={{ width: '100%', display: 'block', cursor: 'pointer', aspectRatio: '16 / 9' }}
                    />
                  </div>
                )}

                <div style={{ fontSize: 12, fontWeight: 900, lineHeight: 1.45, color: 'var(--ink)' }}>
                  「{clipMeta.quote_yue}」
                </div>
                <div style={{ fontSize: 12, color: 'var(--jade-dark)', fontWeight: 700, marginTop: 2 }}>
                  {clipMeta.quote_jyutping}
                </div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2, marginBottom: 8 }}>
                  {clipMeta.quote_en}
                </div>

                <div className="meter-track" style={{ height: 10, marginBottom: 8 }}>
                  <div className="meter-fill" style={{ width: `${clipProgress}%` }} />
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                  <button
                    className={`px-btn px-btn-sm ${clipPlaying ? 'px-btn-danger' : 'px-btn-jade'}`}
                    onClick={handleVideoPlayPause}
                  >
                    <PixelIcon name={clipPlaying ? 'speaker' : 'play'} size={14} />
                    {clipPlaying ? t(lang, '暂停视频', 'Pause') : t(lang, '播放视频片段', 'Play Video')}
                  </button>
                  <button className="px-btn px-btn-sm" onClick={handleVideoReplay}>
                    <PixelIcon name="music" size={14} />
                    {t(lang, '重播', 'Replay')}
                  </button>
                </div>

                {/* BUG-49: Real Culinary & Documentary Video Search Pathways */}
                <div
                  style={{
                    borderTop: '2px dashed var(--wood-light)',
                    paddingTop: 8,
                    marginTop: 4,
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 900, color: 'var(--wood-dark)', marginBottom: 6 }}>
                    {t(
                      lang,
                      `寻味实拍视频搜索途径 · 推荐纪录片：${
                        selectedCard.card.card_id.startsWith('C3_')
                          ? '《本草中华》《老广的味道·凉茶》'
                          : '《老广的味道》《寻味顺德》'
                      }`,
                      `Explore Real Food & Culture Videos · Recommended Docs: ${
                        selectedCard.card.card_id.startsWith('C3_')
                          ? 'Herbal China / Taste of Canton'
                          : 'Taste of Canton / A Bite of Shunde'
                      }`
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <a
                      href={`https://search.bilibili.com/all?keyword=${encodeURIComponent(
                        `广东 ${selectedCard.card.word_yue} ${selectedCard.card.card_id.startsWith('C3_') ? '凉茶' : '老广的味道'}`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-btn px-btn-sm"
                      style={{ background: '#fff0f5', borderColor: '#fb7299', color: '#a8224d' }}
                      onClick={() => onUnlockAchievement('ACH_08')}
                    >
                      <PixelIcon name="play" size={13} />
                      {t(lang, 'B站搜纪录片/复刻 ↗', 'Bilibili Videos ↗')}
                    </a>
                    <a
                      href={`https://www.zhihu.com/search?type=zvideo&q=${encodeURIComponent(
                        `广东 ${selectedCard.card.word_yue}`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-btn px-btn-sm px-btn-zhihu"
                      onClick={() => onUnlockAchievement('ACH_08')}
                    >
                      <PixelIcon name="zhihu" size={13} />
                      {t(lang, '知乎视频直达 ↗', 'Zhihu Videos ↗')}
                    </a>
                    <a
                      href={`https://www.douyin.com/search/${encodeURIComponent(
                        `广东 ${selectedCard.card.word_yue}`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-btn px-btn-sm"
                      style={{ background: '#f5f2eb', borderColor: '#2d241e', color: '#2d241e' }}
                      onClick={() => onUnlockAchievement('ACH_08')}
                    >
                      <PixelIcon name="music" size={13} />
                      {t(lang, '抖音街拍寻味 ↗', 'Douyin Clips ↗')}
                    </a>
                    <a
                      href={`https://www.youtube.com/results?search_query=${encodeURIComponent(
                        `${selectedCard.card.word_yue} ${selectedCard.card.meaning_en} 粤语`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-btn px-btn-sm"
                      style={{ background: '#fff2f0', borderColor: '#c93b2b', color: '#9c1f13' }}
                      onClick={() => onUnlockAchievement('ACH_08')}
                    >
                      <PixelIcon name="play" size={13} />
                      {t(lang, 'YouTube 粤语频道 ↗', 'YouTube Cantonese ↗')}
                    </a>
                  </div>
                </div>
              </div>
              );
            })()}

            {/* Curated Zhihu Cultural Card (NO Zhihu Bridge!) */}
            <div className="px-card" style={{ marginTop: 12, background: '#fffdf7' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 8, fontWeight: 900, color: 'var(--zhihu-blue)', fontSize: 12 }}>
                <PixelIcon name="zhihu" size={18} />
                {selectedCard.card.zhihu_links?.[0]?.kind === 'search'
                  ? t(lang, '知乎探索卡（支持直达知乎站内搜索）', 'Zhihu Live Search Card')
                  : t(lang, '知乎精选文化帖子卡', 'Featured Zhihu Cultural Post')}
              </div>
              <p style={{ margin: '0 0 8px 0', lineHeight: 1.6, fontSize: 12 }}>
                {selectedCard.card.zhihu_lore_zh}
              </p>
              <p style={{ margin: 0, lineHeight: 1.5, fontSize: 12, color: 'var(--muted)' }}>
                {selectedCard.card.zhihu_lore_en}
              </p>
            </div>

            <div style={{ marginTop: 12, display: 'grid', gap: 8 }}>
              {selectedCard.card.zhihu_links.map((link, idx) =>
                link.kind === 'search' ? (
                  <div key={idx} className="px-card" style={{ background: '#f0f6ff', borderColor: 'var(--zhihu-blue-dark)' }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--zhihu-blue-dark)', marginBottom: 6 }}>
                      {link.excerpt || t(lang, '自定义关键词直接去知乎搜索更多岭南讨论：', 'Search Zhihu directly for more discussions:')}
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <input
                        value={customSearchQuery}
                        onChange={(e) => setCustomSearchQuery(e.target.value)}
                        style={{ flex: 1, minWidth: 160, padding: '6px 8px', border: '2px solid var(--zhihu-blue-dark)' }}
                      />
                      <a
                        href={`https://www.zhihu.com/search?type=content&q=${encodeURIComponent(
                          `广东 粤语 ${customSearchQuery || selectedCard.card.word_yue}`
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-btn px-btn-zhihu px-btn-sm"
                        onClick={() => onUnlockAchievement('ACH_08')}
                      >
                        <PixelIcon name="zhihu" size={15} />
                        {t(lang, '跳转知乎搜索 ↗', 'Search on Zhihu ↗')}
                      </a>
                    </div>
                  </div>
                ) : (
                  <div key={idx} className="px-card" style={{ background: '#f4f8ff', borderColor: 'var(--zhihu-blue-dark)' }}>
                    <div style={{ fontSize: 12, fontWeight: 900, color: 'var(--ink)', marginBottom: 4 }}>
                      {link.title}
                    </div>
                    {link.excerpt && (
                      <div style={{ fontSize: 12, lineHeight: 1.55, color: 'var(--muted)', marginBottom: 8 }}>
                        {link.excerpt}
                      </div>
                    )}
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noreferrer"
                      className="px-btn px-btn-zhihu px-btn-sm"
                      onClick={() => onUnlockAchievement('ACH_08')}
                    >
                      <PixelIcon name="zhihu" size={15} />
                      {t(lang, '前往知乎阅读本帖讨论 ↗', 'Read Post on Zhihu ↗')}
                    </a>
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      )}

      {/* NPC Portrait & Cultural Story Modal (BUG-14: Looping Character Cantonese Voice Quote!) */}
      {selectedNpc && (
        <div
          className="modal-backdrop"
          onClick={() => {
            stopMediaPlayers();
            setSelectedNpc(null);
          }}
        >
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 12 }}>
              <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                <div className="npc-portrait-frame" style={{ width: 92, height: 92 }}>
                  <img
                    src={`${selectedNpc.portrait_url}${selectedNpc.portrait_url.includes('?') ? '' : '?v=sz6'}`}
                    alt={selectedNpc.name_zh}
                    className="pixel-img"
                    style={{ width: 88, height: 88, objectFit: 'contain' }}
                  />
                </div>
                <div>
                  <h3 style={{ margin: '0 0 4px', fontSize: 24 }}>
                    {t(lang, selectedNpc.name_zh.replace(/^麦霸表哥·/, ''), selectedNpc.name_en)}
                  </h3>
                  <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--jade-dark)' }}>
                    {t(lang, selectedNpc.role_zh, selectedNpc.role_en)}
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                    {selectedNpc.tags_zh.map((tag, i) => (
                      <span key={i} className="dev-badge">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              <button
                className="px-btn px-btn-sm"
                onClick={() => {
                  stopMediaPlayers();
                  setSelectedNpc(null);
                }}
              >
                X
              </button>
            </div>

            <div className="px-card" style={{ marginTop: 14, background: '#fffdf7' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 8, flexWrap: 'wrap' }}>
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: hasPlayedNpcQuote ? 800 : 700,
                    color: npcQuotePlaying ? '#57534e' : '#9ca3af',
                    flex: 1,
                    transition: 'color 0.2s ease',
                  }}
                >
                  「{activeNpcQuoteText || selectedNpc.catchphrase_zh}」
                </span>
                {npcQuotePool.length > 0 && (
                  <button
                    className={`px-btn px-btn-sm ${npcQuotePlaying ? 'px-btn-primary' : 'px-btn-jade'}`}
                    onClick={handlePlayRandomNpcQuote}
                  >
                    <PixelIcon name={npcQuotePlaying ? 'speaker' : 'play'} size={14} />
                    {npcQuotePlaying
                      ? t(lang, '播放中…', 'Playing...')
                      : t(lang, '播放语音', 'Play Voice')}
                  </button>
                )}
              </div>
              <p style={{ margin: '0 0 8px', lineHeight: 1.65, fontSize: 12 }}>{selectedNpc.bio_zh}</p>
              <p style={{ margin: 0, lineHeight: 1.55, fontSize: 12, color: 'var(--muted)' }}>
                {selectedNpc.bio_en}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* BUG-53: Dedicated Zhihu Q&A Digest Reader Modal (Pre-Collected Zhihu Knowledge First, External Expansion Last) */}
      {selectedZhihuTip && (
        <div
          className="modal-backdrop"
          onClick={() => {
            setSelectedZhihuTip(null);
          }}
        >
          <div
            className="modal-box"
            style={{ maxWidth: 680, maxHeight: '88vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 12 }}>
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                  <PixelIcon name="zhihu" size={18} />
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 900,
                      color: '#0f3d85',
                      background: '#e4f0ff',
                      border: '1px solid #93c5fd',
                      padding: '2px 8px',
                    }}
                  >
                    {t(
                      lang,
                      `${selectedZhihuTip.categoryZh} · ${selectedZhihuTip.sourceBadgeZh}`,
                      `${selectedZhihuTip.categoryEn} · ${selectedZhihuTip.sourceBadgeEn}`
                    )}
                  </span>
                </div>
                <h3 style={{ margin: '0 0 6px', fontSize: 18, lineHeight: 1.4, color: 'var(--ink)' }}>
                  {t(lang, selectedZhihuTip.questionZh, selectedZhihuTip.questionEn)}
                </h3>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(lang === 'en-US' ? selectedZhihuTip.tagsEn : selectedZhihuTip.tagsZh).map((tag, i) => (
                    <span key={i} className="dev-badge" style={{ fontSize: 12 }}>
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>
              <button
                className="px-btn px-btn-sm"
                onClick={() => {
                  playSfx('click', profile.sfx_volume);
                  setSelectedZhihuTip(null);
                }}
              >
                X
              </button>
            </div>

            {/* Lead Summary */}
            <div
              className="px-card"
              style={{
                marginTop: 12,
                background: '#f5f9ff',
                borderColor: 'var(--zhihu-blue)',
                fontSize: 12,
                lineHeight: 1.65,
                fontWeight: 700,
                color: '#1e3a5f',
              }}
            >
              {t(lang, selectedZhihuTip.summaryZh, selectedZhihuTip.summaryEn)}
            </div>

            {/* Structured Pre-Collected Zhihu Knowledge Highlights */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
              {selectedZhihuTip.highlights.map((item, idx) => (
                <div key={idx} className="px-card" style={{ background: '#fffdf7' }}>
                  <div
                    style={{
                      fontWeight: 900,
                      fontSize: 12,
                      color: 'var(--zhihu-blue-dark)',
                      marginBottom: 5,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <span
                      style={{
                        display: 'inline-block',
                        minWidth: 22,
                        textAlign: 'center',
                        fontSize: 12,
                        fontWeight: 900,
                        background: 'var(--zhihu-blue)',
                        color: '#fff',
                        padding: '1px 5px',
                      }}
                    >
                      0{idx + 1}
                    </span>
                    {t(lang, item.headingZh, item.headingEn)}
                  </div>
                  <div style={{ fontSize: 12, lineHeight: 1.7, color: 'var(--ink)' }}>
                    {t(lang, item.bodyZh, item.bodyEn)}
                  </div>
                </div>
              ))}
            </div>

            {/* High-Upvote Consensus Quote */}
            <div
              style={{
                marginTop: 12,
                padding: '10px 12px',
                background: '#eef6ff',
                borderLeft: '4px solid var(--zhihu-blue-dark)',
                fontSize: 12,
                fontWeight: 800,
                color: '#0f3d85',
                lineHeight: 1.6,
              }}
            >
              {t(lang, selectedZhihuTip.consensusQuoteZh, selectedZhihuTip.consensusQuoteEn)}
            </div>

            {/* Related In-Game Word Cards (Optional Cross-Link) */}
            {selectedZhihuTip.relatedCardIds.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--muted)', marginBottom: 6 }}>
                  {t(lang, '游戏内呼应词条（可顺手复习粤语发音）：', 'Related In-Game Word Cards:')}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {selectedZhihuTip.relatedCardIds.map((cid) => {
                    const hit = flatCards.find((x) => x.card.card_id === cid);
                    if (!hit) return null;
                    const cardUnlocked = isCardUnlockedInCodex(profile, cid);
                    return (
                      <button
                        key={cid}
                        className={`px-btn px-btn-sm ${cardUnlocked ? 'px-btn-jade' : ''}`}
                        disabled={!cardUnlocked}
                        onClick={() => {
                          playSfx('click', profile.sfx_volume);
                          setSelectedZhihuTip(null);
                          setSelectedCard({ card: hit.card, chapterTitle: hit.chapterTitle });
                        }}
                      >
                        <PixelIcon name={cardUnlocked ? 'codex' : 'lock'} size={13} />
                        {cardUnlocked ? `${hit.card.word_yue} · ${hit.card.jyutping}` : t(lang, '未收录词条', 'Locked Word')}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* LAST SECTION: Expand on Zhihu Externally */}
            <div
              className="px-card"
              style={{
                marginTop: 14,
                background: '#f0f7ff',
                borderColor: 'var(--zhihu-blue-dark)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 10,
              }}
            >
              <div style={{ flex: '1 1 240px' }}>
                <div style={{ fontSize: 12, fontWeight: 900, color: '#0f3d85' }}>
                  {t(lang, '上知乎拓展更多高赞回答', 'Expand This Topic on Zhihu')}
                </div>
                <div style={{ fontSize: 12, color: '#3b5b84', marginTop: 2 }}>
                  {t(
                    lang,
                    `检索词：${selectedZhihuTip.zhihuSearchQuery}`,
                    `Search query: ${selectedZhihuTip.zhihuSearchQuery}`
                  )}
                </div>
              </div>
              <a
                href={selectedZhihuTip.zhihuUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-btn px-btn-zhihu"
                onClick={() => onUnlockAchievement('ACH_08')}
              >
                <PixelIcon name="zhihu" size={16} />
                {t(lang, '上知乎拓展阅读 ↗', 'Read More on Zhihu ↗')}
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
