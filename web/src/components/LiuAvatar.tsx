import React from 'react';
import { LiuState } from '../types';
import { WARDROBE_MAP } from '../data/wardrobe';

interface Props {
  pose: LiuState;
  equippedOutfit?: string | null;
  equippedHat?: string | null;
  height?: number | string;
  className?: string;
  style?: React.CSSProperties;
  alt?: string;
}

export const LiuAvatar: React.FC<Props> = ({
  pose,
  equippedOutfit,
  equippedHat,
  height = 148,
  className = '',
  style,
  alt = 'Liu Kanshan',
}) => {
  const outfitItem =
    equippedOutfit && WARDROBE_MAP[equippedOutfit]?.slot === 'outfit'
      ? WARDROBE_MAP[equippedOutfit]
      : null;
  const hatItem =
    equippedHat && WARDROBE_MAP[equippedHat]?.slot === 'hat'
      ? WARDROBE_MAP[equippedHat]
      : null;

  // BUG-45 & BUG-46: True unified 384x384 nose-aligned paper-doll model system!
  // Both base/outfit sprites (66 PNGs: default + 10 outfits x 6 poses) and
  // pose-fitted hat head-overlays (60 PNGs: 10 hats x 6 poses) share the EXACT 384x384 coordinate grid,
  // so stacking inset:0 locks ANY outfit + ANY hat together with sub-pixel precision across ALL 6 poses!
  const outfitFolder = outfitItem ? outfitItem.id : 'default';
  const baseSpriteUrl = `/game-assets/sprites/liu_outfits/${outfitFolder}/${pose}.png?v=fit5`;
  const hatOverlayUrl = hatItem
    ? `/game-assets/sprites/liu_hats/${hatItem.id}/${pose}.png?v=fit4`
    : null;

  return (
    <div
      className={`liu-avatar-root ${className}`.trim()}
      style={{
        height,
        aspectRatio: '1 / 1',
        ...style,
      }}
    >
      {/* Unified 384x384 Base / Pose-Fitted Outfit Layer */}
      <img
        src={baseSpriteUrl}
        alt={outfitItem ? `${alt} (${outfitItem.nameZh})` : alt}
        className="pixel-img"
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          display: 'block',
          pointerEvents: 'none',
        }}
      />

      {/* Unified 384x384 Pose-Fitted Hat Layer (exact 1:1 pixel lock, ZERO shrinkage or sticker float!) */}
      {hatOverlayUrl && (
        <img
          src={hatOverlayUrl}
          alt={hatItem?.nameZh || 'Hat'}
          className="pixel-img"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            display: 'block',
            pointerEvents: 'none',
            zIndex: 3,
          }}
        />
      )}
    </div>
  );
};
