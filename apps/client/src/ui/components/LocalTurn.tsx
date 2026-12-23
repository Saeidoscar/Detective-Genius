import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { revealHand, passThePhone, passThePhoneTo } from '../../state/localGame'
import { useSession } from '../../state/session'

/**
 * Who takes the phone next.
 *
 * The old behaviour was strict hand-to-hand: after every turn the phone went to
 * the next detective in seating order, whether or not that detective had
 * anything to do. Reported from play: "sometimes a player doesn't need to get the
 * phone". So the holder chooses. The list shows every other seat, marks the ones
 * who are out of the case, and passes the phone to whichever name is tapped.
 */
function SeatChooser({ currentId, onBack }: { readonly currentId: string; readonly onBack?: () => void }) {
  const { t } = useTranslation()
  const host = useSession((state) => state.host)
  if (host === null) return null

  const others = host.players.filter((player) => player.id !== currentId)

  return (
    <section className="dg-panel" aria-labelledby="pass-to-heading">
      <h3 className="dg-heading" id="pass-to-heading">
        {t('local_pass_choose')}
      </h3>
      <ul className="dg-list">
        {others.map((player) => (
          <li key={player.id} className="dg-row">
            <span>{player.nickname}</span>
            {player.isEliminated ? <span className="dg-tag">{t('local_pass_cant_act')}</span> : null}
            <button
              type="button"
              className="dg-btn dg-btn--ghost"
              onClick={() => passThePhoneTo(player.id)}
            >
              {t('local_pass_to', { name: player.nickname })}
            </button>
          </li>
        ))}
      </ul>
      {onBack === undefined ? null : (
        <button type="button" className="dg-btn dg-btn--ghost" onClick={onBack}>
          {t('v2_cancel')}
        </button>
      )}
    </section>
  )
}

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
  const [choosing, setChoosing] = useState(false)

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

      {/*
        The name on the cover is a guess by the host, not a rule. If the phone
        was handed to somebody else — or to somebody who is done for this round —
        this is where that is corrected, without revealing anybody's board.
      */}
      {choosing ? (
        <SeatChooser currentId={local.playerId} onBack={() => setChoosing(false)} />
      ) : (
        <button type="button" className="dg-btn dg-btn--ghost" onClick={() => setChoosing(true)}>
          {t('local_cover_not_me', { name: local.nickname })}
        </button>
      )}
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
  const [choosing, setChoosing] = useState(false)

  if (local === null || local.awaitingHandover) return null

  return (
    <section className="dg-turnbar" aria-label={t('local_turnbar_label')}>
      <p className="dg-turnbar__who">
        <span className="dg-eyebrow">{t('local_holding')}</span>
        <strong>{local.nickname}</strong>
      </p>
      {choosing ? (
        <SeatChooser currentId={local.playerId} onBack={() => setChoosing(false)} />
      ) : (
        <div className="dg-row">
          {/* The quick path: hand it to the next detective who can still play. */}
          <button type="button" className="dg-btn dg-btn--gold" onClick={passThePhone}>
            {t('local_pass_phone')}
          </button>
          {/* The holder's path: name the next pair of hands. */}
          <button type="button" className="dg-btn dg-btn--ghost" onClick={() => setChoosing(true)}>
            {t('local_pass_choose_cta')}
          </button>
        </div>
      )}
    </section>
  )
}
