import { pcAddress } from '../../pcAddress'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { onlineApiDefault } from '../../config'
import { useOnline } from '../../state/online'
import { useSession } from '../../state/session'
import { readProfile } from '../../state/profile'
import { LanguageSwitch } from '../components/LanguageSwitch'

/**
 * The online door: sign in as a guest, open a room or join one by its code.
 *
 * There is no separate "online lobby" component because there is no separate lobby *state*: this
 * screen renders `useOnline`, which renders the server's `members` array. Which seats are ready,
 * whether the room may start and who may start it are the server's answers — the owner's Start
 * button is never disabled by arithmetic here, and when the engine refuses a start its own sentence
 * is what appears.
 *
 * Once the case starts, the socket takes over and the game screens render instead: this screen is
 * only the door.
 *
 * Since Phase 8 the door also shows presence per seat and lets the host remove a player. The
 * button exists because the server said this seat is the owner, and what happens when it is pressed
 * is the server's answer — including its refusal. There is no ban button here: a ban is the heavier
 * act, it needs a reason, and it belongs to a moderation surface with room to explain it
 * (`ONLINE_API.md` documents the routes; the screen that uses them is follow-up work).
 */
export function OnlineScreen() {
  const { t } = useTranslation()
  const [profile] = useState(() => readProfile())
  const [address, setAddress] = useState(() => onlineApiDefault())
  const [nickname, setNickname] = useState(profile.nickname)
  const [code, setCode] = useState('')
  const goHome = useSession((state) => state.goHome)

  const server = pcAddress(address)
  const online = useOnline()
  const inLobby = online.status === 'lobby'

  // Asked once per mount, not on every render: a reload lands on this door, and the door asks the
  // tab whether it was in a room. The answer is an offer, never a silent re-entry — a player who
  // walked away from a room should not be put back in it by pressing refresh.
  const findResume = online.findResume
  useEffect(() => {
    void findResume()
  }, [findResume])

  if (inLobby) {
    const you = online.members.find((member) => member.accountId === online.credentials?.accountId)
    return (
      <main className="dg-screen">
        <header className="dg-row">
          <h2 className="dg-heading">{t('online_lobby_title')}</h2>
          <div className="dg-spacer" />
          <LanguageSwitch />
        </header>

        <section className="dg-panel" aria-labelledby="online-room-heading">
          <p className="dg-muted" id="online-room-heading">
            {t('online_room_code')}
          </p>
          <p className="dg-brand" aria-label={t('v2_room_code_aria')} data-testid="online-room-code">
            {online.code ?? '—'}
          </p>
          <p className="dg-muted">{t('online_room_share', { address: online.address })}</p>
        </section>

        {online.error === null ? null : (
          <p className="dg-error" role="alert">
            {online.error}
          </p>
        )}

        <section aria-labelledby="online-members-heading">
          <h3 className="dg-heading" id="online-members-heading">
            {t('lobby_players_heading')}
          </h3>
          <ul className="dg-list">
            {online.members.map((member) => (
              <li className="dg-row" key={member.accountId}>
                <span>
                  {member.nickname}
                  {member.accountId === online.credentials?.accountId ? ` (${t('online_you')})` : ''}
                </span>
                <div className="dg-spacer" />
                {member.role === 'OWNER' ? (
                  <span className="dg-badge">{t('online_owner')}</span>
                ) : null}
                <span className="dg-muted">
                  {member.ready ? t('online_ready') : t('online_not_ready')}
                </span>
                {/*
                 * Presence, as the server sees it: false before a match exists, because a poll is
                 * not a connection. Rendered as text rather than a dot so a screen reader gets the
                 * same information a sighted player does.
                 */}
                <span className="dg-muted" data-testid={`online-presence-${member.accountId}`}>
                  {member.isConnected ? t('online_connected') : t('online_offline')}
                </span>
                {/*
                 * The host's own button. Only shown for a seat the server described as OWNER —
                 * an affordance taken from the server's data, not a rule computed here. A player
                 * who somehow got this button would be refused by the server and see its sentence.
                 */}
                {online.isOwner && member.role !== 'OWNER' ? (
                  <button
                    type="button"
                    className="dg-btn dg-btn--compact"
                    aria-label={t('online_remove_aria', { nickname: member.nickname })}
                    onClick={() => void online.remove(member.accountId)}
                  >
                    {t('online_remove')}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>

        <section className="dg-panel" aria-labelledby="online-actions-heading">
          <h3 className="dg-heading" id="online-actions-heading">
            {t('v2_lobby_actions')}
          </h3>
          {online.isOwner ? (
            <>
              <button type="button" className="dg-btn" disabled={online.busy}
                onClick={() => void online.toggleReady()}>
                {you?.ready ? t('v2_ready_off') : t('v2_ready_on')}
              </button>
              <button
                type="button"
                className="dg-btn dg-btn--gold"
                disabled={online.busy}
                onClick={() => void online.start()}
              >
                {t('v2_start_game')}
              </button>
              <p className="dg-muted">{t('online_owner_hint')}</p>
            </>
          ) : (
            <button
              type="button"
              className="dg-btn dg-btn--gold"
              disabled={online.busy}
              onClick={() => void online.toggleReady()}
            >
              {you?.ready ? t('v2_ready_off') : t('v2_ready_on')}
            </button>
          )}
        </section>

        <div className="dg-spacer" />

        <button
          type="button"
          className="dg-btn"
          disabled={online.busy}
          onClick={() => void online.depart().then(left => { if (left) goHome() })}
        >
          {t('online_leave')}
        </button>
      </main>
    )
  }

  return (
    <main className="dg-screen">
      <header className="dg-row">
        <h2 className="dg-heading">{t('online_title')}</h2>
        <div className="dg-spacer" />
        <LanguageSwitch />
      </header>

      <p className="dg-muted">{t('online_intro')}</p>

      {online.offer === null ? null : (
        <section
          className="dg-panel"
          aria-labelledby="online-resume-heading"
          data-testid="online-resume-offer"
        >
          <h3 className="dg-heading" id="online-resume-heading">
            {t('online_resume_heading')}
          </h3>
          <p className="dg-muted">{t('online_resume_body', { code: online.offer.roomCode })}</p>
          <div className="dg-row">
            <button
              type="button"
              className="dg-btn dg-btn--gold"
              disabled={online.busy}
              onClick={() => void online.resume()}
            >
              {t('online_resume_rejoin')}
            </button>
            <div className="dg-spacer" />
            {/*
              Forgetting is a first-class answer, not a dismissal: it deletes the record, so the next
              reload does not ask again. A resume you cannot refuse is a session you cannot end.
            */}
            <button type="button" className="dg-btn" onClick={() => online.forgetResume()}>
              {t('online_resume_forget')}
            </button>
          </div>
        </section>
      )}

      <section className="dg-panel" aria-labelledby="online-connect-heading">
        <h3 className="dg-heading" id="online-connect-heading">
          {t('online_connect_heading')}
        </h3>

        <label className="dg-muted" htmlFor="online-address">
          {t('online_address_label')}
        </label>
        <input
          id="online-address"
          dir="ltr"
          aria-describedby="pc-hint"
          aria-invalid={server === null}
          onFocus={event => event.currentTarget.select()}
          className="dg-input"
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          autoComplete="url"
          inputMode="url"
        />

        <p id="pc-hint" className={server ? 'dg-muted' : 'dg-error'}>
          {t(server ? 'pc_hint' : 'pc_invalid')}
        </p>

        <label className="dg-muted" htmlFor="online-nickname">
          {t('online_nickname_label')}
        </label>
        <input
          id="online-nickname"
          className="dg-input"
          value={nickname}
          maxLength={24}
          onChange={(event) => setNickname(event.target.value)}
        />
      </section>

      {online.error === null ? null : (
        <p className="dg-error" role="alert">
          {online.error}
        </p>
      )}

      <section className="dg-panel" aria-labelledby="online-open-heading">
        <h3 className="dg-heading" id="online-open-heading">
          {t('online_open_heading')}
        </h3>
        <button
          type="button"
          className="dg-btn dg-btn--gold"
          disabled={online.busy || !server}
          onClick={() => server && void online.createRoom(server, nickname)}
        >
          {t('online_create')}
        </button>
      </section>

      <section className="dg-panel" aria-labelledby="online-join-heading">
        <h3 className="dg-heading" id="online-join-heading">
          {t('online_join_heading')}
        </h3>
        <label className="dg-muted" htmlFor="online-code">
          {t('online_code_label')}
        </label>
        <input
          id="online-code"
          className="dg-input"
          value={code}
          maxLength={8}
          onChange={(event) => setCode(event.target.value.toUpperCase())}
          autoCapitalize="characters"
        />
        <button
          type="button"
          className="dg-btn dg-btn--gold"
          disabled={online.busy || !server || code.trim() === ''}
          onClick={() => server && void online.joinRoom(server, nickname, code)}
        >
          {t('online_join')}
        </button>
      </section>

      {online.busy ? (
        <p className="dg-muted" role="status">
          {t('common_loading')}
        </p>
      ) : null}

      <div className="dg-spacer" />

      <button
        type="button"
        className="dg-btn"
        disabled={online.busy}
        onClick={() => {
          online.leave()
          goHome()
        }}
      >
        {t('btn_back')}
      </button>
    </main>
  )
}
