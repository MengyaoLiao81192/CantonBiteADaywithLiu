import { PlayerProfile, RoleMode } from '../types';

const STORAGE_KEY = 'canton_bite_profile_v2';
const ROLE_PREF_KEY = 'canton_bite_role_pref_v3';

function generatePlayerId(prefix = 'LIU'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}-${suffix}`;
}

export function createDefaultProfile(
  existingId?: string,
  role: RoleMode = 'ephemeral'
): PlayerProfile {
  return {
    player_id: existingId || generatePlayerId(role === 'ephemeral' ? 'TEMP' : 'LIU'),
    role,
    lang: 'zh-CN',
    fallback_mode: false,
    llm_precision_mode: false,
    bgm_volume: 0.35,
    sfx_volume: 0.7,
    voice_scheme: 'neural_cast',
    intro_seen: false,
    coins: 0,
    played_chapters: [],
    flawless_chapters: [],
    chaos_chapters: [],
    best_stars: {},
    learned_cards: [],
    heard_cards: [],
    met_npcs: ['npc_mama'],
    collected_zhihu_tips: [],
    unlocked_achievements: [],
    mishear_history: [],
    cooked_recipes_history: [],
    owned_wardrobe: [],
    equipped_outfit: null,
    equipped_hat: null,
    updated_at: new Date().toISOString(),
  };
}

export function saveRolePreference(role: RoleMode): void {
  try {
    window.localStorage.setItem(ROLE_PREF_KEY, role);
  } catch {
    // ignore
  }
}

export function loadProfile(): PlayerProfile {
  try {
    const savedRole = window.localStorage.getItem(ROLE_PREF_KEY) as RoleMode | null;
    // Default role is 'ephemeral' (一次性账号) so fresh loads always let you test first-login & Host Family intro!
    const activeRole: RoleMode =
      savedRole === 'player' || savedRole === 'developer' || savedRole === 'ephemeral'
        ? savedRole
        : 'ephemeral';

    if (activeRole === 'ephemeral') {
      return createDefaultProfile(undefined, 'ephemeral');
    }

    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh = createDefaultProfile(undefined, activeRole);
      saveProfile(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const merged: PlayerProfile = {
      ...createDefaultProfile(parsed.player_id, activeRole),
      ...parsed,
      role: activeRole,
      llm_precision_mode: Boolean(parsed.llm_precision_mode),
      voice_scheme: parsed.voice_scheme === 'sinji_legacy' ? 'sinji_legacy' : 'neural_cast',
      player_id: parsed.player_id || generatePlayerId('LIU'),
      coins: typeof parsed.coins === 'number' && Number.isFinite(parsed.coins) ? parsed.coins : 0,
      played_chapters: Array.isArray(parsed.played_chapters) ? parsed.played_chapters : [],
      flawless_chapters: Array.isArray(parsed.flawless_chapters) ? parsed.flawless_chapters : [],
      chaos_chapters: Array.isArray(parsed.chaos_chapters) ? parsed.chaos_chapters : [],
      learned_cards: Array.isArray(parsed.learned_cards) ? parsed.learned_cards : [],
      heard_cards: Array.isArray(parsed.heard_cards) ? parsed.heard_cards : [],
      met_npcs: Array.isArray(parsed.met_npcs) ? parsed.met_npcs : ['npc_mama'],
      collected_zhihu_tips: Array.isArray(parsed.collected_zhihu_tips)
        ? parsed.collected_zhihu_tips
        : [],
      unlocked_achievements: Array.isArray(parsed.unlocked_achievements)
        ? parsed.unlocked_achievements
        : [],
      mishear_history: Array.isArray(parsed.mishear_history) ? parsed.mishear_history : [],
      cooked_recipes_history: Array.isArray(parsed.cooked_recipes_history)
        ? parsed.cooked_recipes_history
        : [],
      owned_wardrobe: Array.isArray(parsed.owned_wardrobe) ? parsed.owned_wardrobe : [],
      equipped_outfit: typeof parsed.equipped_outfit === 'string' ? parsed.equipped_outfit : null,
      equipped_hat: typeof parsed.equipped_hat === 'string' ? parsed.equipped_hat : null,
      best_stars: parsed.best_stars && typeof parsed.best_stars === 'object' ? parsed.best_stars : {},
    };
    return merged;
  } catch {
    return createDefaultProfile(undefined, 'ephemeral');
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    saveRolePreference(profile.role);
    // Ephemeral one-time accounts intentionally do NOT persist progress to localStorage!
    if (profile.role === 'ephemeral') return;
    const next = { ...profile, updated_at: new Date().toISOString() };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota issues
  }
}

export function isChapterUnlocked(
  profile: PlayerProfile,
  chapterId: string,
  allChapterIds: string[]
): boolean {
  if (profile.role === 'developer') return true;
  const idx = allChapterIds.indexOf(chapterId);
  if (idx <= 0) return true;
  const prevId = allChapterIds[idx - 1];
  return profile.played_chapters.includes(prevId);
}

export function isCardUnlockedInCodex(profile: PlayerProfile, cardId: string): boolean {
  if (profile.role === 'developer') return true;
  return profile.learned_cards.includes(cardId);
}

export function isNpcUnlockedInCodex(profile: PlayerProfile, npcId: string): boolean {
  if (profile.role === 'developer') return true;
  return profile.met_npcs.includes(npcId);
}

export function isZhihuTipUnlockedInCodex(profile: PlayerProfile, tipId: string): boolean {
  if (profile.role === 'developer') return true;
  return Array.isArray(profile.collected_zhihu_tips) && profile.collected_zhihu_tips.includes(tipId);
}

export function shouldShowIntro(profile: PlayerProfile): boolean {
  if (profile.role === 'developer') return false;
  return !profile.intro_seen;
}

export function encodeSaveCode(profile: PlayerProfile): string {
  const compact = {
    p: profile.player_id,
    r: profile.role,
    i: profile.intro_seen ? 1 : 0,
    c: profile.played_chapters,
    s: profile.best_stars,
    l: profile.learned_cards,
    n: profile.met_npcs,
    a: profile.unlocked_achievements,
  };
  return btoa(unescape(encodeURIComponent(JSON.stringify(compact))));
}

export function decodeSaveCode(code: string): Partial<PlayerProfile> | null {
  try {
    const json = decodeURIComponent(escape(atob(code.trim())));
    const c = JSON.parse(json);
    if (!c || typeof c.p !== 'string') return null;
    const role: RoleMode =
      c.r === 'developer' ? 'developer' : c.r === 'ephemeral' ? 'ephemeral' : 'player';
    return {
      player_id: c.p,
      role,
      intro_seen: Boolean(c.i),
      played_chapters: Array.isArray(c.c) ? c.c : [],
      best_stars: c.s && typeof c.s === 'object' ? c.s : {},
      learned_cards: Array.isArray(c.l) ? c.l : [],
      met_npcs: Array.isArray(c.n) ? c.n : ['npc_mama'],
      unlocked_achievements: Array.isArray(c.a) ? c.a : [],
    };
  } catch {
    return null;
  }
}
