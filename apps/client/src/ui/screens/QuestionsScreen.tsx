import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { JokerLetter } from '../components/JokerLetter'
import { LanguageSwitch } from '../components/LanguageSwitch'
import { sendHostIntent } from '../../state/activeHost'
import { profileQuestions, readProfile, SAVED_QUESTION_COUNT } from '../../state/profile'
import { useSession } from '../../state/session'

/** How many questions each detective writes. A rule? No — the host rejects any other count. */
const QUESTIONS_PER_PLAYER = 3

/**
 * Question authoring.
 *
 * Three questions per detective, sealed until another player answers them. The
 * client collects text only: the host validates the count, the length and the
 * duplicates, and moves the whole table to answering when the last player is done.
 */
export function QuestionsScreen() {
  const { t } = useTranslation()
  const host = useSession((state) => state.host)
  const actionError = useSession((state) => state.actionError)
  // Pre-filled from the question bank the profile keeps, so a regular player does
  // not retype three questions every match — V1's saved-bank behaviour.
  const [texts, setTexts] = useState<string[]>(() => {
    const saved = profileQuestions(readProfile()).slice(0, SAVED_QUESTION_COUNT)
    return Array.from({ length: QUESTIONS_PER_PLAYER }, (_, index) => saved[index] ?? '')
  })

  if (!host) return null

  const filled = texts.filter((text) => text.trim() !== '').length
  const submit = (): void => {
    void sendHostIntent({ type: 'questions', questions: texts.map((text) => text.trim()) })
  }

  return (
    <main className="dg-screen">
      <header className="dg-row">
        <h2 className="dg-heading">{t('v2_questions_title')}</h2>
        <div className="dg-spacer" />
        <LanguageSwitch />
      </header>

      {/* The Joker learns the role here, before the first question is written. */}
      <JokerLetter host={host} />

      <p className="dg-muted">{t('v2_questions_intro')}</p>

      {texts.map((text, index) => (
        <label className="dg-heading" key={index} htmlFor={`question-${index}`}>
          {t('v2_question_n', { n: index + 1 })}
          <input
            id={`question-${index}`}
            className="dg-input"
            value={text}
            maxLength={140}
            onChange={(event) => {
              const next = [...texts]
              next[index] = event.target.value
              setTexts(next)
            }}
          />
        </label>
      ))}

      <p className="dg-muted" aria-live="polite">
        {t('v2_questions_progress', { done: filled, total: QUESTIONS_PER_PLAYER })}
      </p>

      {actionError === null ? null : (
        <p className="dg-error" role="alert">
          {actionError}
        </p>
      )}

      <button
        type="button"
        className="dg-btn dg-btn--gold"
        disabled={filled !== QUESTIONS_PER_PLAYER}
        onClick={submit}
      >
        {t('v2_questions_submit')}
      </button>
    </main>
  )
}
