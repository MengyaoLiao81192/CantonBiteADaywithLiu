import React from 'react';

export type PixelIconName =
  | 'liu_mini'
  | 'play'
  | 'codex'
  | 'trophy'
  | 'settings'
  | 'mic'
  | 'speaker'
  | 'note'
  | 'clock'
  | 'coin'
  | 'flame'
  | 'heart'
  | 'person'
  | 'zhihu'
  | 'bridge'
  | 'lock'
  | 'music';

interface Props {
  name: PixelIconName;
  size?: number;
  alt?: string;
}

export const PixelIcon: React.FC<Props> = ({ name, size = 20, alt }) => {
  return (
    <img
      src={`/game-assets/ui/icon_${name}.png?v=3`}
      alt={alt || name}
      className="pixel-img"
      style={{
        width: size,
        height: size,
        objectFit: 'contain',
        display: 'inline-block',
        verticalAlign: 'middle',
        flexShrink: 0,
      }}
    />
  );
};
