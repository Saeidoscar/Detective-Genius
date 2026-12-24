import { useTranslation } from 'react-i18next'
import type { HostView } from '../../transport/hostApi'

/**
 * The player's own papers, kept on the table.
 *
 * Reported from play: "players must be able to check their answers again — what
 * they wrote, to which questions, and which questions they wrote — without
 * seeing an answer."
 *
 * The notebook is exactly that memory and nothing more. It holds the three
 * questions this player wrote, and the three replies they gave to somebody
 * else's questions. It is a `<details>`, so it costs one tap and no screen space
 * to a player who does not need it.
 *
 * What it deliberately does **not** hold: the answer to the player's own
 * questions. That answer went into another detective's sealed package; printing
 * it here would hand out evidence nobody earned, and the host never sends it.
 */
export function MyNotebook({ host }: { readonly host: HostView }) {
  const { t } = useTranslation()
  const hasQuestions = host.myQuestions.length > 0
  const hasAnswers = host.myAnswers.length > 0
  if (!hasQuestions && !hasAnswers) return null

  return (
    <details className="dg-panel dg-arch" data-testid="notebook">
      <summary className="dg-heading">{t('notebook_title')}</summary>
      <p className="dg-muted">{t('notebook_intro')}</p>

      <div className="dg-notebook">
        <section aria-labelledby="notebook-questions">
          <h4 className="dg-heading" id="notebook-questions">
            {t('notebook_my_questions')}
          </h4>
          {hasQuestions ? (
            <ol className="dg-list" data-testid="notebook-questions">
              {host.myQuestions.map((question, index) => (
                <li key={`${index}-${question}`} className="dg-notebook__page">
                  <p className="dg-notebook__text">{question}</p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="dg-muted">{t('notebook_no_questions')}</p>
          )}
        </section>

        <section aria-labelledby="notebook-answers">
          <h4 className="dg-heading" id="notebook-answers">
            {t('notebook_my_answers')}
          </h4>
          {hasAnswers ? (
            <ul className="dg-list" data-testid="notebook-answers">
              {host.myAnswers.map((entry, index) => (
                <li key={`${index}-${entry.questionText}`} className="dg-notebook__page">
                  <p className="dg-notebook__text">{entry.questionText}</p>
                  <p className="dg-notebook__reply">{entry.answerText}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="dg-muted">{t('notebook_no_answers')}</p>
          )}
        </section>
      </div>

      <p className="dg-muted">{t('notebook_footer')}</p>
    </details>
  )
}
