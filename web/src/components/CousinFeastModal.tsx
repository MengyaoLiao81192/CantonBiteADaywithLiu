import React, { useEffect, useRef, useState } from 'react';
import { LangCode } from '../types';
import { LiuAvatar } from './LiuAvatar';
import { PixelIcon } from './PixelIcon';
import { ZhihuTipCollectPill } from './ZhihuTipCollectPill';
import { playManagedVoiceAudio, playSfx, stopAllVoiceAudio } from '../audio/sfx';
import { t } from '../i18n/text';

export interface TravelSpotCard {
  id: string;
  cityZh: string;
  cityEn: string;
  landmarkZh: string;
  landmarkEn: string;
  foodZh: string;
  foodEn: string;
  imageUrl: string;
  audioUrl: string;
  pitchYue: string;
  pitchEn: string;
  cultureNoteZh: string;
  cultureNoteEn: string;
}

const GUANGDONG_TRAVEL_SPOTS: TravelSpotCard[] = [
  {
    id: 'chaoshan',
    cityZh: '潮州 · 汕头',
    cityEn: 'Chaozhou & Shantou',
    landmarkZh: '潮州古城 · 广济桥',
    landmarkEn: 'Guangji Bridge & Ancient Town',
    foodZh: '潮汕鲜切牛肉火锅',
    foodEn: 'Chaoshan Fresh-Cut Beef Hotpot',
    imageUrl: '/game-assets/cg/travel/travel_chaoshan.jpg',
    audioUrl: '/game-assets/audio/voicebank/npc_cousin_hao/travel_chaoshan.mp3',
    pitchYue:
      '第一站必去潮州古城行广济桥！夜晚睇完灯光秀，即刻冲去打边炉食潮汕鲜切牛肉火锅——吊龙、匙柄、手打牛丸蘸沙茶酱，鲜到眉毛都跳起！',
    pitchEn:
      'First stop: Chaozhou Guangji Bridge! Right after the lantern show, dive into fresh-cut Chaoshan beef hotpot with satay dipping sauce!',
    cultureNoteZh: '潮汕牛肉讲究「牛不离水、鲜而不隔」，按部位细分吊龙、匙柄、五花趾，清汤涮八秒配沙茶酱最绝！',
    cultureNoteEn: 'Sliced within hours of arrival—marbled cuts swished for 8 seconds in clear beef bone broth with satay sauce.',
  },
  {
    id: 'zhongshan',
    cityZh: '中山 · 石岐',
    cityEn: 'Zhongshan · Shiqi',
    landmarkZh: '孙文西路南洋骑楼老街',
    landmarkEn: 'Sunwen West Qilou Arcade Street',
    foodZh: '中山石岐红烧乳鸽',
    foodEn: 'Crispy Shiqi Roasted Squab',
    imageUrl: '/game-assets/cg/travel/travel_zhongshan.jpg',
    audioUrl: '/game-assets/audio/voicebank/npc_cousin_hao/travel_zhongshan.mp3',
    pitchYue:
      '第二站去中山孙文西路行南洋骑楼老街，一定要手撕一只刚出炉嘅石岐红烧乳鸽！玻璃脆皮一口爆汁，连骨头都香到吮手指！',
    pitchEn:
      'Second stop: Zhongshan pastel Qilou streets for freshly roasted Shiqi Squab—glass-crispy skin bursting with savory juice!',
    cultureNoteZh: '百年石岐名菜：体大肉嫩、先卤后挂脆皮水风干炸制，讲究趁热手撕、一口爆汁。',
    cultureNoteEn: 'Century-old Zhongshan icon: marinated, air-glazed, and flash-fried for paper-thin crispy skin.',
  },
  {
    id: 'shunde',
    cityZh: '佛山 · 顺德',
    cityEn: 'Foshan · Shunde',
    landmarkZh: '广东四大名园 · 清晖园',
    landmarkEn: 'Qinghui Classical Lingnan Garden',
    foodZh: '顺德双皮奶 & 捞鱼生',
    foodEn: 'Shunde Double-Skin Milk & Fish Sashimi',
    imageUrl: '/game-assets/cg/travel/travel_shunde.jpg',
    audioUrl: '/game-assets/audio/voicebank/npc_cousin_hao/travel_shunde.mp3',
    pitchYue:
      '再去顺德清晖园逛岭南名园！世界美食之都唔系浪得虚名，行完园饮碗双皮奶、捞碟晶莹顺德鱼生同毋米粥，老广都羡慕死你！',
    pitchEn:
      'Next up: Shunde Qinghui Garden! UNESCO City of Gastronomy—stroll the garden, then feast on Double-Skin Milk and Shunde fish sashimi!',
    cultureNoteZh: '「食在广州，厨出凤城」：水牛奶凝出双层奶皮香滑浓郁，顺德鱼生讲究薄如蝉翼、「捞起」讨个风生水起好意头！',
    cultureNoteEn: 'Water-buffalo Double-Skin Milk & gossamer-thin sashimi tossed high ("Lou Hei") for good fortune!',
  },
  {
    id: 'kaiping',
    cityZh: '江门 · 开平',
    cityEn: 'Jiangmen · Kaiping',
    landmarkZh: '世界遗产 · 开平碉楼稻田',
    landmarkEn: 'UNESCO Kaiping Diaolou Watchtowers',
    foodZh: '开平瓦煲黄鳝饭',
    foodEn: 'Kaiping Claypot Shredded Eel Rice',
    imageUrl: '/game-assets/cg/travel/travel_kaiping.jpg',
    audioUrl: '/game-assets/audio/voicebank/npc_cousin_hao/travel_kaiping.mp3',
    pitchYue:
      '仲有江门开平碉楼同佛山祖庙！睇完中西合璧嘅金色稻田碉楼，再煲一窝焦香金黄嘅开平瓦煲黄鳝饭，呢趟广东先叫真系圆梦！',
    pitchEn:
      'And UNESCO Kaiping Diaolou watchtowers amid golden rice paddies—paired with sizzling Claypot Shredded Eel Rice!',
    cultureNoteZh: '中西合璧华侨碉楼矗立金色稻田间，配上丝苗米与本地黄鳝手撕现煲的瓦煲黄鳝饭，焦香锅巴绝配！',
    cultureNoteEn: 'East-meets-West heritage watchtowers paired with fragrant claypot rice & crisp golden socarrat crust.',
  },
];

