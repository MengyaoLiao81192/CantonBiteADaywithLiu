import React, { useCallback, useEffect, useRef, useState } from 'react';
import { LangCode } from '../types';
import { t } from '../i18n/text';

interface JevModelStatus {
  ok: boolean;
  state: 'idle' | 'downloading' | 'loading' | 'ready' | 'error';
  files_ready: boolean;
  engine_loaded: boolean;
  mirror_url?: string;
  active_endpoint?: string;
  current_file?: string;
  completed_files?: number;
  total_files?: number;
  downloaded_mb?: number;
  total_mb?: number;
  percent?: number;
  speed_mbps?: number;
  eta_seconds?: number | null;
  error?: string | null;
  auto_download_enabled?: boolean;
}

declare global {
  interface Window {
    cantonBiteDesktop?: {
      isElectron?: boolean;
      platform?: string;
    };
  }
}

function formatEta(seconds: number | null | undefined, lang: LangCode): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return '';
  if (seconds < 60) {
    return t(lang, `约 ${seconds} 秒`, `~${seconds}s`);
  }
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return t(lang, `约 ${mins}分${secs}秒`, `~${mins}m ${secs}s`);
}

export const JevModelBanner: React.FC<{ lang: LangCode }> = ({ lang }) => {
  const [status, setStatus] = useState<JevModelStatus | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [showReadyToast, setShowReadyToast] = useState(false);
  const prevStateRef = useRef<string>('idle');

  const fetchStatus = useCallback(async () => {
    try {
      const resp = await fetch('/api/game/jev-model/status', { cache: 'no-store' });
      if (!resp.ok) return null;
      const data = (await resp.json()) as JevModelStatus;
      setStatus(data);

      const prev = prevStateRef.current;
      if (data.state === 'ready' && (prev === 'downloading' || prev === 'loading')) {
        setShowReadyToast(true);
      }
      prevStateRef.current = data.state;
      return data;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    let timer: number | null = null;

    const tick = async () => {
      if (!active) return;
      const data = await fetchStatus();
      if (!active) return;
      const busy = data?.state === 'downloading' || data?.state === 'loading';
      const delay = busy ? 1500 : data?.state === 'ready' ? 30000 : 8000;
      timer = window.setTimeout(tick, delay);
    };

    tick();
    return () => {
      active = false;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [fetchStatus]);

  useEffect(() => {
    if (!showReadyToast) return undefined;
    const tmr = window.setTimeout(() => setShowReadyToast(false), 4500);
    return () => window.clearTimeout(tmr);
  }, [showReadyToast]);

  const handleStartDownload = async () => {
    try {
      await fetch('/api/game/jev-model/download', { method: 'POST' });
      await fetchStatus();
    } catch {
      // ignore
    }
  };

  if (!status) return null;

  const isElectron = Boolean(window.cantonBiteDesktop?.isElectron);

  if (status.state === 'ready') {
    if (!showReadyToast) return null;
    return (
      <div
        style={{
          position: 'fixed',
          right: 16,
          bottom: 16,
          zIndex: 950,
          background: '#173828',
          color: '#f5fff8',
          border: '3px solid #2fa87a',
          boxShadow: '4px 4px 0 rgba(10, 6, 4, 0.72)',
          padding: '10px 14px',
          fontSize: 13,
          fontWeight: 800,
          maxWidth: 340,
        }}
      >
        {t(
          lang,
          '端侧粤语 AI 模型（Jev ONNX）已就绪，后续永久离线运行！',
          'Offline Cantonese AI (Jev ONNX) is ready for local scoring!'
        )}
      </div>
    );
  }

  const shouldRender =
    status.state === 'downloading' ||
    status.state === 'loading' ||
    status.state === 'error' ||
    (isElectron && !status.files_ready);

  if (!shouldRender) return null;

  const pct = Math.max(0, Math.min(100, Number(status.percent || 0)));
  const hostLabel = (status.active_endpoint || status.mirror_url || 'https://hf-mirror.com')
    .replace(/^https?:\/\//, '');

  if (collapsed && status.state === 'downloading') {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        style={{
          position: 'fixed',
          right: 16,
          bottom: 16,
          zIndex: 950,
          background: '#2a1b12',
          color: '#ffe299',
          border: '3px solid #f2b134',
          boxShadow: '4px 4px 0 rgba(10, 6, 4, 0.75)',
          padding: '7px 12px',
          fontSize: 12,
          fontWeight: 800,
          cursor: 'pointer',
        }}
      >
        {t(lang, `端侧 AI 模型拉取中 ${pct.toFixed(1)}%`, `AI Model ${pct.toFixed(1)}%`)}
      </button>
    );
  }

  return (
    <div
      style={{
        position: 'fixed',
        right: 16,
        bottom: 16,
        zIndex: 950,
        width: 340,
        maxWidth: 'calc(100vw - 32px)',
        background: '#2a1b12',
        color: '#fff6e3',
        border: '3px solid #f2b134',
        boxShadow: '5px 5px 0 rgba(10, 6, 4, 0.78)',
        padding: '10px 12px',
        fontSize: 12,
        lineHeight: 1.45,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <strong style={{ color: '#ffd97d', fontSize: 13 }}>
          {status.state === 'downloading'
            ? t(lang, '正在拉取端侧粤语 AI 模型', 'Downloading Offline Cantonese AI')
            : status.state === 'loading'
              ? t(lang, '正在初始化端侧 AI 引擎…', 'Initializing Offline AI Engine...')
              : status.state === 'error'
                ? t(lang, '端侧 AI 模型拉取中断', 'Offline AI Download Interrupted')
                : t(lang, '端侧粤语 AI 模型待下载', 'Offline Cantonese AI Ready to Fetch')}
        </strong>
        {status.state === 'downloading' && (
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            style={{
              background: 'transparent',
              color: '#d8c4a8',
              border: '1px solid #6e4a2e',
              padding: '1px 6px',
              fontSize: 11,
              cursor: 'pointer',
            }}
          >
            {t(lang, '收起', 'Hide')}
          </button>
        )}
      </div>

      {status.state === 'downloading' && (
        <>
          <div style={{ marginTop: 6, color: '#d8c4a8', fontSize: 11 }}>
            {t(
              lang,
              `镜像源：${hostLabel}（可边玩边下，下载完永久离线）`,
              `Mirror: ${hostLabel} (playable while downloading)`
            )}
          </div>
          <div
            style={{
              marginTop: 7,
              height: 10,
              background: '#140c08',
              border: '2px solid #6e4a2e',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${pct}%`,
                height: '100%',
                background: 'linear-gradient(90deg, #1b7a57, #f2b134)',
                transition: 'width 0.35s ease',
              }}
            />
          </div>
          <div
            style={{
              marginTop: 6,
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 11,
              color: '#ffe299',
              fontWeight: 700,
            }}
          >
            <span>
              {pct.toFixed(1)}% ({status.downloaded_mb ?? 0} / {status.total_mb ?? 0} MB)
            </span>
            <span>
              {status.speed_mbps ? `${status.speed_mbps} MB/s` : ''}
              {status.eta_seconds ? ` · ${formatEta(status.eta_seconds, lang)}` : ''}
            </span>
          </div>
          {status.current_file && (
            <div
              style={{
                marginTop: 3,
                fontSize: 10,
                color: '#b79e82',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              [{status.completed_files ?? 0}/{status.total_files ?? 13}] {status.current_file}
            </div>
          )}
        </>
      )}

      {status.state === 'loading' && (
        <div style={{ marginTop: 6, color: '#9ee8c4', fontSize: 11 }}>
          {t(
            lang,
            '模型文件已缓存完成，正在加载 ONNXRuntime 推理会话…',
            'Model cached locally. Loading ONNXRuntime sessions...'
          )}
        </div>
      )}

      {(status.state === 'error' || (status.state === 'idle' && !status.files_ready)) && (
        <div style={{ marginTop: 6 }}>
          {status.error && (
            <div style={{ color: '#ff9c90', fontSize: 11, marginBottom: 6, wordBreak: 'break-all' }}>
              {status.error}
            </div>
          )}
          <button
            type="button"
            onClick={handleStartDownload}
            style={{
              background: '#f2b134',
              color: '#1d120a',
              border: '2px solid #140c08',
              padding: '4px 10px',
              fontSize: 12,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            {status.state === 'error'
              ? t(lang, '断点续传重试（hf-mirror）', 'Resume Download (hf-mirror)')
              : t(lang, '立即从 hf-mirror 拉取模型', 'Download Model (hf-mirror)')}
          </button>
        </div>
      )}
    </div>
  );
};
