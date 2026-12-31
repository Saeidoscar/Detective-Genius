import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatNumber } from '../../i18n/format'
import { useLanguage } from '../../i18n/useLanguage'
import { loadLocalEngine } from '../../engine/localEngine'
import { markOnboardingSeen } from '../../state/onboarding'
import { useSession } from '../../state/session'

/** The seven cards V1 taught before the first game, in the same order. */
const RULES = [1, 2, 3, 4, 5, 6, 7] as const

/**
 * The Joker's number for every table the engine will seat.
 *
 * Deliberately **not** a table of constants in this file: the client owns no rule,
 * and a copied table would silently disagree with the engine the first time a
 * threshold moved. The numbers are asked of the compiled engine (`Rulebook`), and
 * if that chunk cannot load the card simply shows the prose — it never invents a
 * number.
 */
function useSeatTargets(): readonly { seats: number; target: number }[] {
  const [rows, setRows] = useState<readonly { seats: number; target: number }[]>([])
  useEffect(() => {
    let live = true
    void loadLocalEngine()
      .then((module) => {
        if (!live) return
        const rulebook = new module.Rulebook()
        setRows(
          rulebook.seatCounts().map((seats) => ({ seats, target: rulebook.jokerTarget(seats) })),
        )
      })
      .catch(() => {
        /* no engine, no numbers: the prose still explains the rule */
      })
    return () => {
      live = false
    }
  }, [])
  return rows
}

/**
 * First-run onboarding.
 *
 * Seven cards, as V1 had — but corrected. The old card 6 claimed the Joker wins
 * by "2/3 of detectives", which is wrong at the smallest table (four seats need
 * all three detectives, not two), and the accusation rule lived on cards 8–10
 * that this screen never rendered, so nobody ever learned the half-wave. Card 6
 * now carries the real number for every table size, and card 7 folds in the
 * accusation, the once-per-case wave and the will.
 *
 * Copy only: no game state is computed here, and the numbers come from the same
 * formula the engine enforces. Dismissing it records that this person has read
 * it, so the second launch goes straight to Home.
 */
export function OnboardingScreen() {
  const { t } = useTranslation()
  const goToSetup = (): void => {
    markOnboardingSeen()
    // Not home yet: the next step asks who is holding the phone.
    useSession.setState({ screen: 'setup' })
  }

  return (
    <main className="dg-screen">
      <header className="dg-row">
        <h1 className="dg-brand">
          <img className="dg-logo" src="logo-192.png" alt="" aria-hidden="true" />
          {t('app_brand')}
        </h1>
        <div className="dg-spacer" />
      </header>

      <h2 className="dg-heading">{t('onboarding_main_title')}</h2>

      <button
        type="button"
        className="dg-btn dg-btn--gold"
        onClick={goToSetup}
      >
        {t('v2_onboarding_cta')}
      </button>
      <CaseRules />
    </main>
  )
}

export function CaseRules() {
  const { t } = useTranslation()
  const language = useLanguage()
  const targetRows = useSeatTargets()
  return (
    <ol className="dg-list">
      {RULES.map((index) => (
        <li className="dg-panel" key={index}>
          <h3 className="dg-heading">{t(`onboarding_rule_${index}_title`)}</h3>
          {index === 5 && <div className="mysteries">
            {[1,2,3,4].map(n => <p key={n}>{t(`v2_mystery_q${n}`)}</p>)}
            <p>{t('guide_rounds')}</p>
          </div>}
          <p className="dg-muted">{t(`onboarding_rule_${index}_desc`)}</p>

          {index === 6 && targetRows.length > 0 ? (
            <div className="dg-stake" data-testid="onboarding-joker-targets">
              <p className="dg-eyebrow">{t('onboarding_joker_targets_heading')}</p>
              {/* A description list, not a nested list: the seven cards are the
                  only list items on this screen, and the numbers are pairs. */}
              <dl className="dg-targets">
                {targetRows.map((entry) => (
                  <div key={entry.seats} className="dg-targets__cell">
                    <dt className="dg-muted">{formatNumber(entry.seats, language)}</dt>
                    <dd>
                      <strong>{formatNumber(entry.target, language)}</strong>
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="dg-muted">{t('onboarding_joker_targets_note')}</p>
            </div>
          ) : null}
        </li>
      ))}
    </ol>
  )
}