interface FeastStep {
  speaker: 'cousin' | 'liu' | 'player';
  textZh: string;
  textEn: string;
  audioUrl?: string;
  spotIdx?: number;
}

const FEAST_SCRIPT: FeastStep[] = [
  {
    speaker: 'cousin',
    textZh: '哈哈！老远就闻到阿妈屋企阵老火汤香啦！听说你哋今日喺街市扫晒五道广府拿手菜，表哥点可以唔嚟痴餐呀！',
    textEn: 'Haha! I smelled the old-fire soup from down the alley! Heard you cooked all 5 classic Cantonese dishes—I had to crash dinner!',
    audioUrl: '/game-assets/audio/voicebank/npc_cousin_hao/feast_intro.mp3',
  },
  {
    speaker: 'liu',
    textZh: '哇！快看这满满一大圆桌！老火汤、清蒸鲈鱼、客家酿豆腐、鱼头豆腐汤、白灼菜心，阿妈还加了脆皮烧鹅、白切鸡和腊味煲仔饭！',
    textEn: 'Whoa! Look at this grand round table—all 5 of our dishes plus Roast Goose, White-Cut Chicken, and Claypot Rice!',
    audioUrl: '/game-assets/audio/voicebank/npc_liu/sfx_liu_happy.mp3',
  },
  {
    speaker: 'cousin',
    textZh: '哗，成张西关大圆台摆到满满当当！你哋喺广州玩得开唔开心呀？听表哥讲，既然嚟到广东，唔好急住走，多住几日跟表哥周边去揾食先至抵呀！',
    textEn: 'What a spread! Having fun in Guangzhou? Listen to Cousin Hao—stay a few extra days and let me take you on a Guangdong food tour!',
    audioUrl: '/game-assets/audio/voicebank/npc_cousin_hao/feast_ask.mp3',
  },
  {
    speaker: 'cousin',
    textZh: GUANGDONG_TRAVEL_SPOTS[0].pitchYue,
    textEn: GUANGDONG_TRAVEL_SPOTS[0].pitchEn,
    audioUrl: GUANGDONG_TRAVEL_SPOTS[0].audioUrl,
    spotIdx: 0,
  },
  {
    speaker: 'cousin',
    textZh: GUANGDONG_TRAVEL_SPOTS[1].pitchYue,
    textEn: GUANGDONG_TRAVEL_SPOTS[1].pitchEn,
    audioUrl: GUANGDONG_TRAVEL_SPOTS[1].audioUrl,
    spotIdx: 1,
  },
  {
    speaker: 'cousin',
    textZh: GUANGDONG_TRAVEL_SPOTS[2].pitchYue,
    textEn: GUANGDONG_TRAVEL_SPOTS[2].pitchEn,
    audioUrl: GUANGDONG_TRAVEL_SPOTS[2].audioUrl,
    spotIdx: 2,
  },
  {
    speaker: 'cousin',
    textZh: GUANGDONG_TRAVEL_SPOTS[3].pitchYue,
    textEn: GUANGDONG_TRAVEL_SPOTS[3].pitchEn,
    audioUrl: GUANGDONG_TRAVEL_SPOTS[3].audioUrl,
    spotIdx: 3,
  },
  {
    speaker: 'player',
    textZh: '听表哥讲到口水都流出来啦！我们先干了这碗老火汤，下午再去帮阿爷看凉茶铺，晚上还要跟表哥约 KTV 呢！',
    textEn: 'My mouth is watering already! Let us finish this feast, help Grandpa at the herbal shop this afternoon, and hit KTV tonight!',
    audioUrl: '/game-assets/audio/voicebank/npc_player/sfx_player_reassure.mp3',
  },
];

