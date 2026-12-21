import { useTranslation } from 'react-i18next'
import { formatDuration, formatNumber } from '../../i18n/format'
import { useLanguage } from '../../i18n/useLanguage'
import { leaveLan } from '../../state/lanJoin'
import { useSession } from '../../state/session'
import { PlayerRow } from '../components/PlayerRow'
import { LanguageSwitch } from '../components/LanguageSwitch'
import type { MatchPhase } from '../../transport/types'

const PHASE_LABEL_KEY: Record<MatchPhase, string> = {
  lobby: 'v2_phase_lobby',
  investigation: 'v2_phase_investigation',
  answering: 'v2_phase_answering',
  finished: 'v2_phase_finished',
}

/**
 * Read-only view of the host's state.
 *
 * Every number on this screen came from the host. The screen formats; it does
 * not compute. No thresholds, no scoring, no timers of its own — that is the
 * rule that keeps a single source of truth.
 */
export function TableScreen() {
  const { t } = useTranslation()
  const language = useLanguage()
  const { match, goHome } = useSession()

  if (!match) {
    return (
      <main className="dg-screen">
        <h2 className="dg-heading">{t('v2_table_title')}</h2>
        <p className="dg-muted">{t('v2_waiting_for_players')}</p>
        <button
          type="button"
          className="dg-btn dg-btn--ghost"
          onClick={() => {
            leaveLan()
            goHome()
          }}
        >
          {t('btn_back')}
        </button>
      </main>
    )
  }

  return (
    <main className="dg-screen">
      <header className="dg-row">
        <h2 className="dg-heading">{t('v2_table_title')}</h2>
        <div className="dg-spacer" />
        <LanguageSwitch />
      </header>

      <section className="dg-panel">
        <p className="dg-row">
          <span>{t(PHASE_LABEL_KEY[match.phase])}</span>
          <span className="dg-tag dg-tag--gold">
            {/* The round is the host's number; only its spelling is ours. */}
            {t('v2_round_of_3', { round: formatNumber(match.round, language) })}
          </span>
        </p>
        {match.secondsLeft === null ? null : (
          <p className="dg-muted" role="timer" aria-live="off">
            {t('ui_time_left_in_round')} {formatDuration(match.secondsLeft, language)}
          </p>
        )}
      </section>

      <section aria-labelledby="table-players-heading">
        <h3 className="dg-heading" id="table-players-heading">
          {t('lobby_players_heading')}
        </h3>
        <ul className="dg-list">
          {match.players.map((player) => (
            <PlayerRow key={player.id} player={player} isYou={player.id === match.youId} />
          ))}
        </ul>
      </section>

      <div className="dg-spacer" />

      <button
        type="button"
        className="dg-btn dg-btn--ghost"
        onClick={() => {
          leaveLan()
          goHome()
        }}
      >
        {t('btn_back')}
      </button>
    </main>
  )
}
