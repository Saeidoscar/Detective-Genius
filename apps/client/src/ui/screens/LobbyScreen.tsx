import { useTranslation } from 'react-i18next'
import { leaveLan } from '../../state/lanJoin'
import { useSession } from '../../state/session'
import { PlayerRow } from '../components/PlayerRow'
import { LanguageSwitch } from '../components/LanguageSwitch'

export function LobbyScreen() {
  const { t } = useTranslation()
  const { match, roomCode, connectionError, goHome } = useSession()

  const players = match?.players ?? []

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

      <div className="dg-spacer" />

      <button
        type="button"
        className="dg-btn dg-btn--ghost"
        onClick={() => {
          // Back means leave: the host is told, and the rejoin offer is dropped.
          leaveLan()
          goHome()
        }}
      >
        {t('btn_back')}
      </button>
    </main>
  )
}
