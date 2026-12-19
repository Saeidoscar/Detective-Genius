import { useTranslation } from 'react-i18next'
import { SUPPORTED_LANGUAGES, setLanguage, type Language } from '../../i18n'
import { useSession } from '../../state/session'

/**
 * Language selector.
 *
 * Each option is labelled with its own endonym ("فارسی", "English") — the one
 * place where a Persian token legitimately appears in English mode, because a
 * language picker that hides the language's own name is unusable. The language
 * purity test allowlists exactly these two labels.
 */
export function LanguageSwitch() {
  const { i18n } = useTranslation()
  const setLanguageChoice = useSession((s) => s.setLanguageChoice)
  const active = i18n.language as Language

  return (
    <div className="dg-lang" role="group">
      {SUPPORTED_LANGUAGES.map((language) => (
        <button
          key={language}
          type="button"
          aria-pressed={active === language}
          onClick={() => {
            setLanguageChoice(language)
            void setLanguage(language)
          }}
        >
          {language === 'fa' ? 'فارسی' : 'English'}
        </button>
      ))}
    </div>
  )
}
