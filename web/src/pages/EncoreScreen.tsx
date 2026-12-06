import React, { useEffect, useMemo, useState } from 'react';
import { AchievementDef, CardItem, ChapterConfig, PlayerProfile } from '../types';
import { bgm8bit } from '../audio/bgm8bit';
import { playSfx } from '../audio/sfx';
import { PixelIcon } from '../components/PixelIcon';
import { LiuAvatar } from '../components/LiuAvatar';
import { ZhihuTipCollectPill } from '../components/ZhihuTipCollectPill';
import { t } from '../i18n/text';

interface CreditLineInput {
  zh?: string;
  en?: string;
  text_zh?: string;
  text_en?: string;
}

interface Props {
  profile: PlayerProfile;
  chapters: ChapterConfig[];
  achievements: AchievementDef[];
  credits: CreditLineInput[];
  onOpenCodex: () => void;
  onUnlockAchievement: (id: string) => void;
  onCollectZhihuTip?: (tipId: string) => void;
  onHome: () => void;
}

type PosterStyleId = 'pop' | 'voxel' | 'gold';
type PosterLang = 'yue' | 'zh' | 'en';

interface PosterElementDef {
  id: string;
  imgUrl: string;
  label: Record<PosterLang, string>;
  tag: Record<PosterLang, string>;
}

interface PosterStyleDef {
  id: PosterStyleId;
  name: Record<PosterLang, string>;
  headline: Record<PosterLang, string>;
  subtitle: Record<PosterLang, string>;
  slogan: Record<PosterLang, string>;
  elements: PosterElementDef[];
}

const DEFAULT_CREDITS = [
  { zh: '—— 揾食广东 · 一日安可 ——', en: 'CANTON BITE · AN ENCORE EVENING' },
  { zh: '由朝早八点嘅一笼虾饺，', en: 'From a steaming basket of Har Gow at 8 AM,' },
  { zh: '到中午街市讲价搭返来嘅一把靓葱，', en: 'to a hard-bargained free scallion at noon,' },
  { zh: '再到日落时分阿爷递过来嘅一碗温凉茶。', en: "to Grandpa's warm herbal tea at sunset..." },
  { zh: '多谢你今日带住刘看山，', en: 'Thank you for guiding Liu Kanshan,' },
  { zh: '用一句句未必标准、但充满烟火气嘅粤语，', en: 'with every tone, laugh, and delicious mishear,' },
  { zh: '行完呢条有血有肉嘅广东老街。', en: 'through this living Cantonese neighborhood.' },
  { zh: '今晚西关饭桌已开饭', en: 'DINNER IS SERVED AT THE XIGUAN TABLE' },
  { zh: '阿妈嘅青红萝卜玉米猪骨汤滚好啦——', en: "Mom's Cantonese Pork Bone, Corn & Carrot Soup is ready —" },
  { zh: '得闲，记得返来饮茶！', en: 'Dak Haan Jam Caa — Come back for tea anytime!' },
];

