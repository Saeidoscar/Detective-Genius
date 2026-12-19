import { useTranslation } from 'react-i18next'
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

      <section className="dg-panel">
        <p className="dg-muted">{t('host_room_id_label')}</p>
        <p className="dg-brand" aria-label="room code">
          {roomCode || '—'}
        </p>
      </section>

      {connectionError ? <p className="dg-error">{connectionError}</p> : null}

      <section>
        <h3 className="dg-heading">{t('lobby_players_heading')}</h3>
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

      <button type="button" className="dg-btn dg-btn--ghost" onClick={goHome}>
        {t('btn_back')}
      </button>
    </main>
  )
}
