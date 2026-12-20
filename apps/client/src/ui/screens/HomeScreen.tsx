import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { isLanJoinEnabled } from '../../config'
import { joinLanRoom } from '../../state/lanJoin'
import { useSession } from '../../state/session'
import { LanguageSwitch } from '../components/LanguageSwitch'

export function HomeScreen() {
  const { t } = useTranslation()
  const goToLobby = useSession((s) => s.goToLobby)
  const setConnectionError = useSession((s) => s.setConnectionError)
  const connectionError = useSession((s) => s.connectionError)
  const [address, setAddress] = useState('')
  const [nickname, setNickname] = useState('')
  const [busy, setBusy] = useState(false)

  async function connect() {
    setBusy(true)
    setConnectionError(null)
    const result = await joinLanRoom(address, nickname.trim() === '' ? t('join_room_nickname') : nickname)
    setBusy(false)
    if (!result.ok) {
      setConnectionError(
        result.reason === 'invalid' ? 'v2_join_address_invalid' : 'v2_join_failed',
      )
    }
  }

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
      {isLanJoinEnabled() ? (
        <section className="dg-panel dg-field">
          <label className="dg-heading" htmlFor="host-address">
            {t('join_room_host_ip')}
          </label>
          {/* A guest joins a host device, not a room code: the host's address is
              what the host screen displays. Port defaults to 8099. */}
          <input
            id="host-address"
            className="dg-input"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            placeholder="192.168.1.5"
            autoComplete="off"
            spellCheck={false}
            inputMode="numeric"
          />
          <label className="dg-heading" htmlFor="join-nickname">
            {t('join_room_nickname')}
          </label>
          <input
            id="join-nickname"
            className="dg-input"
            value={nickname}
            onChange={(event) => setNickname(event.target.value)}
            autoComplete="off"
          />
          <button
            type="button"
            className="dg-btn"
            onClick={() => void connect()}
            disabled={address.trim().length === 0 || busy}
          >
            {t('join_room_connect_btn')}
          </button>
          {connectionError !== null ? (
            <p className="dg-muted" role="alert">
              {t(connectionError)}
            </p>
          ) : null}
        </section>
      ) : null}
    </main>
  )
}
