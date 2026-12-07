import React, { useCallback, useEffect, useState } from 'react';
import {
  AchievementDef,
  ChapterConfig,
  ChaptersPayload,
  DialogueCutscene,
  LangCode,
  LiuState,
  PlayerProfile,
  RoleMode,
  ScreenId,
} from './types';
import {
  createDefaultProfile,
  isChapterUnlocked,
  loadProfile,
  saveProfile,
  saveRolePreference,
  shouldShowIntro,
} from './state/profile';
import { fetchChapters, fetchJevModelStatus, IS_STATIC_TRIAL, JevModelStatusPayload } from './api/client';
import { playManagedVoiceAudio, playSfx, setActiveVoiceLang, stopAllVoiceAudio } from './audio/sfx';
import { bgm8bit, BgmTheme } from './audio/bgm8bit';
import { PixelIcon } from './components/PixelIcon';
import { LiuAvatar } from './components/LiuAvatar';
import { InterlockingPixelCorners, LingnanFruitDecor } from './components/LingnanOrnament';
import { FrameAmbientDecor } from './components/FrameAmbientDecor';
import { SettingsModal } from './components/SettingsModal';
import { TutorialModal } from './components/TutorialModal';
import { CodexScreen } from './pages/CodexScreen';
import { ChapterRunSummary, GameplayScreen } from './pages/GameplayScreen';
import { MarketChapter2 } from './components/MarketChapter2';
import { HerbalChapter3 } from './components/HerbalChapter3';
import { CousinFeastModal } from './components/CousinFeastModal';
import { CousinKtvEncore } from './components/CousinKtvEncore';
import { EncoreScreen } from './pages/EncoreScreen';
import { GalleryScreen } from './pages/GalleryScreen';
import { ShopScreen } from './pages/ShopScreen';
import { WardrobeItem } from './data/wardrobe';
import { ZhihuTipCollectPill } from './components/ZhihuTipCollectPill';
import { ModelBootstrapOverlay } from './components/ModelBootstrapOverlay';
import { t } from './i18n/text';

const ACHIEVEMENT_CG_FALLBACK: Record<string, string> = {
  ACH_01: '/game-assets/cg/cg_ach01_giant_scallion.jpg',
  ACH_02: '/game-assets/cg/cg_ach02_dimsum_ritual.jpg',
  ACH_03: '/game-assets/cg/cg_ach03_dark_potion.jpg',
  ACH_04: '/game-assets/cg/cg_ach04_comedy_king.jpg',
  ACH_05: '/game-assets/cg/cg_ach05_clutch_rescue.jpg',
  ACH_06: '/game-assets/cg/cg_ach06_sweet_talker.jpg',
  ACH_07: '/game-assets/cg/cg_ach07_cheat_scholar.jpg',
  ACH_08: '/game-assets/cg/cg_ach08_culture_scholar.jpg',
  ACH_09: '/game-assets/cg/cg_ach09_budget_master.jpg',
  ACH_10: '/game-assets/cg/cg_ach10_retention_master.jpg',
  ACH_11: '/game-assets/cg/cg_ach11_sunset_keeper.jpg',
  ACH_12: '/game-assets/cg/cg_ach12_mandarin_assassin.jpg',
  ACH_13: '/game-assets/cg/cg_ach13_flawless_master.jpg',
  ACH_14: '/game-assets/cg/cg_ach14_iron_stomach.jpg',
  ACH_15: '/game-assets/cg/cg_ach15_canton_sage.jpg',
};

const DEFAULT_INTRO: DialogueCutscene[] = [
  {
    speaker_id: 'npc_mama',
    speaker_name_zh: '西关阿妈',
    speaker_name_en: 'Auntie Mei',
    portrait_url: '/game-assets/sprites/npc/npc_mama.png',
    text_zh: '欢迎来到广州西关！今日你带住刘看山，就当返咗自己屋企，由朝吃到晚啦！',
    text_en: "Welcome to Xiguan, Guangzhou! Make yourself at home with Liu—we're eating from dawn till dusk!",
  },
  {
    speaker_id: 'liu_unsure',
    speaker_name_zh: '刘看山',
    speaker_name_en: 'Liu Kanshan',
    portrait_url: '/game-assets/sprites/liu/liu_unsure.png',
    text_zh: '唔……点解阿妈讲嘅粤语我听得明又听唔明？我唔系要饿肚仔挂？',
    text_en: "Uh... I feel like I half-understand Mom's Cantonese! Am I gonna go hungry?!",
  },
  {
    speaker_id: 'npc_mama',
    speaker_name_zh: '西关阿妈',
    speaker_name_en: 'Xiguan Mom',
    portrait_url: '/game-assets/sprites/npc/npc_mama.png',
    text_zh: '唔使惊！早上帮阿妈看早茶楼，中午跟阿妈逛街市买煲汤料，下午去阿爷凉茶铺看店——用粤语指挥就行！',
    text_en: "Don't worry! Morning dim sum with Mom, noon soup-shopping, afternoon herbal tea with Grandpa!",
  },
];

