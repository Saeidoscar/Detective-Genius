import { OnboardingScreen } from './OnboardingScreen'
import { hasSeenOnboarding } from '../../state/onboarding'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SUPPORTED_LANGUAGES, type Language } from '../../i18n'
import { equipItem, readInventory, saveInventory } from '../../state/cosmetics'
import { useSession } from '../../state/session'
import { markSetupComplete } from '../../state/setup'

/**
 * The two questions the game asks before it hands anybody a case.
 *
 * The rules cards explain the game; they do not ask who is holding the phone.
 * This screen does, in the order the answers matter:
 *
 *  1. **Language.** Every word after this one is written in it, including the
 *     name of the next step. The choice applies on the tap — the screen you are
 *     reading changes script under your finger, which is the only convincing way
 *     to show that it took.
 *  2. **The hand evidence is written in.** The four faces the bundle already
 *     ships. This is the `signature-style` cosmetic, so it is the *same* choice
 *     the dossier's signature editor writes: set it here and your letters, your
 *     verdict and the evidence packages you receive are set in it, and changing
 *     it later in the dossier changes it everywhere.
 *
 * Nothing is required to continue: "later" finishes the step and the dossier is
 * one tap away. A setup screen that can trap somebody is a bug, not a gate.
 */

/** The four bundled hands, in the order the dossier lists them. */
const HANDS = ['sig-calligraphic', 'sig-roman', 'sig-typewriter', 'sig-poster'] as const

const SAMPLE_KEYS = [
  'setup_hand_sample_dossier',
  'setup_hand_sample_evidence',
  'setup_hand_sample_verdict',
  'setup_hand_sample_note',
] as const

export function SetupScreen() {
  const { t, i18n } = useTranslation()
  const [step, setStep] = useState<1 | 2 | 'cards'>(1)
  const [needsTour] = useState(() => !hasSeenOnboarding())
  // The language that is live right now — resolved already from the stored
  // choice or the browser's preference by `i18n/index.ts`.
  const [language, setChoice] = useState<Language>(() => (i18n.language === 'en' ? 'en' : 'fa'))
  const [hand, setHand] = useState<string>(() => readInventory().equipped['signature-style'] ?? HANDS[0])
  const setLanguageChoice = useSession((state) => state.setLanguageChoice)
  const goHome = useSession((state) => state.goHome)

  const finish = (): void => {
    pickHand(hand)
    markSetupComplete()
    goHome()
  }

  const pickLanguage = (next: Language): void => {
    setChoice(next)
    // Through the session store, so the store, i18next, `<html lang>` and the
    // remembered choice all move together — the same path Settings uses.
    setLanguageChoice(next)
  }

  const pickHand = (id: string): void => {
    const result = equipItem(readInventory(), id, Number.POSITIVE_INFINITY)
    if (!result.ok) return
    saveInventory(result.inventory)
    setHand(id)
  }

  if (step === 'cards') return <OnboardingScreen onRead={() => setStep(2)} />

  return (
    <main className="dg-screen dg-setup">
      <header className="dg-row">
        <h1 className="dg-brand">
          <img className="dg-logo" src="logo-192.png" alt="" aria-hidden="true" />
          {t('app_brand')}
        </h1>
        <div className="dg-spacer" />
        <span className="dg-eyebrow" data-testid="setup-progress">
          {t('setup_step', { step, total: 2 })}
        </span>
      </header>

      <ol className="dg-setup__steps" aria-label={t('setup_heading')}>
        <li className="dg-setup__dot" aria-current={step === 1 ? 'step' : undefined}>
          {t('setup_step_language')}
        </li>
        <li className="dg-setup__dot" aria-current={step === 2 ? 'step' : undefined}>
          {t('setup_step_hand')}
        </li>
      </ol>

      {step === 1 ? (
        <section className="dg-setup__panel" aria-labelledby="setup-language-heading">
          <h2 className="dg-heading" id="setup-language-heading">
            {t('setup_language_title')}
          </h2>
          <p className="dg-muted">{t('setup_language_intro')}</p>

          <div className="dg-setup__choices" role="group" aria-labelledby="setup-language-heading">
            {SUPPORTED_LANGUAGES.map((id) => (
              <button
                key={id}
                type="button"
                className={language === id ? 'dg-setup__choice dg-setup__choice--on' : 'dg-setup__choice'}
                aria-pressed={language === id}
                lang={id}
                dir={id === 'fa' ? 'rtl' : 'ltr'}
                onClick={() => pickLanguage(id)}
              >
                <strong>{id === 'fa' ? 'فارسی' : 'English'}</strong>
                <small>{t(id === 'fa' ? 'setup_language_fa_detail' : 'setup_language_en_detail')}</small>
              </button>
            ))}
          </div>

          <div className="dg-actions">
            <button type="button" className="dg-btn dg-btn--gold" onClick={() => setStep(needsTour && !hasSeenOnboarding() ? 'cards' : 2)}>
              {t('setup_continue')}
            </button>
            {!needsTour && (<button type="button" className="dg-btn dg-btn--ghost" onClick={finish}>
              {t('setup_later')}
            </button>)}
          </div>
        </section>
      ) : (
        <section className="dg-setup__panel" aria-labelledby="setup-hand-heading">
          <h2 className="dg-heading" id="setup-hand-heading">
            {t('setup_hand_title')}
          </h2>
          <p className="dg-muted">{t('setup_hand_intro')}</p>

          <div className="dg-setup__hands" role="group" aria-labelledby="setup-hand-heading">
            {HANDS.map((id, index) => (
              <button
                key={id}
                type="button"
                className={hand === id ? 'dg-setup__hand dg-setup__hand--on' : 'dg-setup__hand'}
                aria-pressed={hand === id}
                data-hand={id}
                onClick={() => pickHand(id)}
              >
                <span className="dg-setup__hand-name">{t(`cos_${id}_name`)}</span>
                <span className="dg-setup__hand-sample" data-signature={id}>
                  {t(SAMPLE_KEYS[index] ?? SAMPLE_KEYS[0])}
                </span>
              </button>
            ))}
          </div>

          <p className="dg-muted">{t('setup_hand_note')}</p>

          <div className="dg-actions">
            <button type="button" className="dg-btn dg-btn--gold" onClick={finish}>
              {t('setup_finish')}
            </button>
            <button type="button" className="dg-btn dg-btn--ghost" onClick={() => setStep(1)}>
              {t('setup_back')}
            </button>
          </div>
        </section>
      )}
    </main>
  )
}
