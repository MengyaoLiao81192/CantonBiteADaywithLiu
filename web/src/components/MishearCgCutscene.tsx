import React, { useEffect, useRef, useState } from 'react';
import { LangCode } from '../types';
import { getMishearLineAudioUrl, getMishearLineText, MISHEAR_CG_MAP } from '../data/mishearCgs';
import { LiuAvatar } from './LiuAvatar';
import { PixelIcon } from './PixelIcon';
import { playManagedVoiceAudio, playSfx, stopAllVoiceAudio } from '../audio/sfx';
import { t } from '../i18n/text';

interface Props {
  cardId: string;
  lang: LangCode;
  sfxVolume: number;
  equippedOutfit?: string | null;
  equippedHat?: string | null;
  onClose: () => void;
}

export const MishearCgCutscene: React.FC<Props> = ({
  cardId,
  lang,
  sfxVolume,
  equippedOutfit,
  equippedHat,
  onClose,
}) => {
  const scene = MISHEAR_CG_MAP[cardId];
  const [lineIdx, setLineIdx] = useState(0);
  const sfxVolRef = useRef(sfxVolume);
  sfxVolRef.current = sfxVolume;

  useEffect(() => {
    setLineIdx(0);
    playSfx('panic', sfxVolRef.current);
  }, [cardId]);

  useEffect(() => {
    if (!scene) return;
    const current = scene.lines[Math.min(lineIdx, scene.lines.length - 1)];
    if (!current) return;
    const audioUrl = current.audioUrl || getMishearLineAudioUrl(scene.cardId, current.speakerId, lineIdx);
    const timer = window.setTimeout(() => {
      playManagedVoiceAudio(audioUrl, sfxVolRef.current, { force: true });
    }, lineIdx === 0 ? 180 : 30);
    return () => window.clearTimeout(timer);
  }, [scene, lineIdx]);

  useEffect(() => {
    return () => {
      stopAllVoiceAudio();
    };
  }, []);

  useEffect(() => {
    if (!scene) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        playSfx('click', sfxVolRef.current);
        setLineIdx((idx) => {
          if (idx + 1 < scene.lines.length) return idx + 1;
          stopAllVoiceAudio();
          onClose();
          return idx;
        });
      } else if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        stopAllVoiceAudio();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [scene, onClose]);

  if (!scene) return null;
  const line = scene.lines[Math.min(lineIdx, scene.lines.length - 1)];
  const isLast = lineIdx >= scene.lines.length - 1;
  const isLiu = line.speakerId === 'liu';

  const handleClose = () => {
    stopAllVoiceAudio();
    onClose();
  };

  const handleNext = () => {
    playSfx('click', sfxVolRef.current);
    if (!isLast) {
      setLineIdx((i) => i + 1);
    } else {
      handleClose();
    }
  };

  const handleReplay = (e: React.MouseEvent) => {
    e.stopPropagation();
    const audioUrl = getMishearLineAudioUrl(scene.cardId, line.speakerId, lineIdx);
    playManagedVoiceAudio(audioUrl, sfxVolRef.current, { force: true });
  };

  return (
    <div
      className="modal-backdrop"
      style={{
        zIndex: 80,
        background: 'rgba(18, 12, 8, 0.84)',
        padding: 12,
      }}
    >
      <div
        className="stage"
        style={{
          width: 'min(960px, 96vw)',
          aspectRatio: '16 / 9',
          height: 'auto',
          maxHeight: '88vh',
          position: 'relative',
          overflow: 'hidden',
          border: '4px solid #fff3cf',
          boxShadow: '0 14px 40px rgba(0,0,0,0.65)',
          background: '#1c120d',
          cursor: 'pointer',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
        }}
        onClick={handleNext}
      >
        {/* Full-bleed Mishear Scene CG Background */}
        <img
          src={scene.cgUrl}
          alt={scene.mishearGagZh}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block',
          }}
        />
        {/* Subtle bottom vignette so foreground dialogue stays crisp */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(180deg, rgba(20,12,8,0.22) 0%, rgba(20,12,8,0.02) 48%, rgba(16,10,6,0.58) 100%)',
            pointerEvents: 'none',
          }}
        />

        {/* Top-left Gag Tag */}
        <div
          style={{
            position: 'absolute',
            top: 12,
            left: 14,
            zIndex: 14,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <span
            className="hud-pill"
            style={{
              background: '#c93b2b',
              color: '#fff8e6',
              borderColor: '#5c140c',
              fontSize: 12,
              fontWeight: 900,
              boxShadow: '2px 2px 0 rgba(0,0,0,0.45)',
            }}
          >
            {t(lang, `空耳名场面 · ${scene.mishearGagZh}`, `Mishear Scene · ${scene.mishearGagEn}`)}
          </span>
          <span
            className="hud-pill"
            style={{
              background: 'rgba(255, 249, 232, 0.94)',
              color: 'var(--wood-dark)',
              fontSize: 12,
              fontWeight: 800,
            }}
          >
            {scene.wordYue} ({scene.jyutping})
          </span>
        </div>

        {/* Top-right Skip Button */}
        <button
          className="px-btn px-btn-sm"
          style={{ position: 'absolute', top: 12, right: 14, zIndex: 15 }}
          onClick={(e) => {
            e.stopPropagation();
            playSfx('click', sfxVolRef.current);
            handleClose();
          }}
        >
          {t(lang, '跳过 »', 'Skip »')}
        </button>

        {/* Bottom-Flush Traditional RPG Dialogue Box + Cutout Bust ABOVE Dialogue Box (z-index 12 > 5) */}
        <div
          className="rpg-dialogue-wrap"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 12,
            margin: 0,
            paddingTop: 54,
          }}
          onClick={(e) => {
            e.stopPropagation();
            handleNext();
          }}
        >
          {isLiu ? (
            <LiuAvatar
              key={`${scene.cardId}-${lineIdx}-liu`}
              pose={line.portraitUrl.includes('unsure') ? 'liu_unsure' : 'liu_panic'}
              equippedOutfit={equippedOutfit}
              equippedHat={equippedHat}
              height={162}
              className="liu-pop"
              style={{
                position: 'absolute',
                bottom: 0,
                left: 14,
                right: 'auto',
                zIndex: 12,
                pointerEvents: 'none',
                filter: 'drop-shadow(0 6px 0 rgba(36, 22, 12, 0.45))',
              }}
            />
          ) : (
            <img
              key={`${scene.cardId}-${lineIdx}-${line.speakerId}`}
              src={line.portraitUrl}
              alt={line.speakerZh}
              className="pixel-img rpg-bust-stand-lg rpg-customer-enter"
              style={{
                position: 'absolute',
                bottom: 0,
                left: 'auto',
                right: 14,
                zIndex: 12,
                pointerEvents: 'none',
              }}
            />
          )}

          <div
            className="rpg-dialogue-box-story"
            style={{
              zIndex: 5,
              borderLeft: 'none',
              borderRight: 'none',
              borderRadius: '14px 14px 0 0',
              padding: isLiu ? '14px 20px 16px 180px' : '14px 180px 16px 22px',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                marginBottom: 6,
                flexWrap: 'wrap',
              }}
            >
              <span
                className="rpg-speaker-tag"
                style={{
                  background: isLiu ? '#2c68b8' : line.isCantonese ? '#b8421b' : '#246b53',
                  color: '#fff8e6',
                }}
              >
                {t(lang, line.speakerZh, line.speakerEn)}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button
                  className="px-btn px-btn-sm"
                  style={{ padding: '2px 8px', fontSize: 12 }}
                  onClick={handleReplay}
                  title={t(lang, '重听本句配音', 'Replay voice line')}
                >
                  <PixelIcon name="speaker" size={14} />
                  {t(lang, '重听', 'Replay')}
                </button>
                <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--muted)' }}>
                  {lineIdx + 1} / {scene.lines.length}
                </span>
              </div>
            </div>

            <div
              style={{
                fontSize: 18,
                fontWeight: 900,
                lineHeight: 1.55,
                color: 'var(--ink)',
                whiteSpace: 'pre-line',
                minHeight: 46,
              }}
            >
              {getMishearLineText(line, lang)}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
              <button
                className={`px-btn px-btn-sm ${isLast ? 'px-btn-jade' : 'px-btn-primary'}`}
                onClick={(e) => {
                  e.stopPropagation();
                  handleNext();
                }}
              >
                {isLast
                  ? t(lang, '回到现场 →', 'Back to Scene →')
                  : t(lang, `下一句 → (${lineIdx + 1}/${scene.lines.length})`, `Next → (${lineIdx + 1}/${scene.lines.length})`)}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
