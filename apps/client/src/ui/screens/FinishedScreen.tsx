import { useTranslation } from 'react-i18next'
import { leaveActiveHost } from '../../state/activeHost'
import { useSession } from '../../state/session'
import { LanguageSwitch } from '../components/LanguageSwitch'

/** The host's winner vocabulary, translated rather than printed as an enum. */
const WINNER_TYPE_KEY: Record<string, string> = {
  JOKER: 'v2_winner_joker',
  DETECTIVES: 'v2_winner_detectives',
  NONE: 'v2_winner_none',
}

/**
 * The end of the match: who won, whether the Joker was found, the wills the
 * eliminated wrote, and the evidence everyone paid for.
 *
 * Everything printed here is a host fact. The screen decides layout, not outcome.
 */
export function FinishedScreen() {
  const { t } = useTranslation()
  const host = useSession((state) => state.host)
  const goHome = useSession((state) => state.goHome)

  if (!host) return null

  const winner = host.players.find((player) => player.id === host.winnerPlayerId) ?? null
  const joker = host.players.find((player) => player.role === 'JOKER') ?? null

  return (
    <main className="dg-screen">
      <header className="dg-row">
        <h2 className="dg-heading">{t('victory_title')}</h2>
        <div className="dg-spacer" />
        <LanguageSwitch />
      </header>

      <section className="dg-panel" aria-labelledby="winner-heading">
        <h3 className="dg-heading" id="winner-heading">
          {t('v2_finished_heading')}
        </h3>
        {winner === null ? (
          <p className="dg-muted">{t('v2_no_winner')}</p>
        ) : (
          <p className="dg-brand" data-testid="winner-name">
            {winner.nickname}
          </p>
        )}
        <p className="dg-muted">{t(WINNER_TYPE_KEY[host.gameWinnerType] ?? 'v2_winner_none')}</p>
      </section>

      {host.jokerReveal === null ? null : (
        <section className="dg-panel" aria-labelledby="joker-reveal-heading">
          <h3 className="dg-heading" id="joker-reveal-heading">
            {t('joker_reveal_label')}
          </h3>
          <p>
            {host.players.find((player) => player.id === host.jokerReveal?.jokerPlayerId)?.nickname ??
              '—'}
          </p>
          <p className="dg-muted">
            {t('v2_joker_stats', {
              target: host.jokerReveal.jokerTarget,
              eliminations: host.jokerReveal.eligibleEliminationCount,
            })}
          </p>
        </section>
      )}

      {joker === null ? null : (
        <p className="dg-muted">{t('v2_joker_was', { name: joker.nickname })}</p>
      )}

      <section aria-labelledby="wills-heading">
        <h3 className="dg-heading" id="wills-heading">
          {t('will_feed_btn')}
        </h3>
        {host.publishedWills.length === 0 ? (
          <p className="dg-muted">{t('v2_wills_empty')}</p>
        ) : (
          <ul className="dg-list">
            {host.publishedWills.map((will) => (
              <li key={will.id} className="dg-panel">
                <p className="dg-heading">
                  {will.playerNickname} — {will.willType}
                </p>
                <p>{will.payloadText}</p>
                {will.answerText === null ? null : <p className="dg-muted">{will.answerText}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="final-evidence-heading">
        <h3 className="dg-heading" id="final-evidence-heading">
          {t('ui_evidence')}
        </h3>
        <ul className="dg-list">
          {host.publiclyRevealedPackages.map((pkg) => (
            <li key={pkg.packageId} className="dg-panel">
              <p className="dg-heading">{pkg.eliminatedPlayerNickname}</p>
              {pkg.questions.map((question, index) => (
                <p key={`${pkg.packageId}-${index}`}>
                  {question} — {pkg.answers[index] ?? '—'}
                </p>
              ))}
            </li>
          ))}
        </ul>
      </section>

      <button
        type="button"
        className="dg-btn dg-btn--ghost"
        onClick={() => {
          leaveActiveHost()
          goHome()
        }}
      >
        {t('btn_back')}
      </button>
    </main>
  )
}
