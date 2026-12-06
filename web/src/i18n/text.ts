import { LangCode } from '../types';

/**
 * Trilingual text helper supporting:
 * - 'zh-CN': Simplified Chinese only
 * - 'en-US': English only
 * - 'bilingual': Chinese + English side-by-side / stacked
 */
export function t(lang: LangCode, zh: string, en: string, sep = ' / '): string {
  if (lang === 'en-US') return en;
  if (lang === 'bilingual') {
    if (!en || en === zh) return zh;
    return `${zh}${sep}${en}`;
  }
  return zh;
}