export default function App() {
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  setActiveVoiceLang(profile.lang);
  const [data, setData] = useState<ChaptersPayload | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [screen, setScreen] = useState<ScreenId>('title');
  const [activeChapterId, setActiveChapterId] = useState<string>('ch1_dimsum');
  const [lastSummary, setLastSummary] = useState<ChapterRunSummary | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [introStep, setIntroStep] = useState(0);
  const [toastAch, setToastAch] = useState<AchievementDef | null>(null);
  const [coinPopKey, setCoinPopKey] = useState<number>(0);

  const addCoins = useCallback((delta: number) => {
    if (!delta || delta <= 0) return;
    setProfile((prev) => {
      const next: PlayerProfile = {
        ...prev,
        coins: (prev.coins || 0) + delta,
      };
      saveProfile(next);
      return next;
    });
    setCoinPopKey(Date.now());
  }, []);
  const [bgmOn, setBgmOn] = useState<boolean>(() => loadProfile().bgm_volume > 0);
  const [steamerFrame, setSteamerFrame] = useState<1 | 2 | 3>(1);
  const [openCodexCardId, setOpenCodexCardId] = useState<string | null>(null);
  const [zoomAchCg, setZoomAchCg] = useState<{ url: string; title: string } | null>(null);
  const [showCousinFeast, setShowCousinFeast] = useState(false);
  const [modelOverlayOpen, setModelOverlayOpen] = useState(!IS_STATIC_TRIAL);
  const [modelStatus, setModelStatus] = useState<JevModelStatusPayload | null>(null);

  const lang = profile.lang;

  const resolveBgmTheme = useCallback((scr: ScreenId, chId: string): BgmTheme => {
    if (scr === 'encore') return 'encore';
    if (scr === 'play') {
      if (chId === 'ch1_dimsum') return 'ch1';
      if (chId === 'ch2_market') return 'ch2';
      return 'ch3';
    }
    return 'title';
  }, []);

  // BUG-03: Stop any stray character voice audio BEFORE entering a new screen/chapter (via cleanup!),
  // so the newly mounted chapter's first dialogue useEffect is NEVER killed by parent App's effect!
  useEffect(() => {
    return () => {
      stopAllVoiceAudio();
    };
  }, [screen, activeChapterId]);

  // Sync exclusive scene BGM on screen/chapter/volume changes without killing active dialogue voice
  useEffect(() => {
    if (screen === 'ktv_encore') {
      bgm8bit.stop();
      return;
    }
    const targetTheme = resolveBgmTheme(screen, activeChapterId);
    bgm8bit.setVolume(profile.bgm_volume);
    if (bgmOn && profile.bgm_volume > 0) {
      bgm8bit.setTheme(targetTheme);
      if (!bgm8bit.isPlaying()) {
        bgm8bit.start(targetTheme);
      }
    } else {
      bgm8bit.stop();
    }
  }, [screen, activeChapterId, bgmOn, profile.bgm_volume, resolveBgmTheme]);

  // Resume BGM seamlessly on first user click if browser blocked initial autoplay
  useEffect(() => {
    const unlock = () => {
      if (bgmOn && profile.bgm_volume > 0 && !bgm8bit.isPlaying()) {
        bgm8bit.setVolume(profile.bgm_volume);
        bgm8bit.start(resolveBgmTheme(screen, activeChapterId));
      }
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, [bgmOn, profile.bgm_volume, screen, activeChapterId, resolveBgmTheme]);

  // BUG-15: Cycle 3 authorized concept-art Liu Kanshan poses (02_liu_kanshan_sheet.jpg: idle / success / proud)
  const TITLE_LIU_POSES = [
    '/game-assets/sprites/liu/liu_idle.png',
    '/game-assets/sprites/liu/liu_success.png',
    '/game-assets/sprites/liu/liu_proud.png',
  ];
  useEffect(() => {
    if (screen !== 'title') return;
    let idx = 0;
    const timer = window.setInterval(() => {
      idx = (idx + 1) % 3;
      setSteamerFrame((idx + 1) as 1 | 2 | 3);
    }, 1600);
    return () => window.clearInterval(timer);
  }, [screen]);

  const updateProfile = useCallback((patch: Partial<PlayerProfile>) => {
    setProfile((prev) => {
      const next = { ...prev, ...patch };
      saveProfile(next);
      return next;
    });
  }, []);

  const cycleLang = () => {
    const order: LangCode[] = ['zh-CN', 'en-US', 'bilingual'];
    const next = order[(order.indexOf(profile.lang) + 1) % order.length];
    playSfx('click', profile.sfx_volume);
    updateProfile({ lang: next });
  };

  const handleSwitchRole = useCallback((nextRole: RoleMode) => {
    saveRolePreference(nextRole);
    stopAllVoiceAudio();
    if (nextRole === 'ephemeral') {
      // One-time ephemeral account resets cleanly to fresh first-login state (intro_seen: false!)
      setProfile((prev) => ({
        ...createDefaultProfile(undefined, 'ephemeral'),
        lang: prev.lang,
        bgm_volume: prev.bgm_volume,
        sfx_volume: prev.sfx_volume,
        fallback_mode: prev.fallback_mode,
      }));
      setIntroStep(0);
      setScreen('title');
      return;
    }
    const loaded = loadProfile();
    setProfile({ ...loaded, role: nextRole });
  }, []);

  const toggleBgm = () => {
    if (bgmOn) {
      bgm8bit.stop();
      setBgmOn(false);
    } else {
      const vol = profile.bgm_volume > 0 ? profile.bgm_volume : 0.35;
      if (profile.bgm_volume <= 0) updateProfile({ bgm_volume: vol });
      bgm8bit.setVolume(vol);
      bgm8bit.start(resolveBgmTheme(screen, activeChapterId));
      setBgmOn(true);
    }
  };

  const unlockAchievement = useCallback(
    (achId: string) => {
      setProfile((prev) => {
        if (prev.unlocked_achievements.includes(achId)) return prev;
        const next = {
          ...prev,
          unlocked_achievements: [...prev.unlocked_achievements, achId],
        };
        saveProfile(next);
        const def = data?.achievements.find((a) => a.achievement_id === achId) || null;
        if (def) {
          playSfx('achievement', prev.sfx_volume);
          setToastAch(def);
          window.setTimeout(
            () => setToastAch((curr) => (curr?.achievement_id === achId ? null : curr)),
            3500
          );
        }
        return next;
      });
    },
    [data]
  );

  const checkEncyclopediaAchievement = useCallback(
    (nextProfile: PlayerProfile) => {
      if (nextProfile.learned_cards.length >= 15 && nextProfile.met_npcs.length >= 8) {
        window.setTimeout(() => unlockAchievement('ACH_15'), 300);
      }
    },
    [unlockAchievement]
  );

  const recordLearnedCards = useCallback(
    (cardIds: string[]) => {
      setProfile((prev) => {
        const merged = Array.from(new Set([...prev.learned_cards, ...cardIds]));
        if (merged.length === prev.learned_cards.length) return prev;
        const next = { ...prev, learned_cards: merged };
        saveProfile(next);
        checkEncyclopediaAchievement(next);
        return next;
      });
    },
    [checkEncyclopediaAchievement]
  );

  const recordHeardCard = useCallback(
    (cardId: string) => {
      setProfile((prev) => {
        if (prev.heard_cards.includes(cardId)) return prev;
        const next = { ...prev, heard_cards: [...prev.heard_cards, cardId] };
        saveProfile(next);
        checkEncyclopediaAchievement(next);
        return next;
      });
    },
    [checkEncyclopediaAchievement]
  );

  const recordMetNpc = useCallback(
    (npcId: string) => {
      if (!npcId || !npcId.startsWith('npc_')) return;
      setProfile((prev) => {
        if (prev.met_npcs.includes(npcId)) return prev;
        const next = { ...prev, met_npcs: [...prev.met_npcs, npcId] };
        saveProfile(next);
        checkEncyclopediaAchievement(next);
        return next;
      });
    },
    [checkEncyclopediaAchievement]
  );

  const recordMishear = useCallback(
    (cardId: string) => {
      setProfile((prev) => {
        const merged = Array.from(new Set([...prev.mishear_history, cardId]));
        const next = { ...prev, mishear_history: merged };
        saveProfile(next);
        if (merged.length >= 3) {
          window.setTimeout(() => unlockAchievement('ACH_04'), 400);
        }
        if (merged.length >= 6) {
          window.setTimeout(() => unlockAchievement('ACH_12'), 650);
        }
        return next;
      });
    },
    [unlockAchievement]
  );

  const recordCollectedZhihuTip = useCallback(
    (tipId: string) => {
      if (!tipId) return;
      setProfile((prev) => {
        const cur = prev.collected_zhihu_tips || [];
        if (cur.includes(tipId)) return prev;
        const next: PlayerProfile = {
          ...prev,
          collected_zhihu_tips: [...cur, tipId],
        };
        saveProfile(next);
        return next;
      });
      unlockAchievement('ACH_08');
    },
    [unlockAchievement]
  );

  const buyWardrobeItem = useCallback((item: WardrobeItem): boolean => {
    let success = false;
    setProfile((prev) => {
      if (prev.owned_wardrobe.includes(item.id)) {
        success = true;
        return prev;
      }
      if (prev.role !== 'developer' && prev.coins < item.price) {
        success = false;
        return prev;
      }
      success = true;
      const next: PlayerProfile = {
        ...prev,
        coins: prev.role === 'developer' ? prev.coins : Math.max(0, prev.coins - item.price),
        owned_wardrobe: [...prev.owned_wardrobe, item.id],
      };
      saveProfile(next);
      return next;
    });
    return success;
  }, []);

  const equipWardrobeItem = useCallback((slot: 'outfit' | 'hat', itemId: string | null) => {
    setProfile((prev) => {
      const next: PlayerProfile = {
        ...prev,
        equipped_outfit: slot === 'outfit' ? itemId : prev.equipped_outfit,
        equipped_hat: slot === 'hat' ? itemId : prev.equipped_hat,
      };
      saveProfile(next);
      return next;
    });
  }, []);

  useEffect(() => {
    fetchChapters(profile.player_id)
      .then((payload) => {
        setData(payload);
        if (payload.chapters.length > 0) {
          setActiveChapterId(payload.chapters[0].chapter_id);
        }
      })
      .catch((err) => setLoadErr(err instanceof Error ? err.message : String(err)));
  }, [profile.player_id]);

  const chapters: ChapterConfig[] = data?.chapters || [];
  const chapterIds = chapters.map((c) => c.chapter_id);
  const activeChapter = chapters.find((c) => c.chapter_id === activeChapterId) || chapters[0];
  const introPanels = data?.host_family_intro?.length ? data.host_family_intro : DEFAULT_INTRO;

  const sfxVolRef = React.useRef(profile.sfx_volume);
  sfxVolRef.current = profile.sfx_volume;
  const activeIntroAudioUrl = screen === 'intro' ? introPanels[introStep]?.audio_url || '' : '';

  // Auto-play Cantonese voice ONCE per Host Family Intro step (never double-fires on volume/profile change!)
  useEffect(() => {
    if (screen !== 'intro') return;
    if (activeIntroAudioUrl) {
      playManagedVoiceAudio(activeIntroAudioUrl, sfxVolRef.current);
    } else {
      stopAllVoiceAudio();
    }
  }, [screen, introStep, activeIntroAudioUrl]);

  const handleStartClick = () => {
    playSfx('click', profile.sfx_volume);
    if (shouldShowIntro(profile)) {
      setIntroStep(0);
      setScreen('intro');
    } else {
      setScreen('chapters');
    }
  };

  const handleSkipIntro = () => {
    playSfx('click', profile.sfx_volume);
    updateProfile({ intro_seen: true });
    setScreen('chapters');
  };

  const handleCloseTutorial = () => {
    setTutorialOpen(false);
  };

  const handleEnterChapter = (ch: ChapterConfig) => {
    playSfx('click', profile.sfx_volume);
    setActiveChapterId(ch.chapter_id);
    setScreen('play');
  };

  const handleChapterFinished = (summary: ChapterRunSummary) => {
    setLastSummary(summary);
    let shouldTriggerCousinFeast = false;
    setProfile((prev) => {
      const played = Array.from(new Set([...prev.played_chapters, summary.chapterId]));
      const flawless =
        summary.mishears.length === 0
          ? Array.from(new Set([...prev.flawless_chapters, summary.chapterId]))
          : prev.flawless_chapters;
      const chaos =
        summary.mishears.length > 0
          ? Array.from(new Set([...prev.chaos_chapters, summary.chapterId]))
          : prev.chaos_chapters;
      const best = {
        ...prev.best_stars,
        [summary.chapterId]: Math.max(prev.best_stars[summary.chapterId] || 0, summary.stars),
      };
      const newlyCooked =
        summary.chapterId === 'ch2_market' && summary.cookedDishes
          ? summary.cookedDishes.filter((d) => !d.isComfortBackup).map((d) => d.id)
          : [];
      const prevCooked = prev.cooked_recipes_history || [];
      const mergedCooked = Array.from(new Set([...prevCooked, ...newlyCooked]));
      if (summary.chapterId === 'ch2_market' && mergedCooked.length >= 5) {
        shouldTriggerCousinFeast = true;
      }
      const nextMet = shouldTriggerCousinFeast
        ? Array.from(new Set([...prev.met_npcs, 'npc_cousin_hao']))
        : prev.met_npcs;

      const next = {
        ...prev,
        played_chapters: played,
        flawless_chapters: flawless,
        chaos_chapters: chaos,
        best_stars: best,
        cooked_recipes_history: mergedCooked,
        met_npcs: nextMet,
      };
      saveProfile(next);
      if (
        chapterIds.length > 0 &&
        chapterIds.every((id) => flawless.includes(id) || (best[id] || 0) >= 2)
      ) {
        window.setTimeout(() => unlockAchievement('ACH_13'), 350);
      }
      if (shouldTriggerCousinFeast) {
        window.setTimeout(() => setShowCousinFeast(true), 220);
      }
      if (
        (chapterIds.length > 0 && chapterIds.every((id) => played.includes(id))) ||
        mergedCooked.length >= 5
      ) {
        window.setTimeout(() => unlockAchievement('ACH_14'), 450);
      }
      return next;
    });
    setScreen('result');
  };

  const allThreePlayed =
    chapterIds.length > 0 && chapterIds.every((id) => profile.played_chapters.includes(id));

  const sceneFrameClass =
    screen === 'play'
      ? activeChapterId === 'ch1_dimsum'
        ? 'scene-frame-ch1'
        : activeChapterId === 'ch2_market'
          ? 'scene-frame-ch2'
          : 'scene-frame-ch3'
      : '';

  return (
    <div className="game-shell">
      {/* Hidden Achievement Unlock Toast (Zero Emoji) */}
      {toastAch && (
        <div className="ach-toast">
          <PixelIcon name="trophy" size={32} />
          <div>
            <div style={{ fontSize: 12, fontWeight: 900, color: 'var(--wood-mid)' }}>
              {t(lang, '解锁隐藏成就！', 'HIDDEN ACHIEVEMENT!')}
            </div>
            <div style={{ fontSize: 18, fontWeight: 900 }}>
              {t(lang, toastAch.title_zh, toastAch.title_en)}
            </div>
          </div>
        </div>
      )}

      <div className="game-stage-anchor">
        {/* Scattered Codex Dim Sum, Herbal Tea & Twinkling Pixel Stars Flanking the Game Frame */}
        <FrameAmbientDecor screen={screen} activeChapterId={activeChapterId} />

        <div className={`game-frame ${sceneFrameClass}`.trim()}>
          {/* Global Mini Header on non-gameplay screens (ZERO Emojis) */}
          {screen !== 'play' && (
            <div className="hud-bar">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className="hud-pill">
                  <PixelIcon name="liu_mini" size={22} alt="Liu" />
                  {t(lang, '揾食广东：刘看山的一天', 'Canton Bite: A Day with Liu')}
                </span>
                <span style={{ fontSize: 12, opacity: 0.9 }}>ID: {profile.player_id}</span>
                {profile.role === 'developer' && <span className="dev-badge">DEV</span>}
                {profile.role === 'ephemeral' && (
                  <span className="dev-badge" style={{ background: '#ffe8cc', color: '#7a3b00' }}>
                    {t(lang, '一次性账号', 'TEMP')}
                  </span>
                )}
                <span key={coinPopKey} className={`coin-hud-pill ${coinPopKey > 0 ? 'coin-pop' : ''}`}>
                  <PixelIcon name="coin" size={18} />
                  {profile.coins || 0}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  className={`px-btn px-btn-sm ${bgmOn ? 'px-btn-primary' : ''}`}
                  onClick={toggleBgm}
                  title="8-bit BGM"
                >
                  <PixelIcon name="music" size={15} />
                  {bgmOn ? 'ON' : 'OFF'}
                </button>
                <button className="px-btn px-btn-sm" onClick={cycleLang}>
                  {lang === 'zh-CN' ? '简中' : lang === 'en-US' ? 'EN' : '双语'}
                </button>
                <button
                  className="px-btn px-btn-sm"
                  onClick={() => {
                    playSfx('click', profile.sfx_volume);
                    setTutorialOpen(true);
                  }}
                >
                  <PixelIcon name="note" size={15} />
                  {t(lang, '新手教程', 'Guide')}
                </button>
                <button className="px-btn px-btn-sm" onClick={() => setSettingsOpen(true)}>
                  <PixelIcon name="settings" size={15} />
                  {t(lang, '设置', 'Settings')}
                </button>
              </div>
            </div>
          )}

          <div className="game-frame-body">

        {loadErr && (
          <div style={{ padding: 24, color: 'var(--red-alert)', fontWeight: 800 }}>
            后端加载失败：{loadErr}
          </div>
        )}

        {/* 1. TITLE SCREEN (BUG-01: Crisp Steamer Liu 3-Frame Animation + Floral Pixel Title Logo & 2x2 Layout!) */}
        {screen === 'title' && data && (
          <div
            className="pixel-img"
            style={{
              padding: '14px 24px 28px',
              textAlign: 'center',
              backgroundImage:
                'linear-gradient(rgba(44,26,14,0.12), rgba(44,26,14,0.36)), url(/game-assets/sprites/bg/bg_ch1.jpg)',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              minHeight: 'min(740px, calc(100vh - 96px))',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {/* Authorized Liu Kanshan Mascot (wearing equipped Shop outfit & hat!) + Language-Aware Title Logo */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: 12 }}>
              <LiuAvatar
                pose={(['liu_idle', 'liu_success', 'liu_proud'] as const)[(steamerFrame - 1) % 3]}
                equippedOutfit={profile.equipped_outfit}
                equippedHat={profile.equipped_hat}
                height={132}
                className="anim-idle"
                style={{
                  marginBottom: -10,
                  position: 'relative',
                  zIndex: 2,
                  filter: 'drop-shadow(0 5px 0 rgba(44,26,14,0.38))',
                }}
              />
              {lang === 'en-US' ? (
                <img
                  src="/game-assets/ui/title_logo_en.png?v=1"
                  alt={data.game_title_en}
                  className="pixel-img"
                  style={{
                    width: 'min(460px, 92%)',
                    height: 'auto',
                    objectFit: 'contain',
                    position: 'relative',
                    zIndex: 3,
                    filter: 'drop-shadow(0 6px 0 rgba(36,22,12,0.42))',
                  }}
                />
              ) : (
                <>
                  <img
                    src="/game-assets/ui/title_logo.png?v=2"
                    alt={data.game_title_zh}
                    className="pixel-img"
                    style={{
                      width: 'min(450px, 92%)',
                      height: 'auto',
                      objectFit: 'contain',
                      position: 'relative',
                      zIndex: 3,
                      filter: 'drop-shadow(0 6px 0 rgba(36,22,12,0.42))',
                    }}
                  />
                  {lang === 'bilingual' && (
                    <div
                      style={{
                        marginTop: 6,
                        background: 'linear-gradient(180deg, #1b654e 0%, #154c3b 100%)',
                        color: '#ffea9c',
                        border: '3px solid #f4c44e',
                        outline: '3px solid var(--wood-dark)',
                        padding: '4px 18px',
                        fontWeight: 900,
                        fontSize: 12,
                        letterSpacing: 1.5,
                        boxShadow: '0 4px 0 rgba(36,22,12,0.4)',
                      }}
                    >
                      CANTON BITE — A DAY WITH LIU
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Interlocking Lingnan Pixel Menu Panel decorated with Lychee & Longan Corner Sprites */}
            <div
              className="cover-menu-panel"
              style={{
                width: 'min(520px, 96%)',
                marginTop: 6,
              }}
            >
              <InterlockingPixelCorners color="#e7b552" accent="#154c3b" size={20} inset={7} />
              <LingnanFruitDecor
                slots={[
                  { corner: 'tl', variant: 'lychee_tl', size: 78, offsetX: -32, offsetY: -32 },
                  { corner: 'tr', variant: 'longan_tr', size: 74, offsetX: -30, offsetY: -30 },
                  { corner: 'bl', variant: 'longan_bl', size: 70, offsetX: -28, offsetY: -26 },
                  { corner: 'br', variant: 'lychee_br', size: 74, offsetX: -28, offsetY: -26 },
                ]}
              />

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(170px, 1fr))',
                  gap: 11,
                  justifyContent: 'center',
                  position: 'relative',
                  zIndex: 8,
                }}
              >
                <button
                  className="px-btn px-btn-primary"
                  style={{
                    gridColumn: '1 / -1',
                    fontSize: 18,
                    padding: '11px 20px',
                  }}
                  onClick={handleStartClick}
                >
                  <PixelIcon name="play" size={20} />
                  {t(lang, '开始游戏', 'Start Game')}
                </button>
                <button
                  className="px-btn px-btn-jade"
                  onClick={() => {
                    playSfx('click', profile.sfx_volume);
                    setScreen('shop');
                  }}
                >
                  <PixelIcon name="coin" size={18} />
                  {t(lang, '换装商店', 'Wardrobe Shop')}
                </button>
                <button
                  className="px-btn px-btn-jade"
                  onClick={() => {
                    playSfx('click', profile.sfx_volume);
                    setScreen('codex');
                  }}
                >
                  <PixelIcon name="codex" size={18} />
                  {t(lang, '图鉴', 'Codex')}
                </button>
                <button
                  className="px-btn px-btn-jade"
                  onClick={() => {
                    playSfx('click', profile.sfx_volume);
                    setScreen('gallery');
                  }}
                >
                  <PixelIcon name="codex" size={18} />
                  {t(lang, '美术馆', 'Gallery')}
                </button>
                <button
                  className="px-btn px-btn-jade"
                  onClick={() => {
                    playSfx('click', profile.sfx_volume);
                    setScreen('achievements');
                  }}
                >
                  <PixelIcon name="trophy" size={18} />
                  {t(lang, '隐藏成就', 'Achievements')}
                </button>
                <button
                  className="px-btn px-btn-jade"
                  style={{ gridColumn: '1 / -1' }}
                  onClick={() => {
                    playSfx('click', profile.sfx_volume);
                    setSettingsOpen(true);
                  }}
                >
                  <PixelIcon name="settings" size={18} />
                  {t(lang, '设置', 'Settings')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 2. HOST FAMILY INTRO (Full-Bleed 16:9 Scene Background + Bottom VN Portrait Dialogue!) */}
        {screen === 'intro' && (
          <div
            className="stage-viewport pixel-img stage-bg-transition"
            style={{
              backgroundImage: `url(${introPanels[introStep].image_url || '/game-assets/sprites/bg/bg_ch1.jpg'})`,
              minHeight: 480,
              maxHeight: 560,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              padding: 18,
            }}
          >
            <div className="stage-overlay-dim" />
            <div style={{ position: 'relative', zIndex: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="hud-pill">
                {t(
                  lang,
                  `序幕：初来广州西关 (${introStep + 1}/${introPanels.length})`,
                  `Prologue: Xiguan (${introStep + 1}/${introPanels.length})`
                )}
              </span>
              <button className="px-btn px-btn-sm" onClick={handleSkipIntro}>
                {t(lang, '跳过序幕 »', 'Skip »')}
              </button>
            </div>

            <div className="rpg-dialogue-wrap-bottom rpg-customer-enter" key={`intro-${introStep}`} style={{ zIndex: 10 }}>
              {introPanels[introStep].speaker_id?.startsWith('liu') || introPanels[introStep].portrait_url.includes('/sprites/liu/') ? (
                <LiuAvatar
                  pose={
                    (['liu_idle', 'liu_listen', 'liu_success', 'liu_unsure', 'liu_panic', 'liu_proud'].find((p) =>
                      introPanels[introStep].portrait_url.includes(p)
                    ) as LiuState) || 'liu_unsure'
                  }
                  equippedOutfit={profile.equipped_outfit}
                  equippedHat={profile.equipped_hat}
                  height={162}
                  className="rpg-bust-stand-lg rpg-bust-waiting"
                  alt={introPanels[introStep].speaker_name_zh}
                />
              ) : (
                <img
                  src={`${introPanels[introStep].portrait_url}${introPanels[introStep].portrait_url.includes('?') ? '' : '?v=kairo3'}`}
                  alt={introPanels[introStep].speaker_name_zh}
                  className="pixel-img rpg-bust-stand-lg rpg-bust-waiting"
                />
              )}
              <div className="rpg-dialogue-box-story">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8, flexWrap: 'wrap' }}>
                  <span className="rpg-speaker-tag">
                    {t(lang, introPanels[introStep].speaker_name_zh, introPanels[introStep].speaker_name_en)}
                  </span>
                  {introPanels[introStep].audio_url && (
                    <button
                      className="px-btn px-btn-sm"
                      onClick={() => playManagedVoiceAudio(introPanels[introStep].audio_url!, profile.sfx_volume, { force: true })}
                    >
                      <PixelIcon name="speaker" size={14} />
                      {t(lang, '重听', 'Replay')}
                    </button>
                  )}
                </div>
                <p style={{ fontSize: 18, fontWeight: 800, lineHeight: 1.65, margin: '0 0 14px', whiteSpace: 'pre-line' }}>
                  {introPanels[introStep].is_cantonese_speaker
                    ? lang === 'zh-CN'
                      ? introPanels[introStep].text_zh
                      : `${introPanels[introStep].text_zh}\n${introPanels[introStep].text_en}`
                    : t(lang, introPanels[introStep].text_zh, introPanels[introStep].text_en, '\n')}
                </p>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <div>
                    <ZhihuTipCollectPill
                      tipId="ZH_06"
                      collectedTips={profile.collected_zhihu_tips}
                      lang={lang}
                      sfxVolume={profile.sfx_volume}
                      onCollect={recordCollectedZhihuTip}
                      compact
                    />
                  </div>
                  {introStep < introPanels.length - 1 ? (
                    <button
                      className="px-btn px-btn-primary"
                      onClick={() => {
                        playSfx('click', profile.sfx_volume);
                        recordMetNpc(introPanels[introStep].speaker_id);
                        setIntroStep((s) => s + 1);
                      }}
                    >
                      {t(lang, '下一句 →', 'Next →')} ({introStep + 1}/{introPanels.length})
                    </button>
                  ) : (
                    <button
                      className="px-btn px-btn-jade"
                      onClick={() => {
                        introPanels.forEach((p) => recordMetNpc(p.speaker_id));
                        handleSkipIntro();
                      }}
                    >
                      {t(lang, '出发寻味 →', 'Begin the Day →')}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 3. CHAPTER SELECT SCREEN */}
        {screen === 'chapters' && (
          <div style={{ padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div>
                <h2 style={{ margin: 0 }}>
                  {t(lang, '今日行程，挑个时段出门揾食', 'Pick a Time of Day to Explore Canton')}
                </h2>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                  {profile.role === 'developer'
                    ? t(lang, '开发者模式：三幕自由选择，并支持一键拿下会话。', 'Developer Mode: All acts unlocked.')
                    : t(
                        lang,
                        '一般玩家渐进模式：玩完当前幕（不论输赢）即可重玩或进入下一幕。',
                        'Finish any act (win or chaos!) to unlock the next.'
                      )}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {profile.role === 'developer' && (
                  <>
                    <button
                      className="px-btn px-btn-sm px-btn-primary"
                      onClick={() => {
                        recordMetNpc('npc_cousin_hao');
                        setShowCousinFeast(true);
                      }}
                    >
                      <PixelIcon name="trophy" size={14} />
                      {t(lang, 'DEV 表哥满汉宴', 'DEV Cousin Feast')}
                    </button>
                    <button
                      className="px-btn px-btn-sm px-btn-jade"
                      onClick={() => {
                        recordMetNpc('npc_cousin_hao');
                        setScreen('ktv_encore');
                      }}
                    >
                      <PixelIcon name="music" size={14} />
                      {t(lang, 'DEV 复古 KTV 终章', 'DEV Retro KTV')}
                    </button>
                  </>
                )}
                <button className="px-btn px-btn-sm" onClick={() => setScreen('title')}>
                  ← {t(lang, '首页', 'Home')}
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
              {chapters.map((ch, idx) => {
                const unlocked = isChapterUnlocked(profile, ch.chapter_id, chapterIds);
                const played = profile.played_chapters.includes(ch.chapter_id);
                const bgThumb =
                  ch.lighting_stages?.[0] ||
                  ch.bg_url ||
                  `/game-assets/sprites/bg/bg_ch${idx + 1}.jpg`;
                return (
                  <div
                    key={ch.chapter_id}
                    className={`px-card ${unlocked ? '' : 'px-card-locked'}`}
                    style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
                  >
                    <div
                      className="pixel-img"
                      style={{
                        height: 135,
                        backgroundImage: `url(${bgThumb})`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                        border: '3px solid var(--wood-dark)',
                        position: 'relative',
                      }}
                    >
                      <span
                        className="hud-pill"
                        style={{ position: 'absolute', top: 6, left: 6, fontSize: 12 }}
                      >
                        {ch.time_label}
                      </span>
                      {played && (
                        <span className="dev-badge" style={{ position: 'absolute', top: 6, right: 6 }}>
                          {t(lang, '已体验', 'PLAYED')}
                        </span>
                      )}
                    </div>
                    <div style={{ fontWeight: 900, fontSize: 18 }}>
                      {t(lang, ch.title_zh, ch.title_en)}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--muted)', flex: 1 }}>
                      {t(lang, ch.subtitle_zh || '', ch.subtitle_en || '')}
                    </div>
                    <button
                      className={`px-btn ${unlocked ? 'px-btn-primary' : ''}`}
                      disabled={!unlocked}
                      onClick={() => handleEnterChapter(ch)}
                    >
                      {!unlocked && <PixelIcon name="lock" size={15} />}
                      {unlocked
                        ? played
                          ? t(lang, '再次逛逛', 'Visit Again')
                          : t(lang, '进入本幕 →', 'Enter Act →')
                        : t(lang, '玩过上一幕解锁', 'Play previous act first')}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 4. ACTIVE OPEN-INTERACTION GAMEPLAY (BUG-40: Dedicated 4-Stall Recipe Wet Market for Chapter 2!) */}
        {screen === 'play' && activeChapter && activeChapter.chapter_id === 'ch2_market' && (
          <MarketChapter2
            key={activeChapter.chapter_id}
            chapter={activeChapter}
            profile={profile}
            onFinish={handleChapterFinished}
            onExit={() => setScreen('chapters')}
            onReturnHome={() => {
              stopAllVoiceAudio();
              setScreen('title');
            }}
            onOpenSettings={() => setSettingsOpen(true)}
            onRecordLearnedCard={(id) => recordLearnedCards([id])}
            onRecordMetNpc={recordMetNpc}
            onUnlockAchievement={unlockAchievement}
            onRecordMishear={recordMishear}
            onAddCoins={addCoins}
            onCollectZhihuTip={recordCollectedZhihuTip}
          />
        )}

        {/* 4.2 CHAPTER 3: TCM PULSE-TAKING & FRESH-BREWED HERBAL TEA SHOP (BUG-41) */}
        {screen === 'play' && activeChapter && activeChapter.chapter_id === 'ch3_herbal' && (
          <HerbalChapter3
            key={activeChapter.chapter_id}
            chapter={activeChapter}
            profile={profile}
            onFinish={handleChapterFinished}
            onExit={() => setScreen('chapters')}
            onReturnHome={() => {
              stopAllVoiceAudio();
              setScreen('title');
            }}
            onOpenSettings={() => setSettingsOpen(true)}
            onRecordLearnedCard={(id) => recordLearnedCards([id])}
            onRecordMetNpc={recordMetNpc}
            onUnlockAchievement={unlockAchievement}
            onRecordMishear={recordMishear}
            onAddCoins={addCoins}
            onCollectZhihuTip={recordCollectedZhihuTip}
          />
        )}

        {screen === 'play' &&
          activeChapter &&
          activeChapter.chapter_id !== 'ch2_market' &&
          activeChapter.chapter_id !== 'ch3_herbal' && (
          <GameplayScreen
            key={activeChapter.chapter_id}
            chapter={activeChapter}
            allChapters={chapters}
            npcs={data?.npcs || []}
            profile={profile}
            onFinish={handleChapterFinished}
            onExit={() => setScreen('chapters')}
            onReturnHome={() => {
              stopAllVoiceAudio();
              setScreen('title');
            }}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenCodexCard={(cardId) => {
              recordLearnedCards([cardId]);
              setOpenCodexCardId(cardId);
              setScreen('codex');
            }}
            onRecordLearnedCard={(id) => recordLearnedCards([id])}
            onRecordHeardCard={recordHeardCard}
            onRecordMetNpc={recordMetNpc}
            onUnlockAchievement={unlockAchievement}
            onRecordMishear={recordMishear}
            onAddCoins={addCoins}
            onCollectZhihuTip={recordCollectedZhihuTip}
          />
        )}

        {/* 5. CHAPTER RESULT (Replay OR Next Chapter OR Encore Credits!) */}
        {screen === 'result' && activeChapter && lastSummary && (
          <div style={{ padding: 28, textAlign: 'center' }}>
            <LiuAvatar
              pose={lastSummary.stars >= 2 ? 'liu_proud' : 'liu_unsure'}
              equippedOutfit={profile.equipped_outfit}
              equippedHat={profile.equipped_hat}
              height={138}
            />
            <h2 style={{ margin: '8px 0 6px', fontSize: 24 }}>
              {t(lang, activeChapter.title_zh, activeChapter.title_en)}，{' '}
              {t(lang, '本时段收档啦！', 'Shift Complete!')}
            </h2>
            <p style={{ color: 'var(--muted)', fontWeight: 700, marginBottom: 16 }}>
              {t(
                lang,
                '无论刚才发生多少离谱空耳，下一时段已为你解锁！可以重玩触发更多彩蛋，或继续下一站。',
                'Next act is unlocked regardless of chaos! Replay for easter eggs or continue your Canton day.'
              )}
            </p>
            {/* BUG-48: Showcase all Cantonese dishes achieved from the Chapter 2 Wet Market right on the Settlement Screen! */}
            {lastSummary.cookedDishes && lastSummary.cookedDishes.length > 0 && (
              <div
                className="px-card"
                style={{
                  maxWidth: 680,
                  margin: '0 auto 18px',
                  background: 'linear-gradient(180deg, #fffdf5 0%, #fef3d4 100%)',
                  borderColor: 'var(--jade-dark)',
                  textAlign: 'left',
                }}
              >
                <div
                  style={{
                    fontWeight: 900,
                    fontSize: 18,
                    color: 'var(--jade-dark)',
                    marginBottom: 10,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <PixelIcon name="trophy" size={18} />
                  {lastSummary.cookedDishes.some((d) => d.isComfortBackup)
                    ? t(lang, '今晚西关餐桌：阿妈暖心加菜', "Tonight's Table: Mom's Warm Backup")
                    : t(
                        lang,
                        `今晚西关餐桌：午市做成 ${lastSummary.cookedDishes.length} 道菜`,
                        `Tonight's Canton Table: ${lastSummary.cookedDishes.length} Dishes Cooked`
                      )}
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                    gap: 10,
                  }}
                >
                  {lastSummary.cookedDishes.map((dish) => (
                    <div
                      key={dish.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: 10,
                        background: '#fffdf7',
                        border: '3px solid var(--wood-dark)',
                        boxShadow: '2px 2px 0 rgba(60,35,18,0.18)',
                      }}
                    >
                      <div
                        style={{
                          width: 72,
                          height: 72,
                          flexShrink: 0,
                          border: '2px solid var(--wood-light)',
                          background: '#fff5dc',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <img
                          src={dish.imageUrl}
                          alt={dish.nameZh}
                          className="pixel-img"
                          style={{ width: 64, height: 64, objectFit: 'contain' }}
                        />
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 900, fontSize: 18, color: 'var(--wood-dark)' }}>
                          {t(lang, dish.nameZh, dish.nameEn)}
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            fontWeight: 800,
                            color: 'var(--jade-dark)',
                            marginTop: 3,
                          }}
                        >
                          {t(lang, dish.rewardTitleZh, dish.rewardTitleEn)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                {activeChapter.chapter_id === 'ch2_market' && (
                  <div
                    style={{
                      marginTop: 12,
                      paddingTop: 10,
                      borderTop: '2px dashed var(--wood-light)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      flexWrap: 'wrap',
                    }}
                  >
                    <span style={{ fontSize: 12, fontWeight: 800, color: '#7a3400' }}>
                      {t(
                        lang,
                        `隐藏全席进度：累计达成 ${profile.cooked_recipes_history?.length || 0}/5 道广府名菜（全 5 道解锁「表哥阿豪」大圆桌蹭饭！）`,
                        `Grand Feast Progress: ${profile.cooked_recipes_history?.length || 0}/5 Dishes (Cook all 5 to invite Cousin Hao!)`
                      )}
                    </span>
                    {((profile.cooked_recipes_history?.length || 0) >= 5 || profile.role === 'developer') && (
                      <button
                        className="px-btn px-btn-sm px-btn-primary"
                        onClick={() => {
                          recordMetNpc('npc_cousin_hao');
                          setShowCousinFeast(true);
                        }}
                      >
                        <PixelIcon name="trophy" size={14} />
                        {(profile.cooked_recipes_history?.length || 0) >= 5
                          ? t(lang, '重温表哥阿豪满汉宴！', 'Replay Hao Feast!')
                          : t(lang, 'DEV 预览表哥阿豪满汉宴', 'DEV Preview Hao Feast')}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
            {lastSummary.mishears.length > 0 && (
              <div className="px-card" style={{ maxWidth: 500, margin: '0 auto 18px', textAlign: 'left' }}>
                <div style={{ fontWeight: 900, marginBottom: 6 }}>
                  {t(lang, '本幕爆笑空耳回顾：', 'Funniest Mishears:')}
                </div>
                {Array.from(new Set(lastSummary.mishears)).map((m, i) => (
                  <div key={i} style={{ fontSize: 12, marginBottom: 4 }}>
                    • {m}
                  </div>
                ))}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button
                className="px-btn"
                onClick={() => {
                  playSfx('click', profile.sfx_volume);
                  stopAllVoiceAudio();
                  setScreen('title');
                }}
              >
                ← {t(lang, '返回首页', 'Back to Home')}
              </button>
              <button className="px-btn" onClick={() => setScreen('play')}>
                {t(lang, '重玩本幕', 'Replay Act')}
              </button>
              <button className="px-btn" onClick={() => setScreen('codex')}>
                <PixelIcon name="codex" size={16} />
                {t(lang, '查看双图鉴', 'Dual Codex')}
              </button>
              {chapterIds.indexOf(activeChapter.chapter_id) < chapterIds.length - 1 ? (
                <button
                  className="px-btn px-btn-primary"
                  onClick={() => {
                    const nextCh = chapters[chapterIds.indexOf(activeChapter.chapter_id) + 1];
                    if (nextCh) handleEnterChapter(nextCh);
                  }}
                >
                  {t(lang, '进入下一幕 →', 'Next Act →')}
                </button>
              ) : (
                <button className="px-btn px-btn-jade" onClick={() => setScreen('ktv_encore')}>
                  <PixelIcon name="music" size={16} />
                  {t(lang, '表哥来接风 · 唱 K 后进入安可 →', 'Cousin KTV Finale & Encore →')}
                </button>
              )}
            </div>
          </div>
        )}

        {/* 5.5 PRE-ENCORE: COUSIN HAO WARM GREETING + RETRO GUANGDONG ROCK KTV FINALE */}
        {screen === 'ktv_encore' && (
          <CousinKtvEncore
            lang={lang}
            sfxVolume={profile.sfx_volume}
            equippedOutfit={profile.equipped_outfit}
            equippedHat={profile.equipped_hat}
            collectedZhihuTips={profile.collected_zhihu_tips}
            onCollectZhihuTip={recordCollectedZhihuTip}
            onMeetCousin={() => recordMetNpc('npc_cousin_hao')}
            onAddCoins={addCoins}
            onFinishToEncore={() => setScreen('encore')}
            onReturnHome={() => {
              stopAllVoiceAudio();
              setScreen('title');
            }}
          />
        )}

        {/* 6. ENCORE CANTONESE SCROLLING CREDITS */}
        {screen === 'encore' && (
          <EncoreScreen
            profile={profile}
            chapters={chapters}
            achievements={data?.achievements || []}
            credits={data?.encore_credits || []}
            onOpenCodex={() => {
              setOpenCodexCardId(null);
              setScreen('codex');
            }}
            onUnlockAchievement={unlockAchievement}
            onCollectZhihuTip={recordCollectedZhihuTip}
            onHome={() => setScreen('title')}
          />
        )}

        {/* 7. DUAL CODEX (Word Cards + Guangdong-HK-SZ Character Codex) */}
        {screen === 'codex' && (
          <CodexScreen
            chapters={chapters}
            npcs={data?.npcs || []}
            profile={profile}
            initialCardId={openCodexCardId}
            onBack={() => {
              setOpenCodexCardId(null);
              setScreen('title');
            }}
            onRecordHeardCard={recordHeardCard}
            onUnlockAchievement={unlockAchievement}
          />
        )}

        {/* 7.6 WARDROBE SHOP (10 Outfits + 10 Hats for Liu Kanshan!) */}
        {screen === 'shop' && (
          <ShopScreen
            profile={profile}
            onBuyItem={buyWardrobeItem}
            onEquipItem={equipWardrobeItem}
            onBack={() => setScreen('title')}
          />
        )}

        {/* 7.5 GALLERY MUSEUM (Stories, Mishear CGs, Concept Art, Soundtrack — standalone from Achievements!) */}
        {screen === 'gallery' && data && (
          <GalleryScreen
            profile={profile}
            npcs={data.npcs || []}
            chapters={data.chapters || []}
            onWatchIntro={() => {
              setIntroStep(0);
              setScreen('intro');
            }}
            onWatchEncore={() => setScreen('encore')}
            onBack={() => setScreen('title')}
          />
        )}

        {/* 8. STANDALONE HIDDEN ACHIEVEMENTS WALL */}
        {screen === 'achievements' && data && (
          <div style={{ padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h2 style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <PixelIcon name="trophy" size={24} />
                  {t(lang, '隐藏成就墙', 'Hidden Achievements')} ({profile.unlocked_achievements.length}/{data.achievements.length})
                </h2>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                  {t(lang, '探索街坊彩蛋、预算精算与离谱翻车都能解锁徽章与专属纪念事件 CG！', 'Unlock badges and special event CGs through clever combos and funny mishears!')}
                </div>
              </div>
              <button className="px-btn px-btn-sm" onClick={() => setScreen('title')}>
                ← {t(lang, '返回首页', 'Home')}
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 }}>
              {data.achievements.map((ach) => {
                const unlocked = profile.unlocked_achievements.includes(ach.achievement_id);
                const cgUrl = ach.cg_url || ACHIEVEMENT_CG_FALLBACK[ach.achievement_id] || null;
                const canViewCg = Boolean(cgUrl) && (unlocked || profile.role === 'developer');
                return (
                  <div
                    key={ach.achievement_id}
                    className={`px-card-antique ${unlocked ? '' : 'px-card-locked'}`}
                    style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
                  >
                    {cgUrl && (
                      <div
                        style={{
                          position: 'relative',
                          height: 126,
                          border: '2px solid var(--wood-dark)',
                          background: '#261a14',
                          overflow: 'hidden',
                          cursor: canViewCg ? 'pointer' : 'default',
                          marginBottom: 4,
                        }}
                        onClick={() => {
                          if (!canViewCg || !cgUrl) return;
                          playSfx('click', profile.sfx_volume);
                          setZoomAchCg({ url: cgUrl, title: t(lang, ach.title_zh, ach.title_en) });
                        }}
                      >
                        <img
                          src={cgUrl}
                          alt={ach.title_zh}
                          className="pixel-img"
                          style={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                            display: 'block',
                            filter: canViewCg ? 'none' : 'brightness(0.18) grayscale(0.85)',
                          }}
                        />
                        {!unlocked && (
                          <span
                            style={{
                              position: 'absolute',
                              top: 6,
                              right: 6,
                              background: 'rgba(36,22,12,0.82)',
                              color: '#ffde7a',
                              fontSize: 10,
                              fontWeight: 900,
                              padding: '2px 6px',
                            }}
                          >
                            {profile.role === 'developer' ? 'DEV' : t(lang, '未解锁', 'Locked')}
                          </span>
                        )}
                      </div>
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <PixelIcon name={unlocked ? 'trophy' : 'lock'} size={22} />
                      <div style={{ fontWeight: 900, fontSize: 15 }}>
                        {t(lang, ach.title_zh, ach.title_en)}
                      </div>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                      {unlocked || profile.role === 'developer'
                        ? t(lang, ach.desc_zh, ach.desc_en)
                        : t(lang, '？？？隐藏触发条件', '??? Hidden condition')}
                    </div>
                    {unlocked && (ach.comment_zh || ach.comment_en) && (
                      <div style={{ fontSize: 12, color: 'var(--jade-dark)', fontWeight: 700 }}>
                        「{t(lang, ach.comment_zh || '', ach.comment_en || '')}」
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {zoomAchCg && (
              <div className="modal-backdrop" onClick={() => setZoomAchCg(null)}>
                <div className="modal-box" style={{ maxWidth: 720, textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <strong>{zoomAchCg.title}</strong>
                    <button className="px-btn px-btn-sm" onClick={() => setZoomAchCg(null)}>
                      X
                    </button>
                  </div>
                  <img
                    src={zoomAchCg.url}
                    alt={zoomAchCg.title}
                    className="pixel-img"
                    style={{ width: '100%', maxHeight: 420, objectFit: 'contain', border: '3px solid var(--wood-dark)', background: '#fff9eb' }}
                  />
                </div>
              </div>
            )}
          </div>
        )}
          </div>
        </div>
      </div>

      {showCousinFeast && (
        <CousinFeastModal
          lang={lang}
          sfxVolume={profile.sfx_volume}
          equippedOutfit={profile.equipped_outfit}
          equippedHat={profile.equipped_hat}
          collectedZhihuTips={profile.collected_zhihu_tips}
          onCollectZhihuTip={recordCollectedZhihuTip}
          onClose={() => setShowCousinFeast(false)}
        />
      )}

      <TutorialModal
        open={tutorialOpen}
        lang={lang}
        sfxVolume={profile.sfx_volume}
        equippedOutfit={profile.equipped_outfit}
        equippedHat={profile.equipped_hat}
        onClose={handleCloseTutorial}
      />

      {settingsOpen && (
        <SettingsModal
          profile={profile}
          modelStatus={modelStatus}
          onOpenModelDownload={() => {
            fetchJevModelStatus(profile.player_id)
              .then((fresh) => {
                setModelStatus(fresh);
                setModelOverlayOpen(true);
              })
              .catch(() => {
                setModelOverlayOpen(true);
              });
          }}
          onUpdate={updateProfile}
          onSwitchRole={handleSwitchRole}
          onReset={() => {
            const fresh = createDefaultProfile(
              profile.role === 'ephemeral' ? undefined : profile.player_id,
              profile.role
            );
            saveProfile(fresh);
            setProfile(fresh);
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {modelOverlayOpen && (
        <ModelBootstrapOverlay
          playerId={profile.player_id}
          lang={lang}
          sfxVolume={profile.sfx_volume}
          equippedOutfit={profile.equipped_outfit}
          equippedHat={profile.equipped_hat}
          initialStatus={modelStatus}
          onContinue={(nextStatus) => {
            if (nextStatus) setModelStatus(nextStatus);
            setModelOverlayOpen(false);
          }}
          onForceSkip={(nextStatus) => {
            if (nextStatus) setModelStatus(nextStatus);
            setModelOverlayOpen(false);
          }}
        />
      )}
    </div>
  );
}
