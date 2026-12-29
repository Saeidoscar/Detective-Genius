import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { onlineApiDefault } from '../../config'
import { formatNumber } from '../../i18n/format'
import { useLanguage } from '../../i18n/useLanguage'
import { ChoiceDrawer } from '../components/ChoiceDrawer'
import { cosmeticById } from '../../state/cosmetics'
import { avatarEmoji, isKnownAvatar, readProfile } from '../../state/profile'
import { useOnline } from '../../state/online'
import { useSession } from '../../state/session'
import { browse, type Listing } from '../../transport/onlineApi'
import { cue, vibrate } from '../feedback'

/**
 * The online room hub.
 *
 * Exactly three actions are offered: create a room, browse public rooms, and
 * join with a Room ID. Identity comes from the saved profile automatically;
 * this screen never asks for a name, avatar, badge.
 *
 * There is no separate lobby state here: this screen renders `useOnline`, which
 * renders the server's `members` array. Room rules, readiness and start
 * eligibility remain server answers.
 */

function roomIdFromInput(raw: string): string {
  const trimmed = raw.trim()
  try {
    const url = new URL(trimmed)
    const fromHash = /^#room=([A-Za-z0-9]{6})$/.exec(url.hash)
    if (fromHash) return fromHash[1]!.toUpperCase()
  } catch {
    /* a plain Room ID, handled below */
  }
  const hashIndex = trimmed.indexOf('#room=')
  const candidate = hashIndex === -1 ? trimmed : trimmed.slice(hashIndex + '#room='.length)
  return candidate.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
}