interface Props {
  lang: LangCode;
  sfxVolume: number;
  equippedOutfit?: string | null;
  equippedHat?: string | null;
  collectedZhihuTips?: string[];
  onCollectZhihuTip?: (tipId: string) => void;
  onClose: () => void;
}

export const CousinFeastModal: React.FC<Props> = ({
  lang,
  sfxVolume,
  equippedOutfit,
  equippedHat,
  collectedZhihuTips,
  onCollectZhihuTip,
  onClose,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [pinnedSpotIdx, setPinnedSpotIdx] = useState<number | null>(null);
  const volRef = useRef(sfxVolume);
  volRef.current = sfxVolume;

  const current = FEAST_SCRIPT[Math.min(stepIdx, FEAST_SCRIPT.length - 1)];
  const activeSpotIdx = pinnedSpotIdx !== null ? pinnedSpotIdx : current.spotIdx ?? null;
  const activeSpot = activeSpotIdx !== null ? GUANGDONG_TRAVEL_SPOTS[activeSpotIdx] : null;
  const isLast = stepIdx >= FEAST_SCRIPT.length - 1;

  useEffect(() => {
    setPinnedSpotIdx(null);
    if (current.audioUrl) {
      playManagedVoiceAudio(current.audioUrl, volRef.current, { force: true });
    }
  }, [stepIdx, current.audioUrl]);

  useEffect(() => {
    return () => {
      stopAllVoiceAudio();
    };
  }, []);

  const handleNext = () => {
    playSfx('click', volRef.current);
    if (!isLast) {
      setStepIdx((i) => i + 1);
    } else {
      stopAllVoiceAudio();
      onClose();
    }
  };

  return (
    <div
      className="modal-backdrop"
      style={{ zIndex: 85, background: 'rgba(18, 10, 6, 0.88)', padding: 12 }}
    >
      <div
        className="stage"
        style={{
          width: 'min(980px, 96vw)',
          maxHeight: '92vh',
          overflow: 'hidden',
          border: '4px solid #ffdf8c',
          boxShadow: '0 16px 46px rgba(0,0,0,0.72)',
          background: '#1e120b',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Top Feast Header Bar */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            padding: '10px 14px',
            background: 'linear-gradient(90deg, #5e2412 0%, #8e3b18 100%)',
            borderBottom: '3px solid #ffdf8c',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <PixelIcon name="trophy" size={18} />
            <strong style={{ color: '#fff5d1', fontSize: 18 }}>
              {t(
                lang,
                '隐藏剧情解锁 · 表哥阿豪来蹭满汉全席！（全 5 道广府名菜达成）',
                'Hidden Guest Unlocked · Cousin Hao Joins the Grand Cantonese Feast!'
              )}
            </strong>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <span className="hud-pill" style={{ fontSize: 12 }}>
              {stepIdx + 1} / {FEAST_SCRIPT.length}
            </span>
            <button
              className="px-btn px-btn-sm"
              onClick={() => {
                stopAllVoiceAudio();
                playSfx('click', volRef.current);
                onClose();
              }}
            >
              {t(lang, '跳过宴席 »', 'Skip »')}
            </button>
          </div>
        </div>

        {/* Main 16:9 Grand Round Table Feast Viewport */}
        <div
          className="stage-viewport pixel-img"
          style={{
            backgroundImage: 'url(/game-assets/sprites/bg/bg_ch2_feast_table.jpg)',
            minHeight: 430,
            maxHeight: 520,
            position: 'relative',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: 14,
          }}
        >
          <div className="stage-overlay-dim" style={{ opacity: activeSpot ? 0.45 : 0.2 }} />

          {/* Top Row: 4 Clickable Guangdong Sightseeing & Food Postcard Pills */}
          <div
            style={{
              position: 'relative',
              zIndex: 14,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {GUANGDONG_TRAVEL_SPOTS.map((sp, idx) => {
                const selected = activeSpotIdx === idx;
                return (
                  <button
                    key={sp.id}
                    className={`px-btn px-btn-sm ${selected ? 'px-btn-primary' : ''}`}
                    style={{ fontSize: 12, padding: '3px 8px' }}
                    onClick={() => {
                      playSfx('click', volRef.current);
                      setPinnedSpotIdx(idx);
                      playManagedVoiceAudio(sp.audioUrl, volRef.current, { force: true });
                    }}
                  >
                    <PixelIcon name="codex" size={13} />
                    {t(lang, `${sp.cityZh}·${sp.foodZh}`, `${sp.cityEn} · ${sp.foodEn}`)}
                  </button>
                );
              })}
            </div>
            {pinnedSpotIdx !== null && (
              <button
                className="px-btn px-btn-sm"
                style={{ fontSize: 12 }}
                onClick={() => setPinnedSpotIdx(null)}
              >
                {t(lang, '看大圆桌全景', 'Show Feast Table')}
              </button>
            )}
          </div>

          {/* Center-Top Floating Landmark & Local Food Postcard when Cousin talks about a destination */}
          {activeSpot && (
            <div
              className="px-card rpg-customer-enter"
              style={{
                position: 'relative',
                zIndex: 14,
                alignSelf: 'center',
                width: 'min(540px, 92%)',
                padding: 10,
                background: 'rgba(255, 250, 234, 0.97)',
                borderColor: 'var(--amber-btn-dark)',
                boxShadow: '0 10px 26px rgba(0,0,0,0.55)',
                display: 'flex',
                gap: 12,
                alignItems: 'center',
                margin: '6px 0',
              }}
            >
              <img
                src={activeSpot.imageUrl}
                alt={activeSpot.landmarkZh}
                className="pixel-img"
                style={{
                  width: 224,
                  height: 126,
                  objectFit: 'cover',
                  flexShrink: 0,
                  border: '3px solid var(--wood-dark)',
                }}
              />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 12, fontWeight: 900, color: '#b8421b' }}>
                  {t(lang, `广东寻味明信片 · ${activeSpot.cityZh}`, `Guangdong Postcard · ${activeSpot.cityEn}`)}
                </div>
                <div style={{ fontSize: 18, fontWeight: 900, color: 'var(--ink)', margin: '2px 0' }}>
                  {t(lang, activeSpot.landmarkZh, activeSpot.landmarkEn)}
                </div>
                <div
                  style={{
                    display: 'inline-block',
                    padding: '2px 7px',
                    background: '#fff0cc',
                    border: '2px solid var(--amber-btn-dark)',
                    fontSize: 12,
                    fontWeight: 900,
                    color: '#7a3400',
                    marginBottom: 4,
                  }}
                >
                  {t(lang, `必吃招牌：${activeSpot.foodZh}`, `Must-Try: ${activeSpot.foodEn}`)}
                </div>
                <div style={{ fontSize: 12, lineHeight: 1.5, color: 'var(--muted)', fontWeight: 700 }}>
                  {t(lang, activeSpot.cultureNoteZh, activeSpot.cultureNoteEn)}
                </div>
              </div>
            </div>
          )}

          {/* Bottom RPG Dialogue Box with Cousin Hao / Liu / Player */}
          <div className="rpg-dialogue-wrap-bottom rpg-customer-enter" key={`feast-${stepIdx}`} style={{ zIndex: 12 }}>
            {current.speaker === 'liu' ? (
              <LiuAvatar
                pose="liu_proud"
                equippedOutfit={equippedOutfit}
                equippedHat={equippedHat}
                height={150}
                className="liu-pop"
                style={{ position: 'absolute', bottom: 0, left: 10, zIndex: 12, pointerEvents: 'none' }}
              />
            ) : current.speaker === 'player' ? (
              <img
                src="/game-assets/sprites/npc/npc_player.png?v=kairo3"
                alt="Me"
                className="pixel-img rpg-bust-stand-lg"
                style={{ position: 'absolute', bottom: 0, left: 10, zIndex: 12, pointerEvents: 'none' }}
              />
            ) : (
              <img
                src="/game-assets/sprites/npc/npc_cousin_hao.png?v=1"
                alt="Cousin Hao"
                className="pixel-img rpg-bust-stand-lg rpg-bust-waiting"
                style={{ position: 'absolute', bottom: 0, left: 10, zIndex: 12, pointerEvents: 'none' }}
              />
            )}

            <div className="rpg-dialogue-box-story" style={{ paddingLeft: 162 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 8 }}>
                <span
                  className="rpg-speaker-tag"
                  style={{
                    background:
                      current.speaker === 'cousin'
                        ? '#b8421b'
                        : current.speaker === 'liu'
                          ? '#2c68b8'
                          : '#246b53',
                  }}
                >
                  {current.speaker === 'cousin'
                    ? t(lang, '阿豪（隐藏角色）', 'Hao (Hidden)')
                    : current.speaker === 'liu'
                      ? t(lang, '刘看山', 'Liu Kanshan')
                      : t(lang, '我', 'Me')}
                </span>
                {(activeSpot?.audioUrl || current.audioUrl) && (
                  <button
                    className="px-btn px-btn-sm"
                    onClick={() =>
                      playManagedVoiceAudio(
                        (pinnedSpotIdx !== null ? activeSpot?.audioUrl : current.audioUrl) || '',
                        volRef.current,
                        { force: true }
                      )
                    }
                  >
                    <PixelIcon name="speaker" size={14} />
                    {t(lang, '重听', 'Replay')}
                  </button>
                )}
              </div>

              <p style={{ margin: '0 0 10px', fontSize: 18, fontWeight: 800, lineHeight: 1.6 }}>
                {pinnedSpotIdx !== null && activeSpot
                  ? t(lang, activeSpot.pitchYue, activeSpot.pitchEn)
                  : t(lang, current.textZh, current.textEn)}
              </p>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div>
                  {activeSpot && (
                    <ZhihuTipCollectPill
                      tipId={activeSpot.id === 'chaoshan' ? 'ZH_11' : 'ZH_12'}
                      collectedTips={collectedZhihuTips}
                      lang={lang}
                      sfxVolume={sfxVolume}
                      onCollect={onCollectZhihuTip}
                      compact
                    />
                  )}
                </div>
                <button className={`px-btn px-btn-sm ${isLast ? 'px-btn-jade' : 'px-btn-primary'}`} onClick={handleNext}>
                  {isLast
                    ? t(lang, '举杯干汤，记下表哥约 KTV 的约定 →', 'Cheers! Remember Tonight\'s KTV →')
                    : t(lang, '继续聊 →', 'Next →')}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
