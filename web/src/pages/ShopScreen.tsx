import React, { useMemo, useState } from 'react';
import { LiuState, PlayerProfile } from '../types';
import { HAT_ITEMS, OUTFIT_ITEMS, WardrobeItem, WARDROBE_MAP } from '../data/wardrobe';
import { LiuAvatar } from '../components/LiuAvatar';
import { PixelIcon } from '../components/PixelIcon';
import { playSfx } from '../audio/sfx';
import { t } from '../i18n/text';

interface Props {
  profile: PlayerProfile;
  onBuyItem: (item: WardrobeItem) => boolean;
  onEquipItem: (slot: 'outfit' | 'hat', itemId: string | null) => void;
  onBack: () => void;
}

const PREVIEW_POSES: Array<{ pose: LiuState; zh: string; en: string }> = [
  { pose: 'liu_idle', zh: '待机', en: 'Idle' },
  { pose: 'liu_listen', zh: '倾听', en: 'Listen' },
  { pose: 'liu_success', zh: '开心', en: 'Happy' },
  { pose: 'liu_unsure', zh: '疑惑', en: 'Unsure' },
  { pose: 'liu_proud', zh: '得意', en: 'Proud' },
  { pose: 'liu_panic', zh: '惊慌', en: 'Panic' },
];