// BUG-37: 3 Completely Distinct Art Poster Styles, each with 3 pre-generated swappable Guangdong elements!
const POSTER_STYLES: PosterStyleDef[] = [
  {
    id: 'pop',
    name: { yue: '潮玩波普风', zh: '潮玩波普风', en: 'Pop Sticker' },
    headline: { yue: '揾食广东', zh: '寻味广东', en: 'CANTON POP' },
    subtitle: { yue: '叹茶饮汤至够潮', zh: '烟火早茶鲜活一天', en: 'TASTE OF LINGNAN' },
    slogan: { yue: '得闲饮茶 · 靓仔靓女齐揾食', zh: '悠闲品茶 · 漫步岭南老街烟火', en: 'DIM SUM & GOOD VIBES ONLY' },
    elements: [
      {
        id: 'pop_dimsum',
        imgUrl: '/game-assets/posters/pop_dimsum.jpg',
        label: { yue: '花笼虾饺', zh: '广式虾饺', en: 'Har Gow Basket' },
        tag: { yue: '一盅两件', zh: '早茶点心', en: 'DIM SUM' },
      },
      {
        id: 'pop_lemontea',
        imgUrl: '/game-assets/posters/pop_lemontea.jpg',
        label: { yue: '冰爽冻柠茶', zh: '港式冻柠茶', en: 'Iced Lemon Tea' },
        tag: { yue: '冰室特饮', zh: '清爽特饮', en: 'LEMON TEA' },
      },
      {
        id: 'pop_herbal',
        imgUrl: '/game-assets/posters/pop_herbal.jpg',
        label: { yue: '青瓷凉茶', zh: '菊花凉茶', en: 'Herbal Tea Bowl' },
        tag: { yue: '清热下火', zh: '岭南凉茶', en: 'HERBAL TEA' },
      },
    ],
  },
  {
    id: 'voxel',
    name: { yue: '3D 体素故障风', zh: '3D 体素故障风', en: '3D Voxel Glitch' },
    headline: { yue: '像素粤味', zh: '体素粤菜', en: 'VOXEL CANTON' },
    subtitle: { yue: '赛博茶楼夜游记', zh: '霓虹像素美食图鉴', en: 'CYBER DIM SUM ARCHIVE' },
    slogan: { yue: '热辣辣出炉 · 声控寻味信号满格', zh: '热气腾腾出炉 · 城市美味全收录', en: 'SIGNAL LOCKED · FRESH FROM THE STEAMER' },
    elements: [
      {
        id: 'voxel_hargow',
        imgUrl: '/game-assets/posters/voxel_hargow.jpg',
        label: { yue: '体素水晶虾饺', zh: '体素水晶虾饺', en: 'Voxel Har Gow' },
        tag: { yue: '十三褶虾饺', zh: '水晶虾饺', en: 'HAR GOW' },
      },
      {
        id: 'voxel_charsiu',
        imgUrl: '/game-assets/posters/voxel_charsiu.jpg',
        label: { yue: '蜜汁叉烧拼包', zh: '蜜汁叉烧拼包', en: 'Voxel Char Siu' },
        tag: { yue: '半肥瘦叉烧', zh: '广式烧腊', en: 'CHAR SIU' },
      },
      {
        id: 'voxel_eggtart',
        imgUrl: '/game-assets/posters/voxel_eggtart.jpg',
        label: { yue: '流心蛋挞菠萝包', zh: '酥皮蛋挞菠萝包', en: 'Voxel Egg Tart' },
        tag: { yue: '出炉靓点', zh: '金黄茶点', en: 'EGG TART' },
      },
    ],
  },
  {
    id: 'gold',
    name: { yue: '红金国潮史诗风', zh: '红金国潮史诗风', en: 'Crimson Gold' },
    headline: { yue: '岭南 · 粤韵', zh: '广东 · 岭南', en: 'CANTON. GLORY' },
    subtitle: { yue: '千年广府嘅烟火文脉', zh: '珠江之畔的千年文脉', en: 'A THOUSAND YEARS OF LINGNAN' },
    slogan: { yue: '木棉盛放处 · 万家灯火皆故乡', zh: '红棉盛开处 · 千年商都新篇章', en: 'WHERE KAPOK BLOOMS ALONG THE PEARL RIVER' },
    elements: [
      {
        id: 'gold_canton',
        imgUrl: '/game-assets/posters/gold_canton.jpg',
        label: { yue: '陈家祠 × 小蛮腰', zh: '陈家祠 × 广州塔', en: 'Canton Tower & Hall' },
        tag: { yue: '古今羊城', zh: '广府地标', en: 'GUANGZHOU' },
      },
      {
        id: 'gold_qilou',
        imgUrl: '/game-assets/posters/gold_qilou.jpg',
        label: { yue: '西关骑楼花窗', zh: '西关骑楼满洲窗', en: 'Xiguan Qilou' },
        tag: { yue: '西关风情', zh: '岭南骑楼', en: 'XIGUAN' },
      },
      {
        id: 'gold_lion',
        imgUrl: '/game-assets/posters/gold_lion.jpg',
        label: { yue: '岭南醒狮腾云', zh: '广东醒狮贺岁', en: 'Awakening Lion' },
        tag: { yue: '醒狮非遗', zh: '南狮文化', en: 'LION DANCE' },
      },
    ],
  },
];

