import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { setLanguage } from '../../i18n'
import { applyTheme, readSettings, saveSettings, type Settings, type Theme } from '../../state/settings'
import { useSession } from '../../state/session'
import { cue } from '../feedback'
import { BottomNav } from '../components/BottomNav'

/**
 * The four settings V1 has, all of them doing something.
 *
 * Language, theme, sound and haptics are the switches V1's `playSfx()` and
 * `setTheme()` actually read. Each of them here applies on the spot and survives a
 * relaunch. V1's fifth card — the developer buttons that fast-forwarded the clock
 * and forced a Joker — is deliberately absent: those wrote game state from the
 * client, which is exactly the habit V2 is built to make impossible.
 */
export function SettingsScreen() {
  const { t } = useTranslation()
  const language = useSession((state) => state.language)
  const setLanguageChoice = useSession((state) => state.setLanguageChoice)
  const [settings, setSettings] = useState<Settings>(() => readSettings())

  const update = (next: Partial<Settings>): void => {
    const merged: Settings = { ...settings, ...next }
    setSettings(merged)
    saveSettings(merged)
    if (next.theme) applyTheme(next.theme)
    // The cue uses the *new* settings, so turning sound off is audible once.
    cue('tap')
  }

  const languages: readonly { id: 'fa' | 'en'; labelKey: string }[] = [
    { id: 'fa', labelKey: 'ui_persian_fa' },
    { id: 'en', labelKey: 'ui_en' },
  ]
  // Night and day are the two palettes the stylesheet actually carries: lapis
  // and gold leaf, or ivory and terracotta. Same layout, same type, two moods.
  const themes: readonly { id: Theme; labelKey: string; glyph: string }[] = [
    { id: 'dark', labelKey: 'ui_dark_mode', glyph: '🌙' },
    { id: 'light', labelKey: 'ui_light_mode', glyph: '☀️' },
  ]

  return (
    <main className="dg-screen">
      <header className="dg-row">
        <h1 className="dg-heading">{t('settings_title')}</h1>
      </header>

      <section className="dg-panel" aria-labelledby="settings-language">
        <h2 className="dg-heading" id="settings-language">
          {t('settings_language')}
        </h2>
        <div className="dg-row">
          {languages.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className={language === entry.id ? 'dg-btn dg-btn--gold' : 'dg-btn dg-btn--ghost'}
              aria-pressed={language === entry.id}
              onClick={() => {
                setLanguageChoice(entry.id)
                void setLanguage(entry.id)
                cue('tap')
              }}
            >
              {t(entry.labelKey)}
            </button>
          ))}
        </div>
      </section>

      <section className="dg-panel" aria-labelledby="settings-theme">
        <h2 className="dg-heading" id="settings-theme">
          {t('settings_theme')}
        </h2>
        <div className="dg-row">
          {themes.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className={settings.theme === entry.id ? 'dg-btn dg-btn--gold' : 'dg-btn dg-btn--ghost'}
              aria-pressed={settings.theme === entry.id}
              onClick={() => update({ theme: entry.id })}
            >
              <span aria-hidden="true">{entry.glyph}</span> {t(entry.labelKey)}
            </button>
          ))}
        </div>
      </section>

      <section className="dg-panel" aria-labelledby="settings-feedback">
        <h2 className="dg-heading" id="settings-feedback">
          {t('v2_settings_feedback')}
        </h2>

        <label className="dg-switch" htmlFor="setting-sfx">
          <span>{t('settings_sound_fx')}</span>
          <input
            id="setting-sfx"
            type="checkbox"
            className="dg-switch__input"
            checked={settings.sfx}
            onChange={(event) => update({ sfx: event.target.checked })}
          />
          <span className="dg-switch__track" aria-hidden="true" />
        </label>

        <label className="dg-switch" htmlFor="setting-haptics">
          <span>{t('settings_haptics')}</span>
          <input
            id="setting-haptics"
            type="checkbox"
            className="dg-switch__input"
            checked={settings.haptics}
            onChange={(event) => update({ haptics: event.target.checked })}
          />
          <span className="dg-switch__track" aria-hidden="true" />
        </label>

        <p className="dg-muted">{t('v2_settings_feedback_note')}</p>
      </section>

      <BottomNav />
    </main>
  )
}
