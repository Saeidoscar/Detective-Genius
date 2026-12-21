import { describe, expect, it } from 'vitest'
import en from '../i18n/locales/en.json'
import fa from '../i18n/locales/fa.json'

/**
 * Corpus-level rules for the two locale files.
 *
 * The rendered checks in `language.test.tsx` prove what the screens show today.
 * This file proves the things that are true of every string, including the 500
 * that no screen renders yet — which is where a Latin formula or an English
 * aria-label would otherwise sit unnoticed until the screen that uses it ships.
 *
 * Two register items live here:
 *   I18N-1 — no rule formula written as code inside copy, and the Persian
 *            corpus carries no Latin words beyond a declared allowlist.
 *   I18N-3 — interpolation placeholders are identical in both languages, so a
 *            key can never render `{{count}}` or a half-substituted sentence.
 */

const EN = en as Record<string, string>
const FA = fa as Record<string, string>

/** Persian/Arabic script. */
const PERSIAN = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/
const LATIN_WORD = /[A-Za-z]{2,}/

/**
 * Latin tokens that legitimately appear in a Persian string. Each one is a
 * proper noun, a protocol name or an acronym the Persian reader sees in Latin —
 * declared, not pattern-matched, so adding a word is a deliberate act.
 */
const ALLOWED_LATIN_IN_PERSIAN = [
  'Detective Genius',
  'IP',
  'JSON',
  'DG',
  'DET',
  'FA',
  'EN',
  'UDP',
  'VPN',
  'Poco',
  'XXXX',
  'English',
]

/**
 * Copy must not contain code. The engine is the only place a threshold is
 * computed, and a sentence that spells the formula out in symbols is a second
 * copy of the rule — one that drifts, and that a Persian reader reads in the
 * wrong script.
 */
const FORMULA_MARKERS = ['ceil(', 'floor(', 'Math.', 'N/2', 'N / 2', '2N/3', '(G + 1)', '0.25 * N']

/** Markup in copy: the app renders text, not HTML, so a tag would show literally. */
const MARKUP_MARKERS = ['<br', '<b>', '<i>', '<span', '<div']

function placeholders(value: string): string[] {
  return [...value.matchAll(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g)].map((m) => m[1] ?? '').sort()
}

function stripPlaceholders(value: string): string {
  return value.replace(/\{\{\s*[A-Za-z0-9_]+\s*\}\}/g, ' ')
}

function stripTokens(value: string, tokens: readonly string[]): string {
  let result = value
  for (const token of tokens) result = result.split(token).join(' ')
  return result
}

describe('locale corpus', () => {
  it('has the same keys in both languages, and none empty', () => {
    expect(Object.keys(FA).sort()).toEqual(Object.keys(EN).sort())
    for (const [key, value] of Object.entries(EN)) {
      expect(value.trim(), `en.${key} is empty`).not.toBe('')
    }
    for (const [key, value] of Object.entries(FA)) {
      expect(value.trim(), `fa.${key} is empty`).not.toBe('')
    }
  })

  it('keeps the same interpolation placeholders in both languages', () => {
    const mismatched: string[] = []
    for (const key of Object.keys(EN)) {
      const a = placeholders(EN[key] ?? '')
      const b = placeholders(FA[key] ?? '')
      if (a.join(',') !== b.join(',')) mismatched.push(`${key}: en[${a}] fa[${b}]`)
    }
    expect(mismatched).toEqual([])
  })

  it('never writes a rule formula as code in either language', () => {
    const offenders: string[] = []
    for (const [lang, corpus] of [
      ['en', EN],
      ['fa', FA],
    ] as const) {
      for (const [key, value] of Object.entries(corpus)) {
        for (const marker of FORMULA_MARKERS) {
          if (value.includes(marker)) offenders.push(`${lang}.${key} contains "${marker}"`)
        }
      }
    }
    expect(offenders).toEqual([])
  })

  it('never puts markup in copy', () => {
    const offenders: string[] = []
    for (const [lang, corpus] of [
      ['en', EN],
      ['fa', FA],
    ] as const) {
      for (const [key, value] of Object.entries(corpus)) {
        for (const marker of MARKUP_MARKERS) {
          if (value.includes(marker)) offenders.push(`${lang}.${key} contains "${marker}"`)
        }
      }
    }
    expect(offenders).toEqual([])
  })

  it('keeps Persian free of Latin words beyond the allowlist', () => {
    const offenders: string[] = []
    for (const [key, value] of Object.entries(FA)) {
      const stripped = stripTokens(stripPlaceholders(value), ALLOWED_LATIN_IN_PERSIAN)
      const match = stripped.match(LATIN_WORD)
      if (match) offenders.push(`fa.${key}: "${match[0]}" in "${value}"`)
    }
    expect(offenders).toEqual([])
  })

  it('keeps English free of Persian script', () => {
    const offenders = Object.entries(EN)
      .filter(([, value]) => PERSIAN.test(value))
      .map(([key]) => `en.${key}`)
    // The language picker's own label is the single intended exception.
    expect(offenders).toEqual(['en.v2_language_name_fa'])
  })

  it('declares every language endonym it shows', () => {
    // The picker must label each language in its own script; those labels are
    // the only place the two corpora cross.
    expect(EN.v2_language_name_fa).toBe('فارسی')
    expect(FA.v2_language_name_en).toBe('English')
  })
})
