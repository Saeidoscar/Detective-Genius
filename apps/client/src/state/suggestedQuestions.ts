/**
 * Ten questions a detective can start from.
 *
 * A blank three-slot authoring screen is the hardest part of a first case:
 * everybody knows *how* to ask a question and nobody knows which questions are
 * worth a detective's turn. These ten are written to be useful against a real
 * table — they ask about habits, language and imagined choices before play, never about
 * a rule — and they exist in both languages, because a suggestion in the wrong
 * script is not a suggestion.
 *
 * They live in the locale files, not here: `suggest_q_1..10` is copy, it changes
 * with the language the player is reading, and the corpus test that keeps both
 * languages the same length applies to it automatically. This module only names
 * the keys and the count, so no screen has to remember how many there are.
 *
 * **A suggestion never submits anything.** Tapping one fills a slot the player
 * chose; the set still has to be valid (three filled, no duplicates, under the
 * length limit) before the host will take it.
 */

export const SUGGESTED_QUESTION_COUNT = 10

/** The translation keys, in the order they are shown. */
export const SUGGESTED_QUESTION_KEYS: readonly string[] = Array.from(
  { length: SUGGESTED_QUESTION_COUNT },
  (_, index) => `suggest_q_${index + 1}`,
)

/**
 * The suggestions, translated, minus anything that did not resolve.
 *
 * `i18next` is configured with no fallback language (a missing key must be
 * loud), so an unresolved key comes back as the key itself. Showing `suggest_q_7`
 * to a player is worse than showing nine suggestions, so those are dropped.
 */
export function suggestedQuestions(translate: (key: string) => string): string[] {
  return SUGGESTED_QUESTION_KEYS.map((key) => translate(key)).filter(
    (text) => text !== '' && !SUGGESTED_QUESTION_KEYS.includes(text),
  )
}
