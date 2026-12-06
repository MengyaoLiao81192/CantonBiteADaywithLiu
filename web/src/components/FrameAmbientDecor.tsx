import React, { useMemo } from 'react';
import { ScreenId } from '../types';

interface DecorItem {
  id: string;
  src: string;
  label: string;
  weight?: 'hero' | 'normal' | 'small';
}

// 25 curated finished Cantonese Dim Sum, Dishes, Herbal Teas/Herbs & Lingnan Fruits (NO raw ingredients!)
const CURATED_FINISHED_POOL: DecorItem[] = [
  // Finished Dim Sum (7)
  { id: 'hargow', src: '/game-assets/sprites/ambient/hargow.png?v=hq2', label: '虾饺', weight: 'hero' },
  { id: 'siumai', src: '/game-assets/sprites/ambient/siumai.png?v=hq2', label: '烧卖', weight: 'hero' },
  { id: 'charsiubao', src: '/game-assets/sprites/ambient/charsiubao.png?v=hq2', label: '叉烧包', weight: 'hero' },
  { id: 'teapot', src: '/game-assets/sprites/ambient/teapot.png?v=hq2', label: '早茶壶', weight: 'hero' },
  { id: 'congee', src: '/game-assets/sprites/ambient/congee.png?v=hq2', label: '艇仔粥', weight: 'normal' },
  { id: 'cheungfun', src: '/game-assets/sprites/ambient/cheungfun.png?v=hq2', label: '肠粉', weight: 'normal' },
  { id: 'chestnut', src: '/game-assets/sprites/ambient/chestnut.png?v=hq2', label: '马蹄糕', weight: 'normal' },
  // Finished Cantonese Dishes (7)
  { id: 'charsiurice', src: '/game-assets/sprites/ambient/charsiurice.png?v=hq2', label: '叉烧饭', weight: 'hero' },
  { id: 'dish_pork_soup', src: '/game-assets/sprites/ambient/dish_pork_soup.png?v=hq2', label: '老火靓汤', weight: 'hero' },
  { id: 'dish_claypot_rice', src: '/game-assets/sprites/ambient/dish_claypot_rice.png?v=hq2', label: '煲仔饭', weight: 'hero' },
  { id: 'dish_steamed_fish', src: '/game-assets/sprites/ambient/dish_steamed_fish.png?v=hq2', label: '清蒸海鲈鱼', weight: 'normal' },
  { id: 'dish_stuffed_tofu', src: '/game-assets/sprites/ambient/dish_stuffed_tofu.png?v=hq2', label: '酿豆腐', weight: 'normal' },
  { id: 'dish_fish_tofu_soup', src: '/game-assets/sprites/ambient/dish_fish_tofu_soup.png?v=hq2', label: '鱼头豆腐汤', weight: 'normal' },
  { id: 'dish_choy_sum', src: '/game-assets/sprites/ambient/dish_choy_sum.png?v=hq2', label: '白灼菜心', weight: 'normal' },
  // Herbal Teas & Lingnan Medicinal Blossoms/Herbs (9)
  { id: 'jigucao', src: '/game-assets/sprites/ambient/jigucao.png?v=hq2', label: '鸡骨草', weight: 'small' },
  { id: 'monkfruit', src: '/game-assets/sprites/ambient/monkfruit.png?v=hq2', label: '罗汉果', weight: 'normal' },
  { id: 'chrys_tea', src: '/game-assets/sprites/ambient/chrys_tea.png?v=hq2', label: '菊花茶', weight: 'normal' },
  { id: 'herb_mumianhua', src: '/game-assets/sprites/ambient/herb_mumianhua.png?v=hq2', label: '木棉花', weight: 'small' },
  { id: 'herb_jidanhua', src: '/game-assets/sprites/ambient/herb_jidanhua.png?v=hq2', label: '鸡蛋花', weight: 'small' },
  { id: 'herb_jinyinhua', src: '/game-assets/sprites/ambient/herb_jinyinhua.png?v=hq2', label: '金银花', weight: 'small' },
  { id: 'herb_juhua', src: '/game-assets/sprites/ambient/herb_juhua.png?v=hq2', label: '杭白菊', weight: 'small' },
  { id: 'herb_sangye', src: '/game-assets/sprites/ambient/herb_sangye.png?v=hq2', label: '霜桑叶', weight: 'small' },
  { id: 'herb_xiakucao', src: '/game-assets/sprites/ambient/herb_xiakucao.png?v=hq2', label: '夏枯草', weight: 'small' },
  // Lingnan Fruits (2)
  { id: 'fruit_lychee', src: '/game-assets/sprites/ambient/fruit_lychee.png?v=hq2', label: '岭南荔枝', weight: 'small' },
  { id: 'fruit_longan', src: '/game-assets/sprites/ambient/fruit_longan.png?v=hq2', label: '岭南龙眼', weight: 'small' },
];

