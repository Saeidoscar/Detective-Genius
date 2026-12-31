import { onlineApiDefault,serverOrigin } from '../../config'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { setLanguage } from '../../i18n'
import {
  ACCENTS,
  applySettings,
  readSettings,
  resetSettings,
  saveSettings,
  usesReducedMotion,
  type Accent,
  type Density,
  type Settings,
  type TextScale,
  type Theme,
} from '../../state/settings'
import { useSession } from '../../state/session'
import { cue, vibrate } from '../feedback'
import { BottomNav } from '../components/BottomNav'
import { DataPanel } from '../components/DataPanel'
import { resetSetup } from '../../state/setup'
import { SettingsChoice, SettingsSection, SettingsSwitch } from '../components/SettingsSection'

/**
 * Settings, grouped by what the player is trying to change.
 *
 * Every control here is read by code that does something: the theme and the
 * accent are document attributes the stylesheet consumes, the type scale is a
 * root `font-size`, the density and decoration switches are attributes with
 * rules, the motion switch is honoured by `usesReducedMotion()` as well as by CSS,
 * and the leave guard is read by `LeaveMatchButton` at click time.
 *
 * Two things are deliberately absent. V1's developer card (fast-forward the
 * clock, force a Joker) wrote game state from the client, which is the habit V2
 * exists to make impossible. And there is no "sync" or "cloud backup", because
 * neither exists — the data panel says so in words instead of offering a button
 * that would fail.
 */
