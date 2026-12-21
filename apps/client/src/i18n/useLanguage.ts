import { useTranslation } from 'react-i18next'
import type { Language } from './index'

/**
 * The language actually rendering right now, for formatters.
 *
 * Read from i18next rather than from session state: i18next is what decides
 * which strings appear, so it is what decides which digits should appear next to
 * them. Anything else and the two can disagree for a render.
 */
export function useLanguage(): Language {
  const { i18n } = useTranslation()
  return i18n.resolvedLanguage === 'en' ? 'en' : 'fa'
}
