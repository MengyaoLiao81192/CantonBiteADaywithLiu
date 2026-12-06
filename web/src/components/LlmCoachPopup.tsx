import React from 'react';
import { LangCode, LlmCoachFeedback } from '../types';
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
 * Renders ONLY when "大模型提高评审精度" is turned ON in Settings AND the cloud API returns feedback.
 * When the setting is OFF, this component returns null and never appears.
 */
export const LlmCoachPopup: React.FC<Props> = ({ enabled, coach, lang, onClose }) => {
  if (!enabled || !coach || !coach.ok) return null;

  const isPass = coach.verdict === 'cantonese_pass' && !coach.is_mandarin;
  const isMandarin = coach.verdict === 'mandarin_reject' || coach.is_mandarin;
  const isMishear = coach.verdict === 'mishear';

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

  const verdictLabel = isPass
    ? t(lang, `地道粤语过关 · ${coach.score}分`, `Authentic Cantonese · ${coach.score}/100`)
    : isMandarin
      ? t(lang, `检测到普通话 · ${coach.score}分`, `Mandarin Detected · ${coach.score}/100`)
      : isMishear
        ? t(
            lang,
            `空耳偏移${coach.matched_mishear ? `「${coach.matched_mishear}」` : ''} · ${coach.score}分`,
            `Mishear${coach.matched_mishear ? ` "${coach.matched_mishear}"` : ''} · ${coach.score}/100`
          )
        : t(lang, `未听清楚 · ${coach.score}分`, `Unclear Speech · ${coach.score}/100`);

  const feedbackText =
    lang === 'en-US'
      ? coach.feedback_en || coach.feedback_zh
      : lang === 'bilingual'
        ? `${coach.feedback_zh} ${coach.feedback_en}`
        : coach.feedback_zh;

  return (
    <div
      className="px-card"
      role="status"
      aria-live="polite"
      onClick={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        right: 20,
        bottom: 20,
        width: 340,
        maxWidth: 'calc(100vw - 32px)',
        zIndex: 90,
        background: '#fffdf5',
        border: `3px solid ${borderColor}`,
        boxShadow: '0 10px 24px rgba(0, 0, 0, 0.34)',
        padding: '10px 12px',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
          marginBottom: 6,
          paddingBottom: 6,
          borderBottom: '2px dashed var(--wood-light)',
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 12,
            fontWeight: 900,
            color: 'var(--wood-dark)',
          }}
        >
          <PixelIcon name="mic" size={16} />
          <span>{t(lang, 'AI 粤语发音点评（云端 API）', 'AI Cantonese Coach (Cloud API)')}</span>
        </div>
        <button
          className="px-btn px-btn-sm"
          style={{ padding: '1px 7px', fontSize: 12 }}
          onClick={onClose}
          title={t(lang, '关闭发音点评', 'Close')}
        >
          X
        </button>
      </div>

      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '3px 8px',
          borderRadius: 4,
          background: badgeBg,
          color: badgeColor,
          border: `2px solid ${borderColor}`,
          fontSize: 12,
          fontWeight: 900,
          marginBottom: 8,
        }}
      >
        <PixelIcon name={isPass ? 'trophy' : 'note'} size={14} />
        <span>{verdictLabel}</span>
      </div>

      {coach.heard_text && (
        <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4, fontWeight: 700 }}>
          {t(lang, `云端听写：「${coach.heard_text}」`, `Cloud ASR: "${coach.heard_text}"`)}
        </div>
      )}

      <div
        style={{
          fontSize: 13,
          fontWeight: 800,
          color: 'var(--wood-dark)',
          lineHeight: 1.5,
          background: '#faf4e6',
          border: '2px solid var(--wood-light)',
          borderRadius: 4,
          padding: '6px 8px',
        }}
      >
        {feedbackText}
      </div>

      <div
        style={{
          marginTop: 6,
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: 11,
          color: 'var(--muted)',
          fontWeight: 700,
        }}
      >
        <span>{coach.model || 'DeepSeek API'}</span>
        <span>{coach.elapsed_ms ? `${(coach.elapsed_ms / 1000).toFixed(1)}s` : 'Live'}</span>
      </div>
    </div>
  );
};
