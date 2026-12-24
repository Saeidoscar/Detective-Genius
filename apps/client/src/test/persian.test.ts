import { describe, expect, it } from 'vitest'
import fa from '../i18n/locales/fa.json'

/**
 * House style for the Persian corpus, enforced mechanically.
 *
 * The prose was judged by a reader, which does not scale; these are the parts a
 * machine can hold. They encode what three Persian-language projects taught this
 * file:
 *
 *  - `b00f/lilak` — a spell-check dictionary built on Persian morphology, in the
 *    spirit of Najafi's «غلط ننویسیم»: a word has one correct written form, and
 *    the half-space (نیم‌فاصله) is part of that form, not decoration.
 *  - `shahind/Persian-Words-Database` — ~700k Persian words from Mo'in, Wikipedia
 *    and the poets. Every token in this corpus was checked against it; the words
 *    that survive are real words, not transliterated English or invented forms.
 *  - `rasoolims/Shekasteh` — colloquial Persian paired with its standard form.
 *    The register here is spoken-friendly (تو, not شما) but the *spelling* stays
 *    standard: colloquial in tone, correct on the page. So بپیچونم is fine and
 *    «می شود» is not.
 *
 * None of those datasets ships in the app — they are a proof-reading aid, not a
 * dependency. These eight rules are the part worth keeping in CI.
 */

const FA = fa as Record<string, string>

/** Latin-digit keys: only where the digit is an address, a version or a model. */
const LATIN_DIGIT_ALLOWED = new Set([
  'ui_room_dg_4829',
  'ui_room_id_dg_4829',
  'ui_hotspot_192_168_43_1',
  'ui_this_device_127_0_0_1',
  'ui_detective_genius_v2_0_0_online_and_offline',
  'ui_on_some_phones_such_as_xiaomi_poco_m5s_and',
  'v2_create_room_unavailable',
])

/**
 * Compounds that a Persian reader writes with a half-space. Written closed
 * («میشود») they are the single most common spelling error in Persian text, and
 * the reader sees a wrong word rather than a typo.
 */
const VERB_STEMS = [
  'شود', 'شوند', 'شد', 'شدم', 'شدند', 'کند', 'کنند', 'کرد', 'کردم', 'کردند',
  'دهد', 'دهند', 'داد', 'دادم', 'گیرد', 'گیرند', 'گرفت', 'رود', 'روند', 'رفت',
  'آید', 'آیند', 'آمد', 'داند', 'دانند', 'دانست', 'بیند', 'بینند', 'دید',
  'خواهد', 'خواهند', 'خواست', 'زند', 'زنند', 'زد', 'گوید', 'گویند', 'گفت',
  'ماند', 'مانند', 'گردد', 'گردند', 'خواند', 'خوانند', 'نویسد', 'نویسند',
  'نوشت', 'برد', 'برند', 'خورد', 'خورند', 'افتد', 'افتند', 'پرسد', 'پرسند',
  'آورد', 'آورند', 'رسد', 'رسند', 'کشد', 'کشند', 'بندد', 'بندند',
]

const NEEDS_HALF_SPACE: readonly { readonly pattern: RegExp; readonly what: string }[] = [
  {
    // «میشود» instead of «می‌شود» is the most common Persian spelling error: the
    // prefix is a separate morpheme, so it takes a half-space, never a join.
    pattern: new RegExp(`(^|[\\s«(])(می|نمی)(${VERB_STEMS.join('|')})\\b`, 'u'),
    what: 'می/نمی is a separate morpheme and takes a half-space',
  },
  { pattern: /(^|[\s«(])به(?=جز)/u, what: '«به‌جز» takes a half-space' },
  { pattern: /هیچ(?=کس)/u, what: '«هیچ‌کس» takes a half-space' },
  { pattern: /هم(?=زمان|چنین)/u, what: '«هم‌زمان» and «هم‌چنین» take a half-space' },
  { pattern: /دست(?=به)/u, what: '«دست‌به‌دست» takes two half-spaces' },
]

/** Persian punctuation is not Latin punctuation. */
const ASCII_PUNCTUATION = /[,;?]/

/** Arabic yeh/kaf (U+064A, U+0643) are wrong on a Persian screen. */
const ARABIC_LETTERS = /[يك]/

describe('Persian corpus house style', () => {
  const entries = Object.entries(FA)

  it('closes every compound that takes a half-space', () => {
    const offenders: string[] = []
    for (const [key, value] of entries) {
      // Placeholders are Latin and may contain "mi"-like runs; blank them first.
      const text = value.replace(/\{\{\s*\w+\s*\}\}/g, ' ')
      for (const rule of NEEDS_HALF_SPACE) {
        if (rule.pattern.test(text)) offenders.push(`${key}: ${rule.what} → "${value}"`)
      }
    }
    expect(offenders).toEqual([])
  })

  it('punctuates in Persian, never in ASCII', () => {
    const offenders = entries
      .filter(([, value]) => ASCII_PUNCTUATION.test(value))
      .map(([key, value]) => `${key}: "${value}"`)
    expect(offenders).toEqual([])
  })

  it('uses Persian yeh and kaf', () => {
    const offenders = entries
      .filter(([, value]) => ARABIC_LETTERS.test(value))
      .map(([key]) => key)
    expect(offenders).toEqual([])
  })

  it('writes numbers in Persian digits, except where the number is an address', () => {
    const offenders = entries
      .filter(([key, value]) => /[0-9]/.test(value) && !LATIN_DIGIT_ALLOWED.has(key))
      .map(([key, value]) => `${key}: "${value}"`)
    expect(offenders).toEqual([])
  })

  it('has no stray whitespace', () => {
    const offenders: string[] = []
    for (const [key, value] of entries) {
      if (value !== value.trim()) offenders.push(`${key}: leading or trailing space`)
      if (/ {2,}/.test(value)) offenders.push(`${key}: double space`)
      if (/\u200c{2,}/.test(value)) offenders.push(`${key}: doubled half-space`)
      if (/،\s*،|؛\s*؛/.test(value)) offenders.push(`${key}: doubled punctuation`)
      if (value.endsWith('،') || value.endsWith('؛')) offenders.push(`${key}: dangling comma`)
    }
    expect(offenders).toEqual([])
  })

  it('addresses the player in one voice: تو, not شما', () => {
    // A party game that alternates between the two reads like two authors. The
    // corpus speaks to one player, informally; V1's leftovers were converted.
    const offenders = entries
      // «شمار» contains the same three letters, so the match must be a whole word.
      .filter(([, value]) => /(^|[^\u0600-\u06FF])شما($|[^\u0600-\u06FF])/u.test(value))
      .map(([key, value]) => `${key}: "${value}"`)
    expect(offenders).toEqual([])
  })

  it('never reverts to the retired wire metaphor for chat', () => {
    // «بی‌سیم» was V1's name for the talk panel; the private channel is a letter
    // now and the public one is table talk. A stray key must not bring it back.
    const retired = /بی‌سیم|پچ‌پچ/
    const offenders = entries
      .filter(([key, value]) => retired.test(value) && !key.startsWith('ui_'))
      .map(([key]) => key)
    expect(offenders).toEqual([])
  })
})
