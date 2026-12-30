import { Face } from '../components/Society'
import { Briefing } from '../components/Briefing'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChoiceDrawer } from '../components/ChoiceDrawer'
import { AVATARS, PORTRAITS, readProfile } from '../../state/profile'
import { leaveLocalGame, startLocalGame, type LocalPlayerSeed } from '../../state/localGame'
import { useSession } from '../../state/session'
import { BottomNav } from '../components/BottomNav'
import { LeaveMatchButton } from '../components/LeaveMatchButton'

/**
 * Seating the table for a game on one device.
 *
 * V1 let a group play on a single phone by handing it round; V2 does the same,
 * except the rules run on the phone itself — the canonical Kotlin engine
 * compiled to JavaScript — so the game works in a tunnel, in a car, or on a
 * plane with no host nearby.
 *
 * The only limits stated here are entry limits (four to eight people; the engine
 * itself allows twenty, but a phone passed round a table is not a twenty-person
 * format). Every other rule — who is the Joker, how many mistakes cost a
 * detective their badge — lives in the engine and is never mentioned in this
 * file, because the client must not appear to own it.
 */

/** Practical seats for one phone. Not a game rule: the engine allows more. */
const MIN_SEATS = 4
const MAX_SEATS = 8

export function LocalScreen() {
  const { t } = useTranslation()
  const goHome = useSession((state) => state.goHome)
  const [players, setPlayers] = useState<LocalPlayerSeed[]>([
    { nickname: '', avatarId: readProfile().avatarId },
    { nickname: '', avatarId: 'laleh' },
    { nickname: '', avatarId: 'sterling' },
    { nickname: '', avatarId: 'agatha' },
  ])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const named = players.map((player) => player.nickname.trim())
  const filled = named.filter((name) => name !== '').length
  const unique = new Set(named.filter((name) => name !== '')).size
  const canDeal = filled === players.length && unique === players.length && players.length >= MIN_SEATS

  const update = (index: number, patch: Partial<LocalPlayerSeed>): void => {
    setPlayers((current) =>
      current.map((player, position) => (position === index ? { ...player, ...patch } : player)),
    )
  }

  const deal = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    const result = await startLocalGame(players)
    setBusy(false)
    if (!result.ok) setError(result.reason)
  }

  return (
    <main className="dg-screen">
      <header className="dg-row">
        <h2 className="dg-heading">{t('local_title')}</h2>
        <div className="dg-spacer" />
      </header>
        <Briefing seats={players} onPick={i=>document.getElementById("seat-"+i)?.focus()}/>

      <p className="dg-muted">{t('local_intro')}</p>

      <section aria-labelledby="local-seats-heading">
        <h3 className="dg-heading" id="local-seats-heading">
          {t('local_seats_heading')}
        </h3>
        <ul className="dg-list">
          {players.map((player, index) => (
            <li className="dg-panel dg-field" key={index}>
              <label className="dg-field-label" htmlFor={`seat-${index}`}>
                {t('local_player_n', { n: index + 1 })}
              </label>
              <div className="dg-row">
                <ChoiceDrawer
                  className="dg-choice--avatar"
                  label={t('local_avatar_label')}
                  value={player.avatarId}
                  options={AVATARS.filter(a=>PORTRAITS.includes(a.id)).map((avatar) => ({
                    value: avatar.id,
                    glyph: <Face id={avatar.id}/>,
                    label: t(`avatar_name_${avatar.id}`),
                  }))}
                  onChange={(avatarId) => update(index, { avatarId })}
                />
                <input
                  id={`seat-${index}`}
                  className="dg-input"
                  value={player.nickname}
                  maxLength={24}
                  placeholder={t('local_nickname_placeholder')}
                  autoComplete="off"
                  onChange={(event) => update(index, { nickname: event.target.value })}
                />
                <button
                  type="button"
                  className="dg-btn dg-btn--ghost dg-btn--compact"
                  aria-label={t('local_remove_player', { n: index + 1 })}
                  disabled={players.length <= MIN_SEATS}
                  onClick={() =>
                    setPlayers((current) => current.filter((_, position) => position !== index))
                  }
                >
                  ✕
                </button>
              </div>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="dg-btn dg-btn--ghost"
          disabled={players.length >= MAX_SEATS}
          onClick={() =>
            setPlayers((current) => [
              ...current,
              { nickname: '', avatarId: AVATARS[current.length % AVATARS.length]?.id ?? 'detective' },
            ])
          }
        >
          {t('local_add_player')}
        </button>
      </section>

      <p className="dg-muted">
        {t('local_seats_count', { count: players.length, min: MIN_SEATS, max: MAX_SEATS })}
      </p>

      {error === null ? null : (
        <p className="dg-error" role="alert">
          {t('local_engine_failed')} {error}
        </p>
      )}

      <div className="dg-actions">
        <button
          type="button"
          className="dg-btn dg-btn--gold"
          disabled={!canDeal || busy}
          aria-busy={busy}
          onClick={() => void deal()}
        >
          {t('local_deal')}
        </button>
        <LeaveMatchButton
          label={t('local_back_home')}
          onLeave={() => {
            leaveLocalGame()
            goHome()
          }}
        />
      </div>

      <BottomNav />
    </main>
  )
}
