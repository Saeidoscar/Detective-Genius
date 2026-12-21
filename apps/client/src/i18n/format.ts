import type { Language } from './index'

/**
 * Numeral and duration formatting, in one place.
 *
 * Policy (register item I18N-3):
 *
 *  1. A number that comes from the host is formatted for the active language
 *     before it is rendered — Persian digits in Persian mode, Latin digits in
 *     English mode. Formatting is not a game rule: no value is derived here,
 *     only re-spelled.
 *  2. `Intl.PluralRules` decides plurality and i18next supplies the forms
 *     (`_one` / `_other` suffixes). Persian has one and other; English has one
 *     and other. Never write `{{count}} players` by hand: add both forms to both
 *     locale files and let `t('key', { count })` choose.
 *  3. Dates and times of day are not formatted yet, because nothing renders one
 *     yet. When something does, it belongs in this module.
 *
 * This file is deliberately free of game constants and of `Math.*` derivation;
 * `src/test/no-rules.test.ts` fails the build if that changes.
 */

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const

/** Persian uses U+066C as the thousands separator, not a comma. */
const PERSIAN_GROUP_SEPARATOR = '\u066C'

/**
 * The Persian digit range, exported so tests can assert that a screen in
 * English mode contains none of it (and that a Persian screen contains it).
 */
export const PERSIAN_DIGIT_PATTERN = /[\u06F0-\u06F9]/

function localiseDigits(text: string, language: Language): string {
  if (language !== 'fa') return text
  return text.replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit)
}

/**
 * Groups an integer with thousands separators.
 *
 * Written out rather than delegated to `toLocaleString`, whose grouping in
 * Persian varies between ICU builds; the point is a deterministic spelling, not
 * a locally-correct one that changes with the runtime.
 */
function group(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

/** Formats a number for display. Non-finite input is rendered as an em dash. */
export function formatNumber(value: number, language: Language): string {
  if (!Number.isFinite(value)) return language === 'fa' ? '—' : '—'
  const rounded = Math.trunc(value)
  const sign = rounded < 0 ? '-' : ''
  const digits = group(String(Math.abs(rounded)))
  const spelled = sign + digits
  return localiseDigits(spelled, language).replace(/,/g, language === 'fa' ? PERSIAN_GROUP_SEPARATOR : ',')
}

/**
 * Formats a count of seconds as `m:ss` (or `h:mm:ss` past an hour).
 *
 * Seconds come from the host; this function only re-spells them. A value under
 * an hour never shows an hour component, because "0:05:00" on a phone reads as
 * five seconds to more people than it should.
 */
export function formatDuration(totalSeconds: number, language: Language): string {
  if (!Number.isFinite(totalSeconds)) return '—'
  const safe = Math.max(0, Math.trunc(totalSeconds))
  const hours = Math.trunc(safe / 3600)
  const minutes = Math.trunc((safe % 3600) / 60)
  const seconds = safe % 60
  const pad = (n: number) => String(n).padStart(2, '0')

  const text =
    hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`
  return localiseDigits(text, language)
}
