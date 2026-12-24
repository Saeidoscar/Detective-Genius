import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { readSettings } from '../../state/settings'
import { cue } from '../feedback'

/**
 * Leaving a live case, with the guard the player asked for.
 *
 * "Confirm before leaving" is only a setting if something reads it — this is the
 * something. One tap becomes two when the switch is on (the default), and the
 * second tap is a labelled choice rather than a timer that expires while a phone
 * is being passed around.
 *
 * The settings are read at click time, not at mount: a player who turns the guard
 * off on the settings screen should not have to restart the match to get an
 * unguarded exit.
 */
export function LeaveMatchButton({
  label,
  confirmLabel,
  onLeave,
  className = 'dg-btn dg-btn--ghost',
}: {
  label: string
  /** Shown on the second, confirming tap ("Leave the case"). */
  confirmLabel?: string
  onLeave: () => void
  className?: string
}) {
  const { t } = useTranslation()
  const [confirming, setConfirming] = useState(false)

  if (!confirming) {
    return (
      <button
        type="button"
        className={className}
        onClick={() => {
          if (readSettings().confirmLeaveMatch) {
            setConfirming(true)
            cue('tap')
            return
          }
          onLeave()
        }}
      >
        {label}
      </button>
    )
  }

  return (
    <div className="dg-row dg-confirm" role="group" aria-label={t('leave_confirm_label')}>
      <span className="dg-muted">{t('leave_confirm_question')}</span>
      <button
        type="button"
        className="dg-btn dg-btn--danger"
        onClick={() => {
          setConfirming(false)
          onLeave()
        }}
      >
        {confirmLabel ?? t('leave_confirm_yes')}
      </button>
      <button type="button" className="dg-btn dg-btn--ghost" onClick={() => setConfirming(false)}>
        {t('leave_confirm_stay')}
      </button>
    </div>
  )
}
