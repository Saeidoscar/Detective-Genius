import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * One settings section, with its own reset.
 *
 * A single global "reset everything" button is the wrong shape for a screen that
 * now holds an identity, a history and a set of cosmetics: one tap would erase a
 * player's archive while they were trying to put the type size back. So each
 * section resets only what it owns, and the destructive actions at the bottom are
 * separate, labelled, and ask first.
 */
export function SettingsSection({
  id,
  titleKey,
  introKey,
  onReset,
  children,
}: {
  id: string
  titleKey: string
  introKey?: string
  onReset?: () => void
  children: ReactNode
}) {
  const { t } = useTranslation()
  const headingId = `settings-${id}`
  return (
    <section className="dg-panel" aria-labelledby={headingId} data-section={id}>
      <div className="dg-row">
        <h2 className="dg-heading" id={headingId}>
          {t(titleKey)}
        </h2>
        <div className="dg-spacer" />
        {onReset === undefined ? null : (
          <button type="button" className="dg-btn dg-btn--ghost" onClick={onReset}>
            {t('settings_reset_section')}
          </button>
        )}
      </div>
      {introKey === undefined ? null : <p className="dg-muted">{t(introKey)}</p>}
      {children}
    </section>
  )
}

/** A labelled on/off row, used by every boolean in the settings screen. */
export function SettingsSwitch({
  id,
  labelKey,
  noteKey,
  checked,
  onChange,
}: {
  id: string
  labelKey: string
  noteKey?: string
  checked: boolean
  onChange: (next: boolean) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="dg-setting">
      <label className="dg-switch" htmlFor={`setting-${id}`}>
        <span>{t(labelKey)}</span>
        <input
          id={`setting-${id}`}
          type="checkbox"
          className="dg-switch__input"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="dg-switch__track" aria-hidden="true" />
      </label>
      {noteKey === undefined ? null : <p className="dg-muted dg-setting__note">{t(noteKey)}</p>}
    </div>
  )
}

/** A row of exclusive choices — theme, accent, type size, density. */
export function SettingsChoice<T extends string>({
  id,
  labelKey,
  options,
  value,
  onChange,
}: {
  id: string
  labelKey: string
  options: readonly { readonly id: T; readonly labelKey: string; readonly glyph?: string }[]
  value: T
  onChange: (next: T) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="dg-setting">
      <p className="dg-eyebrow" id={`setting-${id}-label`}>
        {t(labelKey)}
      </p>
      <div className="dg-row" role="group" aria-labelledby={`setting-${id}-label`}>
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            className={value === option.id ? 'dg-btn dg-btn--gold' : 'dg-btn dg-btn--ghost'}
            aria-pressed={value === option.id}
            onClick={() => onChange(option.id)}
          >
            {option.glyph === undefined ? null : <span aria-hidden="true">{option.glyph} </span>}
            {t(option.labelKey)}
          </button>
        ))}
      </div>
    </div>
  )
}
