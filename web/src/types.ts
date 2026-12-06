export type RoleMode = 'ephemeral' | 'player' | 'developer';
export type LangCode = 'zh-CN' | 'en-US' | 'bilingual';
export type VoiceScheme = 'neural_cast' | 'sinji_legacy';
export type LiuState =
  | 'liu_idle'
  | 'liu_listen'
  | 'liu_success'
  | 'liu_unsure'
  | 'liu_panic'
  | 'liu_proud';

export type MorphState =
  | 'raw'
  | 'perfect'
  | 'bloom'
  | 'shrunk'
  | 'wobbly'
  | 'monster'
  | 'burnt'
  | 'flat'
  | 'inflated'
  | 'wings'
  | 'giant'
  | 'sleepy'
  | 'blush'
  | 'glow'
  | 'purple_smoke';

export interface ZhihuLink {
  title: string;
  url: string;
  kind?: 'post' | 'search';
  excerpt?: string;
}

export interface MediaClip {
  film_title_zh: string;
  film_title_en: string;
  quote_yue: string;
  quote_jyutping: string;
  quote_en: string;
  audio_url: string;
  video_url?: string;
}

export interface CardReaction {
  liu_reply_yue: string;
  liu_reply_en: string;
  misheard_joke?: string | null;
  recognized_sample?: string;
  cg_url?: string;
}

export interface CardItem {
  card_id: string;
  word_yue: string;
  jyutping: string;
  meaning_en: string;
  audio_url: string;
  icon_url: string;
  zhihu_lore_zh: string;
  zhihu_lore_en: string;
  zhihu_links: ZhihuLink[];
  media_clip?: MediaClip;
  bridge_jump_url: string;
  bridge_seed_text: string;
  reactions?: {
    tier1: CardReaction;
    tier2: CardReaction;
    tier3: CardReaction;
  };
}

export interface NpcProfile {
  npc_id: string;
  name_zh: string;
  name_en: string;
  role_zh: string;
  role_en: string;
  tags_zh: string[];
  tags_en: string[];
  bio_zh: string;
  bio_en: string;
  catchphrase_zh: string;
  catchphrase_en: string;
  portrait_url: string;
  portrait_happy_url?: string;
  portrait_confused_url?: string;
  quote_audio_url?: string;
  codex_quotes?: Array<{ url: string; text: string }>;
  gender?: 'male' | 'female';
  chapter_id: string;
  is_elder?: boolean;
}

export interface DialogueCutscene {
  panel_id?: string;
  step_id?: string;
  speaker_id: string;
  speaker_name_zh: string;
  speaker_name_en: string;
  portrait_url: string;
  image_url?: string;
  is_cantonese_speaker?: boolean;
  audio_url?: string;
  teach_cards?: string[];
  text_zh: string;
  text_en: string;
}

export interface InteractiveObjDef {
  object_id: string;
  name_zh: string;
  name_en: string;
  default_sprite: string;
  x_pct: number;
  y_pct: number;
  hint_zh: string;
  hint_en: string;
}

export interface RoundConfig {
  round_id: string;
  npc_id?: string;
  customer_sprite: string;
  customer_name_zh: string;
  customer_name_en: string;
  customer_line_zh: string;
  customer_line_en: string;
  target_card_id: string;
  object_id?: string;
  timer_sec?: number;
  request_audio_url?: string;
  mandarin_peek?: string;
  pinyin_peek?: string;
  requires_knock_bonus?: boolean;
  stall_name_zh?: string;
  stall_name_en?: string;
  stall_bg_url?: string;
  item_zh?: string;
  item_en?: string;
  base_price?: number;
  target_price?: number;
  hidden_price?: boolean;
  expected_gender?: 'male' | 'female';
  symptom_zh?: string;
  symptom_en?: string;
}

export interface ChapterConfig {
  chapter_id: string;
  time_label: string;
  title_zh: string;
  title_en: string;
  subtitle_zh?: string;
  subtitle_en?: string;
  bg_url?: string;
  lighting_stages?: string[];
  lighting_labels_zh?: string[];
  lighting_labels_en?: string[];
  intro_dialogue?: DialogueCutscene;
  story_dialogue?: DialogueCutscene[];
  mama_demo_steps?: DialogueCutscene[];
  budget?: number;
  soup_goal_zh?: string;
  soup_goal_en?: string;
  bonus_dish_zh?: string;
  bonus_dish_en?: string;
  bonus_dish_cost?: number;
  show_herbal_study_cards?: boolean;
  eavesdrop_words?: Array<{ card_id: string; line_zh: string; line_en: string; audio_url?: string }>;
  interactive_objects?: InteractiveObjDef[];
  micro_mechanic: string;
  cards: CardItem[];
  rounds: RoundConfig[];
}

