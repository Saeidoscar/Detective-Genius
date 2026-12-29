import { browse, type Listing } from '../../transport/onlineApi'
import { cue, vibrate } from '../feedback'
import { useRef } from 'react'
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
  const [code, setCode] = useState(() => /^#room=([A-Z0-9]{6})$/.exec(location.hash)?.[1] ?? '')
  const [rooms, update] = useState<Listing[] | null>(null)
  const [failed, fail] = useState(false)
  const [open, show] = useState(false)
  const [lang, language] = useState(document.documentElement.lang === 'fa' ? 'fa' : 'en')
  const [order, sort] = useState('busy')
  const [filter, filterBy] = useState('')
  const [name, rename] = useState('')
  const [capacity, resize] = useState(4)
  const [password, protect] = useState('')
  const [listed, publish] = useState(false)
  const [custom, customize] = useState(false)
  const [copied, copy] = useState('')
  const [search, searching] = useState<AbortController | null>(null)
  const confirm = useRef<HTMLDialogElement>(null)
  const secret = useRef<HTMLInputElement>(null)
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

  useEffect(() => {
    if (online.members.length) { cue('success'); vibrate() }
  }, [online.members.length])
  useEffect(() => {
    if (!server || !open || inLobby) return
    let alive = true
    let timer: ReturnType<typeof setTimeout>
    update(null)
    const refresh = async () => {
      try {
        const data = await browse(server)
        if (alive) { fail(false); update(data) }
      } catch { if (alive) fail(true) }
      if (alive) timer = setTimeout(() => void refresh(), 5000)
    }
    void refresh()
    return () => { alive = false; clearTimeout(timer) }
  }, [server, open, inLobby])
  const rows = (rooms ?? []).filter(r => !filter || r.language === filter)
    .sort((a,b) => order === 'busy' ? b.count-a.count : (b.capacity-b.count)-(a.capacity-a.count))
  const invite = online.address.replace(/\/$/, '') + '/#room=' + (online.code ?? '')
  async function quick() {
    if (!server) return
    const request = new AbortController()
    searching(request)
    cue()
    try {
      await online.desk(server, nickname, {action:'quick', language:lang}, request.signal)
      if (useOnline.getState().error === 'NO_MATCH') { customize(true); publish(true) }
    } finally { searching(null) }
  }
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
          {online.address.startsWith('https://') && <>
            <button type="button" className="dg-btn" onClick={async () => {
              try {
                if (navigator.share) await navigator.share({url: invite})
                else { await navigator.clipboard.writeText(invite); copy(t('desk_copied')) }
              } catch { copy(invite) }
            }}>{t('desk_invite')}</button><bdi role="status">{copied}</bdi>
          </>}
          <p className="dg-muted">{t('online_room_share', { address: online.address })}</p>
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
            {online.members.map((member) => (
              <li className="dg-row dg-seat" key={member.accountId}>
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
                 * Authenticated lobby polls establish presence until the match socket takes over.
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

  return (
    <main className="dg-screen">
      <header className="dg-row">
        <h2 className="dg-heading">{t('online_title')}</h2>
        <div className="dg-spacer" />
        <LanguageSwitch />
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
          <path d="M99 60l17 19" strokeWidth="7" strokeLinecap="round"/>
        </svg>
        <div><h3 className="dg-heading">{t('online_connect_heading')}</h3>
        <p>{t('online_intro')}</p></div>
      </section>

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
        <h3 className="dg-visually-hidden" id="online-connect-heading">
          {t('online_connect_heading')}
        </h3>

        <details open={server === 'http://localhost:8080' && location.protocol !== 'https:'}>
        <summary>{t('online_address_label')}</summary>
        <label className="dg-visually-hidden" htmlFor="online-address">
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
          onChange={(event) => { protect(''); setAddress(event.target.value) }}
          autoComplete="url"
          inputMode="url"
        />

        <p id="pc-hint" className={server ? 'dg-muted' : 'dg-error'}>
          {t(server ? 'pc_hint' : 'pc_invalid')}
        </p>

        </details>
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
          {online.error === 'NO_MATCH' ? t('desk_none') : online.error}
        </p>
      )}

      <section className="dg-desk" aria-label={t('online_title')}>
        <label className="dg-row">{t('desk_language')}
          <select className="dg-input" value={lang} onChange={e=>language(e.target.value)}>
            <option value="fa">فارسی</option><option value="en">English</option>
          </select>
        </label>
        <button className="dg-btn dg-btn--gold" disabled={!server || online.busy} onClick={() => void quick()}>
          {search ? t('desk_search') : t('desk_quick')}
        </button>
        {search && <button className="dg-btn" onClick={()=>search.abort()}>{t('desk_cancel')}</button>}
        <button className="dg-btn" aria-expanded={open} disabled={!server || online.busy} onClick={()=>show(!open)}>
          {t('desk_browse')} <span aria-hidden="true">{open ? '−' : '+'}</span>
        </button>
        {open && <div className="dg-register">
          <div className="dg-row">
            <select className="dg-input" aria-label={t('desk_language')} value={filter} onChange={e=>filterBy(e.target.value)}>
              <option value="">{t('desk_all')}</option><option value="en">English</option><option value="fa">فارسی</option>
            </select>
            <select className="dg-input" aria-label={t('desk_sort')} value={order} onChange={e=>sort(e.target.value)}>
              <option value="busy">{t('desk_busy')}</option><option value="space">{t('desk_free')}</option>
            </select>
          </div>
          {failed ? <p role="alert">{t('desk_down')}</p> : rooms === null ? <p className="dg-muted" role="status">{t('common_loading')}</p> :
          !rows.length ? <p role="status">{t('desk_empty')}</p> :
          rows.map(r => <button key={r.code} className="dg-entry" disabled={online.busy || r.count >= r.capacity}
            onClick={() => {
              setCode(r.code)
              protect('')
              if (r.locked) secret.current?.focus()
              else if (server) void online.desk(server, nickname, {action:'join', code:r.code})
            }}>
            <strong><bdi>{r.name}</bdi></strong><bdi>{r.count} / {r.capacity}</bdi>
            <small>{r.language === 'fa' ? 'فارسی' : 'English'} · {t('desk_classic')} · {t(r.locked ? 'desk_locked' : 'desk_open')}</small>
            <small>{r.count >= r.capacity ? t('desk_full') : t('desk_seats',{count:r.capacity-r.count})}</small>
          </button>)}
        </div>}
      </section>
      <section className="dg-panel dg-file" aria-labelledby="online-open-heading">
        <h3 className="dg-heading" id="online-open-heading">
          {t(listed ? 'desk_public' : 'desk_private')}
        </h3>
        <details open={custom} onToggle={e=>customize(e.currentTarget.open)}>
          <summary>{t('desk_options')}</summary>
          <label>{t('desk_name')}<input className="dg-input" maxLength={36} value={name} onChange={e=>rename(e.target.value)}/></label>
          <label>{t('desk_capacity')}<select className="dg-input" value={capacity} onChange={e=>resize(Number(e.target.value))}>
            {[4,6,8,10,12,14,16,18,20].map(n=><option key={n}>{n}</option>)}
          </select></label>
          <label><input type="checkbox" checked={listed} onChange={e=>publish(e.target.checked)}/> {t('desk_list')}</label>
        </details>
        <label>{t('desk_password')}<input ref={secret} type="password" autoComplete="off" className="dg-input" maxLength={96} value={password} onChange={e=>protect(e.target.value)}/></label>
        <button
          type="button"
          className="dg-btn"
          disabled={online.busy || !server}
          onClick={() => server && void (custom || listed || name || password || capacity !== 4 ?
            online.desk(server,nickname,{action:'create',language:lang,name:name.trim() || t('desk_default'),listed,capacity,password}) :
            online.createRoom(server,nickname))}
        >
          {t('online_create')}
        </button>
      </section>

      <section className="dg-panel dg-invite" aria-labelledby="online-join-heading">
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
          dir="ltr"
          onChange={e=>{
            const raw = e.target.value.trim()
            try {
              const url = new URL(raw)
              if (url.protocol === 'https:' && /^#room=[A-Z0-9]{6}$/.test(url.hash)) {
                if (url.origin !== server) {
                  if (!window.confirm(t('desk_host', {host:url.origin}))) return
                  protect('')
                  setAddress(url.origin)
                }
                setCode(url.hash.slice(6)); return
              }
            } catch { /* a plain invite code */ }
            setCode(raw.toUpperCase().slice(0,8))
          }}
          autoCapitalize="characters"
        />
        <button
          type="button"
          className="dg-btn dg-btn--gold"
          disabled={online.busy || !server || code.trim() === ''}
          onClick={() => server && void (password ? online.desk(server,nickname,{action:'join',code,password}) : online.joinRoom(server, nickname, code))}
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