// BUG-38: Strict Single-Language Stats & Footer Copy (NO cross-language mixing!)
function buildPosterStatsLine(
  posterLang: PosterLang,
  coins: number,
  cardsCount: number,
  npcsCount: number,
  achCount: number
): string {
  if (posterLang === 'yue') {
    return `赚咗 ${coins} 金币 · 收录 ${cardsCount} 张词卡 · 识咗 ${npcsCount} 位街坊 · ${achCount} 成就`;
  }
  if (posterLang === 'zh') {
    return `获得 ${coins} 金币 · 收集 ${cardsCount} 张词卡 · 结识 ${npcsCount} 位街坊 · ${achCount} 成就`;
  }
  return `${coins} COINS · ${cardsCount} CARDS · ${npcsCount} LOCALS · ${achCount} BADGES`;
}

function buildPosterFooter(posterLang: PosterLang, playerId: string): string {
  if (posterLang === 'yue') return `揾食广东 · 湾区共创纪念  |  ${playerId}`;
  if (posterLang === 'zh') return `寻味广东 · 大湾区文化纪念  |  ${playerId}`;
  return `CANTON BITE · GREATER BAY AREA EDITION  |  ${playerId}`;
}

export const EncoreScreen: React.FC<Props> = ({
  profile,
  chapters,
  achievements,
  credits,
  onOpenCodex,
  onUnlockAchievement,
  onCollectZhihuTip,
  onHome,
}) => {
  const uiLang = profile.lang;
  const lines = useMemo(() => {
    const normalized = (credits || [])
      .map((item) => ({
        zh: (item.zh || item.text_zh || '').trim(),
        en: (item.en || item.text_en || '').trim(),
      }))
      .filter((item) => item.zh || item.en);
    return normalized.length > 0 ? normalized : DEFAULT_CREDITS;
  }, [credits]);
  const [viewMode, setViewMode] = useState<'credits' | 'poster'>('credits');
  const [rollKey, setRollKey] = useState<number>(1);
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState(false);

  // BUG-37 & BUG-38: 4 Art Styles + Per-Style Swappable Guangdong Elements + Exclusive Single Poster Language
  const [styleId, setStyleId] = useState<PosterStyleId>('pop');
  const [elementId, setElementId] = useState<string>('pop_dimsum');
  const [posterLang, setPosterLang] = useState<PosterLang>(
    profile.lang === 'en-US' ? 'en' : 'yue'
  );

  useEffect(() => {
    if (profile.bgm_volume > 0) {
      bgm8bit.setVolume(profile.bgm_volume);
      bgm8bit.start('encore');
    }
  }, [profile.bgm_volume]);

  const currentStyle = useMemo(
    () => POSTER_STYLES.find((s) => s.id === styleId) || POSTER_STYLES[0],
    [styleId]
  );

  const currentElement = useMemo(
    () =>
      currentStyle.elements.find((e) => e.id === elementId) || currentStyle.elements[0],
    [currentStyle, elementId]
  );

  const handleSelectStyle = (nextStyleId: PosterStyleId) => {
    playSfx('click', profile.sfx_volume);
    setStyleId(nextStyleId);
    const st = POSTER_STYLES.find((s) => s.id === nextStyleId);
    if (st && st.elements.length > 0) {
      setElementId(st.elements[0].id);
    }
  };

  const allCards = useMemo<CardItem[]>(() => chapters.flatMap((ch) => ch.cards), [chapters]);

  const learnedCardItems = useMemo(() => {
    if (profile.learned_cards.length === 0) return allCards.slice(0, 4);
    return allCards.filter((c) => profile.learned_cards.includes(c.card_id));
  }, [allCards, profile.learned_cards]);

  const statsLine = buildPosterStatsLine(
    posterLang,
    profile.coins || 0,
    profile.learned_cards.length,
    profile.met_npcs.length,
    profile.unlocked_achievements.length
  );
  const footerLine = buildPosterFooter(posterLang, profile.player_id);

  // Single-language tags (zero mixed language!)
  const posterWordTags = useMemo(() => {
    if (posterLang === 'en') {
      return learnedCardItems.slice(0, 3).map((c) => c.meaning_en.split('(')[0].trim());
    }
    return learnedCardItems.slice(0, 3).map((c) => c.word_yue);
  }, [learnedCardItems, posterLang]);

  const handleCopyShareText = () => {
    playSfx('click', profile.sfx_volume);
    const text = [
      currentStyle.headline[posterLang],
      currentStyle.subtitle[posterLang],
      currentStyle.slogan[posterLang],
      statsLine,
      footerLine,
    ].join('\n');
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2400);
  };

  // Export crisp 720x960 (3:4 vertical) PNG strictly matching the selected style, Guangdong element, and single language!
  const handleExportPosterPng = async () => {
    playSfx('cash', profile.sfx_volume);
    setExporting(true);
    try {
      const W = 720;
      const H = 960;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const loadImg = (src: string) =>
        new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve(img);
          img.onerror = reject;
          img.src = src;
        });

      const artImg = await loadImg(currentElement.imgUrl);

      const drawCover = (img: HTMLImageElement, dx: number, dy: number, dw: number, dh: number) => {
        const scale = Math.max(dw / img.width, dh / img.height);
        const sw = dw / scale;
        const sh = dh / scale;
        const sx = (img.width - sw) / 2;
        const sy = (img.height - sh) / 2;
        ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
      };

      const titleTxt = currentStyle.headline[posterLang];
      const subTxt = currentStyle.subtitle[posterLang];
      const sloganTxt = currentStyle.slogan[posterLang];
      const elemTag = currentElement.tag[posterLang];

      if (styleId === 'pop') {
        // Style 1: Vibrant Neon Lime Pop-Art Sticker Poster
        ctx.fillStyle = '#52D94D';
        ctx.fillRect(0, 0, W, H);
        drawCover(artImg, 24, 155, W - 48, 620);

        // Bold pop-art white-and-black outlined hot-pink title
        ctx.font = '900 72px "PingFang SC", "Arial Black", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 18;
        ctx.strokeStyle = '#111111';
        ctx.strokeText(titleTxt, W / 2, 108);
        ctx.lineWidth = 10;
        ctx.strokeStyle = '#FFFFFF';
        ctx.strokeText(titleTxt, W / 2, 108);
        ctx.fillStyle = '#FF3D8B';
        ctx.fillText(titleTxt, W / 2, 108);

        // Subtitle pill
        ctx.fillStyle = '#FFE63B';
        ctx.strokeStyle = '#111111';
        ctx.lineWidth = 5;
        ctx.fillRect(140, 128, W - 280, 42);
        ctx.strokeRect(140, 128, W - 280, 42);
        ctx.fillStyle = '#111111';
        ctx.font = '900 22px "PingFang SC", sans-serif';
        ctx.fillText(`${subTxt} · ${elemTag}`, W / 2, 157);

        // Bottom sticker card
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(42, 792, W - 84, 126);
        ctx.strokeRect(42, 792, W - 84, 126);
        ctx.fillStyle = '#111111';
        ctx.font = '900 24px "PingFang SC", sans-serif';
        ctx.fillText(sloganTxt, W / 2, 836);
        ctx.fillStyle = '#FF3D8B';
        ctx.font = '800 18px "PingFang SC", sans-serif';
        ctx.fillText(statsLine, W / 2, 874);
        ctx.fillStyle = '#555555';
        ctx.font = '700 14px "PingFang SC", sans-serif';
        ctx.fillText(footerLine, W / 2, 904);
      } else if (styleId === 'voxel') {
        // Style 2: 3D Isometric Voxel Cyberpunk Glitch Poster
        ctx.fillStyle = '#0E47D9';
        ctx.fillRect(0, 0, W, H);
        drawCover(artImg, 0, 120, W, 680);

        // RGB glitch bars
        ctx.fillStyle = '#00F5FF';
        ctx.fillRect(40, 142, 160, 6);
        ctx.fillStyle = '#FF3B9A';
        ctx.fillRect(W - 210, 148, 170, 6);

        // Chromatic-offset glitch title
        ctx.textAlign = 'center';
        ctx.font = '900 62px "Courier New", "PingFang SC", monospace';
        ctx.fillStyle = '#00F5FF';
        ctx.fillText(titleTxt, W / 2 - 4, 96);
        ctx.fillStyle = '#FF3B9A';
        ctx.fillText(titleTxt, W / 2 + 4, 100);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(titleTxt, W / 2, 98);

        ctx.fillStyle = '#8CF4FF';
        ctx.font = '800 20px "Courier New", "PingFang SC", monospace';
        ctx.fillText(`[ ${elemTag} ]  //  ${subTxt}`, W / 2, 134);

        // Bottom cyber telemetry bar
        ctx.fillStyle = 'rgba(7, 24, 82, 0.88)';
        ctx.fillRect(36, 804, W - 72, 120);
        ctx.strokeStyle = '#00F5FF';
        ctx.lineWidth = 3;
        ctx.strokeRect(36, 804, W - 72, 120);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 22px "PingFang SC", monospace';
        ctx.fillText(sloganTxt, W / 2, 846);
        ctx.fillStyle = '#FFE45E';
        ctx.font = '700 17px "PingFang SC", monospace';
        ctx.fillText(statsLine, W / 2, 882);
        ctx.fillStyle = '#8CF4FF';
        ctx.font = '600 14px monospace';
        ctx.fillText(footerLine, W / 2, 910);
      } else if (styleId === 'gold') {
        // Style 3: Imperial Crimson & Gold Foil City Heritage Poster
        drawCover(artImg, 0, 0, W, H);
        const topGrad = ctx.createLinearGradient(0, 0, 0, 380);
        topGrad.addColorStop(0, 'rgba(92, 12, 8, 0.72)');
        topGrad.addColorStop(1, 'rgba(92, 12, 8, 0)');
        ctx.fillStyle = topGrad;
        ctx.fillRect(0, 0, W, 380);

        const botGrad = ctx.createLinearGradient(0, H - 220, 0, H);
        botGrad.addColorStop(0, 'rgba(38, 12, 6, 0)');
        botGrad.addColorStop(1, 'rgba(38, 12, 6, 0.82)');
        ctx.fillStyle = botGrad;
        ctx.fillRect(0, H - 220, W, 220);

        // Editorial left-aligned serif typography matching Ref 3
        ctx.textAlign = 'left';
        ctx.fillStyle = '#FFF8E8';
        ctx.font = '900 66px Georgia, "Songti SC", serif';
        ctx.fillText(titleTxt, 52, 118);

        ctx.fillStyle = '#FFD97A';
        ctx.font = '700 26px Georgia, "Songti SC", serif';
        ctx.fillText(subTxt, 54, 166);

        // Vertical golden editorial rule
        ctx.fillStyle = '#FFD97A';
        ctx.fillRect(54, 192, 3, 66);
        ctx.fillStyle = '#FFF3D6';
        ctx.font = '700 20px Georgia, "Songti SC", serif';
        ctx.fillText(elemTag, 72, 220);
        ctx.font = '600 17px Georgia, "Songti SC", serif';
        ctx.fillText(sloganTxt, 72, 250);

        // Bottom heritage credit
        ctx.fillStyle = '#FFE9B5';
        ctx.font = '700 18px "Songti SC", serif';
        ctx.fillText(statsLine, 52, H - 68);
        ctx.fillStyle = 'rgba(255, 240, 210, 0.85)';
        ctx.font = '600 14px "Songti SC", serif';
        ctx.fillText(footerLine, 52, H - 36);
      }

      const link = document.createElement('a');
      link.download = `canton-bite-${styleId}-${currentElement.id}-${posterLang}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch {
      // ignore export error
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      {/* Top Mode Switcher */}
      <div
        style={{
          padding: '10px 16px',
          background: '#f7e4be',
          borderBottom: '3px solid var(--wood-dark)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className={`px-btn px-btn-sm ${viewMode === 'credits' ? 'px-btn-primary' : ''}`}
            onClick={() => {
              playSfx('click', profile.sfx_volume);
              setRollKey((k) => k + 1);
              setViewMode('credits');
            }}
          >
            <PixelIcon name="music" size={15} />
            {t(uiLang, '安可粤语滚屏', 'Encore Credits')}
          </button>
          <button
            className={`px-btn px-btn-sm ${viewMode === 'poster' ? 'px-btn-jade' : ''}`}
            onClick={() => {
              playSfx('click', profile.sfx_volume);
              setViewMode('poster');
            }}
          >
            <PixelIcon name="codex" size={15} />
            {t(uiLang, '纪念海报工坊', 'Poster Studio')}
          </button>
        </div>
        {viewMode === 'credits' && (
          <button
            className="px-btn px-btn-sm"
            onClick={() => {
              playSfx('click', profile.sfx_volume);
              setViewMode('poster');
            }}
          >
            {t(uiLang, '直达定制海报 →', 'Customize Poster →')}
          </button>
        )}
      </div>

      {viewMode === 'credits' ? (
        /* Uninterrupted full scroll regardless of cursor position -> auto-opens Poster Studio on finish! */
        <div className="encore-stage">
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage: 'url(/game-assets/sprites/bg/bg_ch3_dusk.jpg)',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              opacity: 0.3,
              pointerEvents: 'none',
            }}
          />
          <div
            key={rollKey}
            className="encore-scroll"
            onAnimationEnd={() => setViewMode('poster')}
          >
            <LiuAvatar
              pose="liu_proud"
              equippedOutfit={profile.equipped_outfit}
              equippedHat={profile.equipped_hat}
              height={112}
              alt="Liu Encore"
              style={{ marginBottom: 14 }}
            />
            {lines.map((line, i) => (
              <div key={i} style={{ marginBottom: 18 }}>
                {(uiLang === 'zh-CN' || uiLang === 'bilingual') && (
                  <div
                    style={{
                      fontSize: i === 0 ? 22 : 17,
                      fontWeight: i === 0 || i >= lines.length - 3 ? 900 : 700,
                      color: i === 0 || i === lines.length - 1 ? '#ffde7a' : '#fff6e2',
                      textShadow: '2px 2px 0 rgba(0,0,0,0.55)',
                    }}
                  >
                    {line.zh}
                  </div>
                )}
                {(uiLang === 'en-US' || uiLang === 'bilingual') && (
                  <div
                    style={{
                      fontSize: 12,
                      color: '#f4d9b5',
                      marginTop: 4,
                      textShadow: '1px 1px 0 rgba(0,0,0,0.55)',
                    }}
                  >
                    {line.en}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        /* BUG-37 & BUG-38: 4 Distinct Art-Style Vertical Posters + Per-Style Swappable Guangdong Elements + Exclusive Single Language */
        <div
          style={{
            padding: 20,
            background: 'var(--cream-bg)',
            display: 'grid',
            gridTemplateColumns: 'minmax(290px, 390px) minmax(260px, 1fr)',
            gap: 20,
            alignItems: 'start',
          }}
        >
          {/* Left Column: Live 3:4 Art Poster Preview */}
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            {styleId === 'pop' && (
              <div
                style={{
                  width: '100%',
                  maxWidth: 380,
                  aspectRatio: '3 / 4',
                  background: '#52D94D',
                  border: '4px solid #111111',
                  borderRadius: 12,
                  padding: '14px 14px 12px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  boxShadow: '6px 6px 0 #111111',
                  overflow: 'hidden',
                  position: 'relative',
                }}
              >
                <div style={{ textAlign: 'center', zIndex: 2 }}>
                  <div
                    style={{
                      fontSize: 36,
                      fontWeight: 900,
                      color: '#FF3D8B',
                      lineHeight: 1.1,
                      letterSpacing: 1,
                      textShadow:
                        '-2px -2px 0 #fff, 2px -2px 0 #fff, -2px 2px 0 #fff, 2px 2px 0 #fff, 0 4px 0 #111',
                    }}
                  >
                    {currentStyle.headline[posterLang]}
                  </div>
                  <div
                    style={{
                      display: 'inline-block',
                      marginTop: 6,
                      background: '#FFE63B',
                      color: '#111',
                      border: '3px solid #111',
                      padding: '2px 12px',
                      fontSize: 12,
                      fontWeight: 900,
                    }}
                  >
                    {currentStyle.subtitle[posterLang]} · {currentElement.tag[posterLang]}
                  </div>
                </div>

                <div
                  style={{
                    flex: 1,
                    margin: '8px 0',
                    backgroundImage: `url(${currentElement.imgUrl})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    borderRadius: 8,
                  }}
                />

                <div
                  style={{
                    background: '#FFFFFF',
                    border: '3px solid #111',
                    padding: '8px 10px',
                    textAlign: 'center',
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 900, color: '#111' }}>
                    {currentStyle.slogan[posterLang]}
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#FF3D8B', marginTop: 3 }}>
                    {statsLine}
                  </div>
                  <div style={{ fontSize: 12, color: '#666', marginTop: 2 }}>{footerLine}</div>
                </div>
              </div>
            )}

            {styleId === 'voxel' && (
              <div
                style={{
                  width: '100%',
                  maxWidth: 380,
                  aspectRatio: '3 / 4',
                  background: '#0E47D9',
                  border: '4px solid #00F5FF',
                  borderRadius: 6,
                  padding: '16px 14px 12px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  boxShadow: '0 10px 26px rgba(6, 20, 80, 0.5)',
                  overflow: 'hidden',
                  position: 'relative',
                  color: '#fff',
                  fontFamily: '"Courier New", "PingFang SC", monospace',
                }}
              >
                <div style={{ textAlign: 'center', zIndex: 2 }}>
                  <div
                    style={{
                      fontSize: 36,
                      fontWeight: 900,
                      letterSpacing: 2,
                      textShadow: '-3px 0 #00F5FF, 3px 0 #FF3B9A',
                    }}
                  >
                    {currentStyle.headline[posterLang]}
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#8CF4FF', marginTop: 4 }}>
                    [ {currentElement.tag[posterLang]} ] // {currentStyle.subtitle[posterLang]}
                  </div>
                </div>

                <div
                  style={{
                    flex: 1,
                    margin: '8px -14px',
                    backgroundImage: `url(${currentElement.imgUrl})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                  }}
                />

                <div
                  style={{
                    background: 'rgba(7, 24, 82, 0.88)',
                    border: '2px solid #00F5FF',
                    padding: '8px 10px',
                    textAlign: 'center',
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 800 }}>{currentStyle.slogan[posterLang]}</div>
                  <div style={{ fontSize: 12, color: '#FFE45E', marginTop: 4, fontWeight: 700 }}>
                    {statsLine}
                  </div>
                  <div style={{ fontSize: 12, color: '#8CF4FF', marginTop: 2 }}>{footerLine}</div>
                </div>
              </div>
            )}

            {styleId === 'gold' && (
              <div
                style={{
                  width: '100%',
                  maxWidth: 380,
                  aspectRatio: '3 / 4',
                  backgroundImage: `linear-gradient(180deg, rgba(92,12,8,0.68) 0%, rgba(92,12,8,0) 38%, rgba(38,12,6,0) 68%, rgba(38,12,6,0.82) 100%), url(${currentElement.imgUrl})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                  border: '4px solid #C89B3C',
                  padding: '20px 18px 16px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  boxShadow: '0 10px 24px rgba(60, 12, 8, 0.45)',
                  color: '#FFF8E8',
                  fontFamily: 'Georgia, "Songti SC", "STSong", serif',
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: 36,
                      fontWeight: 900,
                      letterSpacing: 2,
                      lineHeight: 1.15,
                      textShadow: '0 2px 10px rgba(0,0,0,0.55)',
                    }}
                  >
                    {currentStyle.headline[posterLang]}
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#FFD97A', marginTop: 6 }}>
                    {currentStyle.subtitle[posterLang]}
                  </div>
                  <div
                    style={{
                      marginTop: 12,
                      paddingLeft: 10,
                      borderLeft: '2px solid #FFD97A',
                      fontSize: 12,
                      lineHeight: 1.5,
                    }}
                  >
                    <div style={{ fontWeight: 900, color: '#FFD97A' }}>{currentElement.tag[posterLang]}</div>
                    <div>{currentStyle.slogan[posterLang]}</div>
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#FFE9B5' }}>{statsLine}</div>
                  <div style={{ fontSize: 12, opacity: 0.85, marginTop: 3 }}>{footerLine}</div>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Style + Swappable Guangdong Element + Strict Single-Language Controls */}
          <div className="px-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <div style={{ fontWeight: 900, fontSize: 12, marginBottom: 8 }}>
                {t(uiLang, '1. 选择海报艺术风格（3 款独立风格）', '1. Poster Art Style (3 Distinct Themes)')}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                {POSTER_STYLES.map((st) => (
                  <button
                    key={st.id}
                    className={`px-btn px-btn-sm ${styleId === st.id ? 'px-btn-primary' : ''}`}
                    onClick={() => handleSelectStyle(st.id)}
                  >
                    {st.name[posterLang]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontWeight: 900, fontSize: 12, marginBottom: 8 }}>
                {t(uiLang, '2. 切换专属广东元素（预生成独立画作）', '2. Swap Guangdong Art Element')}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {currentStyle.elements.map((el) => (
                  <button
                    key={el.id}
                    className={`px-btn px-btn-sm ${currentElement.id === el.id ? 'px-btn-jade' : ''}`}
                    style={{ justifyContent: 'flex-start', padding: '6px 10px' }}
                    onClick={() => {
                      playSfx('click', profile.sfx_volume);
                      setElementId(el.id);
                    }}
                  >
                    <img
                      src={el.imgUrl}
                      alt={el.label[posterLang]}
                      style={{
                        width: 34,
                        height: 34,
                        objectFit: 'cover',
                        border: '2px solid var(--wood-dark)',
                        borderRadius: 4,
                      }}
                    />
                    <span>{el.label[posterLang]}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontWeight: 900, fontSize: 12, marginBottom: 8 }}>
                {t(uiLang, '3. 海报语言（三选一，单语纯净排版）', '3. Poster Language (Pick 1 Exclusive)')}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {(
                  [
                    { id: 'yue', label: '纯粤语' },
                    { id: 'zh', label: '纯中文' },
                    { id: 'en', label: 'English Only' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    className={`px-btn px-btn-sm ${posterLang === item.id ? 'px-btn-primary' : ''}`}
                    onClick={() => {
                      playSfx('click', profile.sfx_volume);
                      setPosterLang(item.id);
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {posterWordTags.length > 0 && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                {posterWordTags.map((tag, idx) => (
                  <span key={idx} className="dev-badge">
                    {tag}
                  </span>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 8, borderTop: '2px dashed var(--wood-light)' }}>
              <button className="px-btn px-btn-primary" disabled={exporting} onClick={handleExportPosterPng}>
                <PixelIcon name="trophy" size={16} />
                {exporting ? t(uiLang, '正在生成海报…', 'Rendering...') : t(uiLang, '导出高清竖版海报 PNG', 'Download 3:4 Poster PNG')}
              </button>
              <button className="px-btn px-btn-sm" onClick={handleCopyShareText}>
                <PixelIcon name="note" size={15} />
                {copied ? t(uiLang, '已复制海报文案！', 'Copied!') : t(uiLang, '复制海报文案', 'Copy Poster Copy')}
              </button>
              <a
                href="https://www.zhihu.com/search?type=content&q=%E5%B9%BF%E4%B8%9C%E7%B2%A4%E8%AF%AD%E9%A5%AE%E9%A3%9F%E6%96%87%E5%8C%96"
                target="_blank"
                rel="noreferrer"
                onClick={() => onUnlockAchievement('ACH_08')}
                className="px-btn px-btn-sm px-btn-zhihu"
              >
                <PixelIcon name="zhihu" size={15} />
                {t(uiLang, '前往知乎探索岭南故事 ↗', 'Explore on Zhihu ↗')}
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Clean Bottom Action Bar */}
      <div
        style={{
          padding: 14,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
          background: 'var(--cream-panel)',
          borderTop: '3px solid var(--wood-dark)',
        }}
      >
        <ZhihuTipCollectPill
          tipId="ZH_12"
          collectedTips={profile.collected_zhihu_tips}
          lang={uiLang}
          sfxVolume={profile.sfx_volume}
          onCollect={onCollectZhihuTip}
          compact
        />
        <button className="px-btn px-btn-primary" onClick={onOpenCodex}>
          <PixelIcon name="codex" size={16} />
          {t(uiLang, '图鉴', 'Codex')}
        </button>
        <button className="px-btn" onClick={onHome}>
          {t(uiLang, '返回首页', 'Back to Home')}
        </button>
      </div>
    </div>
  );
};