export interface AchievementDef {
  achievement_id: string;
  title_zh: string;
  title_en: string;
  desc_zh: string;
  desc_en: string;
  comment_zh?: string;
  comment_en?: string;
  icon?: string;
  cg_url?: string;
}

export interface ChaptersPayload {
  game_title_zh: string;
  game_title_en: string;
  npcs?: NpcProfile[];
  host_family_intro?: DialogueCutscene[];
  encore_credits?: Array<{ zh: string; en: string }>;
  achievements: AchievementDef[];
  chapters: ChapterConfig[];
}

export interface LlmCoachFeedback {
  ok: boolean;
  provider: string;
  model: string;
  verdict: 'cantonese_pass' | 'mandarin_reject' | 'mishear' | 'other';
  score: number;
  passed?: boolean;
  coins_awarded?: number;
  is_mandarin: boolean;
  heard_text: string;
  matched_mishear: string | null;
  feedback_zh: string;
  feedback_en: string;
  elapsed_ms: number;
}

export interface VoiceEvalResult {
  score: number;
  tier: 1 | 2 | 3;
  recognized_text: string;
  recognized_jyutping: string;
  misheard_joke: string | null;
  liu_state: LiuState;
  liu_reply_yue: string;
  liu_reply_en: string;
  liu_audio_url?: string | null;
  mishear_cg_url?: string | null;
  mishear_cg_card_id?: string | null;
  mishear_confidence?: number;
  mishear_cg_triggered?: boolean;
  jev_classification?: {
    ok: boolean;
    engine?: string;
    target_card_id?: string;
    n?: number;
    threshold?: number;
    choice?: string;
    correct_prob?: number;
    other_prob?: number;
    assigned_card_id?: string;
    top_mishear_variant?: string;
    top_mishear_prob?: number;
    threshold_met?: boolean;
    fallback_assigned?: boolean;
    cg_url?: string | null;
  } | null;
  qwen_eval?: LlmCoachFeedback | null;
  llm_coach?: LlmCoachFeedback | null;
  needs_rescue: boolean;
  rescue_keywords: string[];
  morph_state?: MorphState;
  combo_easter_egg?: boolean;
  retention_success?: boolean;
  mandarin_trap?: boolean;
  accent_penalty?: boolean;
  spoken_lang?: 'cantonese' | 'mandarin' | 'english' | null;
  is_sweet_talk?: boolean;
  gender_greeting?: 'male' | 'female' | 'boss' | null;
  price_revealed_action?: boolean;
  mode?: string;
}

export interface HotEventResult {
  topic_title_zh: string;
  topic_title_en: string;
  guest_line_zh: string;
  guest_line_en: string;
  recommended_card_id?: string;
  zhihu_url: string;
  source: 'zhihu_live' | 'fixture_fallback';
}

export interface ZhihuHintResult {
  answer_zh: string;
  answer_en: string;
  recommended_card_id?: string | null;
  source: 'zhihu_live' | 'fixture_fallback';
  zhihu_url?: string;
}

export interface PlayerProfile {
  player_id: string;
  role: RoleMode;
  lang: LangCode;
  fallback_mode: boolean;
  llm_precision_mode?: boolean;
  bgm_volume: number;
  sfx_volume: number;
  voice_scheme?: VoiceScheme;
  intro_seen: boolean;
  coins: number;
  played_chapters: string[];
  flawless_chapters: string[];
  chaos_chapters: string[];
  best_stars: Record<string, number>;
  learned_cards: string[];
  heard_cards: string[];
  met_npcs: string[];
  collected_zhihu_tips: string[];
  unlocked_achievements: string[];
  mishear_history: string[];
  cooked_recipes_history: string[];
  owned_wardrobe: string[];
  equipped_outfit: string | null;
  equipped_hat: string | null;
  updated_at: string;
}

export type ScreenId =
  | 'title'
  | 'intro'
  | 'chapters'
  | 'play'
  | 'result'
  | 'ktv_encore'
  | 'encore'
  | 'codex'
  | 'gallery'
  | 'shop'
  | 'achievements';
