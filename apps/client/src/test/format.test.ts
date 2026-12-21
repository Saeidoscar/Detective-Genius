import { describe, expect, it } from 'vitest'
import { formatDuration, formatNumber, PERSIAN_DIGIT_PATTERN } from '../i18n/format'

/**
 * The numeral policy (register item I18N-3), asserted rather than described.
 *
 * Two properties matter and nothing else:
 *   - the digits belong to the language the screen is in;
 *   - nothing is derived from the number, only re-spelled.
 */
describe('formatNumber', () => {
  it('spells Latin digits in English and Persian digits in Persian', () => {
    expect(formatNumber(3, 'en')).toBe('3')
    expect(formatNumber(3, 'fa')).toBe('۳')
    expect(formatNumber(0, 'fa')).toBe('۰')
    expect(formatNumber(2026, 'en')).toBe('2,026')
    expect(formatNumber(2026, 'fa')).toBe('۲٬۰۲۶')
    expect(formatNumber(2026, 'fa')).not.toMatch(/\d/)
  })

  it('groups thousands with the separator the language uses', () => {
    expect(formatNumber(1234, 'en')).toBe('1,234')
    // U+066C, not a comma: the Persian thousands separator.
    expect(formatNumber(1234, 'fa')).toBe('۱٬۲۳۴')
  })

  it('keeps the sign and truncates fractions without inventing a value', () => {
    expect(formatNumber(-7, 'en')).toBe('-7')
    expect(formatNumber(2.9, 'en')).toBe('2')
    expect(formatNumber(-7, 'fa')).toBe('-۷')
  })

  it('renders non-finite input as a dash instead of NaN on screen', () => {
    expect(formatNumber(Number.NaN, 'en')).toBe('—')
    expect(formatNumber(Number.POSITIVE_INFINITY, 'fa')).toBe('—')
  })
})

describe('formatDuration', () => {
  it('formats seconds as m:ss', () => {
    expect(formatDuration(300, 'en')).toBe('5:00')
    expect(formatDuration(65, 'en')).toBe('1:05')
    expect(formatDuration(9, 'en')).toBe('0:09')
    expect(formatDuration(0, 'en')).toBe('0:00')
  })

  it('adds an hour component only when there is an hour', () => {
    expect(formatDuration(3661, 'en')).toBe('1:01:01')
    expect(formatDuration(3599, 'en')).toBe('59:59')
  })

  it('uses the language’s digits', () => {
    expect(formatDuration(300, 'fa')).toBe('۵:۰۰')
    expect(formatDuration(65, 'fa')).toMatch(PERSIAN_DIGIT_PATTERN)
    expect(formatDuration(65, 'en')).not.toMatch(PERSIAN_DIGIT_PATTERN)
  })

  it('never shows a negative clock', () => {
    expect(formatDuration(-30, 'en')).toBe('0:00')
    expect(formatDuration(Number.NaN, 'en')).toBe('—')
  })
})
