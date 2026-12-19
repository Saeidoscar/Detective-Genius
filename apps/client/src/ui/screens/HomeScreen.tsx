import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LAN_JOIN_ENABLED } from '../../config'
import { useSession } from '../../state/session'
import { LanguageSwitch } from '../components/LanguageSwitch'

export function HomeScreen() {
  const { t } = useTranslation()
  const goToLobby = useSession((s) => s.goToLobby)
  const [roomCode, setRoomCode] = useState('')

  return (
    <main className="dg-screen">
      <header className="dg-row">
        <h1 className="dg-brand">{t('app_brand')}</h1>
        <div className="dg-spacer" />
        <LanguageSwitch />
      </header>

      <p className="dg-muted">{t('home_how_to_play')}</p>

      <div className="dg-actions">
        <button type="button" className="dg-btn dg-btn--primary" onClick={() => goToLobby('', '')}>
          {t('home_create_room')}
        </button>
      </div>

      {/*
        LAN join is native-shell only (ADR-0009): an HTTPS page cannot reach a
        plain-HTTP host, so the web build must not offer the affordance at all.
        This is not a disabled button — the section is absent.
      */}
      {LAN_JOIN_ENABLED ? (
        <section className="dg-panel dg-field">
          <label className="dg-heading" htmlFor="room-code">
            {t('host_room_id_label')}
          </label>
          <input
            id="room-code"
            className="dg-input"
            value={roomCode}
            onChange={(event) => setRoomCode(event.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
          <button
            type="button"
            className="dg-btn"
            onClick={() => goToLobby(roomCode.trim(), '')}
            disabled={roomCode.trim().length === 0}
          >
            {t('home_join_room')}
          </button>
        </section>
      ) : null}
    </main>
  )
}
