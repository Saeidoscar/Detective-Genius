import { useTranslation } from 'react-i18next'
import { revealHand, passThePhone } from '../../state/localGame'
import { useSession } from '../../state/session'

/**
 * The cover over the pass-the-phone game.
 *
 * Between one detective and the next, the board is not merely hidden — it is not
 * mounted. A phone handed across a table is a small screen next to three pairs of
 * eyes; an overlay that dims the questions would still be readable from arm's
 * length. So this replaces the screen outright, and the phase-level facts it
 * shows (which round, how many detectives are still in) are facts every player
 * already knows.
 */
export function HandoverCover() {
  const { t } = useTranslation()
  const local = useSession((state) => state.local)
  const host = useSession((state) => state.host)

  if (local === null || !local.awaitingHandover) return null

  const eliminated = host?.isEliminated === true
  const phase = host?.phase ?? 'LOBBY'

  return (
    <main className="dg-screen dg-cover">
      <header className="dg-row">
        <h1 className="dg-brand">
          <img className="dg-logo" src="logo-192.png" alt="" aria-hidden="true" />
          {t('app_brand')}
        </h1>
      </header>

      <p className="dg-eyebrow">{t('local_cover_eyebrow')}</p>
      <h2 className="dg-cover__name">{t('local_cover_title', { name: local.nickname })}</h2>
      <p className="dg-muted">{t('local_cover_body')}</p>

      <ul className="dg-list dg-cover__facts">
        <li className="dg-row">
          <span>{t('local_cover_phase')}</span>
          <span className="dg-tag dg-tag--gold">{t(`local_phase_${phase.toLowerCase()}`)}</span>
        </li>
        <li className="dg-row">
          <span>{t('local_cover_seat')}</span>
          <span className="dg-tag">{local.playerId.toUpperCase()}</span>
        </li>
        {eliminated ? (
          <li className="dg-row">
            <span>{t('local_cover_status')}</span>
            <span className="dg-tag">{t('local_cover_eliminated')}</span>
          </li>
        ) : null}
      </ul>

      <button type="button" className="dg-btn dg-btn--gold" onClick={revealHand}>
        {t('local_cover_cta', { name: local.nickname })}
      </button>
      <p className="dg-muted dg-cover__hint">{t('local_cover_hint')}</p>
    </main>
  )
}

/**
 * The bar that says whose hand the phone is in, with the hand-over control.
 *
 * Only shown for a local case: over the LAN a player's turn is their own phone,
 * so there is nothing to pass.
 */
export function LocalTurnBar() {
  const { t } = useTranslation()
  const local = useSession((state) => state.local)
  const host = useSession((state) => state.host)

  if (local === null || local.awaitingHandover) return null

  return (
    <section className="dg-turnbar" aria-label={t('local_turnbar_label')}>
      <p className="dg-turnbar__who">
        <span className="dg-eyebrow">{t('local_holding')}</span>
        <strong>{local.nickname}</strong>
      </p>
      {host?.phase === 'INVESTIGATION' ? (
        <button type="button" className="dg-btn dg-btn--ghost" onClick={passThePhone}>
          {t('local_pass_phone')}
        </button>
      ) : null}
    </section>
  )
}
