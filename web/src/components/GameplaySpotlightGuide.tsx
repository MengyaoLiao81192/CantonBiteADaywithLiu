import React, { useCallback, useEffect, useState } from 'react';
import { LangCode } from '../types';
import { playSfx } from '../audio/sfx';
import { t } from '../i18n/text';

export type SpotlightStep = 1 | 2 | 3;

interface Props {
  step: SpotlightStep | null;
  lang: LangCode;
  sfxVolume: number;
  onNext: () => void;
  onFinish: () => void;
}

interface TargetRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const STEP_SELECTORS: Record<SpotlightStep, string> = {
  1: '[data-guide="customer-demand"]',
  2: '[data-guide="stage-buttons"]',
  3: '[data-guide="voice-controls"]',
};

/**
 * Authentic 3-step interactive Spotlight Onboarding overlay (shown ONCE to new players in Act 1).
 * Dims everything outside the circled target to 80% pure black (rgba(0,0,0,0.80)) while letting
 * clicks pass directly into the spotlighted UI element so players follow along step-by-step.
 */
export const GameplaySpotlightGuide: React.FC<Props> = ({
  step,
  lang,
  sfxVolume,
  onNext,
  onFinish,
}) => {
  const [rect, setRect] = useState<TargetRect | null>(null);
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });

  const measure = useCallback(() => {
    if (!step) {
      setRect(null);
      return;
    }
    setVp({ w: window.innerWidth, h: window.innerHeight });
    const el = document.querySelector(STEP_SELECTORS[step]) as HTMLElement | null;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    const padX = step === 2 ? 14 : 10;
    const padY = step === 2 ? 10 : 8;
    setRect({
      x: Math.max(4, r.left - padX),
      y: Math.max(4, r.top - padY),
      w: Math.min(window.innerWidth - 8, r.width + padX * 2),
      h: Math.min(window.innerHeight - 8, r.height + padY * 2),
    });
  }, [step]);

  useEffect(() => {
    if (!step) return;
    measure();
    const t1 = window.setTimeout(measure, 120);
    const t2 = window.setTimeout(measure, 380);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [step, measure]);

  useEffect(() => {
    if (!step) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onFinish();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, onFinish]);

  if (!step || !rect) return null;

  // Pill/circle radius for the glowing cutout
  const rx = step === 2 ? Math.min(rect.h / 2, 26) : 22;

  // Position instruction card smartly below Step 1, or above Step 2 & Step 3 so it NEVER covers the cutout!
  const placeBelow = step === 1;
  const cardWidth = Math.min(410, vp.w - 32);
  const cardLeft = Math.max(
    16,
    Math.min(vp.w - cardWidth - 16, rect.x + rect.w / 2 - cardWidth / 2)
  );
  const cardTop = placeBelow
    ? Math.min(vp.h - 210, rect.y + rect.h + 18)
    : Math.max(16, rect.y - 196);

  const stepMeta =
    step === 1
      ? {
          badge: t(lang, '新手引导 · 第 1 / 3 步', 'Guide · Step 1 / 3'),
          title: t(lang, '先看街坊想要什么关键词', 'Spot the Keyword Request'),
          body: t(
            lang,
            '留意圈起来的客人对话！不用背长句子，只需抓住对方需求里的粤语关键词或短句（例如这里点的是「虾饺」）。',
            'Watch the highlighted guest request! You only need the Cantonese keyword or short phrase they ask for (like "Har Gow").'
          ),
          actionHint: t(lang, '点一下圈出的对话框，或点右侧「下一步」继续', 'Click the highlighted box or Next to continue'),
          btnText: t(lang, '下一步 →', 'Next →'),
        }
      : step === 2
        ? {
            badge: t(lang, '新手引导 · 第 2 / 3 步', 'Guide · Step 2 / 3'),
            title: t(lang, '试试下方关卡专属按钮', 'Try the Stage Action Buttons'),
            body: t(
              lang,
              '下方的按钮会根据不同关卡发挥不同的互动效果，需要你自己探索！现在先试着点一下圈起来的「叩指倒茶」或「轻触满洲花窗」看看反应吧。',
              'These bottom buttons do different things depending on the act! Go ahead and click one of the highlighted buttons to see it in action.'
            ),
            actionHint: t(lang, '点击亮处任意按钮即可触发效果并进入下一步', 'Click either highlighted button to continue'),
            btnText: t(lang, '先跳过这步 →', 'Skip Step →'),
          }
        : {
            badge: t(lang, '新手引导 · 第 3 / 3 步', 'Guide · Step 3 / 3'),
            title: t(lang, '开麦录音，停顿自动发送', 'Tap Mic & Speak (Auto-Sends)'),
            body: t(
              lang,
              '点亮处的「开麦用粤语说」开始录音，对着麦说出关键词，说完停顿约 1.4 秒会自动结束并判定（也可再点一次提前发送）；不方便开麦可在旁边输入框打字点「喊出」。',
              'Click Speak Cantonese to record—pause ~1.4s when done to auto-send (or click again). No mic? Type in the box and click Say!'
            ),
            actionHint: t(lang, '现在直接点击「开麦用粤语说」或「喊出」就能正式开玩！', 'Click Speak Cantonese or Say now to start playing!'),
            btnText: t(lang, '开始营业！', 'Start Playing!'),
          };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 150,
        pointerEvents: 'none',
      }}
      role="dialog"
      aria-modal="true"
      aria-label={stepMeta.title}
    >
      {/* 1. 80% pure black scrim with crisp glowing circular/pill cutout */}
      <svg
        width={vp.w}
        height={vp.h}
        style={{
          position: 'fixed',
          inset: 0,
          display: 'block',
          pointerEvents: 'none',
        }}
      >
        <defs>
          <mask id="spotlight-cutout-mask">
            <rect x="0" y="0" width={vp.w} height={vp.h} fill="#ffffff" />
            <rect
              x={rect.x}
              y={rect.y}
              width={rect.w}
              height={rect.h}
              rx={rx}
              ry={rx}
              fill="#000000"
            />
          </mask>
          <filter id="spotlight-ring-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Near-opaque pure black (80% opacity / ~20% transparent) everywhere except the cutout */}
        <rect
          x="0"
          y="0"
          width={vp.w}
          height={vp.h}
          fill="rgba(0, 0, 0, 0.80)"
          mask="url(#spotlight-cutout-mask)"
        />

        {/* Glowing golden spotlight ring circling the highlighted region */}
        <rect
          x={rect.x}
          y={rect.y}
          width={rect.w}
          height={rect.h}
          rx={rx}
          ry={rx}
          fill="none"
          stroke="#ffd859"
          strokeWidth="4"
          filter="url(#spotlight-ring-glow)"
          className="spotlight-pulse-ring"
        />
        <rect
          x={rect.x - 3}
          y={rect.y - 3}
          width={rect.w + 6}
          height={rect.h + 6}
          rx={rx + 3}
          ry={rx + 3}
          fill="none"
          stroke="rgba(255, 244, 184, 0.85)"
          strokeWidth="2"
          strokeDasharray="8 6"
        />
      </svg>

      {/* 2. Four click-blocking curtains OUTSIDE the cutout so only the spotlighted element is interactive */}
      <div
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: vp.w,
          height: Math.max(0, rect.y),
          pointerEvents: 'auto',
        }}
      />
      <div
        style={{
          position: 'fixed',
          top: rect.y + rect.h,
          left: 0,
          width: vp.w,
          height: Math.max(0, vp.h - (rect.y + rect.h)),
          pointerEvents: 'auto',
        }}
      />
      <div
        style={{
          position: 'fixed',
          top: rect.y,
          left: 0,
          width: Math.max(0, rect.x),
          height: rect.h,
          pointerEvents: 'auto',
        }}
      />
      <div
        style={{
          position: 'fixed',
          top: rect.y,
          left: rect.x + rect.w,
          width: Math.max(0, vp.w - (rect.x + rect.w)),
          height: rect.h,
          pointerEvents: 'auto',
        }}
      />

      {/* For Step 1 only, clicking directly inside the highlighted demand box also advances smoothly */}
      {step === 1 && (
        <div
          onClick={() => {
            playSfx('click', sfxVolume);
            onNext();
          }}
          style={{
            position: 'fixed',
            left: rect.x,
            top: rect.y,
            width: rect.w,
            height: rect.h,
            borderRadius: rx,
            cursor: 'pointer',
            pointerEvents: 'auto',
          }}
          title={t(lang, '点击进入下一步', 'Click for next step')}
        />
      )}

      {/* 3. Crisp Instruction Bubble beside the Spotlight */}
      <div
        className="px-card"
        style={{
          position: 'fixed',
          left: cardLeft,
          top: cardTop,
          width: cardWidth,
          zIndex: 160,
          pointerEvents: 'auto',
          background: 'linear-gradient(180deg, #fffdf4 0%, #fff2cf 100%)',
          border: '3px solid var(--wood-dark)',
          boxShadow: '0 0 0 2px #ffd859, 0 12px 28px rgba(0, 0, 0, 0.65)',
          padding: '13px 15px',
          animation: 'popoverFadeIn 0.18s ease-out',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <span
            style={{
              background: '#154c3b',
              color: '#ffe694',
              fontSize: 11,
              fontWeight: 900,
              padding: '2px 8px',
              border: '2px solid var(--wood-dark)',
            }}
          >
            {stepMeta.badge}
          </span>
          <button
            type="button"
            onClick={() => {
              playSfx('click', sfxVolume);
              onFinish();
            }}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--muted)',
              fontSize: 12,
              fontWeight: 800,
              cursor: 'pointer',
              textDecoration: 'underline',
              padding: '2px 4px',
            }}
          >
            {t(lang, '跳过引导', 'Skip Guide')}
          </button>
        </div>

        <div style={{ fontSize: 16, fontWeight: 900, color: 'var(--wood-dark)', marginBottom: 6 }}>
          {stepMeta.title}
        </div>
        <div style={{ fontSize: 13, lineHeight: 1.6, fontWeight: 700, color: 'var(--ink)', marginBottom: 10 }}>
          {stepMeta.body}
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
            paddingTop: 6,
            borderTop: '2px dashed #e2c288',
          }}
        >
          <span style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--jade-dark)', flex: 1 }}>
            {stepMeta.actionHint}
          </span>
          <button
            type="button"
            className="px-btn px-btn-primary px-btn-sm"
            onClick={() => {
              playSfx('click', sfxVolume);
              if (step < 3) onNext();
              else onFinish();
            }}
          >
            {stepMeta.btnText}
          </button>
        </div>
      </div>
    </div>
  );
};
