import React, { useEffect } from 'react';
import { LangCode, LlmCoachFeedback } from '../types';
import { isLlmCoachPassed } from '../data/llmScoring';
import { PixelIcon } from './PixelIcon';
import { t } from '../i18n/text';

interface Props {
  enabled?: boolean;
  coach: LlmCoachFeedback | null;
  lang: LangCode;
  onClose: () => void;
}

/**
 * Standalone AI Pronunciation Coach popup box (BUG-63).
 * Renders ONLY when "大模型提高评审精度" is turned ON in Settings AND feedback is returned.
 * When the setting is OFF, this component returns null and never appears.
 */
export const LlmCoachPopup: React.FC<Props> = ({ enabled, coach, lang, onClose }) => {
  const visible = Boolean(enabled && coach && coach.ok);

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, onClose]);

  if (!visible || !coach) return null;

  const isPass = isLlmCoachPassed(coach);
  const isMandarin = coach.verdict === 'mandarin_reject' || coach.is_mandarin;
  const isMishear = !isPass && coach.verdict === 'mishear';

  const borderColor = isPass
    ? 'var(--jade-dark)'
    : isMandarin
      ? '#c2410c'
      : isMishear
        ? 'var(--red-alert)'
        : 'var(--wood-dark)';

  const badgeBg = isPass
    ? '#dcfce7'
    : isMandarin
      ? '#ffedd5'
      : isMishear
        ? '#fee2e2'
        : '#f3ede2';

  const badgeColor = isPass
    ? '#166534'
    : isMandarin
      ? '#9a3412'
      : isMishear
        ? '#991b1b'
        : 'var(--wood-dark)';

  const passGradeLabel =
    coach.score >= 90
      ? t(lang, `地道满分过关 · ${coach.score}分`, `Perfect Native · ${coach.score}/100`)
      : coach.score >= 75
        ? t(lang, `准确粤语过关 · ${coach.score}分`, `Accurate Cantonese · ${coach.score}/100`)
        : t(lang, `及格过关 · ${coach.score}分`, `Passed · ${coach.score}/100`);

  const verdictLabel = isPass
    ? passGradeLabel
    : isMandarin
      ? t(lang, `检测到普通话（未合格）· ${coach.score}分`, `Mandarin Detected (Fail) · ${coach.score}/100`)
      : isMishear
        ? t(
            lang,
            `空耳偏移${coach.matched_mishear ? `「${coach.matched_mishear}」` : ''}（未合格）· ${coach.score}分`,
            `Mishear${coach.matched_mishear ? ` "${coach.matched_mishear}"` : ''} (Fail) · ${coach.score}/100`
          )
        : t(lang, `未合格（需 ≥60 分）· ${coach.score}分`, `Not Passed (Need 60+) · ${coach.score}/100`);

  const coinsAwarded = typeof coach.coins_awarded === 'number' ? coach.coins_awarded : null;

  const feedbackText =
    lang === 'en-US'
      ? coach.feedback_en || coach.feedback_zh
      : lang === 'bilingual'
        ? `${coach.feedback_zh} ${coach.feedback_en}`
        : coach.feedback_zh;

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 95,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        background: 'rgba(28, 17, 10, 0.36)',
      }}
    >
      <div
        className="px-card"
        role="dialog"
        aria-modal="true"
        aria-live="polite"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 400,
          maxWidth: 'calc(100vw - 32px)',
          background: '#fffdf5',
          border: `4px solid ${borderColor}`,
          boxShadow: '0 14px 36px rgba(0, 0, 0, 0.42)',
          padding: '14px 16px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            marginBottom: 10,
            paddingBottom: 8,
            borderBottom: '2px dashed var(--wood-light)',
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 14,
              fontWeight: 900,
              color: 'var(--wood-dark)',
            }}
          >
            <PixelIcon name="mic" size={18} />
            <span>{t(lang, 'AI 粤语发音点评', 'AI Cantonese Coach')}</span>
          </div>
          <button
            className="px-btn px-btn-sm"
            style={{ padding: '2px 8px', fontSize: 12 }}
            onClick={onClose}
            title={t(lang, '关闭发音点评', 'Close')}
          >
            X
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
            marginBottom: 10,
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 10px',
              borderRadius: 4,
              background: badgeBg,
              color: badgeColor,
              border: `2px solid ${borderColor}`,
              fontSize: 13,
              fontWeight: 900,
            }}
          >
            <PixelIcon name={isPass ? 'trophy' : 'note'} size={15} />
            <span>{verdictLabel}</span>
          </div>

          {coinsAwarded !== null && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '4px 9px',
                borderRadius: 4,
                background: coinsAwarded > 0 ? '#fef3c7' : '#f3f4f6',
                color: coinsAwarded > 0 ? '#92400e' : '#6b7280',
                border: `2px solid ${coinsAwarded > 0 ? '#d97706' : '#9ca3af'}`,
                fontSize: 12,
                fontWeight: 900,
              }}
            >
              <PixelIcon name="coin" size={14} />
              <span>
                {coinsAwarded > 0
                  ? t(lang, `+${coinsAwarded} 金币`, `+${coinsAwarded} Coins`)
                  : t(lang, '0 金币', '0 Coins')}
              </span>
            </div>
          )}
        </div>

        {coach.heard_text && (
          <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 6, fontWeight: 700 }}>
            {t(lang, `识别内容：「${coach.heard_text}」`, `Heard: "${coach.heard_text}"`)}
          </div>
        )}

        <div
          style={{
            fontSize: 14,
            fontWeight: 800,
            color: 'var(--wood-dark)',
            lineHeight: 1.6,
            background: '#faf4e6',
            border: '2px solid var(--wood-light)',
            borderRadius: 4,
            padding: '10px 12px',
          }}
        >
          {feedbackText}
        </div>

        <div
          style={{
            marginTop: 12,
            display: 'flex',
            justifyContent: 'flex-end',
          }}
        >
          <button
            className="px-btn px-btn-sm px-btn-primary"
            onClick={onClose}
          >
            {t(lang, '知道了', 'Got it')}
          </button>
        </div>
      </div>
    </div>
  );
};
