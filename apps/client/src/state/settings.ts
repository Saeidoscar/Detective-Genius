/**
 * The switches this build honours, and nothing else.
 *
 * V1's settings screen had four real controls — language, theme, sound effects,
 * haptics — and a card of developer buttons that wrote game state from the
 * client. V2 keeps the four, adds the presentation switches a profile screen
 * needs (type size, density, contrast, motion, decoration) and leaves the
 * developer card out, because that is exactly the habit this build exists to
 * make impossible.
 *
 * The rule for adding anything here: **the code it claims to control must read
 * it**. Every value below is applied to the document by `applySettings`, and
 * each one has a CSS rule (or a `usesReducedMotion()` caller) on the other end.
 * A switch with no reader is a lie with a toggle on it.
 *
 * Sound and haptics are read fresh on every cue (`ui/feedback.ts`), so flipping
 * one takes effect on the next cue rather than after a relaunch.
 */

import { asBoolean, asRecord, oneOf, readStored, writeStored } from './storage'

export const SETTINGS_KEY = 'dg:v2:settings'
export const SETTINGS_SCHEMA = 2

/**
 * `system` follows the phone's own light/dark setting and keeps following it —
 * the listener is attached once per document.
 */
export type Theme = 'dark' | 'light' | 'system'
export type Accent = 'brass' | 'lapis' | 'pomegranate' | 'jade'
export type TextScale = 'small' | 'default' | 'large'
export type Density = 'comfortable' | 'compact'

export interface Settings {
  readonly schemaVersion: number
  readonly theme: Theme
  readonly accent: Accent
  readonly textScale: TextScale
  readonly density: Density
  readonly sfx: boolean
  readonly music: boolean
  readonly haptics: boolean
  /** Honoured even when the OS does not ask for it. */
  readonly reduceMotion: boolean
  readonly highContrast: boolean
  /** The ornament — tile bands, grain, bevels. Off is calmer, not broken. */
  readonly decorativeEffects: boolean
  readonly confirmLeaveMatch: boolean
  readonly showTutorialHints: boolean
}

/** Noir is the product's face, so dark is the default — same as V1. */
export const DEFAULT_SETTINGS: Settings = {
  schemaVersion: SETTINGS_SCHEMA,
  theme: 'dark',
  accent: 'brass',
  textScale: 'default',
  density: 'comfortable',
  sfx: true,
  music: false,
  haptics: true,
  reduceMotion: false,
  highContrast: false,
  decorativeEffects: true,
  confirmLeaveMatch: true,
  showTutorialHints: true,
}

export const ACCENTS: readonly Accent[] = ['brass', 'lapis', 'pomegranate', 'jade']

/** Validates a settings-shaped record. Used by the reader and by imports. */
export function parseSettingsRecord(record: Record<string, unknown> | null): Settings {
  if (record === null) return DEFAULT_SETTINGS
  return {
    schemaVersion: SETTINGS_SCHEMA,
    theme: oneOf(record.theme, ['dark', 'light', 'system'] as const, DEFAULT_SETTINGS.theme),
    accent: oneOf(record.accent, ACCENTS, DEFAULT_SETTINGS.accent),
    textScale: oneOf(record.textScale, ['small', 'default', 'large'] as const, 'default'),
    density: oneOf(record.density, ['comfortable', 'compact'] as const, 'comfortable'),
    // Default on, like V1's `checked` switches; only an explicit false turns
    // a cue off.
    sfx: asBoolean(record.sfx, true),
    music: asBoolean(record.music, false),
    haptics: asBoolean(record.haptics, true),
    reduceMotion: asBoolean(record.reduceMotion, false),
    highContrast: asBoolean(record.highContrast, false),
    decorativeEffects: asBoolean(record.decorativeEffects, true),
    confirmLeaveMatch: asBoolean(record.confirmLeaveMatch, true),
    showTutorialHints: asBoolean(record.showTutorialHints, true),
  }
}

export function readSettings(): Settings {
  return parseSettingsRecord(asRecord(readStored(SETTINGS_KEY)))
}

export function saveSettings(settings: Settings): boolean {
  return writeStored(SETTINGS_KEY, settings)
}

/** The OS preference, when there is a document to ask. */
export function prefersDark(): boolean {
  if (typeof globalThis.matchMedia !== 'function') return true
  try {
    return globalThis.matchMedia('(prefers-color-scheme: dark)').matches
  } catch {
    return true
  }
}

export function resolvesToDark(theme: Theme): boolean {
  return theme === 'system' ? prefersDark() : theme === 'dark'
}

let systemListenerAttached = false

/**
 * Writes the whole appearance onto the document: the theme (resolved, so the
 * stylesheet never has to know what `system` means), the accent, the type
 * scale, the density and the accessibility switches. One attribute per concern,
 * because `dir` and `lang` also live on this element.
 */
export function applySettings(settings: Settings): void {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("dg-music", {detail: settings.music}))
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.dataset.dgTheme = resolvesToDark(settings.theme) ? 'dark' : 'light'
  root.dataset.dgThemeChoice = settings.theme
  root.dataset.dgAccent = settings.accent
  root.dataset.dgTextScale = settings.textScale
  root.dataset.dgDensity = settings.density
  root.dataset.dgMotion = settings.reduceMotion ? 'reduced' : 'full'
  root.dataset.dgContrast = settings.highContrast ? 'high' : 'normal'
  root.dataset.dgDecor = settings.decorativeEffects ? 'on' : 'off'
  root.style.colorScheme = resolvesToDark(settings.theme) ? 'dark' : 'light'

  // `system` keeps listening; a fixed choice detaches nothing, it just stops
  // being consulted. Attached once, and only where the API exists.
  if (settings.theme === 'system' && !systemListenerAttached && typeof globalThis.matchMedia === 'function') {
    systemListenerAttached = true
    try {
      globalThis.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        applySettings(readSettings())
      })
    } catch {
      /* a browser without the listener still gets the theme at launch */
    }
  }
}

/** Kept for the boot path and for callers that only change the theme. */
export function applyTheme(theme: Theme): void {
  applySettings({ ...readSettings(), theme })
}

/** Everything back to the shipped defaults — scoped, and it says so. */
export function resetSettings(): Settings {
  saveSettings(DEFAULT_SETTINGS)
  applySettings(DEFAULT_SETTINGS)
  return DEFAULT_SETTINGS
}

/**
 * Whether motion should be suppressed: the player's switch, or the OS asking.
 * Components that animate anything call this rather than testing one source.
 */
export function usesReducedMotion(settings: Settings = readSettings()): boolean {
  if (settings.reduceMotion) return true
  if (typeof globalThis.matchMedia !== 'function') return false
  try {
    return globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}
