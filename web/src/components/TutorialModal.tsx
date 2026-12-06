import React, { useEffect, useState } from 'react';
import { LangCode } from '../types';
import { playSfx } from '../audio/sfx';
import { PixelIcon } from './PixelIcon';
import { LiuAvatar } from './LiuAvatar';
import { InterlockingPixelCorners, LingnanFruitDecor } from './LingnanOrnament';
import { t } from '../i18n/text';

interface TutorialModalProps {
  open: boolean;
  lang: LangCode;
  sfxVolume: number;
  equippedOutfit?: string | null;
  equippedHat?: string | null;
  onClose: () => void;
}

export const TutorialModal: React.FC<TutorialModalProps> = ({
  open,
  lang,
  sfxVolume,
  equippedOutfit,
  equippedHat,
  onClose,
}) => {
  const [step, setStep] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    if (open) setStep(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        playSfx('click', sfxVolume);
        onClose();
      } else if (e.key === 'ArrowRight') {
        setStep((s) => (s < 2 ? ((s + 1) as 0 | 1 | 2) : s));
      } else if (e.key === 'ArrowLeft') {
        setStep((s) => (s > 0 ? ((s - 1) as 0 | 1 | 2) : s));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, sfxVolume]);

  if (!open) return null;

  const stepTitles = [
    t(lang, '核心玩法：看场合，说关键词或短句', 'Core Gameplay: Speak Keywords or Short Phrases'),
    t(lang, '怎么录音？三步轻松开麦', 'How Recording Works: 3 Easy Steps'),
    t(lang, '亲自探索：下方按钮随关卡变花样', 'Explore Each Act: Stage Buttons Hold Surprises'),
  ];

  const liuPose = step === 0 ? 'liu_listen' : step === 1 ? 'liu_success' : 'liu_proud';

  return (
    <div
      className="modal-backdrop"
      style={{ zIndex: 130 }}
      onClick={() => {
        playSfx('click', sfxVolume);
        onClose();
      }}
    >
      <div
        className="modal-box-ornate"
        style={{ maxWidth: 560, padding: '24px 24px 20px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <InterlockingPixelCorners color="#e7b552" accent="#4e2f1c" size={22} inset={9} />
        <LingnanFruitDecor
          slots={[
            { corner: 'tl', variant: 'lychee_tl', size: 74, offsetX: -28, offsetY: -28 },
            { corner: 'br', variant: 'lychee_br', size: 72, offsetX: -24, offsetY: -24 },
          ]}
        />

        {/* Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 14,
            paddingLeft: 22,
            position: 'relative',
            zIndex: 8,
          }}
        >
          <div>
            <div style={{ fontSize: 12, fontWeight: 900, color: 'var(--jade-dark)' }}>
              {t(lang, `新手教程（${step + 1}/3）`, `Quick Guide (${step + 1}/3)`)}
            </div>
            <h3 style={{ margin: '2px 0 0', fontSize: 19, color: 'var(--wood-dark)' }}>
              {stepTitles[step]}
            </h3>
          </div>
          <button
            className="px-btn px-btn-sm"
            onClick={() => {
              playSfx('click', sfxVolume);
              onClose();
            }}
            title={t(lang, '关闭', 'Close')}
          >
            X
          </button>
        </div>

        {/* Step Indicator Pills */}
        <div
          style={{
            display: 'flex',
            gap: 8,
            marginBottom: 14,
            position: 'relative',
            zIndex: 8,
          }}
        >
          {[
            t(lang, '1. 开口讲关键词', '1. Speak Keywords'),
            t(lang, '2. 录音流程', '2. Recording Flow'),
            t(lang, '3. 探索下方按钮', '3. Explore Buttons'),
          ].map((label, idx) => (
            <button
              key={label}
              type="button"
              className={`px-btn px-btn-sm ${step === idx ? 'px-btn-jade' : ''}`}
              style={{ flex: 1, fontSize: 12 }}
              onClick={() => {
                playSfx('click', sfxVolume);
                setStep(idx as 0 | 1 | 2);
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Main Card Body */}
        <div
          className="px-card"
          style={{
            background: 'linear-gradient(180deg, #fffdf7 0%, #fff4dc 100%)',
            padding: 16,
            marginBottom: 16,
            position: 'relative',
            zIndex: 8,
            minHeight: 228,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          {/* Step 1: Core Gameplay */}
          {step === 0 && (
            <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
              <div
                style={{
                  width: 108,
                  height: 108,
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
                <LiuAvatar
                  pose={liuPose}
                  equippedOutfit={equippedOutfit}
                  equippedHat={equippedHat}
                  height={98}
                  alt="Liu"
                />
              </div>
              <div style={{ flex: 1, fontSize: 13.5, lineHeight: 1.7, color: 'var(--ink)' }}>
                <p style={{ margin: '0 0 8px', fontWeight: 800 }}>
                  {t(
                    lang,
                    '不用背长句子！根据当下街坊的需求，直接说出对应的粤语关键词或短句就行。',
                    'No need for long scripts! Just speak the matching Cantonese keyword or short phrase for what the scene needs.'
                  )}
                </p>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 6,
                    marginBottom: 8,
                  }}
                >
                  {[
                    t(lang, '茶楼点心：「虾饺」「叉烧包」', 'Dim sum: "Har Gow"'),
                    t(lang, '街市买菜：「几多钱」「平啲啦」', 'Market: "How much?" / "Cheaper!"'),
                    t(lang, '礼貌嘴甜：「唔该」「靓仔 / 靓女」', 'Sweet talk: "M-goi" / "Leng-zai"'),
                  ].map((ex) => (
                    <span
                      key={ex}
                      style={{
                        background: '#e9f7ee',
                        border: '2px solid var(--jade-dark)',
                        color: 'var(--jade-dark)',
                        fontSize: 12,
                        fontWeight: 800,
                        padding: '2px 8px',
                      }}
                    >
                      {ex}
                    </span>
                  ))}
                </div>
                <p style={{ margin: 0, fontSize: 12.5, color: 'var(--muted)', fontWeight: 700 }}>
                  {t(
                    lang,
                    '讲得地道能顺畅过关赚金币；万一念歪触发搞笑空耳，也能解锁特别剧情与成就！',
                    'Accurate Cantonese earns coins smoothly—and funny mishears unlock hilarious cutscenes and achievements!'
                  )}
                </p>
              </div>
            </div>
          )}

          {/* Step 2: Recording Process */}
          {step === 1 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                  gap: 10,
                }}
              >
                {[
                  {
                    num: '1',
                    icon: 'mic' as const,
                    titleZh: '点击开麦',
                    titleEn: 'Tap Mic',
                    descZh: '点底部「开麦用粤语说」开始收音，音量条会随声音跳动。',
                    descEn: 'Click the mic button to start; the live meter reacts to your voice.',
                  },
                  {
                    num: '2',
                    icon: 'speaker' as const,
                    titleZh: '自然说出来',
                    titleEn: 'Speak Naturally',
                    descZh: '对着麦克风说出关键词或短句，音量大小有时还会影响火候哦。',
                    descEn: 'Say your keyword or phrase clearly—volume even affects stove heat!',
                  },
                  {
                    num: '3',
                    icon: 'play' as const,
                    titleZh: '停顿自动发送',
                    titleEn: 'Auto-Stop',
                    descZh: '说完安静停顿约 1.4 秒会自动结束并判定，也可再点一次提前结束。',
                    descEn: 'Pause ~1.4s to auto-send, or tap the button again to stop early.',
                  },
                ].map((s) => (
                  <div
                    key={s.num}
                    style={{
                      background: '#fffaf0',
                      border: '2px solid var(--wood-mid)',
                      padding: '10px 10px 12px',
                      textAlign: 'center',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 5,
                    }}
                  >
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        background: '#ffe6a3',
                        border: '2px solid var(--wood-dark)',
                        padding: '2px 8px',
                        fontWeight: 900,
                        fontSize: 12,
                      }}
                    >
                      <PixelIcon name={s.icon} size={14} />
                      {t(lang, s.titleZh, s.titleEn)}
                    </div>
                    <div style={{ fontSize: 12, lineHeight: 1.55, color: 'var(--ink)', fontWeight: 700 }}>
                      {t(lang, s.descZh, s.descEn)}
                    </div>
                  </div>
                ))}
              </div>

              <div
                style={{
                  background: '#eef7f1',
                  border: '2px solid var(--jade-dark)',
                  padding: '8px 12px',
                  fontSize: 12.5,
                  lineHeight: 1.55,
                  fontWeight: 800,
                  color: 'var(--jade-dark)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <PixelIcon name="note" size={18} />
                <span>
                  {t(
                    lang,
                    '小贴士：不方便开麦时，可直接在麦克风旁的输入框打字点「喊出」；想不起怎么读可以点右上角「偷瞄小抄」。',
                    'Tip: No mic? Type Cantonese or Jyutping in the input box beside the mic! Click Quick Peek if you need a hint.'
                  )}
                </span>
              </div>
            </div>
          )}

          {/* Step 3: Explore Bottom Stage Buttons */}
          {step === 2 && (
            <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
              <div
                style={{
                  width: 108,
                  height: 108,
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
                <LiuAvatar
                  pose={liuPose}
                  equippedOutfit={equippedOutfit}
                  equippedHat={equippedHat}
                  height={98}
                  alt="Liu"
                />
              </div>
              <div style={{ flex: 1, fontSize: 13.5, lineHeight: 1.7, color: 'var(--ink)' }}>
                <p style={{ margin: '0 0 10px', fontWeight: 800 }}>
                  {t(
                    lang,
                    '每一关画面下方都会出现不同的专属按钮，它们会随具体关卡和场合产生不一样的互动效果！',
                    'The action buttons along the bottom change from act to act, each triggering unique interactions tailored to that setting!'
                  )}
                </p>
                <div
                  style={{
                    background: '#fff8e2',
                    border: '2px dashed var(--wood-mid)',
                    padding: '9px 12px',
                    fontSize: 12.5,
                    lineHeight: 1.65,
                    fontWeight: 700,
                    color: 'var(--wood-dark)',
                  }}
                >
                  {t(
                    lang,
                    '比如茶楼里的「叩指倒茶」「轻触满洲花窗」，以及不同关卡里各自专属的下方互动按钮——这些效果留给你进关亲自点一点、试一试，去慢慢发掘吧！',
                    'For example, the teahouse table-tap ritual and stained-glass window, plus unique controls tailored to each act—we will leave them for you to click and discover!'
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            position: 'relative',
            zIndex: 8,
          }}
        >
          <button
            className="px-btn px-btn-sm"
            disabled={step === 0}
            onClick={() => {
              playSfx('click', sfxVolume);
              setStep((s) => (s > 0 ? ((s - 1) as 0 | 1 | 2) : s));
            }}
          >
            ← {t(lang, '上一步', 'Back')}
          </button>

          {step < 2 ? (
            <button
              className="px-btn px-btn-primary"
              onClick={() => {
                playSfx('click', sfxVolume);
                setStep((s) => (s < 2 ? ((s + 1) as 0 | 1 | 2) : s));
              }}
            >
              {t(lang, '下一步 →', 'Next →')}
            </button>
          ) : (
            <button
              className="px-btn px-btn-primary"
              onClick={() => {
                playSfx('perfect', sfxVolume);
                onClose();
              }}
            >
              <PixelIcon name="play" size={16} />
              {t(lang, '明白了，出发揾食！', 'Got it, Let’s Play!')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