interface PlacedItem {
  item: DecorItem;
  side: 'left' | 'right';
  topPct: number;
  offsetPx: number; // Negative = tucked underneath .game-frame border; positive = fully peeking out
  sizePx: number;
  opacity: number;
  rotateDeg: number;
  zIndex: number;
  delaySec: number;
  durationSec: number;
}

interface PlacedStar {
  id: string;
  side: 'left' | 'right';
  topPct: number;
  offsetPx: number;
  sizePx: number;
  opacity: number;
  kind: 'sparkle' | 'star5' | 'dot';
  color: string;
  delaySec: number;
  durationSec: number;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PixelStarSvg: React.FC<{ kind: 'sparkle' | 'star5' | 'dot'; size: number; color: string }> = ({
  kind,
  size,
  color,
}) => {
  if (kind === 'dot') {
    return (
      <svg width={size} height={size} viewBox="0 0 8 8" style={{ shapeRendering: 'crispEdges', display: 'block' }}>
        <rect x="3" y="1" width="2" height="6" fill={color} />
        <rect x="1" y="3" width="6" height="2" fill={color} />
        <rect x="3" y="3" width="2" height="2" fill="#fffdf0" />
      </svg>
    );
  }
  if (kind === 'sparkle') {
    return (
      <svg width={size} height={size} viewBox="0 0 11 11" style={{ shapeRendering: 'crispEdges', display: 'block' }}>
        <rect x="5" y="0" width="1" height="11" fill={color} />
        <rect x="0" y="5" width="11" height="1" fill={color} />
        <rect x="4" y="3" width="3" height="5" fill={color} />
        <rect x="3" y="4" width="5" height="3" fill={color} />
        <rect x="4" y="4" width="3" height="3" fill="#fffbe6" />
        <rect x="5" y="5" width="1" height="1" fill="#ffffff" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 13 13" style={{ shapeRendering: 'crispEdges', display: 'block' }}>
      <path
        d="M6 1 H7 V4 H11 V5 H9 V7 H10 V11 H8 V9 H5 V11 H3 V7 H4 V5 H2 V4 H6 Z"
        fill="#100805"
      />
      <path
        d="M6 2 H7 V5 H10 V6 H8 V8 H9 V10 H7 V8 H6 V10 H4 V8 H5 V6 H3 V5 H6 Z"
        fill={color}
      />
      <rect x="6" y="5" width="1" height="2" fill="#fffbe6" />
    </svg>
  );
};

interface Props {
  screen: ScreenId;
  activeChapterId: string;
}

/**
 * Curated high-detail finished Cantonese dim sum, dishes & herbal tea stickers flanking .game-frame:
 * - Most items (~7 of 10 per side) tuck partially UNDER the wooden game frame border, peeking out gracefully;
 * - A few (~3 of 10 per side) float completely outside in a tight dense-to-sparse transition;
 * - Zero raw ingredients and zero duplicates across both sides (20 unique picks from 25 finished items).
 */
export const FrameAmbientDecor: React.FC<Props> = ({ screen, activeChapterId }) => {
  const sessionSalt = useMemo(() => Math.floor(Math.random() * 100000), []);

  const { items, stars } = useMemo(() => {
    const keyStr = `${sessionSalt}-${screen}-${activeChapterId}`;
    let hash = 2166136261;
    for (let i = 0; i < keyStr.length; i += 1) {
      hash ^= keyStr.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const rand = mulberry32(hash);

    const shuffled = [...CURATED_FINISHED_POOL];
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rand() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    // Per side: 7 tucked partially under the frame edge (-30..-10px) + 3 popping out (+10..+72px) = 10 per side (20 total, 0 duplicates!)
    const tuckedCount = 7;
    const poppedCount = 3;

    const placedItems: PlacedItem[] = [];
    let cursor = 0;

    (['left', 'right'] as const).forEach((side) => {
      const placedCoords: Array<{ x: number; y: number; r: number }> = [];

      // 1. Majority: tucked partially UNDER .game-frame border so the frame visibly presses over them
      const tuckedStepY = 88 / tuckedCount;
      for (let i = 0; i < tuckedCount; i += 1) {
        const item = shuffled[cursor++];
        const baseWeightScale =
          item.weight === 'hero' ? 1.12 : item.weight === 'small' ? 0.86 : 1.0;
        const sizePx = Math.round((64 + rand() * 16) * baseWeightScale); // crisp 58..88px high-detail size!
        // Tuck 22%..48% of the sprite width underneath .game-frame's edge!
        const tuckFraction = 0.22 + rand() * 0.26;
        const offsetPx = -Math.round(sizePx * tuckFraction);

        const baseTop = 6 + i * tuckedStepY + tuckedStepY * 0.5;
        let bestTop = Math.max(5, Math.min(95, baseTop + (rand() * 2 - 1) * 4.5));

        for (let attempt = 0; attempt < 12; attempt += 1) {
          const candTop = Math.max(5, Math.min(95, baseTop + (rand() * 2 - 1) * 5.0));
          const cy = (candTop / 100) * 700;
          const cx = offsetPx + sizePx * 0.5;
          const overlaps = placedCoords.some(
            (c) => Math.hypot(c.x - cx, c.y - cy) < (c.r + sizePx * 0.5) * 0.88
          );
          if (!overlaps) {
            bestTop = candTop;
            break;
          }
        }

        placedCoords.push({ x: offsetPx + sizePx * 0.5, y: (bestTop / 100) * 700, r: sizePx * 0.5 });

        placedItems.push({
          item,
          side,
          topPct: Number(bestTop.toFixed(1)),
          offsetPx,
          sizePx,
          opacity: 0.98,
          rotateDeg: Math.round(rand() * 14 - 7),
          zIndex: 2,
          delaySec: Number((rand() * 3.2).toFixed(2)),
          durationSec: Number((3.8 + rand() * 1.8).toFixed(2)),
        });
      }

      // 2. Minority: 3 pieces popping out completely beyond the border (tapering in size & opacity)
      const popAnchorsY = [18, 52, 84];
      for (let i = 0; i < poppedCount; i += 1) {
        const item = shuffled[cursor++];
        const frac = i / Math.max(1, poppedCount - 1); // 0, 0.5, 1
        const baseWeightScale =
          item.weight === 'hero' ? 1.06 : item.weight === 'small' ? 0.84 : 0.96;
        const sizePx = Math.round((56 - frac * 12 + rand() * 8) * baseWeightScale); // ~42..64px

        const minOff = 18 + (i === 1 ? 26 : i === 2 ? 42 : 4);
        const maxOff = minOff + 28;
        let bestOffset = minOff + rand() * (maxOff - minOff);
        let bestTop = Math.max(8, Math.min(92, popAnchorsY[i] + (rand() * 2 - 1) * 10));

        for (let attempt = 0; attempt < 16; attempt += 1) {
          const candOff = minOff + rand() * (maxOff - minOff);
          const candTop = Math.max(8, Math.min(92, popAnchorsY[i] + (rand() * 2 - 1) * 12));
          const cx = candOff + sizePx * 0.5;
          const cy = (candTop / 100) * 700;
          const overlaps = placedCoords.some(
            (c) => Math.hypot(c.x - cx, c.y - cy) < (c.r + sizePx * 0.5) * 1.05
          );
          if (!overlaps) {
            bestOffset = candOff;
            bestTop = candTop;
            break;
          }
        }

        placedCoords.push({ x: bestOffset + sizePx * 0.5, y: (bestTop / 100) * 700, r: sizePx * 0.5 });

        const xFade = Math.min(1, bestOffset / 110);
        placedItems.push({
          item,
          side,
          topPct: Number(bestTop.toFixed(1)),
          offsetPx: Math.round(bestOffset),
          sizePx,
          opacity: Number((0.92 - xFade * 0.24).toFixed(2)),
          rotateDeg: Math.round(rand() * 18 - 9),
          zIndex: 1,
          delaySec: Number((rand() * 3.5).toFixed(2)),
          durationSec: Number((3.6 + rand() * 2.0).toFixed(2)),
        });
      }
    });

    // Twinkling pixel stars tapering outward from the border
    const starColors = ['#ffe066', '#ffd147', '#fff2b2', '#ffb84d'];
    const starKinds: Array<'sparkle' | 'star5' | 'dot'> = ['sparkle', 'star5', 'dot', 'sparkle'];
    const STARS_PER_SIDE = 12;
    const placedStars: PlacedStar[] = [];

    (['left', 'right'] as const).forEach((side) => {
      for (let i = 0; i < STARS_PER_SIDE; i += 1) {
        const u = (i + rand()) / STARS_PER_SIDE;
        const xNorm = Math.pow(u, 1.55);
        const offsetPx = Math.round(6 + xNorm * 135);
        const kind = starKinds[Math.floor(rand() * starKinds.length)];
        const baseSz = kind === 'dot' ? 10 : 17;
        const sizePx = Math.max(8, Math.round(baseSz * (1.05 - xNorm * 0.4) * (0.85 + rand() * 0.3)));
        const topPct = Math.max(4, Math.min(96, 4 + rand() * 92));
        const opacity = Number((0.95 - xNorm * 0.48).toFixed(2));
        placedStars.push({
          id: `${side}-star-${i}`,
          side,
          topPct: Number(topPct.toFixed(1)),
          offsetPx,
          sizePx,
          opacity,
          kind,
          color: starColors[Math.floor(rand() * starColors.length)],
          delaySec: Number((rand() * 3.0).toFixed(2)),
          durationSec: Number((1.9 + rand() * 1.6).toFixed(2)),
        });
      }
    });

    return { items: placedItems, stars: placedStars };
  }, [sessionSalt, screen, activeChapterId]);

  return (
    <div className="frame-ambient-layer" aria-hidden="true">
      {stars.map((st) => (
        <div
          key={st.id}
          className="frame-ambient-star"
          style={{
            top: `${st.topPct}%`,
            [st.side === 'left' ? 'right' : 'left']: `calc(100% + ${st.offsetPx}px)`,
            animationDelay: `${st.delaySec}s`,
            animationDuration: `${st.durationSec}s`,
          }}
        >
          <div style={{ opacity: st.opacity }}>
            <PixelStarSvg kind={st.kind} size={st.sizePx} color={st.color} />
          </div>
        </div>
      ))}

      {items.map((p, idx) => (
        <div
          key={`${p.side}-${p.item.id}-${idx}`}
          className="frame-ambient-item"
          style={{
            top: `${p.topPct}%`,
            [p.side === 'left' ? 'right' : 'left']: `calc(100% + ${p.offsetPx}px)`,
            width: p.sizePx,
            height: p.sizePx,
            opacity: p.opacity,
            zIndex: p.zIndex,
            animationDelay: `${p.delaySec}s`,
            animationDuration: `${p.durationSec}s`,
          }}
        >
          <img
            src={p.item.src}
            alt=""
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              display: 'block',
              transform: `rotate(${p.rotateDeg}deg)`,
              filter: 'drop-shadow(0 5px 4px rgba(10, 5, 2, 0.5))',
            }}
          />
        </div>
      ))}
    </div>
  );
};
