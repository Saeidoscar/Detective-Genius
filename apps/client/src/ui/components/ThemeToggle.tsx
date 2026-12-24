import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { applyTheme, readSettings, saveSettings, type Theme } from '../../state/settings'

/**
 * Day and night, one tap away.
 *
 * The switch already existed in Settings; nobody found it, because a table plays
 * at night and a table plays at noon and the mood is part of the game. It lives
 * in the header now, and it is a real toggle: the whole palette moves between the
 * lapis hall and the ivory courtyard, not a single accent colour.
 *
 * The choice is the same `Settings.theme` value Settings writes, so the two
 * controls can never disagree.
 */
export function ThemeToggle() {
  const { t } = useTranslation()
  const [theme, setTheme] = useState<Theme>(() => readSettings().theme)

  const flip = (): void => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    applyTheme(next)
    saveSettings({ ...readSettings(), theme: next })
  }

  const label = theme === 'dark' ? t('theme_switch_to_day') : t('theme_switch_to_night')

  return (
    <button
      type="button"
      className="dg-theme-toggle"
      onClick={flip}
      aria-label={label}
      title={label}
    >
      <span className="dg-theme-toggle__glyph" aria-hidden="true">
        {theme === 'dark' ? '🌙' : '☀️'}
      </span>
      <span>{theme === 'dark' ? t('theme_night') : t('theme_day')}</span>
    </button>
  )
}
