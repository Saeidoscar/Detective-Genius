/**
 * The switches V1 actually honours, and nothing else.
 *
 * V1's settings screen has four real controls — language, theme, sound effects,
 * haptics — and a card of developer test buttons. `playSfx()` reads the sound
 * switch before every cue and the haptic switch before every vibration; both
 * choices are written to `localStorage` so they survive a relaunch. The theme is a
 * `light-theme` class on `<body>`.
 *
 * This module is the same idea with one difference: the switches apply
 * immediately, because a toggle that only takes effect after a restart is not a
 * setting, it is a request.
 */

export const SETTINGS_KEY = 'dg:v2:settings'

export type Theme = 'dark' | 'light'

export interface Settings {
  readonly theme: Theme
  readonly sfx: boolean
  readonly haptics: boolean
}

/** Noir is the product's face, so dark is the default — same as V1. */
export const DEFAULT_SETTINGS: Settings = { theme: 'dark', sfx: true, haptics: true }

export function readSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (raw === null) return DEFAULT_SETTINGS
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return DEFAULT_SETTINGS
    const record = parsed as Record<string, unknown>
    return {
      theme: record.theme === 'light' ? 'light' : 'dark',
      // Default on, like V1's `checked` switches; only an explicit false turns
      // a cue off.
      sfx: record.sfx !== false,
      haptics: record.haptics !== false,
    }
  } catch {
    return DEFAULT_SETTINGS
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    /* storage may be unavailable; the choice still applies to this session */
  }
}

/**
 * Puts the theme on the document, where the stylesheet can see it.
 *
 * `data-dg-theme` rather than a class: the root element is also what `dir` lives
 * on, and one attribute per concern keeps the two from overwriting each other.
 */
export function applyTheme(theme: Theme): void {
  if (typeof document === 'undefined') return
  document.documentElement.dataset.dgTheme = theme
  document.documentElement.style.colorScheme = theme
}
