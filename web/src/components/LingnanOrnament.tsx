import React from 'react';

export type FruitVariant =
  | 'lychee_tl'
  | 'longan_tr'
  | 'longan_bl'
  | 'lychee_br'
  | 'mini_lychee'
  | 'mini_longan'
  | 'mini_kapok'
  | 'mini_knot';

const ORNAMENT_SRC: Record<FruitVariant, string> = {
  lychee_tl: '/game-assets/ui/ornaments/corner_lychee_tl.png',
  longan_tr: '/game-assets/ui/ornaments/corner_longan_tr.png',
  longan_bl: '/game-assets/ui/ornaments/corner_longan_bl.png',
  lychee_br: '/game-assets/ui/ornaments/corner_lychee_br.png',
  mini_lychee: '/game-assets/ui/ornaments/mini_lychee.png',
  mini_longan: '/game-assets/ui/ornaments/mini_longan.png',
  mini_kapok: '/game-assets/ui/ornaments/mini_kapok.png',
  mini_knot: '/game-assets/ui/ornaments/mini_knot.png',
};

/**
 * Crisp pixel-art Lingnan interlocking fretwork corner hooks (回纹像素勾连角)
 * drawn on an integer pixel grid so every corner links the frame together.
 */
export const InterlockingPixelCorners: React.FC<{
  color?: string;
  accent?: string;
  size?: number;
  inset?: number;
}> = ({ color = '#d69e36', accent = '#4e2f1c', size = 22, inset = 5 }) => {
  const corners: Array<{ pos: React.CSSProperties; rotate: number }> = [
    { pos: { top: inset, left: inset }, rotate: 0 },
    { pos: { top: inset, right: inset }, rotate: 90 },
    { pos: { bottom: inset, right: inset }, rotate: 180 },
    { pos: { bottom: inset, left: inset }, rotate: 270 },
  ];

  return (
    <>
      {corners.map((c, idx) => (
        <svg
          key={idx}
          width={size}
          height={size}
          viewBox="0 0 11 11"
          aria-hidden="true"
          style={{
            position: 'absolute',
            ...c.pos,
            transform: `rotate(${c.rotate}deg)`,
            pointerEvents: 'none',
            zIndex: 6,
            shapeRendering: 'crispEdges',
          }}
        >
          {/* Outer stepped interlocking L-hook */}
          <path
            d="M0 0 H11 V2 H2 V11 H0 Z"
            fill={accent}
          />
          <path
            d="M1 1 H10 V2 H2 V10 H1 Z"
            fill={color}
          />
          {/* Inner interlocking square fret (回纹勾连) */}
          <path
            d="M4 4 H9 V6 H6 V9 H4 Z"
            fill={color}
          />
          <rect x="7" y="7" width="2" height="2" fill={accent} />
        </svg>
      ))}
    </>
  );
};

interface CornerFruitSlot {
  corner: 'tl' | 'tr' | 'bl' | 'br';
  variant: FruitVariant;
  size: number;
  offsetX?: number;
  offsetY?: number;
}

/**
 * Pixel-art Cantonese lychee / longan / kapok botanical corner ornaments
 * overlaid tastefully on box corners with zero pointer interference.
 */
export const LingnanFruitDecor: React.FC<{
  slots: CornerFruitSlot[];
  zIndex?: number;
}> = ({ slots, zIndex = 14 }) => {
  return (
    <>
      {slots.map((slot, idx) => {
        const ox = slot.offsetX ?? -18;
        const oy = slot.offsetY ?? -18;
        const pos: React.CSSProperties =
          slot.corner === 'tl'
            ? { top: oy, left: ox }
            : slot.corner === 'tr'
              ? { top: oy, right: ox }
              : slot.corner === 'bl'
                ? { bottom: oy, left: ox }
                : { bottom: oy, right: ox };

        return (
          <img
            key={`${slot.corner}-${slot.variant}-${idx}`}
            src={ORNAMENT_SRC[slot.variant]}
            alt=""
            aria-hidden="true"
            className="pixel-img lingnan-corner-fruit"
            style={{
              position: 'absolute',
              ...pos,
              width: slot.size,
              height: 'auto',
              pointerEvents: 'none',
              zIndex,
            }}
          />
        );
      })}
    </>
  );
};

/**
 * Tiny pixel fruit/flower/knot accent for hero & cover buttons
 */
export const ButtonPixelSprig: React.FC<{
  variant: 'mini_lychee' | 'mini_longan' | 'mini_kapok' | 'mini_knot';
  position?: 'tl' | 'tr' | 'bl' | 'br';
  size?: number;
}> = ({ variant, position = 'tr', size = 24 }) => {
  const pos: React.CSSProperties =
    position === 'tl'
      ? { top: -10, left: -10 }
      : position === 'tr'
        ? { top: -10, right: -10 }
        : position === 'bl'
          ? { bottom: -10, left: -10 }
          : { bottom: -10, right: -10 };

  return (
    <img
      src={ORNAMENT_SRC[variant]}
      alt=""
      aria-hidden="true"
      className="pixel-img"
      style={{
        position: 'absolute',
        ...pos,
        width: size,
        height: 'auto',
        pointerEvents: 'none',
        zIndex: 8,
        filter: 'drop-shadow(0 2px 0 rgba(44, 26, 14, 0.45))',
      }}
    />
  );
};
