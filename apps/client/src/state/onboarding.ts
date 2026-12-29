import { hasCompletedSetup } from './setup'

/**
 * "Has this person seen the rules yet?"
 *
 * V1 opens on a seven-card explanation of the game before the home hub. That is
 * the first-run experience the brief asks V2 to keep, and it is also the only
 * place a new player learns that one seat is the Joker.
 *
 * The flag is deliberately *not* part of the session store: it survives a
 * process kill, and a reinstall is the only thing that should bring the tour
 * back. A failed read (private mode, storage disabled) is treated as "seen", so
 * the app never traps somebody on a card they cannot dismiss.
 */

export const ONBOARDING_KEY = 'dg:v2:onboarding'

export function hasSeenOnboarding(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_KEY) === '1'
  } catch {
    return true
  }
}

export function markOnboardingSeen(): void {
  try {
    localStorage.setItem(ONBOARDING_KEY, '1')
  } catch {
    /* storage may be unavailable; the tour simply appears next launch */
  }
}

/**
 * The screen a launch starts on.
 *
 * Rules first, then the two questions about the person holding the phone, then
 * the hub. Each step is remembered separately, so a player who read the rules on
 * an older build is still asked who they are — once.
 */
export function initialScreen(): 'onboarding' | 'setup' | 'home' {
  if (!hasSeenOnboarding()) return 'onboarding'
  return hasCompletedSetup() ? 'home' : 'setup'
}
