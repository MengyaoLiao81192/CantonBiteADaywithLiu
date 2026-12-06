import React, { useEffect, useState } from 'react';
import { ChapterConfig, NpcProfile, PlayerProfile } from '../types';
import { bgm8bit, BgmTheme } from '../audio/bgm8bit';
import { playSfx, stopAllVoiceAudio } from '../audio/sfx';
import { PixelIcon } from '../components/PixelIcon';
import { MishearCgCutscene } from '../components/MishearCgCutscene';
import { MISHEAR_CG_LIST, MishearCgScene } from '../data/mishearCgs';
import { t } from '../i18n/text';

interface Props {
  profile: PlayerProfile;
  npcs: NpcProfile[];
  chapters?: ChapterConfig[];
  onWatchIntro: () => void;
  onWatchEncore: () => void;
  onBack: () => void;
}

const SCENE_CGS = [
  { url: '/game-assets/sprites/bg/bg_ch1.jpg', zh: '清晨 · 西关茶楼满洲花窗', en: 'Morning · Xiguan Dim Sum House' },
  { url: '/game-assets/sprites/bg/bg_ch2_meat.jpg', zh: '午市 · 明哥猪肉烧腊档', en: 'Noon · Bro Ming Roast Meat Stall' },
  { url: '/game-assets/sprites/bg/bg_ch2_veg.jpg', zh: '午市 · 芳姐新鲜菜档', en: 'Noon · Auntie Fang Veggie Stall' },
  { url: '/game-assets/sprites/bg/bg_ch3_afternoon.jpg', zh: '午后 · 阿爷百子柜凉茶铺', en: 'Afternoon · Herbal Tea Shop' },
  { url: '/game-assets/sprites/bg/bg_ch3_sunset.jpg', zh: '黄昏 · 橘金夕阳煎药时刻', en: 'Sunset · Golden Hour Brewing' },
  { url: '/game-assets/sprites/bg/bg_ch3_dusk.jpg', zh: '暮色 · 晚灯初上老街夜色', en: 'Dusk · Twilight Old Street' },
];

const LIU_POSES = [
  { url: '/game-assets/sprites/liu/liu_idle.png', zh: '待机' },
  { url: '/game-assets/sprites/liu/liu_listen.png', zh: '侧耳倾听' },
  { url: '/game-assets/sprites/liu/liu_success.png', zh: '地道冒星' },
  { url: '/game-assets/sprites/liu/liu_unsure.png', zh: '半生不熟' },
  { url: '/game-assets/sprites/liu/liu_panic.png', zh: '空耳翻车' },
  { url: '/game-assets/sprites/liu/liu_proud.png', zh: '得意举笼' },
];

const BGM_ALBUM: Array<{ scene: BgmTheme; zh: string; en: string; noteZh: string }> = [
  { scene: 'title', zh: '01 · 揾食广东主题曲', en: '01 · Canton Bite Main Theme', noteZh: '明快 F 大调 · 西关晨光' },
  { scene: 'ch1', zh: '02 · 一盅两件叹早茶', en: '02 · Morning Dim Sum', noteZh: '轻快 G 大调 · 茶楼点心车' },
  { scene: 'ch2', zh: '03 · 街市讲价进行曲', en: '03 · Wet Market Bargain March', noteZh: '活力 C 大调 · 热闹午市' },
  { scene: 'ch3', zh: '04 · 午后百子柜慢熬', en: '04 · Herbal Shop Afternoon', noteZh: '温暖 D 大调 · 砂锅细火' },
  { scene: 'encore', zh: '05 · 寻味广东安可曲', en: '05 · Canton Encore Finale', noteZh: '欢庆 G 大调 · 尾声圆舞' },
];

const CHAPTER_LABELS: Record<MishearCgScene['chapterId'], { zh: string; en: string }> = {
  ch1_dimsum: { zh: '第 1 幕 · 早茶', en: 'Act 1 · Dim Sum' },
  ch2_market: { zh: '第 2 幕 · 街市', en: 'Act 2 · Market' },
  ch3_herbal: { zh: '第 3 幕 · 凉茶', en: 'Act 3 · Herbal' },
};