export function trustedOrigin(raw: string): string {
  try {
    const url = new URL(raw.trim())
    return url.protocol === 'https:' && !url.username && !url.password &&
      url.pathname === '/' && !url.search && (!url.hash || /^#room=[a-z0-9]{6}$/i.test(url.hash))
      ? url.origin : ''
  } catch { return '' }
}

export function OnlineScreen() {
  const { t } = useTranslation()
  const uiLanguage = useLanguage()
  const [profile] = useState(() => readProfile())
  const nativeHost = location.hostname === 'localhost' && !location.port && onlineApiDefault() === 'http://localhost:8080'
  const [host, setHost] = useState(() => {
    if (!nativeHost) return ''
    try { return localStorage.getItem('dg:host') ?? '' } catch { return '' }
  })
  const server = nativeHost ? trustedOrigin(host) : onlineApiDefault()
  useEffect(() => {
    if (!nativeHost || !server) return
    try { localStorage.setItem('dg:host', server) } catch { /* session only */ }
  }, [nativeHost, server])
  const [code, setCode] = useState(() => /^#room=([A-Z0-9]{6})$/.exec(location.hash)?.[1] ?? '')
  const [joinPassword, setJoinPassword] = useState('')
  const [passwordPromptCode, setPasswordPromptCode] = useState<string | null>(null)
  const [rooms, setRooms] = useState<Listing[] | null>(null)
  const [roomsFailed, setRoomsFailed] = useState(false)
  const [publicOpen, setPublicOpen] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [selectedRoom, setSelectedRoom] = useState<Listing | null>(null)
  const [publicPassword, setPublicPassword] = useState('')
  const [name, setName] = useState('')
  const [capacity, setCapacity] = useState(4)
  const [createPassword, setCreatePassword] = useState('')
  const [listed, setListed] = useState(false)
  const [copied, setCopied] = useState('')
  const confirm = useRef<HTMLDialogElement>(null)
  const goHome = useSession((state) => state.goHome)
  const goTo = useSession((state) => state.goTo)

  const online = useOnline()
  const inLobby = online.status === 'lobby'
  const hasName = profile.nickname.trim() !== ''
  const profileReady = hasName && !!server
  const createPasswordInvalid = createPassword !== '' && (createPassword.length < 8 || !createPassword.trim())

  // Asked once per mount, not on every render: a reload lands on this hub, and
  // the hub asks the tab whether it was in a room. The answer is an offer,
  // never a silent re-entry.
  const findResume = online.findResume
  useEffect(() => {
    void findResume()
  }, [findResume])

  useEffect(() => {
    if (online.members.length) { cue('success'); vibrate() }
  }, [online.members.length])

  useEffect(() => {
    if (!profileReady || !publicOpen || inLobby) return
    let alive = true
    let timer: ReturnType<typeof setTimeout>
    setRooms(null)
    setRoomsFailed(false)
    const load = async () => {
      try {
        const data = await browse(server)
        if (alive) { setRoomsFailed(false); setRooms(data) }
      } catch {
        if (alive) setRoomsFailed(true)
      }
      if (alive) timer = setTimeout(() => void load(), 5000)
    }
    void load()
    return () => { alive = false; clearTimeout(timer) }
  }, [server, profileReady, publicOpen, inLobby, refreshKey])

  const invite = online.address.replace(/\/$/, '') + '/#room=' + (online.code ?? '')

  async function joinById(rawCode: string, password = ''): Promise<void> {
    const roomId = roomIdFromInput(rawCode)
    setCode(roomId)
    if (!profileReady || roomId === '') return
    cue()
    const ok = await online.joinRoom(server, roomId, password || undefined)
    if (!ok && password === '' && useOnline.getState().errorCode === 'ROOM_NOT_FOUND') {
      // The backend deliberately does not distinguish a missing room from a
      // missing/wrong password. Offer the password step next, without claiming
      // the room exists.
      setJoinPassword('')
      setPasswordPromptCode(roomId)
    }
  }

  function joinPublic(room: Listing): void {
    if (room.count >= room.capacity) return
    if (room.locked) {
      setSelectedRoom(room)
      setPublicPassword('')
      return
    }
    setSelectedRoom(null)
    void joinById(room.code)
  }

  async function joinSelectedPublic(): Promise<void> {
    if (!selectedRoom || publicPassword.trim() === '') return
    const ok = await online.joinRoom(server, selectedRoom.code, publicPassword)
    if (ok) setSelectedRoom(null)
  }

  function createRoom(): void {
    if (!profileReady || createPasswordInvalid) return
    cue()
    void online.desk(server, {
      action: 'create',
      language: uiLanguage,
      name: name.trim() || t('desk_default'),
      listed,
      capacity,
      password: createPassword,
    })
  }

  async function copyRoomId(): Promise<void> {
    const roomId = online.code ?? ''
    try {
      await navigator.clipboard.writeText(roomId)
      setCopied(t('online_room_id_copied'))
    } catch {
      setCopied(roomId)
    }
  }

  if (inLobby) {
    const you = online.members.find((member) => member.accountId === online.credentials?.accountId)
    return (
      <main className="dg-screen">
        <header className="dg-row">
          <h2 className="dg-heading">{t('online_lobby_title')}</h2>
          <div className="dg-spacer" />
        </header>

        <section className="dg-panel" aria-labelledby="online-room-heading">
          <p className="dg-muted" id="online-room-heading">
            {t('online_room_code')}
          </p>
          <p className="dg-brand" aria-label={t('v2_room_code_aria')} data-testid="online-room-code">
            {online.code ?? '—'}
          </p>
          <div className="dg-row">
            <button type="button" className="dg-btn" onClick={() => void copyRoomId()}>
              {t('online_copy_room_id')}
            </button>
            {typeof navigator.share === 'function' ? (
              <button type="button" className="dg-btn" onClick={async () => {
                try {
                  await navigator.share({ title: t('online_lobby_title'), text: online.code ?? '', url: invite })
                } catch {
                  await copyRoomId()
                }
              }}>{t('desk_invite')}</button>
            ) : null}
            <bdi role="status">{copied}</bdi>
          </div>
          <p className="dg-muted">{t('online_room_share')}</p>
        </section>

        {online.error === null ? null : (
          <p className="dg-error" role="alert">
            {online.error === 'NO_MATCH' ? t('desk_none') : online.error}
          </p>
        )}

        <section aria-labelledby="online-members-heading">
          <h3 className="dg-heading" id="online-members-heading">
            {t('lobby_players_heading')} · <span aria-live="polite">{online.members.length}</span>
          </h3>
          <ul className="dg-list">
            {online.members.map((member) => {
              const isYou = member.accountId === online.credentials?.accountId
              const showAvatar = isKnownAvatar(member.avatarId) && !(isYou && profile.visibility === 'minimal')
              const titleEntry = member.titleId ? cosmeticById(member.titleId) : undefined
              const showTitle = titleEntry?.category === 'title' && member.titleId !== 'title-none'
              return (
                <li className="dg-row dg-seat" key={member.accountId}>
                  <span>
                    {showAvatar ? (
                      <span
                        aria-hidden="true"
                        data-frame={member.frameId ?? undefined}
                        data-backdrop={member.backdropId ?? undefined}
                      >
                        {avatarEmoji(member.avatarId)}{' '}
                      </span>
                    ) : null}
                    <bdi data-signature={member.signatureStyleId ?? undefined}>{member.nickname}</bdi>
                    {isYou ? ` (${t('online_you')})` : ''}
                    {showTitle ? (
                      <span className="dg-tag dg-tag--gold">{t(titleEntry.nameKey)}</span>
                    ) : null}
                  </span>
                  <div className="dg-spacer" />
                  {member.role === 'OWNER' ? (
                    <span className="dg-badge">{t('online_owner')}</span>
                  ) : null}
                  <span className="dg-muted">
                    {member.ready ? t('online_ready') : t('online_not_ready')}
                  </span>
                  <span className="dg-muted" data-testid={`online-presence-${member.accountId}`}>
                    {member.isConnected ? t('online_connected') : t('online_offline')}
                  </span>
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
              )
            })}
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
          onClick={() => confirm.current?.showModal()}
        >
          {t('online_leave')}
        </button>
        <dialog ref={confirm} className="dg-confirm">
          <p>{t(online.isOwner ? 'desk_end' : 'desk_leave')}</p>
          <form method="dialog" className="dg-row">
            <button className="dg-btn">{t('desk_cancel')}</button>
            <button className="dg-btn dg-btn--gold" onClick={() => void online.depart().then(left => { if(left) goHome() })}>{t('online_leave')}</button>
          </form>
        </dialog>
      </main>
    )
  }

  const joinPasswordPromptVisible = passwordPromptCode !== null && passwordPromptCode === code

  return (
    <main className="dg-screen">
      <header className="dg-row">
        <h2 className="dg-heading">{t('online_title')}</h2>
        <div className="dg-spacer" />
      </header>

      <section className="dg-station">
        <svg viewBox="0 0 124 90" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5">
          <g transform="rotate(-10 55 44)">
            <path d="M8 16h32l7 7h47v53H8z" fill="var(--dg-ink-panel)"/>
            <path d="M18 29h66v40H18zM25 38h30m-30 7h23m-23 7h32m-32 7h15"/>
            <path d="M61 35h17v18H61z" strokeDasharray="2 2"/>
          </g>
          <circle cx="79" cy="39" r="24" fill="var(--dg-ink)" strokeWidth="3"/>
          <circle cx="79" cy="39" r="19"/>
          <path d="M68 45q0-20 12-20t12 17M71 48q0-19 9-19t8 19M74 51q1-18 6-18t4 20M78 53l2-15M97 57l21 23" strokeLinecap="round"/>
        </svg>
        <div>
          <h3 className="dg-heading">{t('online_connect_heading')}</h3>
          <p>{t('online_intro')}</p>
          {hasName ? (
            <p className="dg-muted">
              {profile.visibility !== 'minimal' && isKnownAvatar(profile.avatarId)
                ? <span aria-hidden="true">{avatarEmoji(profile.avatarId)} </span>
                : null}
              <bdi>{profile.nickname}</bdi> · {t('online_saved_profile')}
            </p>
          ) : null}
        </div>
      </section>

      {nativeHost && (
        <section className="dg-panel">
          <label className="dg-field-label" htmlFor="dg-host">{t('online_address_label')}</label>
          <input id="dg-host" className="dg-input" dir="ltr" type="url" value={host}
            placeholder="https://…trycloudflare.com" disabled={online.busy}
            aria-invalid={!!host && !server}
            onChange={event => {
              const next = event.target.value.trim()
              setHost(next)
              setPublicOpen(false)
              setSelectedRoom(null)
              setJoinPassword('')
              setPublicPassword('')
              setCreatePassword('')
              setPasswordPromptCode(null)
              setCode(trustedOrigin(next) && next.includes('#room=') ? roomIdFromInput(next) : '')
            }} />
          <p className="dg-muted" role="status">{server ? <bdi>{server}</bdi> :
            uiLanguage === 'fa' ? 'لینک امن HTTPS میزبان مورد اعتماد را وارد کنید.' : 'Paste the HTTPS link from a host you trust.'}</p>
        </section>
      )}

      {!hasName ? (
        <section className="dg-panel" aria-labelledby="online-profile-heading">
          <h3 className="dg-heading" id="online-profile-heading">{t('online_profile_needed_heading')}</h3>
          <p className="dg-muted">{t('online_profile_needed')}</p>
          <button type="button" className="dg-btn dg-btn--gold" onClick={() => goTo('profile')}>
            {t('online_profile_setup')}
          </button>
        </section>
      ) : null}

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
            <button type="button" className="dg-btn" onClick={() => online.forgetResume()}>
              {t('online_resume_forget')}
            </button>
          </div>
        </section>
      )}

      {online.error === null ? null : (
        <p className="dg-error" role="alert">
          {online.error === 'NO_MATCH' ? t('desk_none') : online.error}
        </p>
      )}

      <section className="dg-panel dg-file" aria-labelledby="online-create-heading">
        <h3 className="dg-heading" id="online-create-heading">{t('online_create')}</h3>
        <label className="dg-field-label" htmlFor="online-room-name">
          {t('desk_name')}
        </label>
        <input
          id="online-room-name"
          className="dg-input"
          maxLength={36}
          value={name}
          onChange={(event) => setName(event.target.value)}
          disabled={!profileReady || online.busy}
        />
        <span className="dg-field-label" id="online-capacity-label">
          {t('desk_capacity')}
        </span>
        <ChoiceDrawer
          label={t('desk_capacity')}
          labelledBy="online-capacity-label"
          value={String(capacity)}
          options={[4, 6, 8, 10, 12, 14, 16, 18, 20].map((n) => ({
            value: String(n),
            label: formatNumber(n, uiLanguage),
            detail: t('online_capacity_seats'),
          }))}
          onChange={(next) => setCapacity(Number(next))}
          disabled={!profileReady || online.busy}
        />

        <div role="group" aria-label={t('desk_options')} className="dg-row">
          <label className="dg-row">
            <input
              type="radio"
              name="online-room-visibility"
              checked={listed}
              onChange={() => setListed(true)}
              disabled={!profileReady || online.busy}
            />
            {t('online_public_room')}
          </label>
          <label className="dg-row">
            <input
              type="radio"
              name="online-room-visibility"
              checked={!listed}
              onChange={() => setListed(false)}
              disabled={!profileReady || online.busy}
            />
            {t('online_private_room')}
          </label>
        </div>
        <p className="dg-muted">{t(listed ? 'online_public_hint' : 'online_private_hint')}</p>

        <label className="dg-field-label" htmlFor="online-create-password">
          {t('desk_password')}
        </label>
        <input
          id="online-create-password"
          className="dg-input"
          type="password"
          autoComplete="off"
          maxLength={96}
          value={createPassword}
          onChange={(event) => setCreatePassword(event.target.value)}
          disabled={!profileReady || online.busy}
          aria-invalid={createPasswordInvalid}
        />
        <button
          type="button"
          className="dg-btn dg-btn--gold"
          disabled={!profileReady || online.busy || createPasswordInvalid}
          onClick={createRoom}
        >
          {t('online_create')}
        </button>
      </section>

      <section className="dg-panel" aria-labelledby="online-public-heading">
        <h3 className="dg-heading" id="online-public-heading">{t('online_public_rooms')}</h3>
        <button
          type="button"
          className="dg-btn"
          aria-expanded={publicOpen}
          disabled={!profileReady || online.busy}
          onClick={() => setPublicOpen((value) => !value)}
        >
          {t('desk_browse')} <span aria-hidden="true">{publicOpen ? '−' : '+'}</span>
        </button>
        {publicOpen ? (
          <div className="dg-register">
            <div className="dg-row">
              <button
                type="button"
                className="dg-btn dg-btn--compact"
                disabled={!profileReady || online.busy}
                onClick={() => setRefreshKey((value) => value + 1)}
              >
                {t('online_refresh')}
              </button>
            </div>
            {roomsFailed ? (
              <p role="alert">{t('desk_down')}</p>
            ) : rooms === null ? (
              <p className="dg-muted" role="status">{t('common_loading')}</p>
            ) : rooms.length === 0 ? (
              <p role="status">{t('desk_empty')}</p>
            ) : (
              <ul className="dg-list">
                {rooms.map((room) => {
                  const full = room.count >= room.capacity
                  return (
                    <li key={room.code}>
                      <button
                        type="button"
                        className="dg-entry"
                        disabled={!profileReady || online.busy || full}
                        onClick={() => joinPublic(room)}
                      >
                        <strong><bdi>{room.name}</bdi></strong><bdi>{room.count} / {room.capacity}</bdi>
                        <small>
                          {room.host ? <>{t('online_host')}: <bdi>{room.host}</bdi> · </> : null}
                          {room.language === 'fa' ? 'فارسی' : 'English'} · {t('desk_classic')} · {t(room.locked ? 'desk_locked' : 'desk_open')}
                        </small>
                        <small>{full ? t('desk_full') : t('desk_seats', { count: room.capacity - room.count })}</small>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}

            {selectedRoom ? (
              <section className="dg-panel" aria-labelledby="online-public-password-heading">
                <h4 className="dg-heading" id="online-public-password-heading">
                  {t('online_password_for_room', { name: selectedRoom.name })}
                </h4>
                <label className="dg-field-label" htmlFor="online-public-password">
                  {t('online_password_label')}
                </label>
                <input
                  id="online-public-password"
                  className="dg-input"
                  type="password"
                  autoComplete="off"
                  maxLength={96}
                  value={publicPassword}
                  onChange={(event) => setPublicPassword(event.target.value)}
                  disabled={online.busy}
                />
                <div className="dg-row">
                  <button
                    type="button"
                    className="dg-btn dg-btn--gold"
                    disabled={online.busy || publicPassword.trim() === ''}
                    onClick={() => void joinSelectedPublic()}
                  >
                    {t('online_join_short')}
                  </button>
                  <button
                    type="button"
                    className="dg-btn dg-btn--ghost"
                    disabled={online.busy}
                    onClick={() => { setSelectedRoom(null); setPublicPassword('') }}
                  >
                    {t('desk_cancel')}
                  </button>
                </div>
              </section>
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="dg-panel dg-invite" aria-labelledby="online-join-heading">
        <h3 className="dg-heading" id="online-join-heading">
          {t('online_join_heading')}
        </h3>
        <label className="dg-field-label" htmlFor="online-code">
          {t('online_code_label')}
        </label>
        <input
          id="online-code"
          className="dg-input"
          value={code}
          dir="ltr"
          onChange={(event) => {
            const next = roomIdFromInput(event.target.value)
            setCode(next)
            if (passwordPromptCode !== null && next !== passwordPromptCode) {
              setPasswordPromptCode(null)
              setJoinPassword('')
            }
          }}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          disabled={!profileReady || online.busy}
        />
        {joinPasswordPromptVisible ? (
          <>
            <p className="dg-muted">{t('online_password_required_hint')}</p>
            <label className="dg-field-label" htmlFor="online-join-password">
              {t('online_password_label')}
            </label>
            <input
              id="online-join-password"
              className="dg-input"
              type="password"
              autoComplete="off"
              maxLength={96}
              value={joinPassword}
              onChange={(event) => setJoinPassword(event.target.value)}
              disabled={online.busy}
            />
          </>
        ) : null}
        <button
          type="button"
          className="dg-btn dg-btn--gold"
          disabled={
            !profileReady ||
            online.busy ||
            code.trim() === '' ||
            (joinPasswordPromptVisible && joinPassword.trim() === '')
          }
          onClick={() => void joinById(code, joinPasswordPromptVisible ? joinPassword : '')}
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
