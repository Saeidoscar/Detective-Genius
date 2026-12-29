import { useTranslation } from 'react-i18next'
import { leaveActiveHost, sendHostIntent } from '../../state/activeHost'
import { useSession } from '../../state/session'
import { PlayerRow } from '../components/PlayerRow'
import { LanguageSwitch } from '../components/LanguageSwitch'
import { LeaveMatchButton } from '../components/LeaveMatchButton'

export function LobbyScreen() {
  const { t } = useTranslation()
  const { match, roomCode, connectionError, goHome, host, actionError } = useSession()

  const players = match?.players ?? []
  const you = host?.players.find((player) => player.id === host.playerId) ?? null
  const isHost = host !== null && host.playerId === host.hostPlayerId
  // The host is the only one who may open the table; the button says so instead
  // of failing when pressed.
  const everyoneReady = host !== null && host.players.length > 1 && host.players.every((p) => p.isReady)

  return (
    <main className="dg-screen">
      <header className="dg-row">
        <h2 className="dg-heading">{t('v2_phase_lobby')}</h2>
        <div className="dg-spacer" />
        <LanguageSwitch />
      </header>

      <section className="dg-panel" aria-labelledby="lobby-room-heading">
        <p className="dg-muted" id="lobby-room-heading">
          {t('host_room_id_label')}
        </p>
        {/* The accessible name is translated too: an English aria-label on a
            Persian screen is invisible to the purity test and audible to a
            screen reader (CLI-9). */}
        <p className="dg-brand" aria-label={t('v2_room_code_aria')} data-testid="room-code">
          {roomCode || '—'}
        </p>
      </section>

      {/* The key, translated — this line used to print the raw key name. */}
      {connectionError ? (
        <p className="dg-error" role="alert">
          {t(connectionError)}
        </p>
      ) : null}

      <section aria-labelledby="lobby-players-heading">
        <h3 className="dg-heading" id="lobby-players-heading">
          {t('lobby_players_heading')}
        </h3>
        {players.length === 0 ? (
          <p className="dg-muted">{t('v2_waiting_for_players')}</p>
        ) : (
          <ul className="dg-list">
            {players.map((player) => (
              <PlayerRow
                key={player.id}
                player={player}
                isYou={player.id === (match?.youId ?? '')}
              />
            ))}
          </ul>
        )}
      </section>

      {host === null ? null : (
        <section className="dg-panel" aria-labelledby="lobby-actions-heading">
          <h3 className="dg-heading" id="lobby-actions-heading">
            {t('v2_lobby_actions')}
          </h3>
          {isHost ? (
            <button
              type="button"
              className="dg-btn dg-btn--gold"
              disabled={!everyoneReady}
              aria-describedby={everyoneReady ? undefined : 'start-hint'}
              onClick={() => void sendHostIntent({ type: 'start' })}
            >
              {t('v2_start_game')}
            </button>
          ) : (
            <button
              type="button"
              className="dg-btn dg-btn--gold"
              onClick={() =>
                void sendHostIntent({ type: 'ready', isReady: !(you?.isReady ?? false) })
              }
            >
              {you?.isReady ? t('v2_ready_off') : t('v2_ready_on')}
            </button>
          )}
          {isHost && !everyoneReady ? (
            <p className="dg-muted" id="start-hint">
              {t('v2_waiting_for_players')}
            </p>
          ) : null}
          {actionError === null ? null : (
            <p className="dg-error" role="alert">
              {actionError}
            </p>
          )}
        </section>
      )}

      <div className="dg-spacer" />

      {/* Back means leave: the host is told, and the rejoin offer is dropped.
          The guard the player chose is read by the button, at click time. */}
      <LeaveMatchButton
        label={t('btn_back')}
        confirmLabel={t('leave_confirm_yes')}
        onLeave={() => {
          leaveActiveHost()
          goHome()
        }}
      />
    </main>
  )
}
