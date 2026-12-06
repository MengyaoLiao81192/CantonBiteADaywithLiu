import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  cancelJevModelDownload,
  fetchJevModelStatus,
  JevModelStatusPayload,
  startJevModelDownload,
} from '../api/client';
import { LangCode } from '../types';
import { LiuAvatar } from './LiuAvatar';
import { PixelIcon } from './PixelIcon';
import { t } from '../i18n/text';
import { playSfx } from '../audio/sfx';

interface Props {
  playerId: string;
  lang: LangCode;
  sfxVolume: number;
  equippedOutfit?: string | null;
  equippedHat?: string | null;
  /** Pass null on startup to show the smooth check step; pass a status when triggered from Settings */
  initialStatus?: JevModelStatusPayload | null;
  onContinue: (status: JevModelStatusPayload | null) => void;
  onForceSkip: (status: JevModelStatusPayload | null) => void;
}

type BootPhase = 'checking' | 'ready' | 'downloading' | 'completed' | 'offline_fallback';

const HF_MIRROR_URL = 'https://hf-mirror.com';
const HF_OFFICIAL_URL = 'https://huggingface.co';

function formatBytes(bytes: number): string {
  const val = Math.max(0, Number(bytes) || 0);
  if (val >= 1024 ** 3) return `${(val / 1024 ** 3).toFixed(2)} GB`;
  if (val >= 1024 ** 2) return `${(val / 1024 ** 2).toFixed(1)} MB`;
  if (val >= 1024) return `${(val / 1024).toFixed(0)} KB`;
  return `${val} B`;
}

function formatSpeed(bytesPerSec: number, lang: LangCode): string {
  const val = Math.max(0, Number(bytesPerSec) || 0);
  if (val <= 0) return t(lang, '测速中...', 'Measuring...');
  if (val >= 1024 ** 2) return `${(val / 1024 ** 2).toFixed(2)} MB/s`;
  if (val >= 1024) return `${(val / 1024).toFixed(1)} KB/s`;
  return `${Math.round(val)} B/s`;
}

function formatEta(etaSeconds: number | null | undefined, lang: LangCode): string {
  if (etaSeconds === null || etaSeconds === undefined || !Number.isFinite(etaSeconds) || etaSeconds < 0) {
    return t(lang, '估算中...', 'Estimating...');
  }
  if (etaSeconds === 0) return t(lang, '即将完成', 'Almost done');
  const hrs = Math.floor(etaSeconds / 3600);
  const mins = Math.floor((etaSeconds % 3600) / 60);
  const secs = Math.floor(etaSeconds % 60);
  if (hrs > 0) {
    return lang === 'en-US'
      ? `${hrs}h ${mins}m ${secs}s`
      : `${hrs} 小时 ${mins} 分 ${secs} 秒`;
  }
  if (mins > 0) {
    return lang === 'en-US' ? `${mins}m ${secs}s` : `${mins} 分 ${secs} 秒`;
  }
  return lang === 'en-US' ? `${Math.max(1, secs)}s` : `${Math.max(1, secs)} 秒`;
}