export const GalleryScreen: React.FC<Props> = ({
  profile,
  npcs,
  onWatchIntro,
  onWatchEncore,
  onBack,
}) => {
  const lang = profile.lang;
  const isDev = profile.role === 'developer';
  const recordedMishearCount = MISHEAR_CG_LIST.filter((s) =>
    profile.mishear_history.includes(s.cardId)
  ).length;
  const [tab, setTab] = useState<'stories' | 'mishear' | 'art' | 'music'>('stories');
  const [mishearFilter, setMishearFilter] = useState<'all' | MishearCgScene['chapterId']>('all');
  const [playingTrack, setPlayingTrack] = useState<BgmTheme | null>(null);
  const [zoomImg, setZoomImg] = useState<{ url: string; title: string } | null>(null);
  const [replayMishearId, setReplayMishearId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      stopAllVoiceAudio();
    };
  }, []);

  const handlePlayTrack = (scene: BgmTheme) => {
    playSfx('click', profile.sfx_volume);
    if (playingTrack === scene) {
      bgm8bit.stop();
      setPlayingTrack(null);
      return;
    }
    bgm8bit.setVolume(Math.max(0.25, profile.bgm_volume || 0.35));
    bgm8bit.start(scene);
    setPlayingTrack(scene);
  };

  const filteredMishearCgs =
    mishearFilter === 'all'
      ? MISHEAR_CG_LIST
      : MISHEAR_CG_LIST.filter((s) => s.chapterId === mishearFilter);

  return (
    <div style={{ padding: 18 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
          marginBottom: 14,
        }}
      >
        <h2 style={{ margin: 0, fontSize: 24, display: 'flex', alignItems: 'center', gap: 8 }}>
          <PixelIcon name="codex" size={24} />
          {t(lang, '美术馆 · 剧情 × 空耳 CG × 设定 × 原声', 'Gallery · Stories × Mishear CGs × Art × Music')}
        </h2>
        <button
          className="px-btn px-btn-sm"
          onClick={() => {
            playSfx('click', profile.sfx_volume);
            onBack();
          }}
        >
          ← {t(lang, '返回首页', 'Home')}
        </button>
      </div>

      {/* 4 Clean Gallery Tabs (Achievements moved out to its own standalone hall!) */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        <button
          className={`px-btn px-btn-sm ${tab === 'stories' ? 'px-btn-jade' : ''}`}
          onClick={() => {
            playSfx('click', profile.sfx_volume);
            setTab('stories');
          }}
        >
          <PixelIcon name="person" size={16} />
          {t(lang, '剧情回放', 'Story Replay')}
        </button>
        <button
          className={`px-btn px-btn-sm ${tab === 'mishear' ? 'px-btn-jade' : ''}`}
          onClick={() => {
            playSfx('click', profile.sfx_volume);
            setTab('mishear');
          }}
        >
          <PixelIcon name="play" size={16} />
          {t(lang, '空耳翻车 CG', 'Mishear CGs')} ({recordedMishearCount}/{MISHEAR_CG_LIST.length})
        </button>
        <button
          className={`px-btn px-btn-sm ${tab === 'art' ? 'px-btn-jade' : ''}`}
          onClick={() => {
            playSfx('click', profile.sfx_volume);
            setTab('art');
          }}
        >
          <PixelIcon name="codex" size={16} />
          {t(lang, '场景与角色设定', 'Art & Sprites')}
        </button>
        <button
          className={`px-btn px-btn-sm ${tab === 'music' ? 'px-btn-jade' : ''}`}
          onClick={() => {
            playSfx('click', profile.sfx_volume);
            setTab('music');
          }}
        >
          <PixelIcon name="music" size={16} />
          {t(lang, '原声音乐盒', 'Soundtrack')}
        </button>
      </div>

      {/* TAB 1: STORIES (Opening & Encore Credits) */}
      {tab === 'stories' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 14 }}>
          <div className="px-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div
              className="pixel-img"
              style={{
                height: 155,
                backgroundImage: 'url(/game-assets/sprites/bg/bg_ch1.jpg)',
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                border: '3px solid var(--wood-dark)',
              }}
            />
            <div style={{ fontWeight: 900, fontSize: 18 }}>
              {t(lang, '开场剧情 · 初来广州西关', 'Opening · Arriving in Xiguan')}
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)', flex: 1 }}>
              {t(lang, '重温入住西关寄宿家庭、与刘看山开启一日粤语寻味之旅的序幕。', 'Replay the opening story arriving at the Cantonese host family with Liu Kanshan.')}
            </div>
            <button className="px-btn px-btn-primary" onClick={onWatchIntro}>
              <PixelIcon name="play" size={16} />
              {t(lang, '播放开场剧情', 'Watch Opening')}
            </button>
          </div>

          <div className="px-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div
              className="pixel-img"
              style={{
                height: 155,
                backgroundImage: 'url(/game-assets/sprites/bg/bg_ch3_dusk.jpg)',
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                border: '3px solid var(--wood-dark)',
              }}
            />
            <div style={{ fontWeight: 900, fontSize: 18 }}>
              {t(lang, '结语安可 · 滚屏与纪念海报工坊', 'Encore Finale · Credits & Poster Studio')}
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)', flex: 1 }}>
              {t(lang, '欣赏完整粤语安可滚动结语，并在结束后自由定制多种风格的寻味纪念海报。', 'Watch the full Cantonese Encore credits and customize your souvenir poster.')}
            </div>
            <button className="px-btn px-btn-jade" onClick={onWatchEncore}>
              <PixelIcon name="music" size={16} />
              {t(lang, '播放安可与定制海报', 'Watch Encore & Poster')}
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: DEDICATED MISHEAR CG ARCHIVE (Records every triggered mishear CG across all 3 acts!) */}
      {tab === 'mishear' && (
        <div className="px-card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
              marginBottom: 12,
            }}
          >
            <div>
              <div style={{ fontWeight: 900, fontSize: 18 }}>
                {t(
                  lang,
                  `爆笑空耳翻车 CG 收录馆（已触发收录 ${recordedMishearCount}/${MISHEAR_CG_LIST.length}）`,
                  `Hilarious Mishear CG Archive (Recorded ${recordedMishearCount}/${MISHEAR_CG_LIST.length})`
                )}
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3 }}>
                {t(
                  lang,
                  '在关卡中触发空耳名场面后将自动收录于此，随时可重温带配音与对话的完整 CG 演出！',
                  'Triggered mishear cutscenes are automatically recorded here—click any unlocked CG to replay with full voice & dialogue!'
                )}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(
                [
                  { id: 'all', zh: '全部 (15)', en: 'All (15)' },
                  { id: 'ch1_dimsum', zh: '第 1 幕 · 早茶', en: 'Act 1' },
                  { id: 'ch2_market', zh: '第 2 幕 · 街市', en: 'Act 2' },
                  { id: 'ch3_herbal', zh: '第 3 幕 · 凉茶', en: 'Act 3' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  className={`px-btn px-btn-sm ${mishearFilter === f.id ? 'px-btn-primary' : ''}`}
                  style={{ fontSize: 12, padding: '4px 9px' }}
                  onClick={() => {
                    playSfx('click', profile.sfx_volume);
                    setMishearFilter(f.id);
                  }}
                >
                  {t(lang, f.zh, f.en)}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(225px, 1fr))', gap: 12 }}>
            {filteredMishearCgs.map((scene) => {
              const recorded = profile.mishear_history.includes(scene.cardId);
              const canView = recorded || isDev;
              const chLabel = CHAPTER_LABELS[scene.chapterId];
              return (
                <div
                  key={scene.cardId}
                  style={{
                    cursor: canView ? 'pointer' : 'default',
                    border: `3px solid ${recorded ? 'var(--jade-dark)' : 'var(--wood-dark)'}`,
                    background: '#fffdf7',
                    opacity: canView ? 1 : 0.72,
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                  onClick={() => {
                    if (!canView) return;
                    playSfx('click', profile.sfx_volume);
                    setReplayMishearId(scene.cardId);
                  }}
                >
                  <div style={{ position: 'relative', height: 124, background: '#261a14', overflow: 'hidden' }}>
                    <img
                      src={scene.cgUrl}
                      alt={scene.mishearGagZh}
                      className="pixel-img"
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        display: 'block',
                        filter: canView ? 'none' : 'brightness(0.18) grayscale(0.85)',
                      }}
                    />
                    <span
                      style={{
                        position: 'absolute',
                        top: 6,
                        left: 6,
                        background: 'rgba(36, 22, 12, 0.82)',
                        color: '#fff6e2',
                        fontSize: 12,
                        fontWeight: 800,
                        padding: '2px 6px',
                      }}
                    >
                      {t(lang, chLabel.zh, chLabel.en)}
                    </span>
                    {recorded ? (
                      <span
                        style={{
                          position: 'absolute',
                          top: 6,
                          right: 6,
                          background: '#1f7a58',
                          color: '#fff',
                          fontSize: 12,
                          fontWeight: 900,
                          padding: '2px 6px',
                        }}
                      >
                        ✓ {t(lang, '已收录', 'Recorded')}
                      </span>
                    ) : isDev ? (
                      <span
                        style={{
                          position: 'absolute',
                          top: 6,
                          right: 6,
                          background: '#b25b14',
                          color: '#fff',
                          fontSize: 12,
                          fontWeight: 900,
                          padding: '2px 6px',
                        }}
                      >
                        DEV
                      </span>
                    ) : (
                      <div
                        style={{
                          position: 'absolute',
                          inset: 0,
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 4,
                          color: '#ffde7a',
                          fontSize: 12,
                          fontWeight: 900,
                        }}
                      >
                        <PixelIcon name="lock" size={20} />
                        <span>{t(lang, '关卡中触发空耳收录', 'Trigger Mishear in Act')}</span>
                      </div>
                    )}
                  </div>

                  <div style={{ padding: '8px 10px', flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ fontSize: 12, fontWeight: 900, color: 'var(--wood-dark)' }}>
                      {canView
                        ? t(lang, scene.mishearGagZh, scene.mishearGagEn)
                        : `${scene.wordYue} → ???`}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>
                      {scene.wordYue} ({scene.jyutping})
                    </div>
                    {canView && (
                      <div style={{ display: 'flex', gap: 6, marginTop: 'auto', paddingTop: 2 }}>
                        <button
                          className="px-btn px-btn-sm px-btn-primary"
                          style={{ flex: 1, fontSize: 12, padding: '4px 6px' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            playSfx('click', profile.sfx_volume);
                            setReplayMishearId(scene.cardId);
                          }}
                        >
                          ▶ {t(lang, '重温剧情', 'Replay')}
                        </button>
                        <button
                          className="px-btn px-btn-sm"
                          style={{ fontSize: 12, padding: '4px 8px' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            playSfx('click', profile.sfx_volume);
                            setZoomImg({
                              url: scene.cgUrl,
                              title: `${t(lang, scene.mishearGagZh, scene.mishearGagEn)} · ${scene.wordYue} (${scene.jyutping})`,
                            });
                          }}
                        >
                          {t(lang, '原图', 'Art')}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: CONCEPT ART, SCENE CGs & KAIROSOFT BUSTS */}
      {tab === 'art' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="px-card">
            <div style={{ fontWeight: 900, fontSize: 18, marginBottom: 10 }}>
              {t(lang, '场景像素 CG（点击放大）', 'Scene Pixel CGs (Click to Zoom)')}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
              {SCENE_CGS.map((cg) => (
                <div
                  key={cg.url}
                  style={{ cursor: 'pointer', border: '3px solid var(--wood-dark)', background: '#fffdf7' }}
                  onClick={() => setZoomImg({ url: cg.url, title: t(lang, cg.zh, cg.en) })}
                >
                  <img
                    src={cg.url}
                    alt={cg.zh}
                    className="pixel-img"
                    style={{ width: '100%', height: 118, objectFit: 'cover', display: 'block' }}
                  />
                  <div style={{ padding: '6px 8px', fontSize: 12, fontWeight: 800 }}>
                    {t(lang, cg.zh, cg.en)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="px-card">
            <div style={{ fontWeight: 900, fontSize: 18, marginBottom: 10 }}>
              {t(lang, '刘看山六态像素定妆设定', 'Liu Kanshan 6-Pose Sprite Sheet')}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 10 }}>
              {LIU_POSES.map((p) => (
                <div
                  key={p.url}
                  style={{
                    textAlign: 'center',
                    padding: 8,
                    background: '#fffdf7',
                    border: '2px solid var(--wood-light)',
                    cursor: 'pointer',
                  }}
                  onClick={() => setZoomImg({ url: p.url, title: `刘看山 · ${p.zh}` })}
                >
                  <img src={p.url} alt={p.zh} className="pixel-img" style={{ width: 82, height: 82, objectFit: 'contain' }} />
                  <div style={{ fontSize: 12, fontWeight: 800, marginTop: 4 }}>{p.zh}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="px-card">
            <div style={{ fontWeight: 900, fontSize: 18, marginBottom: 10 }}>
              {t(lang, '开罗像素风角色半身立绘集', 'Kairosoft-Style Character Busts')}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(128px, 1fr))', gap: 10 }}>
              <div
                style={{ textAlign: 'center', padding: 8, background: '#fffdf7', border: '2px solid var(--wood-light)', cursor: 'pointer' }}
                onClick={() => setZoomImg({ url: '/game-assets/sprites/npc/npc_player.png?v=kairo3', title: t(lang, '我', 'Me') })}
              >
                <img src="/game-assets/sprites/npc/npc_player.png?v=kairo3" alt="Player" className="pixel-img" style={{ width: 86, height: 86, objectFit: 'contain' }} />
                <div style={{ fontSize: 12, fontWeight: 800, marginTop: 4 }}>{t(lang, '我', 'Me')}</div>
              </div>
              {[...npcs]
                .sort((a, b) =>
                  a.npc_id === 'npc_cousin_hao' ? 1 : b.npc_id === 'npc_cousin_hao' ? -1 : 0
                )
                .map((n) => (
                <div
                  key={n.npc_id}
                  style={{ textAlign: 'center', padding: 8, background: '#fffdf7', border: '2px solid var(--wood-light)', cursor: 'pointer' }}
                  onClick={() => setZoomImg({ url: `${n.portrait_url}?v=sz6`, title: t(lang, n.name_zh, n.name_en) })}
                >
                  <img src={`${n.portrait_url}?v=sz6`} alt={n.name_zh} className="pixel-img" style={{ width: 86, height: 86, objectFit: 'contain' }} />
                  <div style={{ fontSize: 12, fontWeight: 800, marginTop: 4 }}>{t(lang, n.name_zh, n.name_en)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: 8-BIT SOUNDTRACK JUKEBOX */}
      {tab === 'music' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {BGM_ALBUM.map((tr) => {
            const active = playingTrack === tr.scene;
            return (
              <div
                key={tr.scene}
                className="px-card"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                  background: active ? '#edf9f2' : '#fffdf7',
                  borderColor: active ? 'var(--jade-dark)' : 'var(--wood-dark)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <PixelIcon name="music" size={22} />
                  <div>
                    <div style={{ fontWeight: 900, fontSize: 18 }}>{t(lang, tr.zh, tr.en)}</div>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>{tr.noteZh}</div>
                  </div>
                </div>
                <button
                  className={`px-btn px-btn-sm ${active ? 'px-btn-danger' : 'px-btn-primary'}`}
                  onClick={() => handlePlayTrack(tr.scene)}
                >
                  {active ? t(lang, '停止', 'Stop') : t(lang, '试听', 'Play')}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Lightbox Zoom Modal */}
      {zoomImg && (
        <div className="modal-backdrop" onClick={() => setZoomImg(null)}>
          <div className="modal-box" style={{ maxWidth: 720, textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong>{zoomImg.title}</strong>
              <button className="px-btn px-btn-sm" onClick={() => setZoomImg(null)}>
                X
              </button>
            </div>
            <img
              src={zoomImg.url}
              alt={zoomImg.title}
              className="pixel-img"
              style={{ width: '100%', maxHeight: 420, objectFit: 'contain', border: '3px solid var(--wood-dark)', background: '#fff9eb' }}
            />
          </div>
        </div>
      )}
      {replayMishearId && (
        <MishearCgCutscene
          cardId={replayMishearId}
          lang={lang}
          sfxVolume={profile.sfx_volume}
          equippedOutfit={profile.equipped_outfit}
          equippedHat={profile.equipped_hat}
          onClose={() => setReplayMishearId(null)}
        />
      )}
    </div>
  );
};
