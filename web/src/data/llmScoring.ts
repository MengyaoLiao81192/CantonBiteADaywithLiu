import { LlmCoachFeedback } from '../types';

export const LLM_PASS_SCORE = 60;

export type LlmChapterKind = 'ch1' | 'ch2' | 'ch3';

export interface LlmCoinTier {
  passed: boolean;
  coins: number;
  gradeZh: string;
  gradeEn: string;
}

/**
 * Authoritative pass check when LLM precision mode is enabled:
 * Pass iff score >= 60 AND not flagged as Mandarin.
 */
export function isLlmCoachPassed(coach: LlmCoachFeedback | null | undefined): boolean {
  if (!coach || !coach.ok) return false;
  if (coach.is_mandarin || coach.verdict === 'mandarin_reject') return false;
  if (typeof coach.passed === 'boolean') return coach.passed && coach.score >= LLM_PASS_SCORE;
  return coach.score >= LLM_PASS_SCORE;
}

/**
 * Tiered coin rewards based on LLM pronunciation accuracy (passing threshold = 60).
 *   - 90–100: Perfect Native Cantonese (highest coin tier)
 *   - 75–89 : Accurate Cantonese (middle coin tier)
 *   - 60–74 : Passed (base coin tier)
 *   - < 60  : Failed (0 coins, retry required)
 */
export function getLlmTieredCoins(
  coach: LlmCoachFeedback | null | undefined,
  chapter: LlmChapterKind
): LlmCoinTier {
  if (!isLlmCoachPassed(coach) || !coach) {
    return { passed: false, coins: 0, gradeZh: '未合格', gradeEn: 'Not Passed' };
  }
  const s = Math.max(0, Math.min(100, Math.round(Number(coach.score) || 0)));
  const table: Record<LlmChapterKind, [number, number, number]> = {
    ch1: [35, 25, 15],
    ch2: [20, 14, 8],
    ch3: [25, 18, 10],
  };
  const [high, mid, base] = table[chapter];

  if (s >= 90) {
    return { passed: true, coins: high, gradeZh: '地道满分', gradeEn: 'Perfect Native' };
  }
  if (s >= 75) {
    return { passed: true, coins: mid, gradeZh: '准确流利', gradeEn: 'Accurate Cantonese' };
  }
  return { passed: true, coins: base, gradeZh: '及格过关', gradeEn: 'Passed' };
}
