import React, { useEffect } from 'react';
import { LangCode, LiuState } from '../types';
import { playSfx, stopAllVoiceAudio } from '../audio/sfx';
import { PixelIcon } from './PixelIcon';
import { LiuAvatar } from './LiuAvatar';
import { InterlockingPixelCorners, LingnanFruitDecor } from './LingnanOrnament';
import { t } from '../i18n/text';

interface PauseModalProps {
  open: boolean;
  lang: LangCode;
  sfxVolume: number;
  stageTitle: string;
  portraitUrl?: string;
  portraitName?: string;
  equippedOutfit?: string | null;
  equippedHat?: string | null;
  onResume: () => void;
  onReturnHome: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  open,
  lang,
  sfxVolume,
  stageTitle,
  portraitUrl = '/game-assets/sprites/liu/liu_idle.png',
  portraitName = '刘看山',
  equippedOutfit,
  equippedHat,
  onResume,
  onReturnHome,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        playSfx('click', sfxVolume);
        onResume();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onResume, sfxVolume]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      style={{ zIndex: 120 }}
      onClick={() => {
        playSfx('click', sfxVolume);
        onResume();
      }}
    >
      <div
        className="modal-box-ornate"
        style={{ maxWidth: 492, padding: '24px 24px 22px' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Interlocking Lingnan gold pixel corner frets */}
        <InterlockingPixelCorners color="#e7b552" accent="#4e2f1c" size={22} inset={9} />
        {/* Pixel-art Lychee & Longan corner clusters (different poses!) */}
        <LingnanFruitDecor
          slots={[
            { corner: 'tl', variant: 'lychee_tl', size: 78, offsetX: -30, offsetY: -30 },
            { corner: 'bl', variant: 'longan_bl', size: 72, offsetX: -28, offsetY: -26 },
            { corner: 'br', variant: 'lychee_br', size: 76, offsetX: -26, offsetY: -26 },
          ]}
        />

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, paddingLeft: 24, position: 'relative', zIndex: 8 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--jade-dark)' }}>{stageTitle}</div>
            <h3 style={{ margin: '2px 0 0', fontSize: 24, letterSpacing: '0.02em' }}>
              {t(lang, '游戏暂停', 'Game Paused')}
            </h3>
          </div>
          <button
            className="px-btn px-btn-sm"
            onClick={() => {
              playSfx('click', sfxVolume);
              onResume();
            }}
            title={t(lang, '继续游戏', 'Resume')}
          >
            X
          </button>
        </div>

        <div
          className="px-card"
          style={{
            background: 'linear-gradient(180deg, #fffdf7 0%, #fff4db 100%)',
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            padding: 16,
            marginBottom: 18,
            position: 'relative',
            zIndex: 8,
          }}
        >
          <div
            style={{
              width: 112,
              height: 112,
              background: '#fff8e6',
              border: '3px solid var(--wood-dark)',
              boxShadow: 'inset 0 0 0 2px #e6caa0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              overflow: 'hidden',
            }}
          >
            {portraitUrl.includes('/sprites/liu/') ? (
              <LiuAvatar
                pose={
                  (['liu_idle', 'liu_listen', 'liu_success', 'liu_unsure', 'liu_panic', 'liu_proud'].find((p) =>
                    portraitUrl.includes(p)
                  ) as LiuState) || 'liu_idle'
                }
                equippedOutfit={equippedOutfit}
                equippedHat={equippedHat}
                height={102}
                alt={portraitName}
              />
            ) : (
              <img
                src={portraitUrl}
                alt={portraitName}
                className="pixel-img"
                style={{ width: 102, height: 102, objectFit: 'contain' }}
              />
            )}
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 900, fontSize: 18, color: 'var(--wood-dark)', marginBottom: 6 }}>
              {t(lang, '饮啖茶，歇一歇先啦！', 'Take a quick tea break!')}
            </div>
            <p style={{ margin: 0, fontSize: 12, lineHeight: 1.6, color: 'var(--muted)' }}>
              {t(
                lang,
                '当前关卡计时与互动已暂停。准备好之后可以继续当前进度，或随时返回主界面。',
                'Timers and interactions are paused. Resume right where you left off, or return to the title screen.'
              )}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, position: 'relative', zIndex: 8 }}>
          <button
            className="px-btn px-btn-primary"
            style={{ width: '100%', padding: '12px 16px', fontSize: 18 }}
            onClick={() => {
              playSfx('click', sfxVolume);
              onResume();
            }}
          >
            <PixelIcon name="play" size={16} />
            {t(lang, '继续游戏', 'Resume Game')}
          </button>
          <button
            className="px-btn px-btn-danger"
            style={{ width: '100%', padding: '11px 16px', fontSize: 18 }}
            onClick={() => {
              playSfx('click', sfxVolume);
              stopAllVoiceAudio();
              onReturnHome();
            }}
          >
            {t(lang, '回到主界面', 'Back to Main Menu')}
          </button>
        </div>
      </div>
    </div>
  );
};
