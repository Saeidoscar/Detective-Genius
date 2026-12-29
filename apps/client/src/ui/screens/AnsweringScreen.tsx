import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { JokerLetter } from '../components/JokerLetter'
import { LanguageSwitch } from '../components/LanguageSwitch'
import { sendHostIntent } from '../../state/activeHost'
import { useSession } from '../../state/session'

/**
 * Answering somebody else's questions.
 *
 * The host assigns the author, so this screen never knows whose questions these
 * are — it renders exactly the texts it was given, with their ids, and sends back
 * a questionId -> answer map. Whoever wrote them is a secret until the end.
 */
export function AnsweringScreen() {
  const { t } = useTranslation()
  const host = useSession((state) => state.host)
  const actionError = useSession((state) => state.actionError)
  const [answers, setAnswers] = useState<Record<string, string>>({})

  if (!host) return null

  const questions = host.assignedQuestionsToAnswer
  const answered = questions.filter((question) => (answers[question.id] ?? '').trim() !== '').length
  const complete = questions.length > 0 && answered === questions.length

  return (
    <main className="dg-screen">
      <header className="dg-row">
        <h2 className="dg-heading">{t('v2_answering_title')}</h2>
        <div className="dg-spacer" />
        <LanguageSwitch />
      </header>

      <JokerLetter host={host} />

      <p className="dg-muted">{t('v2_answering_intro')}</p>

      {questions.length === 0 ? (
        <p className="dg-muted">{t('v2_waiting_for_players')}</p>
      ) : (
        questions.map((question, index) => (
          <section className="dg-panel" key={question.id} aria-labelledby={`assigned-${question.id}`}>
            <p className="dg-heading" id={`assigned-${question.id}`}>
              {t('v2_question_n', { n: index + 1 })}
            </p>
            <p>{question.text}</p>
            <label className="dg-visually-hidden" htmlFor={`answer-${question.id}`}>
              {t('v2_answer_label')}
            </label>
            <input
              id={`answer-${question.id}`}
              className="dg-input"
              value={answers[question.id] ?? ''}
              maxLength={140}
              onChange={(event) =>
                setAnswers((current) => ({ ...current, [question.id]: event.target.value }))
              }
            />
          </section>
        ))
      )}

      {actionError === null ? null : (
        <p className="dg-error" role="alert">
          {actionError}
        </p>
      )}

      <button
        type="button"
        className="dg-btn dg-btn--gold"
        disabled={!complete}
        onClick={() => {
          const payload: Record<string, string> = {}
          for (const question of questions) payload[question.id] = (answers[question.id] ?? '').trim()
          void sendHostIntent({ type: 'answers', answers: payload })
        }}
      >
        {t('v2_answering_submit')}
      </button>
    </main>
  )
}
