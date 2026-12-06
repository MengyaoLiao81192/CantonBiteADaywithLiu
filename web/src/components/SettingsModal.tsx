import React, { useEffect, useRef, useState } from 'react';
import { LangCode, PlayerProfile, RoleMode } from '../types';
import { JevModelStatusPayload } from '../api/client';
import { decodeSaveCode, encodeSaveCode } from '../state/profile';
import { useMicRecorder } from '../audio/mic';
import { playManagedVoiceAudio, playSfx, setActiveVoiceVolume, stopAllVoiceAudio } from '../audio/sfx';
import { bgm8bit } from '../audio/bgm8bit';
import { PixelIcon } from './PixelIcon';
import { t } from '../i18n/text';

interface Props {
  profile: PlayerProfile;
  modelStatus?: JevModelStatusPayload | null;
  onOpenModelDownload?: () => void;
  onUpdate: (patch: Partial<PlayerProfile>) => void;
  onSwitchRole: (role: RoleMode) => void;
  onReset: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<Props> = ({
  profile,
  modelStatus,
  onOpenModelDownload,
  onUpdate,
  onSwitchRole,
  onReset,
  onClose,
}) => {
  const lang = profile.lang;
  const { recording, rms, micError, startRecording, stopRecording } = useMicRecorder();
  const [importText, setImportText] = useState('');
  const [copyMsg, setCopyMsg] = useState('');

  // BUG-02: Real-time SFX slider acoustic preview throttle + Mic Test Replay state
  const lastPreviewRef = useRef<number>(0);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [replayingMic, setReplayingMic] = useState<boolean>(false);
  const replayAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (replayAudioRef.current) {
        replayAudioRef.current.pause();
        replayAudioRef.current = null;
      }
      if (recordedUrl) {
        URL.revokeObjectURL(recordedUrl);
      }
    };
  }, [recordedUrl]);

  const handleRoleChange = (role: RoleMode) => {
    playSfx('click', profile.sfx_volume);
    onSwitchRole(role);
  };

  const handleLangChange = (nextLang: LangCode) => {
    playSfx('click', profile.sfx_volume);
    onUpdate({ lang: nextLang });
  };

  const handleSfxVolumeChange = (v: number) => {
    onUpdate({ sfx_volume: v });
    setActiveVoiceVolume(v);
    const now = Date.now();
    if (v > 0 && now - lastPreviewRef.current >= 140) {
      lastPreviewRef.current = now;
      playSfx('volume_preview', v);
    }
  };

  const handleMicToggle = async () => {
    if (!recording) {
      if (replayAudioRef.current) {
        replayAudioRef.current.pause();
        setReplayingMic(false);
      }
      if (recordedUrl) {
        URL.revokeObjectURL(recordedUrl);
        setRecordedUrl(null);
      }
      await startRecording();
      return;
    }

    const res = await stopRecording();
    if (res.audioBlob && res.audioBlob.size > 0) {
      const url = URL.createObjectURL(res.audioBlob);
      setRecordedUrl(url);
    }
  };

  const handleReplayMic = () => {
    if (!recordedUrl) return;
    if (replayingMic && replayAudioRef.current) {
      replayAudioRef.current.pause();
      replayAudioRef.current.currentTime = 0;
      setReplayingMic(false);
      return;
    }
    stopAllVoiceAudio();
    const audio = new Audio(recordedUrl);
    audio.volume = Math.min(1, Math.max(0.15, profile.sfx_volume || 0.8));
    replayAudioRef.current = audio;
    setReplayingMic(true);
    audio.onended = () => setReplayingMic(false);
    audio.onerror = () => setReplayingMic(false);
    audio.play().catch(() => setReplayingMic(false));
  };

  const handleCopyCode = () => {
    const code = encodeSaveCode(profile);
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopyMsg(t(lang, '存档码已复制！', 'Save code copied!'));
    setTimeout(() => setCopyMsg(''), 2000);
  };

  const handleImportCode = () => {
    const decoded = decodeSaveCode(importText);
    if (!decoded) {
      setCopyMsg(t(lang, '存档码格式无效。', 'Invalid save code.'));
      return;
    }
    onUpdate(decoded);
    setImportText('');
    setCopyMsg(t(lang, '已恢复存档进度！', 'Progress restored!'));
    setTimeout(() => setCopyMsg(''), 2000);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 style={{ margin: 0, fontSize: 18, display: 'flex', alignItems: 'center', gap: 8 }}>
            <PixelIcon name="settings" size={24} />
            {t(lang, '游戏设置与身份档案', 'Settings & Profile')}
          </h2>
          <button className="px-btn px-btn-sm" onClick={onClose}>
            X
          </button>
        </div>

        {/* Player ID */}
        <div className="px-card" style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>
            {profile.role === 'ephemeral'
              ? t(lang, '当前为一次性测试账号（刷新或重新切换即重置为首次登录）', 'One-Time Ephemeral Session (Resets on refresh)')
              : t(lang, '我的访客 ID（本地持久保存，刷新不丢档）', 'Unique Player ID (Persisted locally)')}
          </div>
          <div style={{ fontSize: 18, fontWeight: 900, marginTop: 4 }}>{profile.player_id}</div>
        </div>

        {/* BUG-04: 3-way Identity Switch (Ephemeral default / Player / Developer) */}
        <div className="px-card" style={{ marginBottom: 12 }}>
          <div style={{ fontWeight: 800, marginBottom: 8 }}>
            {t(lang, '身份切换', 'Identity Mode')}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              className={`px-btn px-btn-sm ${profile.role === 'ephemeral' ? 'px-btn-primary' : ''}`}
              onClick={() => handleRoleChange('ephemeral')}
            >
              {t(lang, '一次性账号（默认 · 测首次登录/开场动画）', 'One-Time Guest (Default · Fresh Intro)')}
            </button>
            <button
              className={`px-btn px-btn-sm ${profile.role === 'player' ? 'px-btn-primary' : ''}`}
              onClick={() => handleRoleChange('player')}
            >
              {t(lang, '一般玩家（本地存档渐进解锁）', 'Player (Saved Progress)')}
            </button>
            <button
              className={`px-btn px-btn-sm ${profile.role === 'developer' ? 'px-btn-jade' : ''}`}
              onClick={() => handleRoleChange('developer')}
            >
              {t(lang, '开发者（全开放 + 一键拿下会话）', 'Developer (Unlock All + Instant Clear)')}
            </button>
          </div>
        </div>

        {/* Trilingual Language Selector & Audio Sliders */}
        <div className="px-card" style={{ marginBottom: 12, display: 'grid', gap: 10 }}>
          <div>
            <div style={{ fontWeight: 800, marginBottom: 6 }}>
              {t(lang, '显示语言（支持简中 / 英文 / 双语）', 'Language Mode')}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                className={`px-btn px-btn-sm ${profile.lang === 'zh-CN' ? 'px-btn-primary' : ''}`}
                onClick={() => handleLangChange('zh-CN')}
              >
                简体中文
              </button>
              <button
                className={`px-btn px-btn-sm ${profile.lang === 'en-US' ? 'px-btn-primary' : ''}`}
                onClick={() => handleLangChange('en-US')}
              >
                English
              </button>
              <button
                className={`px-btn px-btn-sm ${profile.lang === 'bilingual' ? 'px-btn-jade' : ''}`}
                onClick={() => handleLangChange('bilingual')}
              >
                中英双语 Bilingual
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <div>
              <div style={{ fontWeight: 800 }}>
                {t(lang, '嘈杂场馆备用模式', 'Noisy Venue Fallback')}
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                {t(lang, '无麦时可点按钮直接触发三档物体变形演出', 'Simulate 3-tier voice morphing with buttons')}
              </div>
            </div>
            <button
              className={`px-btn px-btn-sm ${profile.fallback_mode ? 'px-btn-primary' : ''}`}
              onClick={() => onUpdate({ fallback_mode: !profile.fallback_mode })}
            >
              {profile.fallback_mode ? t(lang, '已开启', 'ON') : t(lang, '关闭', 'OFF')}
            </button>
          </div>

          {/* BUG-63: Optional LLM Precision Mode (AI Pronunciation Coach Popup) */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
              padding: '8px 10px',
              background: profile.llm_precision_mode ? '#ecfdf5' : '#faf5ec',
              border: `2px solid ${profile.llm_precision_mode ? 'var(--jade-dark)' : 'var(--wood-light)'}`,
              borderRadius: 6,
            }}
          >
            <div>
              <div style={{ fontWeight: 900, color: 'var(--wood-dark)' }}>
                {t(lang, '大模型提高评审精度（AI 发音点评）', 'LLM Precision Mode (AI Voice Coach)')}
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                {t(
                  lang,
                  '默认使用本地严格粤普声学评审；开启后以大模型评审为准（≥60 分合格，按准确度发放阶梯金币），并在游戏中居中弹出「AI 粤语发音点评」框',
                  'Local strict Cantonese-vs-Mandarin scoring is ON by default; enable to judge by LLM score (60+ pass with accuracy-tiered coins) and show a centered AI Coach popup'
                )}
              </div>
            </div>
            <button
              className={`px-btn px-btn-sm ${profile.llm_precision_mode ? 'px-btn-jade' : ''}`}
              onClick={() => {
                playSfx('click', profile.sfx_volume);
                onUpdate({ llm_precision_mode: !profile.llm_precision_mode });
              }}
            >
              {profile.llm_precision_mode ? t(lang, '已开启', 'ON') : t(lang, '关闭', 'OFF')}
            </button>
          </div>

          {/* Unified Per-Character Cantonese Voicebank Info & Preview */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontWeight: 800 }}>
                {t(lang, '分角色粤语人声库（单轨防叠播 · 音色锁定）', 'Unified 10-Cast Cantonese Voicebank')}
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                {t(lang, '10 位角色独立粤语声线，统一以生成音频为准、单声道播放不叠音', '10 unique character voices, strictly monophonic with zero overlap')}
              </div>
            </div>
            <button
              className="px-btn px-btn-sm px-btn-jade"
              onClick={() =>
                playManagedVoiceAudio(
                  '/game-assets/audio/voicebank/npc_mama/quote_npc_mama.mp3',
                  Math.max(0.4, profile.sfx_volume),
                  { force: true }
                )
              }
            >
              <PixelIcon name="speaker" size={14} />
              {t(lang, '试听粤语', 'Preview')}
            </button>
          </div>

          {/* 8-bit BGM Slider */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, marginBottom: 4 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <PixelIcon name="music" size={16} />
                {t(lang, '8-bit 场景背景音乐', '8-bit Scene BGM')}
              </span>
              <span>{Math.round(profile.bgm_volume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={profile.bgm_volume}
              onChange={(e) => {
                const v = Number(e.target.value);
                onUpdate({ bgm_volume: v });
                bgm8bit.setVolume(v);
                if (v > 0 && !bgm8bit.isPlaying()) bgm8bit.start();
              }}
              style={{ width: '100%' }}
            />
          </div>

          {/* BUG-02: SFX & Voice Volume Slider with Live Preview Sound! */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, marginBottom: 4 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <PixelIcon name="speaker" size={16} />
                {t(lang, '音效与粤语人声音量（拖动实时试听）', 'SFX & Voice Volume (Live Preview)')}
              </span>
              <span>{Math.round(profile.sfx_volume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={profile.sfx_volume}
              onChange={(e) => handleSfxVolumeChange(Number(e.target.value))}
              style={{ width: '100%' }}
            />
          </div>
        </div>

        {/* BUG-02: Mic Check with Stop -> Replay My Recording! */}
        <div className="px-card" style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <PixelIcon name="mic" size={18} />
              {t(lang, '麦克风检测：试着说句「唔该」', 'Mic Check: Say "M-goi"')}
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                className={`px-btn px-btn-sm ${recording ? 'px-btn-danger' : 'px-btn-primary'}`}
                onClick={handleMicToggle}
              >
                {recording ? t(lang, '停止检测', 'Stop') : t(lang, '开始测麦', 'Test Mic')}
              </button>
              {!recording && recordedUrl && (
                <button
                  className={`px-btn px-btn-sm ${replayingMic ? 'px-btn-jade' : ''}`}
                  onClick={handleReplayMic}
                >
                  <PixelIcon name="speaker" size={14} />
                  {replayingMic ? t(lang, '停止回放', 'Stop Replay') : t(lang, '重播录音', 'Replay Mic')}
                </button>
              )}
            </div>
          </div>
          <div className="meter-track">
            <div className="meter-fill" style={{ width: `${Math.round(rms * 100)}%` }} />
          </div>
          {!recording && recordedUrl && (
            <div style={{ fontSize: 12, color: 'var(--jade-dark)', fontWeight: 700, marginTop: 6 }}>
              {t(lang, '已录好测试音频，点击「重播录音」即可回听麦克风是否清晰合适！', 'Test clip recorded! Click "Replay Mic" to check clarity & volume.')}
            </div>
          )}
          {micError && <div style={{ color: 'var(--red-alert)', fontSize: 12, marginTop: 6 }}>{micError}</div>}
        </div>

        {/* Local Cantonese Fallback Model Status */}
        {modelStatus && (
          <div className="px-card" style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <PixelIcon name="mic" size={18} />
                {t(lang, '本地粤语声学模型（微调 Jev）', 'Local Cantonese Model (Fine-Tuned Jev)')}
              </span>
              {modelStatus.ready || modelStatus.files_ready ? (
                <span style={{ fontSize: 12, fontWeight: 900, color: 'var(--jade-dark)' }}>
                  {t(lang, '✓ 已就绪', '✓ Ready')}
                </span>
              ) : (
                onOpenModelDownload && (
                  <button
                    type="button"
                    className="px-btn px-btn-sm px-btn-primary"
                    onClick={() => {
                      playSfx('click', profile.sfx_volume);
                      onClose();
                      onOpenModelDownload();
                    }}
                  >
                    {t(lang, '下载 / 续传模型', 'Download / Resume Model')}
                  </button>
                )
              )}
            </div>
            <div style={{ fontSize: 12, color: modelStatus.ready || modelStatus.files_ready ? 'var(--jade-dark)' : '#9b2219', marginTop: 6, lineHeight: 1.5 }}>
              {modelStatus.ready || modelStatus.files_ready
                ? t(
                    lang,
                    '已检测到可用本地微调 Qwen-Audio-3.1-Jev-Tiny 模型，可提供完整的粤语发音与空耳判断能力。',
                    'Local fine-tuned Qwen-Audio-3.1-Jev-Tiny model is active for full pronunciation & mishear scoring.'
                  )
                : t(
                    lang,
                    '当前未下载本地粤语模型（已跳过），可能对粤语判断能力有所损耗；随时可点击右侧按钮从 HF 续传下载。',
                    'Local model not downloaded yet (skipped). Cantonese pronunciation accuracy may be reduced; resume anytime.'
                  )}
            </div>
          </div>
        )}

        {/* Save Code Export/Import + Reset */}
        <div className="px-card" style={{ display: 'grid', gap: 8 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="px-btn px-btn-sm" onClick={handleCopyCode}>
              {t(lang, '复制存档码', 'Copy Save Code')}
            </button>
            <button
              className="px-btn px-btn-sm px-btn-danger"
              onClick={() => {
                if (window.confirm(t(lang, '确定清空当前进度与双图鉴记录吗？', 'Reset all progress?'))) {
                  onReset();
                }
              }}
            >
              {t(lang, '重置进度', 'Reset Progress')}
            </button>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={t(lang, '粘贴存档码以恢复...', 'Paste save code...')}
              style={{ flex: 1, padding: '6px 8px', border: '2px solid var(--wood-dark)' }}
            />
            <button className="px-btn px-btn-sm" onClick={handleImportCode}>
              {t(lang, '导入', 'Load')}
            </button>
          </div>
          {copyMsg && <div style={{ fontSize: 12, color: 'var(--jade-dark)', fontWeight: 700 }}>{copyMsg}</div>}
        </div>
      </div>
    </div>
  );
};
