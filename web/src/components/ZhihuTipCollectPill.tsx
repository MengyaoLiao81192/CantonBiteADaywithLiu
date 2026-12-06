import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { LangCode } from '../types';
import { ZHIHU_TIP_MAP, ZHIHU_TIP_META } from '../data/zhihuTips';
import { PixelIcon } from './PixelIcon';
import { playSfx } from '../audio/sfx';
import { t } from '../i18n/text';

interface Props {
  tipId: string;
  collectedTips?: string[];
  lang: LangCode;
  sfxVolume: number;
  onCollect?: (tipId: string) => void;
  compact?: boolean;
}

/**
 * Tactile manual-collect Zhihu Knowledge Tip pill shown during matching story/gameplay beats.
 * - Clicking collects the tip into the Codex ("知乎锦囊精选") AND opens a full detail modal right on the spot.
 * - Already-collected tips are completely hidden from dialogue/gameplay once collected (never cluttering dialogue with "已收集").
 */
export const ZhihuTipCollectPill: React.FC<Props> = ({
  tipId,
  collectedTips = [],
  lang,
  sfxVolume,
  onCollect,
  compact = false,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [justCollected, setJustCollected] = useState(false);

  // Reset local transient state if the parent switches this pill to a different tipId (e.g. next round/case/stall)
  useEffect(() => {
    setModalOpen(false);
    setJustCollected(false);
  }, [tipId]);

  const tip = ZHIHU_TIP_MAP[tipId];
  const meta = ZHIHU_TIP_META[tipId];
  if (!tip || !meta) return null;

  const isCollected = collectedTips.includes(tipId) || justCollected;

  // Hide completely in dialogue/gameplay once collected (unless the player is currently reading the on-the-spot modal)
  if (isCollected && !modalOpen) {
    return null;
  }

  const handleCollectAndView = (e: React.MouseEvent) => {
    e.stopPropagation();
    playSfx('perfect', sfxVolume);
    setJustCollected(true);
    setModalOpen(true);
    onCollect?.(tipId);
  };

  const handleCloseModal = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    playSfx('click', sfxVolume);
    setModalOpen(false);
  };

  return (
    <>
      {!isCollected && (
        <button
          type="button"
          onClick={handleCollectAndView}
          className="px-btn px-btn-sm px-btn-zhihu"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: compact ? '4px 9px' : '6px 11px',
            fontSize: compact ? 11 : 12,
            fontWeight: 900,
            cursor: 'pointer',
            background: 'linear-gradient(180deg, #1a8cff 0%, #0066cc 100%)',
            borderColor: '#003d80',
            color: '#ffffff',
            boxShadow: '0 0 12px rgba(0, 119, 255, 0.45)',
          }}
          title={t(lang, tip.questionZh, tip.questionEn)}
        >
          <PixelIcon name="zhihu" size={compact ? 14 : 16} />
          <span>
            {t(
              lang,
              `✨ 发现知乎锦囊「${meta.shortZh}」· 点击收集查看`,
              `✨ Zhihu Tip: ${meta.shortEn} · Collect & Read`
            )}
          </span>
        </button>
      )}

      {modalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="modal-backdrop"
            style={{ zIndex: 120 }}
            onClick={handleCloseModal}
          >
            <div
              className="modal-box"
              style={{
                maxWidth: 680,
                maxHeight: '88vh',
                overflowY: 'auto',
                textAlign: 'left',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Top Header */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: 10,
                }}
              >
                <div style={{ flex: 1 }}>
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '2px 8px',
                      marginBottom: 6,
                      background: '#e3f7eb',
                      border: '2px solid #27735a',
                      color: '#154c3b',
                      fontSize: 11,
                      fontWeight: 900,
                    }}
                  >
                    <span>
                      {t(
                        lang,
                        '✓ 已收集并收入「图鉴 → 知乎锦囊精选」',
                        '✓ Collected & Saved to Codex → Zhihu Tips'
                      )}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 900,
                      color: 'var(--zhihu-blue-dark)',
                      marginBottom: 4,
                    }}
                  >
                    {t(
                      lang,
                      `${tip.categoryZh} · ${tip.sourceBadgeZh}`,
                      `${tip.categoryEn} · ${tip.sourceBadgeEn}`
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: 18,
                      fontWeight: 900,
                      lineHeight: 1.4,
                      color: 'var(--ink)',
                    }}
                  >
                    {t(lang, tip.questionZh, tip.questionEn)}
                  </div>
                </div>
                <button
                  type="button"
                  className="px-btn px-btn-sm"
                  onClick={handleCloseModal}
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
                {t(lang, tip.summaryZh, tip.summaryEn)}
              </div>

              {/* Structured Zhihu Knowledge Highlights */}
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  marginTop: 12,
                }}
              >
                {tip.highlights.map((item, idx) => (
                  <div
                    key={idx}
                    className="px-card"
                    style={{ background: '#fffdf7' }}
                  >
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
                    <div
                      style={{
                        fontSize: 12,
                        lineHeight: 1.7,
                        color: 'var(--ink)',
                      }}
                    >
                      {t(lang, item.bodyZh, item.bodyEn)}
                    </div>
                  </div>
                ))}
              </div>

              {/* Consensus Quote */}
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
                {t(lang, tip.consensusQuoteZh, tip.consensusQuoteEn)}
              </div>

              {/* Tags */}
              <div
                style={{
                  display: 'flex',
                  gap: 6,
                  flexWrap: 'wrap',
                  marginTop: 10,
                }}
              >
                {(lang === 'en-US' ? tip.tagsEn : tip.tagsZh).map((tag, i) => (
                  <span key={i} className="dev-badge" style={{ fontSize: 12 }}>
                    #{tag}
                  </span>
                ))}
              </div>

              {/* Footer Actions */}
              <div
                style={{
                  marginTop: 14,
                  paddingTop: 10,
                  borderTop: '2px dashed var(--wood-light)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10,
                }}
              >
                <a
                  href={tip.zhihuUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-btn px-btn-sm px-btn-zhihu"
                >
                  <PixelIcon name="zhihu" size={14} />
                  {t(lang, '上知乎拓展阅读 ↗', 'Read More on Zhihu ↗')}
                </a>
                <button
                  type="button"
                  className="px-btn px-btn-jade"
                  onClick={handleCloseModal}
                >
                  {t(lang, '收进图鉴，继续体验', 'Saved! Continue')}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
