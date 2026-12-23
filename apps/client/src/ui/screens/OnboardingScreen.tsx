import { useTranslation } from 'react-i18next'
import { markOnboardingSeen } from '../../state/onboarding'
import { useSession } from '../../state/session'
import { LanguageSwitch } from '../components/LanguageSwitch'

/** The seven rules V1 taught before the first game, in the same order. */
const RULES = [1, 2, 3, 4, 5, 6, 7] as const

/**
 * First-run onboarding.
 *
 * Copy only: no numbers are computed here, and the rules the cards describe are
 * the ones the engine enforces. Dismissing it records that this person has read
 * it, so the second launch goes straight to Home.
 */
export function OnboardingScreen() {
  const { t } = useTranslation()
  const goHome = useSession((state) => state.goHome)

  return (
    <main className="dg-screen">
      <header className="dg-row">
        <h1 className="dg-brand">
          <img className="dg-logo" src="logo-192.png" alt="" aria-hidden="true" />
          {t('app_brand')}
        </h1>
        <div className="dg-spacer" />
        <LanguageSwitch />
      </header>

      <h2 className="dg-heading">{t('onboarding_main_title')}</h2>

      <ol className="dg-list">
        {RULES.map((index) => (
          <li className="dg-panel" key={index}>
            <h3 className="dg-heading">{t(`onboarding_rule_${index}_title`)}</h3>
            <p className="dg-muted">{t(`onboarding_rule_${index}_desc`)}</p>
          </li>
        ))}
      </ol>

      <button
        type="button"
        className="dg-btn dg-btn--gold"
        onClick={() => {
          markOnboardingSeen()
          goHome()
        }}
      >
        {t('v2_onboarding_cta')}
      </button>
    </main>
  )
}
