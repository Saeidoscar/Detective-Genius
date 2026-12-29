/**
 * "Has this person set their dossier up yet?"
 *
 * The rules cards explain the game; they do not ask who is holding the phone.
 * That came second — language first, because every word after it depends on the
 * answer, then the hand their evidence is written in. Both choices already have
 * a home: the language lives in `dg:language` (state/session, i18n), the hand is
 * the `signature-style` cosmetic every profile owns from the first launch.
 *
 * The flag is separate from the onboarding flag on purpose. Somebody who read
 * the rules on an older build should still be asked this once; somebody who
 * skipped it should not be asked again on every launch. A failed read is treated
 * as "done" — the app must never trap a player in a setup step they cannot
 * leave, which is also why the screen itself offers "later".
 */

export const SETUP_KEY = 'dg:v2:setup'

export function hasCompletedSetup(): boolean {
  try {
    return localStorage.getItem(SETUP_KEY) === '1'
  } catch {
    return true
  }
}

export function markSetupComplete(): void {
  try {
    localStorage.setItem(SETUP_KEY, '1')
  } catch {
    /* storage unavailable: the step simply appears next launch */
  }
}

/**
 * Ask again — used by Settings' "Run setup again".
 *
 * The language is not cleared: only the *asking* is. A player who wants to
 * re-read the two steps should not find the interface they are reading them in
 * changed underneath them.
 */
export function resetSetup(): void {
  try {
    localStorage.removeItem(SETUP_KEY)
  } catch {
    /* storage unavailable: the screen is still reachable from Settings this session */
  }
}
