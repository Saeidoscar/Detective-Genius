import { useTranslation } from 'react-i18next'
import { useSession } from '../../state/session'

/**
 * Says what the transport knows about the link to the host (register item CLI-7).
 *
 * The text is deliberately about the *link*, not about the game: `unstable`
 * means "retrying", `offline` means "no answer from the host". It never claims
 * the match is over, and it never claims the match is fine.
 *
 * Only shown inside a room: on the home screen there is no link to describe.
 */
export function ConnectionBanner() {
  const { t } = useTranslation()
  const connection = useSession((s) => s.connection)
  const screen = useSession((s) => s.screen)

  if (screen === 'home' || connection === 'connected') return null

  const offline = connection === 'offline'
  return (
    <div
      className={offline ? 'dg-banner dg-banner--danger' : 'dg-banner'}
      role="status"
      aria-live="polite"
    >
      {t(offline ? 'v2_connection_offline' : 'v2_connection_unstable')}
    </div>
  )
}