export const ShopScreen: React.FC<Props> = ({
  profile,
  onBuyItem,
  onEquipItem,
  onBack,
}) => {
  const lang = profile.lang;
  const isDev = profile.role === 'developer';
  const [tab, setTab] = useState<'outfit' | 'hat'>('outfit');
  const [selectedId, setSelectedId] = useState<string>(OUTFIT_ITEMS[0].id);
  const [isTryingOn, setIsTryingOn] = useState<boolean>(false);
  const [previewPose, setPreviewPose] = useState<LiuState>('liu_idle');
  const [toast, setToast] = useState<string | null>(null);

  const items = tab === 'outfit' ? OUTFIT_ITEMS : HAT_ITEMS;
  const selectedItem = WARDROBE_MAP[selectedId] || items[0];

  const isOwned = (id: string) => isDev || profile.owned_wardrobe.includes(id);

  // Live dressing room preview: show equipped outfit/hat by default (so unequipping immediately restores default Liu!),
  // and overlay the browsed item only when actively trying on a shelf card!
  const previewOutfitId =
    isTryingOn && selectedItem.slot === 'outfit' ? selectedItem.id : profile.equipped_outfit;
  const previewHatId =
    isTryingOn && selectedItem.slot === 'hat' ? selectedItem.id : profile.equipped_hat;

  const ownedOutfitsCount = useMemo(
    () => (isDev ? OUTFIT_ITEMS.length : OUTFIT_ITEMS.filter((i) => profile.owned_wardrobe.includes(i.id)).length),
    [isDev, profile.owned_wardrobe]
  );
  const ownedHatsCount = useMemo(
    () => (isDev ? HAT_ITEMS.length : HAT_ITEMS.filter((i) => profile.owned_wardrobe.includes(i.id)).length),
    [isDev, profile.owned_wardrobe]
  );

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2400);
  };

  const handleSelectTab = (nextTab: 'outfit' | 'hat') => {
    playSfx('click', profile.sfx_volume);
    setTab(nextTab);
    setIsTryingOn(false);
    const list = nextTab === 'outfit' ? OUTFIT_ITEMS : HAT_ITEMS;
    setSelectedId(list[0].id);
  };

  const handleBuyOrEquip = (item: WardrobeItem) => {
    const owned = isOwned(item.id);
    if (owned) {
      const currentEquipped =
        item.slot === 'outfit' ? profile.equipped_outfit : profile.equipped_hat;
      if (currentEquipped === item.id) {
        playSfx('click', profile.sfx_volume);
        setIsTryingOn(false);
        onEquipItem(item.slot, null);
        showToast(
          item.slot === 'outfit'
            ? t(lang, '已脱下服装，刘看山恢复默认藏青小马甲！', 'Unequipped! Liu restored his default navy vest.')
            : t(lang, `已摘下「${item.nameZh}」`, `Removed ${item.nameEn}`)
        );
      } else {
        playSfx('perfect', profile.sfx_volume);
        setIsTryingOn(false);
        onEquipItem(item.slot, item.id);
        showToast(
          t(
            lang,
            `刘看山已换上「${item.nameZh}」，全关卡同步生效！`,
            `Liu equipped ${item.nameEn} across all acts!`
          )
        );
      }
      return;
    }

    if (profile.coins < item.price) {
      playSfx('panic', profile.sfx_volume);
      showToast(
        t(
          lang,
          `金币不足！还需要 ${item.price - profile.coins} 枚金币，快去关卡赚点街坊赏金吧~`,
          `Need ${item.price - profile.coins} more coins—play acts to earn coins!`
        )
      );
      return;
    }

    const ok = onBuyItem(item);
    if (ok) {
      playSfx('cash', profile.sfx_volume);
      setIsTryingOn(false);
      onEquipItem(item.slot, item.id);
      showToast(
        t(
          lang,
          `购买成功！刘看山立刻换上了「${item.nameZh}」！`,
          `Purchased! Liu is now wearing ${item.nameEn}!`
        )
      );
    }
  };

  const equippedOutfitObj = profile.equipped_outfit ? WARDROBE_MAP[profile.equipped_outfit] : null;
  const equippedHatObj = profile.equipped_hat ? WARDROBE_MAP[profile.equipped_hat] : null;
  const selectedOwned = isOwned(selectedItem.id);
  const selectedEquipped =
    (selectedItem.slot === 'outfit' && profile.equipped_outfit === selectedItem.id) ||
    (selectedItem.slot === 'hat' && profile.equipped_hat === selectedItem.id);

  return (
    <div style={{ padding: 18, position: 'relative' }}>
      {/* Transient Floating Overlay Toast — NEVER pushes layout or stretches page height */}
      {toast && (
        <div className="shop-floating-toast" role="status" aria-live="polite">
          <div className="shop-floating-toast-pill">{toast}</div>
        </div>
      )}

      {/* Header */}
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0, fontSize: 24, display: 'flex', alignItems: 'center', gap: 8 }}>
            <PixelIcon name="coin" size={24} />
            {t(lang, '西关潮狐换装商店', 'Liu Kanshan Wardrobe Shop')}
          </h2>
          <span className="coin-hud-pill">
            <PixelIcon name="coin" size={18} />
            {profile.coins || 0} {t(lang, '金币', 'Coins')}
          </span>
          {isDev && (
            <span className="dev-badge">{t(lang, '开发者模式 · 全服饰免费试穿', 'DEV · All Unlocked')}</span>
          )}
        </div>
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

      {/* Main Two-Column Dressing Room & Catalog */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(270px, 320px) 1fr',
          gap: 14,
          alignItems: 'start',
        }}
      >
        {/* LEFT: Live Liu Kanshan Try-On Dressing Room */}
        <div className="px-card" style={{ background: '#fff9ec', textAlign: 'center' }}>
          <div style={{ fontWeight: 900, fontSize: 12, color: 'var(--wood-dark)', marginBottom: 8 }}>
            {t(lang, '刘看山试衣间（实时预览）', 'Live Try-On Dressing Room')}
          </div>

          <div
            style={{
              position: 'relative',
              height: 270,
              border: '3px solid var(--wood-dark)',
              background:
                'radial-gradient(circle at 50% 62%, #fffdf5 0%, #f5e2ba 72%, #dfbe84 100%)',
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'center',
              paddingBottom: 14,
              marginBottom: 10,
              overflow: 'hidden',
            }}
          >
            {/* Subtle wooden pedestal */}
            <div
              style={{
                position: 'absolute',
                bottom: 10,
                width: 150,
                height: 18,
                borderRadius: '50%',
                background: 'rgba(84, 48, 22, 0.22)',
              }}
            />
            <LiuAvatar
              pose={previewPose}
              equippedOutfit={previewOutfitId}
              equippedHat={previewHatId}
              height={244}
            />
          </div>

          {/* Pose Switcher */}
          <div style={{ display: 'flex', gap: 5, justifyContent: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
            {PREVIEW_POSES.map((p) => (
              <button
                key={p.pose}
                className={`px-btn px-btn-sm ${previewPose === p.pose ? 'px-btn-primary' : ''}`}
                style={{ fontSize: 12, padding: '4px 8px' }}
                onClick={() => {
                  playSfx('click', profile.sfx_volume);
                  setPreviewPose(p.pose);
                }}
              >
                {t(lang, p.zh, p.en)}
              </button>
            ))}
          </div>

          {/* Currently Equipped Summary */}
          <div
            style={{
              textAlign: 'left',
              background: '#fffdf7',
              border: '2px solid var(--wood-light)',
              padding: '8px 10px',
              fontSize: 12,
              lineHeight: 1.6,
              marginBottom: 10,
            }}
          >
            <div>
              <strong>{t(lang, '当前身穿服装：', 'Equipped Outfit: ')}</strong>
              <span>
                {equippedOutfitObj
                  ? t(lang, equippedOutfitObj.nameZh, equippedOutfitObj.nameEn)
                  : t(lang, '原版藏青小马甲', 'Classic Navy Vest')}
              </span>
            </div>
            <div>
              <strong>{t(lang, '当前佩戴帽子：', 'Equipped Hat: ')}</strong>
              <span>
                {equippedHatObj
                  ? t(lang, equippedHatObj.nameZh, equippedHatObj.nameEn)
                  : t(lang, '无（清爽尖耳）', 'None (Classic Ears)')}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6, justifyContent: 'center', flexWrap: 'wrap', minHeight: 34, alignItems: 'center' }}>
            {(profile.equipped_outfit || (isTryingOn && selectedItem.slot === 'outfit')) && (
              <button
                className="px-btn px-btn-sm"
                style={{ fontSize: 12 }}
                onClick={() => {
                  playSfx('click', profile.sfx_volume);
                  setIsTryingOn(false);
                  onEquipItem('outfit', null);
                  showToast(t(lang, '已恢复刘看山默认服装！', 'Restored default outfit!'));
                }}
              >
                {t(lang, '恢复默认服装', 'Default Outfit')}
              </button>
            )}
            {(profile.equipped_hat || (isTryingOn && selectedItem.slot === 'hat')) && (
              <button
                className="px-btn px-btn-sm"
                style={{ fontSize: 12 }}
                onClick={() => {
                  playSfx('click', profile.sfx_volume);
                  setIsTryingOn(false);
                  onEquipItem('hat', null);
                  showToast(t(lang, '已摘下帽子！', 'Removed hat!'));
                }}
              >
                {t(lang, '摘下帽子', 'Remove Hat')}
              </button>
            )}
          </div>
        </div>

        {/* RIGHT: Category Tabs + Selected Item Lore Card + 10-Item Shelf Grid */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Category Tabs */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              className={`px-btn px-btn-sm ${tab === 'outfit' ? 'px-btn-jade' : ''}`}
              onClick={() => handleSelectTab('outfit')}
            >
              {t(lang, `服装 (${ownedOutfitsCount}/${OUTFIT_ITEMS.length})`, `Outfits (${ownedOutfitsCount}/${OUTFIT_ITEMS.length})`)}
            </button>
            <button
              className={`px-btn px-btn-sm ${tab === 'hat' ? 'px-btn-jade' : ''}`}
              onClick={() => handleSelectTab('hat')}
            >
              {t(lang, `帽子 (${ownedHatsCount}/${HAT_ITEMS.length})`, `Hats (${ownedHatsCount}/${HAT_ITEMS.length})`)}
            </button>
          </div>

          {/* Selected Item Detail & Lore Banner */}
          <div
            className="px-card"
            style={{
              background: '#fffdf7',
              display: 'flex',
              gap: 14,
              alignItems: 'center',
              flexWrap: 'wrap',
            }}
          >
            <div
              style={{
                width: 82,
                height: 82,
                border: '3px solid var(--wood-dark)',
                background: '#f7ebd2',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <img
                src={selectedItem.imageUrl}
                alt={selectedItem.nameZh}
                className="pixel-img"
                style={{ width: 68, height: 68, objectFit: 'contain' }}
              />
            </div>

            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                <span style={{ fontWeight: 900, fontSize: 18, color: 'var(--wood-dark)' }}>
                  {t(lang, selectedItem.nameZh, selectedItem.nameEn)}
                </span>
                <span className="hud-pill" style={{ fontSize: 12, padding: '2px 7px' }}>
                  {t(lang, selectedItem.tagZh, selectedItem.tagEn)}
                </span>
              </div>
              <p style={{ margin: '0 0 8px', fontSize: 12, lineHeight: 1.55, color: 'var(--ink)' }}>
                {t(lang, selectedItem.descZh, selectedItem.descEn)}
              </p>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <button
                  className={`px-btn px-btn-sm ${
                    selectedEquipped
                      ? ''
                      : selectedOwned
                        ? 'px-btn-jade'
                        : 'px-btn-primary'
                  }`}
                  onClick={() => handleBuyOrEquip(selectedItem)}
                >
                  <PixelIcon name="coin" size={15} />
                  {selectedEquipped
                    ? t(lang, '穿着中（点击脱下）', 'Equipped (Remove)')
                    : selectedOwned
                      ? t(lang, '立即换上（全关卡生效）', 'Equip Now')
                      : t(lang, `购买并换上 · ${selectedItem.price} 金币`, `Buy & Equip · ${selectedItem.price} Coins`)}
                </button>
              </div>
            </div>
          </div>

          {/* 10-Item Shelf Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(122px, 1fr))',
              gap: 10,
            }}
          >
            {items.map((item) => {
              const owned = isOwned(item.id);
              const equipped =
                (item.slot === 'outfit' && profile.equipped_outfit === item.id) ||
                (item.slot === 'hat' && profile.equipped_hat === item.id);
              const isSelected = selectedItem.id === item.id;

              return (
                <div
                  key={item.id}
                  onClick={() => {
                    playSfx('click', profile.sfx_volume);
                    setSelectedId(item.id);
                    setIsTryingOn(true);
                  }}
                  style={{
                    cursor: 'pointer',
                    padding: 8,
                    border: `3px solid ${isSelected ? '#c94326' : equipped ? '#1f7a58' : 'var(--wood-dark)'}`,
                    background: isSelected ? '#fff2cf' : equipped ? '#e8faef' : '#fffdf7',
                    textAlign: 'center',
                    position: 'relative',
                    boxShadow: isSelected ? '3px 3px 0 rgba(140,48,20,0.35)' : '2px 2px 0 rgba(60,35,18,0.18)',
                  }}
                >
                  {equipped && (
                    <span
                      style={{
                        position: 'absolute',
                        top: 4,
                        right: 4,
                        background: '#1f7a58',
                        color: '#fff',
                        fontSize: 12,
                        fontWeight: 900,
                        padding: '1px 5px',
                      }}
                    >
                      {t(lang, '已穿', 'ON')}
                    </span>
                  )}
                  <div
                    style={{
                      height: 62,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: 5,
                    }}
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.nameZh}
                      className="pixel-img"
                      style={{ width: 58, height: 58, objectFit: 'contain' }}
                    />
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 900,
                      color: 'var(--wood-dark)',
                      lineHeight: 1.25,
                      minHeight: 30,
                    }}
                  >
                    {t(lang, item.nameZh, item.nameEn)}
                  </div>
                  <div
                    style={{
                      marginTop: 4,
                      fontSize: 12,
                      fontWeight: 800,
                      color: owned ? '#1f7a58' : '#b25b14',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 3,
                    }}
                  >
                    {owned ? (
                      t(lang, '已拥有', 'Owned')
                    ) : (
                      <>
                        <PixelIcon name="coin" size={12} />
                        {item.price}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