export const ModelBootstrapOverlay: React.FC<Props> = ({
  playerId,
  lang,
  sfxVolume,
  equippedOutfit,
  equippedHat,
  initialStatus = null,
  onContinue,
  onForceSkip,
}) => {
  const [phase, setPhase] = useState<BootPhase>(() => {
    if (!initialStatus) return 'checking';
    return initialStatus.ready || initialStatus.files_ready ? 'ready' : 'downloading';
  });
  const [status, setStatus] = useState<JevModelStatusPayload | null>(initialStatus);
  const [skipConfirmOpen, setSkipConfirmOpen] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const [switchingMirror, setSwitchingMirror] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const downloadTriggeredRef = useRef(false);

  const handleStatusUpdate = useCallback((next: JevModelStatusPayload) => {
    setStatus(next);
    if (next.ready || next.files_ready || next.state === 'ready') {
      setPhase((prev) => (prev === 'downloading' ? 'completed' : 'ready'));
    }
  }, []);

  // Step 1: Startup self-check with a smooth minimum display time so viewers clearly see the check step
  useEffect(() => {
    if (initialStatus) return;
    let cancelled = false;

    const minDelay = new Promise((resolve) => window.setTimeout(resolve, 750));
    Promise.all([fetchJevModelStatus(playerId), minDelay])
      .then(([fresh]) => {
        if (cancelled) return;
        setStatus(fresh);
        if (fresh.ready || fresh.files_ready) {
          setPhase('ready');
        } else {
          setPhase('downloading');
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setCheckError(err instanceof Error ? err.message : String(err));
        setPhase('offline_fallback');
      });

    return () => {
      cancelled = true;
    };
  }, [initialStatus, playerId]);

  // Step 2: Auto-start download from HF mirror when no local fallback model is found
  useEffect(() => {
    if (phase !== 'downloading' || downloadTriggeredRef.current) return;
    downloadTriggeredRef.current = true;

    if (status?.state !== 'downloading') {
      startJevModelDownload(playerId)
        .then(handleStatusUpdate)
        .catch((err) => {
          setStatus((prev) =>
            prev
              ? {
                  ...prev,
                  state: 'error',
                  error: err instanceof Error ? err.message : String(err),
                }
              : prev
          );
        });
    }
  }, [handleStatusUpdate, phase, playerId, status?.state]);

  // Step 3: Poll real-time progress every 800ms while downloading
  useEffect(() => {
    if (phase !== 'downloading') return;
    let closed = false;

    const pollTimer = window.setInterval(() => {
      if (closed) return;
      fetchJevModelStatus(playerId)
        .then((fresh) => {
          if (!closed) handleStatusUpdate(fresh);
        })
        .catch(() => {
          // transient poll failure
        });
    }, 800);

    return () => {
      closed = true;
      window.clearInterval(pollTimer);
    };
  }, [handleStatusUpdate, phase, playerId]);

  // Allow Enter / Space to click Continue when check is ready / download completed / offline fallback
  useEffect(() => {
    if (phase !== 'ready' && phase !== 'completed' && phase !== 'offline_fallback') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        playSfx('click', sfxVolume);
        onContinue(status);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onContinue, phase, sfxVolume, status]);

  const handleContinueClick = () => {
    playSfx('click', sfxVolume);
    onContinue(status);
  };

  const handleRetryOrSwitchMirror = async (endpoint?: string) => {
    playSfx('click', sfxVolume);
    setSwitchingMirror(true);
    try {
      const next = await startJevModelDownload(playerId, endpoint);
      handleStatusUpdate(next);
    } catch (err) {
      setStatus((prev) =>
        prev
          ? {
              ...prev,
              state: 'error',
              error: err instanceof Error ? err.message : String(err),
            }
          : prev
      );
    } finally {
      setSwitchingMirror(false);
    }
  };

  const handleOpenSkipConfirm = () => {
    playSfx('click', sfxVolume);
    setSkipConfirmOpen(true);
  };

  const handleReturnToWait = () => {
    playSfx('click', sfxVolume);
    setSkipConfirmOpen(false);
  };

  const handleConfirmForceSkip = async () => {
    if (skipping) return;
    playSfx('click', sfxVolume);
    setSkipping(true);
    try {
      const cancelled = await cancelJevModelDownload(playerId);
      onForceSkip(cancelled);
    } catch {
      onForceSkip(status);
    } finally {
      setSkipping(false);
    }
  };

  const pct = Math.max(0, Math.min(100, Number(status?.percent || 0)));
  const isError = phase === 'downloading' && status?.state === 'error';
  const isDone = phase === 'ready' || phase === 'completed';
  const activeEndpoint = (status?.active_endpoint || status?.mirror_url || HF_MIRROR_URL).replace(/\/+$/, '');
  const isHfMirror = activeEndpoint.includes('hf-mirror.com');
  const altEndpoint = isHfMirror ? HF_OFFICIAL_URL : HF_MIRROR_URL;
  const avgSpeedBps = Number(status?.avg_speed_bps || status?.speed_bps || 0);

  return (
    <div
      className="model-boot-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={t(lang, '粤语语音模型启动检测', 'Cantonese Voice Model Bootstrap')}
    >
      <div className="model-boot-card px-card">
        {/* Top Banner */}
        <div className="model-boot-header">
          <div className="model-boot-avatar-wrap">
            <LiuAvatar
              pose={
                isDone
                  ? 'liu_success'
                  : isError || phase === 'offline_fallback'
                    ? 'liu_unsure'
                    : 'liu_idle'
              }
              equippedOutfit={equippedOutfit}
              equippedHat={equippedHat}
              height={84}
            />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className={`model-boot-badge ${isDone ? 'ready' : isError ? 'err' : ''}`}>
              {phase === 'checking'
                ? t(lang, '启动自检 · 正在检测本地模型兜底', 'STARTUP CHECK · SCANNING LOCAL MODEL')
                : phase === 'ready'
                  ? t(lang, '✓ 模型检测通过 · 可直接使用', '✓ MODEL CHECK PASSED · READY')
                  : phase === 'completed'
                    ? t(lang, '✓ 模型下载并校验完成', '✓ DOWNLOAD & VERIFICATION COMPLETE')
                    : phase === 'offline_fallback'
                      ? t(lang, '! 未连接本地模型服务', '! LOCAL MODEL SERVICE OFFLINE')
                      : isError
                        ? t(lang, '! 下载暂时中断', '! DOWNLOAD INTERRUPTED')
                        : t(lang, '未检测到本地模型 · 自动拉取 ONNX 兜底包', 'MODEL MISSING · DOWNLOADING BUNDLE')}
            </div>

            <h2 className="model-boot-title">
              {phase === 'checking'
                ? t(lang, '正在检测本地粤语语音模型...', 'Checking Local Cantonese Voice Model...')
                : phase === 'ready'
                  ? t(lang, '已检测到可用本地粤语语音模型！', 'Local Cantonese Voice Model Ready!')
                  : phase === 'completed'
                    ? t(lang, '粤语语音模型下载完成，已准备就绪！', 'Cantonese Voice Model Ready!')
                    : phase === 'offline_fallback'
                      ? t(lang, '未连接到本地模型检测服务', 'Could Not Reach Local Model Service')
                      : isError
                        ? t(lang, '模型下载暂时中断，可重试或切换线路', 'Download Paused — Retry or Switch Mirror')
                        : t(lang, '正在下载本地粤语语音模型...', 'Downloading Local Cantonese Voice Model...')}
            </h2>

            <p className="model-boot-sub">
              {phase === 'checking'
                ? t(
                    lang,
                    '正在检查本地相对目录（exports/jev-finetuned-onnx）、客户端缓存与推理服务是否具备可用模型兜底…',
                    'Checking local model folder, desktop cache, and inference engine availability...'
                  )
                : phase === 'ready'
                  ? t(
                      lang,
                      '已在本地找到可用的微调 Qwen-Audio-3.1-Jev-Tiny 模型，无需重复下载。确认状态后点击「继续」即可开始游戏。',
                      'A usable local fine-tuned Qwen-Audio-3.1-Jev-Tiny model was found — no download needed. Click Continue to start.'
                    )
                  : phase === 'completed'
                    ? t(
                        lang,
                        '全部 13 个 ONNX 权重与分词文件均已从 Hugging Face 拉取并校验通过，点击「继续」开启西关寻味之旅！',
                        'All 13 ONNX model and tokenizer files passed verification. Click Continue to enter the game!'
                      )
                    : phase === 'offline_fallback'
                      ? t(
                          lang,
                          '当前环境未连接到后端模型服务，游戏将回退到基础语音识别与规则匹配模式运行。',
                          'Backend model service is unreachable. Falling back to basic speech recognition and rule matching.'
                        )
                      : t(
                          lang,
                          `未在本地找到完整模型，正自动从 ${status?.repo || 'ViolaStuart/canton-bite-jev-finetuned-onnx'} 拉取（支持断点续传）。`,
                          `No complete local model found. Downloading from ${status?.repo || 'ViolaStuart/canton-bite-jev-finetuned-onnx'} (resumable).`
                        )}
            </p>
          </div>

          {/* Prominent Skip button right alongside the loading header while downloading */}
          {phase === 'downloading' && (
            <div className="model-boot-skip-side">
              <button
                type="button"
                className="px-btn px-btn-sm"
                onClick={handleOpenSkipConfirm}
                data-testid="model-skip-btn"
              >
                {t(lang, '跳过', 'Skip')}
              </button>
            </div>
          )}
        </div>

        {/* Checking state: animated scanning bar */}
        {phase === 'checking' && (
          <div className="model-boot-progress-box">
            <div className="model-boot-progress-top">
              <span className="model-boot-bytes">
                {t(
                  lang,
                  '检测项：本地 ONNX 相对路径 (13 文件) · 内置 ONNXRuntime 引擎 · 外部 3005 服务',
                  'Checking: Local ONNX Folder (13 files) · Built-in ONNXRuntime · Local Sidecar'
                )}
              </span>
            </div>
            <div className="model-boot-track">
              <div className="model-boot-fill scanning" />
            </div>
            <div className="model-boot-current-file">
              {t(lang, '正在校验模型路径与完整性…', 'Verifying local model path & file integrity...')}
            </div>
          </div>
        )}

        {/* Ready / Completed state: Clear verification summary + Continue button */}
        {(phase === 'ready' || phase === 'completed') && status && (
          <>
            <div className="model-boot-summary-grid">
              <div className="model-boot-metric">
                <div className="model-boot-metric-label">{t(lang, '判分推理引擎', 'Scoring Engine')}</div>
                <div className="model-boot-metric-val" style={{ color: 'var(--jade-dark)' }}>
                  {status.engine_loaded
                    ? t(lang, '● 内置 ONNX 就绪', '● Built-in ONNX')
                    : status.external_service_online
                      ? t(lang, '● 3005 微调 Jev 在线', '● 3005 Jev Online')
                      : t(lang, '● 内置 ONNX 预热中', '● ONNX Warming Up')}
                </div>
              </div>
              <div className="model-boot-metric">
                <div className="model-boot-metric-label">{t(lang, '本地 ONNX 模型包', 'Local ONNX Bundle')}</div>
                <div className="model-boot-metric-val" style={{ color: 'var(--jade-dark)' }}>
                  {status.files_ready
                    ? t(
                        lang,
                        `完整 (${status.completed_files}/${status.total_files})`,
                        `Verified (${status.completed_files}/${status.total_files})`
                      )
                    : t(lang, '由在线微调服务兜底', 'Online Service Ready')}
                </div>
              </div>
              <div className="model-boot-metric">
                <div className="model-boot-metric-label">{t(lang, '模型体积', 'Model Size')}</div>
                <div className="model-boot-metric-val">
                  {formatBytes(status.total_bytes)}
                </div>
              </div>
            </div>

            <div className="model-boot-progress-box" style={{ gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 13, color: 'var(--jade-dark)' }}>
                  {t(
                    lang,
                    '✓ 粤语声学主判分模型：Qwen-Audio-3.1-Jev-Tiny（Plan A 微调版）',
                    '✓ Primary Cantonese Scoring Model: Qwen-Audio-3.1-Jev-Tiny (Fine-Tuned)'
                  )}
                </strong>
                <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--jade-dark)' }}>100%</span>
              </div>
              <div className="model-boot-track" style={{ height: 14 }}>
                <div className="model-boot-fill done" style={{ width: '100%' }} />
              </div>
              {status.model_dir && (
                <div className="model-boot-current-file" title={status.model_dir}>
                  {t(lang, '模型位置：', 'Model Path: ')}
                  {status.model_dir}
                </div>
              )}
            </div>

            <div className="model-boot-footer">
              <div className="model-boot-source-info">
                <PixelIcon name="mic" size={16} />
                <span>{t(lang, '按 Enter / 空格 或点击右侧按钮继续', 'Press Enter / Space or click Continue')}</span>
              </div>
              <div className="model-boot-actions">
                <button
                  type="button"
                  className="px-btn px-btn-jade"
                  onClick={handleContinueClick}
                  data-testid="model-continue-btn"
                  autoFocus
                >
                  {t(lang, '继续进入游戏 →', 'Continue to Game →')}
                </button>
              </div>
            </div>
          </>
        )}

        {/* Offline fallback state */}
        {phase === 'offline_fallback' && (
          <>
            {checkError && (
              <div className="model-boot-error">
                <strong>{t(lang, '检测信息：', 'Details: ')}</strong>
                {checkError}
              </div>
            )}
            <div className="model-boot-footer">
              <div className="model-boot-source-info">
                <PixelIcon name="mic" size={16} />
                <span>{t(lang, '可随时在游戏内「设置」查看模型状态', 'Check model status anytime in Settings')}</span>
              </div>
              <div className="model-boot-actions">
                <button
                  type="button"
                  className="px-btn px-btn-jade"
                  onClick={handleContinueClick}
                  data-testid="model-continue-btn"
                  autoFocus
                >
                  {t(lang, '继续进入游戏 →', 'Continue to Game →')}
                </button>
              </div>
            </div>
          </>
        )}

        {/* Downloading state: Progress bar + 3 metrics (Progress / Avg Speed / ETA) + Mirror & Skip */}
        {phase === 'downloading' && status && (
          <>
            <div className="model-boot-progress-box">
              <div className="model-boot-progress-top">
                <span className="model-boot-pct" data-testid="model-progress-pct">
                  {pct.toFixed(1)}%
                </span>
                <span className="model-boot-bytes">
                  {formatBytes(status.downloaded_bytes || 0)} / {formatBytes(status.total_bytes || 0)}
                  {' · '}
                  {t(
                    lang,
                    `文件 ${status.completed_files || 0}/${status.total_files || 13}`,
                    `Files ${status.completed_files || 0}/${status.total_files || 13}`
                  )}
                </span>
              </div>

              <div className="model-boot-bar-row">
                <div
                  className="model-boot-track"
                  aria-valuenow={Math.round(pct)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  role="progressbar"
                >
                  <div
                    className={`model-boot-fill ${isError ? 'err' : ''}`}
                    style={{ width: `${Math.max(2, pct)}%` }}
                  />
                </div>
              </div>

              <div className="model-boot-current-file">
                {status.current_file
                  ? `${t(lang, '当前下载：', 'Downloading: ')}${status.current_file}`
                  : isError
                    ? t(lang, '已保留未完成的分片，点击重试将自动续传', 'Partial download saved. Retry will resume automatically.')
                    : t(lang, '正在连接模型仓库并校验本地分片...', 'Connecting to model mirror & checking local chunks...')}
              </div>
            </div>

            <div className="model-boot-metrics">
              <div className="model-boot-metric">
                <div className="model-boot-metric-label">{t(lang, '下载进度', 'Progress')}</div>
                <div className="model-boot-metric-val">{pct.toFixed(1)}%</div>
              </div>
              <div className="model-boot-metric">
                <div className="model-boot-metric-label">{t(lang, '平均每秒下载', 'Avg Speed')}</div>
                <div className="model-boot-metric-val" data-testid="model-avg-speed">
                  {formatSpeed(avgSpeedBps, lang)}
                </div>
              </div>
              <div className="model-boot-metric">
                <div className="model-boot-metric-label">{t(lang, '预计还剩', 'ETA Remaining')}</div>
                <div className="model-boot-metric-val" data-testid="model-eta">
                  {formatEta(status.eta_seconds, lang)}
                </div>
              </div>
            </div>

            {isError && status.error && (
              <div className="model-boot-error">
                <strong>{t(lang, '下载提示：', 'Error: ')}</strong>
                {status.error}
              </div>
            )}

            <div className="model-boot-footer">
              <div className="model-boot-source-info">
                <PixelIcon name="mic" size={16} />
                <span>
                  {t(lang, '当前线路：', 'Mirror: ')}
                  <strong>{isHfMirror ? 'HF 国内镜像 (hf-mirror.com)' : 'Hugging Face 官方'}</strong>
                </span>
              </div>

              <div className="model-boot-actions">
                <button
                  type="button"
                  className="px-btn px-btn-sm"
                  disabled={switchingMirror}
                  onClick={() => handleRetryOrSwitchMirror(altEndpoint)}
                >
                  {isHfMirror
                    ? t(lang, '切换官方源', 'Use HF Official')
                    : t(lang, '切换国内镜像', 'Use CN Mirror')}
                </button>
                {isError && (
                  <button
                    type="button"
                    className="px-btn px-btn-sm px-btn-primary"
                    disabled={switchingMirror}
                    onClick={() => handleRetryOrSwitchMirror(activeEndpoint)}
                  >
                    {t(lang, '重试下载', 'Retry Download')}
                  </button>
                )}
                <button
                  type="button"
                  className="px-btn px-btn-sm px-btn-danger"
                  onClick={handleOpenSkipConfirm}
                >
                  {t(lang, '跳过下载', 'Skip Download')}
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Skip Confirmation Modal (download stays alive in background until Force Skip is confirmed) */}
      {skipConfirmOpen && (
        <div className="modal-backdrop" style={{ zIndex: 120 }} onClick={handleReturnToWait}>
          <div
            className="modal-box model-skip-confirm-box"
            role="alertdialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="model-skip-confirm-head">
              <PixelIcon name="flame" size={24} />
              <h3>{t(lang, '确认跳过粤语模型下载？', 'Skip Cantonese Model Download?')}</h3>
            </div>
            <p className="model-skip-confirm-body">
              {t(
                lang,
                '如果跳过该模型的下载，本地微调粤语声学兜底将不会启用，可能对粤语发音与空耳的判断能力有所损耗（将退回基础语音识别与规则匹配）。',
                'Skipping this model download disables the local fine-tuned Cantonese acoustic verifier and may reduce Cantonese pronunciation & mishear accuracy (falling back to basic speech recognition).'
              )}
            </p>
            <p className="model-skip-confirm-hint">
              {t(
                lang,
                '提示：你随时可以在游戏右上角「设置」中继续下载（已下载进度会自动保留，支持断点续传）。',
                'Tip: You can resume the download anytime in Settings — partial progress is kept automatically.'
              )}
            </p>
            <div className="model-skip-confirm-actions">
              <button
                type="button"
                className="px-btn px-btn-danger"
                disabled={skipping}
                onClick={handleConfirmForceSkip}
                data-testid="model-force-skip-btn"
              >
                {skipping ? t(lang, '正在跳过...', 'Skipping...') : t(lang, '强制跳过', 'Force Skip')}
              </button>
              <button
                type="button"
                className="px-btn px-btn-jade"
                disabled={skipping}
                onClick={handleReturnToWait}
                data-testid="model-return-wait-btn"
              >
                {t(lang, '返回等待', 'Return & Wait')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
