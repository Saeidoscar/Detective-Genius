import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './locales/en.json'
import fa from './locales/fa.json'

export const SUPPORTED_LANGUAGES = ['fa', 'en'] as const
export type Language = (typeof SUPPORTED_LANGUAGES)[number]

export const STORAGE_KEY = 'dg:language'

/**
 * Persian-first, with a browser override.
 *
 * Decision D-5 (recommended in the V2 plan, still reversible): the product is
 * Persian by origin, so 'fa' is the default rather than the fallback. An
 * explicit stored choice wins; otherwise a browser that clearly prefers English
 * gets English. Never mix: one language is active at a time, and i18next is
 * configured with no fallback language so a missing key is visible instead of
 * silently rendering the other language.
 */
export function resolveInitialLanguage(stored: string | null, navigatorLanguage: string): Language {
  if (stored === 'fa' || stored === 'en') return stored
  return navigatorLanguage.toLowerCase().startsWith('en') ? 'en' : 'fa'
}

export function isRtl(language: Language): boolean {
  return language === 'fa'
}

function readStoredLanguage(): string | null {
  try {
    return globalThis.localStorage?.getItem(STORAGE_KEY) ?? null
  } catch {
    return null
  }
}

const initialLanguage = resolveInitialLanguage(
  readStoredLanguage(),
  globalThis.navigator?.language ?? 'fa',
)

i18n.use(initReactI18next).init({
  resources: {
    fa: { translation: fa },
    en: { translation: en },
  },
  lng: initialLanguage,
  // No fallback language on purpose: falling back is how mixed-language
  // screens appear. A missing key must be loud, and a test enforces it.
  fallbackLng: false,
  supportedLngs: [...SUPPORTED_LANGUAGES],
  interpolation: { escapeValue: false },
  initImmediate: false,
  returnNull: false,
})

export function applyDocumentLanguage(language: Language): void {
  if (typeof document === 'undefined') return
  document.documentElement.lang = language
  document.documentElement.dir = isRtl(language) ? 'rtl' : 'ltr'
}

export async function setLanguage(language: Language): Promise<void> {
  await i18n.changeLanguage(language)
  applyDocumentLanguage(language)
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, language)
  } catch {
    /* storage unavailable (private mode / native shell): language still applies */
  }
}

i18n.on('languageChanged', (lng) => applyDocumentLanguage(lng as Language))
applyDocumentLanguage(initialLanguage)

export default i18n