export function SettingsScreen() {
  const { t } = useTranslation()
  const language = useSession((state) => state.language)
  const setLanguageChoice = useSession((state) => state.setLanguageChoice)
  const [settings, setSettings] = useState<Settings>(() => readSettings())
  const [endpoint, setEndpoint] = useState(onlineApiDefault)
  const [savedServer, saved] = useState('')
  const [receipt, setReceipt] = useState('')
  const [, forceRefresh] = useState(0)

  const update = (next: Partial<Settings>): void => {
    const merged: Settings = { ...settings, ...next }
    setSettings(merged)
    const ok = saveSettings(merged)
    applySettings(merged)
    // The cue uses the *new* settings, so turning sound off is audible once.
    cue('tap')
    setReceipt(ok ? t('settings_saved_receipt') : t('storage_failed'))
  }

  const languages: readonly { id: 'fa' | 'en'; labelKey: string }[] = [
    { id: 'fa', labelKey: 'ui_persian_fa' },
    { id: 'en', labelKey: 'ui_en' },
  ]
  // Night and day are the two palettes the stylesheet carries; `system` follows
  // the phone and keeps following it.
  const themes: readonly { id: Theme; labelKey: string; glyph: string }[] = [
    { id: 'dark', labelKey: 'ui_dark_mode', glyph: '🌙' },
    { id: 'light', labelKey: 'ui_light_mode', glyph: '☀️' },
    { id: 'system', labelKey: 'settings_theme_system', glyph: '📱' },
  ]
  const accents: readonly { id: Accent; labelKey: string }[] = ACCENTS.map((id) => ({
    id,
    labelKey: `settings_accent_${id}`,
  }))
  const textScales: readonly { id: TextScale; labelKey: string }[] = [
    { id: 'small', labelKey: 'settings_text_small' },
    { id: 'default', labelKey: 'settings_text_default' },
    { id: 'large', labelKey: 'settings_text_large' },
  ]
  const densities: readonly { id: Density; labelKey: string }[] = [
    { id: 'comfortable', labelKey: 'settings_density_comfortable' },
    { id: 'compact', labelKey: 'settings_density_compact' },
  ]

  return (
    <main className="dg-screen">
      <header className="dg-row">
        <h1 className="dg-heading">{t('settings_title')}</h1>
      </header>

      <details className="dg-panel server-picker">
        <summary>{language==='fa'?'سرور بازی آنلاین':'Online game server'}</summary>
        <p>{language==='fa'?'نشانی سرور مورد اعتماد خود را وارد کنید. برای بازی در اینترنت از HTTPS استفاده کنید.':'Use a trusted server. Internet play requires HTTPS. Local HTTP is unencrypted.'}</p>
        <input aria-label={language==='fa'?'نشانی سرور':'Server URL'} type="url" className="dg-input" dir="ltr" value={endpoint} onChange={e=>{setEndpoint(e.target.value);saved('')}}/>
        <button disabled={!!endpoint && !serverOrigin(endpoint)} className="dg-btn" onClick={()=>{
          try {
            const origin=serverOrigin(endpoint)
            if(origin)localStorage.setItem('dg:v2:server',origin)
            else localStorage.removeItem('dg:v2:server')
            setEndpoint(onlineApiDefault());saved(t('settings_saved_receipt'))
          }catch{saved(t('storage_failed'))}
        }}>{language==='fa'?'ذخیره':'Save server'}</button>
        {savedServer && <p role="status">{savedServer}</p>}
      </details>
      <SettingsSection id="language" titleKey="settings_language">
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
      </SettingsSection>

      <SettingsSection
        id="appearance"
        titleKey="settings_appearance"
        introKey="settings_appearance_intro"
        onReset={() => {
          const next: Settings = { ...settings, theme: 'dark', accent: 'brass', textScale: 'default', density: 'comfortable' }
          setSettings(next)
          saveSettings(next)
          applySettings(next)
          setReceipt(t('settings_saved_receipt'))
        }}
      >
        <SettingsChoice id="theme" labelKey="settings_theme" options={themes} value={settings.theme} onChange={(theme) => update({ theme })} />
        <SettingsChoice id="accent" labelKey="settings_accent" options={accents} value={settings.accent} onChange={(accent) => update({ accent })} />
        <SettingsChoice id="text" labelKey="settings_text_size" options={textScales} value={settings.textScale} onChange={(textScale) => update({ textScale })} />
        <SettingsChoice id="density" labelKey="settings_density" options={densities} value={settings.density} onChange={(density) => update({ density })} />
      </SettingsSection>

      <SettingsSection
        id="feedback"
        titleKey="v2_settings_feedback"
        introKey="v2_settings_feedback_note"
        onReset={() => {
          const next: Settings = { ...settings, sfx: true, music: false, haptics: true }
          setSettings(next)
          saveSettings(next)
          applySettings(next)
          setReceipt(t('settings_saved_receipt'))
        }}
      >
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

        <label className="dg-switch" htmlFor="setting-music">
          <span>{t('settings_music')}</span>
          <input
            id="setting-music"
            type="checkbox"
            className="dg-switch__input"
            checked={settings.music}
            onChange={(event) => update({ music: event.target.checked })}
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

        <div className="dg-row">
          <button type="button" className="dg-btn dg-btn--ghost" onClick={() => cue('success')}>
            {t('settings_test_sound')}
          </button>
          <button type="button" className="dg-btn dg-btn--ghost" onClick={() => vibrate()}>
            {t('settings_test_haptic')}
          </button>
        </div>
      </SettingsSection>

      <SettingsSection
        id="accessibility"
        titleKey="settings_accessibility"
        introKey="settings_accessibility_intro"
        onReset={() => {
          const next: Settings = { ...settings, reduceMotion: false, decorativeEffects: true, highContrast: false }
          setSettings(next)
          saveSettings(next)
          applySettings(next)
          setReceipt(t('settings_saved_receipt'))
        }}
      >
        <SettingsSwitch
          id="reduce-motion"
          labelKey="settings_reduce_motion"
          noteKey="settings_reduce_motion_note"
          checked={settings.reduceMotion}
          onChange={(reduceMotion) => update({ reduceMotion })}
        />
        <SettingsSwitch
          id="decor"
          labelKey="settings_decorative"
          noteKey="settings_decorative_note"
          checked={settings.decorativeEffects}
          onChange={(decorativeEffects) => update({ decorativeEffects })}
        />
        <SettingsSwitch
          id="contrast"
          labelKey="settings_high_contrast"
          noteKey="settings_high_contrast_note"
          checked={settings.highContrast}
          onChange={(highContrast) => update({ highContrast })}
        />
        <p className="dg-muted">
          {usesReducedMotion(settings) ? t('settings_motion_now_on') : t('settings_motion_now_off')}
        </p>
      </SettingsSection>

      <SettingsSection id="table" titleKey="settings_table" introKey="settings_table_intro">
        <SettingsSwitch
          id="confirm-leave"
          labelKey="settings_confirm_leave"
          noteKey="settings_confirm_leave_note"
          checked={settings.confirmLeaveMatch}
          onChange={(confirmLeaveMatch) => update({ confirmLeaveMatch })}
        />
        <SettingsSwitch
          id="hints"
          labelKey="settings_hints"
          noteKey="settings_hints_note"
          checked={settings.showTutorialHints}
          onChange={(showTutorialHints) => update({ showTutorialHints })}
        />
      </SettingsSection>

      <DataPanel
        onDataChanged={() => {
          forceRefresh((value) => value + 1)
          setSettings(readSettings())
        }}
      />

      <SettingsSection
        id="setup"
        titleKey="settings_setup_title"
        introKey="settings_setup_intro"
      >
        <div className="dg-row">
          <button
            type="button"
            className="dg-btn dg-btn--ghost"
            onClick={() => {
              resetSetup()
              // The screen is a route, not a modal: setup reopens as the screen a
              // launch would have shown, and "later" comes straight back here.
              useSession.setState({ screen: 'setup' })
            }}
          >
            {t('settings_setup_run')}
          </button>
        </div>
      </SettingsSection>

      <SettingsSection id="about" titleKey="settings_about" introKey="settings_about_intro">
        <p className="dg-muted">{t('settings_about_local_only')}</p>
        <div className="dg-row">
          <button
            type="button"
            className="dg-btn dg-btn--ghost"
            onClick={() => {
              const next = resetSettings()
              setSettings(next)
              setReceipt(t('settings_reset_done'))
            }}
          >
            {t('settings_reset_all')}
          </button>
        </div>
      </SettingsSection>

      <p className="dg-muted" role="status">
        {receipt}
      </p>

      <BottomNav />
    </main>
  )
}
