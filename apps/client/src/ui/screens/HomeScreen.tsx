import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { isLanJoinEnabled } from '../../config'
import { joinHostRoom } from '../../state/lanJoin'
import { readProfile } from '../../state/profile'
import { clearResume, readResume, type ResumeRecord } from '../../state/resume'
import { useSession } from '../../state/session'
import { BottomNav } from '../components/BottomNav'
import { LanguageSwitch } from '../components/LanguageSwitch'

export function HomeScreen() {
  const { t } = useTranslation()
  const goToLobby = useSession((s) => s.goToLobby)
  const setConnectionError = useSession((s) => s.setConnectionError)
  const connectionError = useSession((s) => s.connectionError)
  // The profile is where a call-sign is chosen once; the join form starts there.
  const [profile] = useState(() => readProfile())
  const [address, setAddress] = useState('')
  const [pin, setPin] = useState('')
  const [nickname, setNickname] = useState(profile.nickname)
  const [busy, setBusy] = useState(false)
  // Read once, at mount: a resume offer that changes while you look at it is
  // worse than one that is a launch behind.
  const [resume, setResume] = useState<ResumeRecord | null>(() => readResume())

  /**
   * Joins a room: the address says where the host is, the pin says which room.
   * A V2 host refuses a join without its pin, so an empty pin is caught here
   * rather than sent as a request that is certain to fail.
   */
  async function connect(target: string, who: string, roomPin: string): Promise<void> {
    setBusy(true)
    setConnectionError(null)
    const result = await joinHostRoom(target, who, roomPin)
    setBusy(false)
    if (!result.ok) {
      setConnectionError(result.reason === 'invalid' ? 'v2_join_input_invalid' : 'v2_join_failed')
    }
  }

  function forgetResume(): void {
    clearResume()
    setResume(null)
  }

  return (
    <main className="dg-screen">
      <header className="dg-row">
        <h1 className="dg-brand">{t('app_brand')}</h1>
        <div className="dg-spacer" />
        <LanguageSwitch />
      </header>

      <p className="dg-muted">{t('home_how_to_play')}</p>

      {/*
        V1's three mode cards, kept as the hub's shape. What each one can honestly
        do today differs, so each says so instead of leading somewhere empty.
      */}
      <section aria-labelledby="modes-heading">
        <h2 className="dg-heading" id="modes-heading">
          {t('v2_modes_heading')}
        </h2>
        <ul className="dg-list">
          <li className="dg-panel">
            <h3 className="dg-heading">{t('mode_campaign_title')}</h3>
            <p className="dg-muted">{t('v2_mode_campaign_desc')}</p>
            <span className="dg-tag">{t('v2_mode_campaign_status')}</span>
          </li>
          <li className="dg-panel">
            <h3 className="dg-heading">{t('mode_multiplayer_title')}</h3>
            <p className="dg-muted">{t('v2_mode_online_desc')}</p>
            {/* Online play in this build *is* the LAN room: the pin field below. */}
            <a className="dg-btn dg-btn--ghost" href="#host-address">
              {t('v2_mode_online_cta')}
            </a>
          </li>
          <li className="dg-panel">
            <h3 className="dg-heading">{t('mode_local_title')}</h3>
            <p className="dg-muted">{t('v2_mode_local_desc')}</p>
            <span className="dg-tag">{t('v2_mode_local_status')}</span>
          </li>
        </ul>
      </section>

      {/*
        Hosting from V2 does not exist yet: there is no client-side host, and the
        old affordance dropped the user into a lobby with no host and no
        transport (register item CLI-4). A disabled control that says why is
        honest; a button that leads nowhere is not.
      */}
      <div className="dg-actions">
        <button
          type="button"
          className="dg-btn dg-btn--primary"
          onClick={() => goToLobby('', '')}
          disabled
          aria-describedby="create-room-note"
        >
          {t('home_create_room')}
        </button>
        <p id="create-room-note" className="dg-muted">
          {t('v2_create_room_unavailable')}
        </p>
      </div>

      {/*
        Resume after a process kill (CLI-2). This is a connection offer, not
        cached game state: nothing about the match is restored from disk, only
        where to ask for it.
      */}
      {resume !== null && !busy ? (
        <section className="dg-panel dg-field" aria-labelledby="resume-heading">
          <h2 id="resume-heading" className="dg-heading">
            {t('v2_resume_title')}
          </h2>
          <p className="dg-muted">
            {t('v2_resume_body', { address: resume.address, nickname: resume.nickname })}
          </p>
          <div className="dg-actions">
            <button
              type="button"
              className="dg-btn"
              onClick={() => void connect(resume.address, resume.nickname, resume.roomCode ?? '')}
            >
              {t('btn_resume')}
            </button>
            <button type="button" className="dg-btn dg-btn--ghost" onClick={forgetResume}>
              {t('btn_forget')}
            </button>
          </div>
        </section>
      ) : null}

      {/*
        LAN join is native-shell only (ADR-0009): an HTTPS page cannot reach a
        plain-HTTP host, so the web build must not offer the affordance at all.
        This is not a disabled button — the section is absent.
      */}
      {isLanJoinEnabled() ? (
        <section className="dg-panel dg-field">
          {/* A guest joins a host device, not a room code: the host's address is
              what the host screen displays. Port defaults to 8099. */}
          <label className="dg-heading" htmlFor="host-address">
            {t('join_room_host_ip')}
          </label>
          <input
            id="host-address"
            className="dg-input"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            placeholder="192.168.1.5"
            autoComplete="off"
            spellCheck={false}
            inputMode="numeric"
            aria-describedby={connectionError !== null ? 'join-error' : undefined}
          />
          {/* The pin is what makes a room a room: the host rejects a join without it. */}
          <label className="dg-heading" htmlFor="join-pin">
            {t('v2_join_room_code')}
          </label>
          <input
            id="join-pin"
            className="dg-input"
            value={pin}
            onChange={(event) => setPin(event.target.value)}
            placeholder="DG-0000"
            autoComplete="off"
            spellCheck={false}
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
            onClick={() =>
              void connect(
                address,
                nickname.trim() === '' ? t('join_room_nickname') : nickname,
                pin,
              )
            }
            disabled={address.trim().length === 0 || pin.trim().length === 0 || busy}
            aria-busy={busy}
          >
            {t('join_room_connect_btn')}
          </button>
          {connectionError !== null ? (
            <p className="dg-error" id="join-error" role="alert">
              {t(connectionError)}
            </p>
          ) : null}
        </section>
      ) : null}

      <BottomNav />
    </main>
  )
}
