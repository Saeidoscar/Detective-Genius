import { Office } from '../components/Office'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDuration, formatNumber } from '../../i18n/format'
import { useLanguage } from '../../i18n/useLanguage'
import { sendHostIntent } from '../../state/activeHost'
import { equippedAsset, readInventory } from '../../state/cosmetics'
import { isLocalTable } from '../../state/localGame'
import { useSession } from '../../state/session'
import { ChatPanel } from '../components/ChatPanel'
import { ChoiceDrawer } from '../components/ChoiceDrawer'
import { EliminationLetter } from '../components/EliminationLetter'
import { JokerLetter } from '../components/JokerLetter'
import { LocalTurnBar } from '../components/LocalTurn'
import { MyNotebook } from '../components/MyNotebook'
import type { HostView } from '../../transport/hostApi'

/**
 * The four mysteries, named as the protocol names them.
 *
 * These are wire constants, not rules: the host decides whether a guess is right,
 * how many mistakes a player has left, and when a round ends. The screen only
 * sends a challenge type and a suspect.
 */
const MYSTERIES = [
  { type: 'Q1_WHO_ANSWERED_MY_QUESTIONS', label: 'v2_mystery_q1' },
  { type: 'Q2_WHOSE_QUESTIONS_DID_I_ANSWER', label: 'v2_mystery_q2' },
  { type: 'Q3_WHOSE_QUESTIONS_AM_I_HOLDING', label: 'v2_mystery_q3' },
  { type: 'Q4_WHOSE_ANSWERS_AM_I_HOLDING', label: 'v2_mystery_q4' },
] as const

const WILL_TYPES = [
  { type: 'ACCUSATION', label: 'will_tab_accusation' },
  { type: 'REVELATION', label: 'v2_will_revelation' },
  { type: 'QUESTION', label: 'will_tab_question' },
] as const

function useSecondsLeft(deadline: number | null): number | null {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (deadline === null) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [deadline])
  if (deadline === null) return null
  return Math.max(0, Math.round((deadline - now) / 1000))
}

function SuspectPicker({
  host,
  onPick,
  onCancel,
  titleKey,
}: {
  host: HostView
  onPick: (playerId: string) => void
  onCancel: () => void
  titleKey: string
}) {
  const { t } = useTranslation()
  const suspects = host.players.filter((player) => player.id !== host.playerId)
  return (
    <section className="dg-panel" aria-labelledby="suspect-picker-heading">
      <h3 className="dg-heading" id="suspect-picker-heading">
        {t(titleKey)}
      </h3>
      <ul className="dg-list">
        {suspects.map((player) => (
          <li key={player.id}>
            <button type="button" className="dg-btn dg-btn--ghost" onClick={() => onPick(player.id)}>
              {player.nickname}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="dg-btn dg-btn--ghost" onClick={onCancel}>
        {t('v2_cancel')}
      </button>
    </section>
  )
}

/**
 * The Joker's dossier: every question *with the answer it received*.
 *
 * Reported from play: "the joker database does not include answers. Which is
 * wrong … Joker should know everything." The host was already sending them; this
 * screen printed the questions only, which is a list of mysteries rather than a
 * dossier. Each question now carries its answers, and each package carries both
 * texts and both names — the two halves of the assignment the Joker is trying to
 * reconstruct from the other side of the table.
 */
function JokerDossier({ database, hands }: {hands: HostView['hands']; readonly database: HostView['jokerCompleteDatabase'] }) {
  const { t } = useTranslation()
  if (database === null) return null

  return (
    <section className="dg-panel" aria-labelledby="joker-db-heading">
      <h3 className="dg-heading" id="joker-db-heading">
        {t('v2_joker_database')}
      </h3>
      <p className="dg-muted">{t('v2_joker_database_intro')}</p>

      <h4 className="dg-heading">{t('joker_dossier_questions')}</h4>
      <ul className="dg-list" data-testid="joker-dossier-questions">
        {database.allQuestions.map((question) => {
          const answers = database.allAnswers.filter((answer) => answer.questionId === question.id)
          return (
            <li key={question.id} className="dg-panel">
              <p className="dg-eyebrow">
                {t('joker_dossier_question_by', { name: question.authorNickname })}
              </p>
              <p>{question.text}</p>
              {answers.length === 0 ? (
                <p className="dg-muted">{t('joker_dossier_no_answer')}</p>
              ) : (
                answers.map((answer) => (
                  <p key={answer.id}>
                    <span className="dg-eyebrow">
                      {t('joker_dossier_answer_by', { name: answer.answererNickname })}
                    </span>{' '}
                    {answer.text}
                  </p>
                ))
              )}
            </li>
          )
        })}
      </ul>

      <h4 className="dg-heading">{t('joker_dossier_packages')}</h4>
      <ul className="dg-list" data-testid="joker-dossier-packages">
        {database.allPackages.map((pkg) => (
          <li key={pkg.id} className="dg-panel">
            <p className="dg-eyebrow">
              {t('joker_dossier_package_line', {
                author: pkg.authorNickname,
                answerer: pkg.answererNickname,
              })}
            </p>
            {pkg.questions.map((question, index) => (
              <p key={`${pkg.id}-${index}`}>
                <bdi data-signature={hands?.[pkg.id]?.[0]}>{question}</bdi> — <bdi data-signature={hands?.[pkg.id]?.[1]}>{pkg.answers[index] ?? t('joker_dossier_no_answer')}</bdi>
              </p>
            ))}
          </li>
        ))}
      </ul>
    </section>
  )
}

export function InvestigationScreen() {
  /**
   * The hand evidence arrives in.
   *
   * Chosen once in setup (and changeable in the dossier), it is the same
   * `signature-style` cosmetic the letters use, so a player's paperwork has one
   * voice: what they sign and what they read look like the same detective's desk.
   * It is presentation only — nothing here reaches the engine or the wire.
   */
  const evidenceHand = equippedAsset('signature-style', readInventory())
  const { t } = useTranslation()
  const language = useLanguage()
  const host = useSession((state) => state.host)
  const actionError = useSession((state) => state.actionError)
  const [picking, setPicking] = useState<string | null>(null)
  const [accusing, setAccusing] = useState(false)
  const [willType, setWillType] = useState<'ACCUSATION' | 'REVELATION' | 'QUESTION'>('REVELATION')
  const [willTarget, setWillTarget] = useState('')
  const [willText, setWillText] = useState('')

  const secondsLeft = useSecondsLeft(host?.roundState?.deadlineEpochMillis ?? null)
  if (!host) return null

  const eliminated = host.isEliminated
  const canGuess = !eliminated && host.phase === 'INVESTIGATION'

  return (
    <main className="dg-screen investigation">
      <Office key={host.playerId} host={host} clock={secondsLeft === null ? "" : formatDuration(secondsLeft,language)} />
      <button id="terminal" className="dg-btn" onClick={()=>document.getElementById("office")?.scrollIntoView()}>{language==="fa"?"بازگشت به دفتر":"Back to office"}</button>
      <header className="dg-row">
        <h2 className="dg-heading">{t('v2_investigation_title')}</h2>
        <div className="dg-spacer" />
      </header>
      <hr className="dg-rule" />

      {/* The Joker's commission arrives before anything else on this screen. */}
      <JokerLetter host={host} />

      {/*
        The letter explains the rule that caught them. It sits above the board
        because an eliminated detective can still watch — and read — everything
        the board shows, but should never have to guess why they left.
      */}
      {eliminated ? <EliminationLetter host={host} /> : null}

      {/* A detective's own papers, one tap away and out of the way. */}
      <MyNotebook host={host} />

      <section className="dg-panel">
        <p className="dg-row">
          <span>{t('v2_round_label')}</span>
          <span className="dg-tag dg-tag--gold">
            {formatNumber(Number(host.roundState?.currentRound.slice(-1) ?? 0), language)}
          </span>
        </p>
        {secondsLeft === null ? null : (
          <p className="dg-muted" role="timer" aria-live="off">
            {t('ui_time_left_in_round')} {formatDuration(secondsLeft, language)}
          </p>
        )}
        <p className="dg-row">
          <span>{t('v2_remaining_mistakes')}</span>
          {/*
            Two host numbers, printed as a fraction: what is left of what the match
            dealt. A bare "2" could mean two of two or two of three, and a detective
            cannot plan a risk they cannot see the size of. Nothing here counts.
          */}
          <span data-testid="remaining-mistakes">
            {formatNumber(host.remainingMistakes, language)}
            {' / '}
            {formatNumber(host.maximumMistakeAllowance, language)}
          </span>
        </p>
        {host.isOnLastChance ? (
          <p className="dg-muted dg-last-chance" data-testid="last-chance" role="status">
            {t('v2_last_chance')}
          </p>
        ) : null}
        {host.bonusMistakeAllowance > 0 && host.forfeitedAllowance > 0 ? (
          <p className="dg-muted" data-testid="allowance-forfeited">
            {t('v2_allowance_forfeited')}
          </p>
        ) : host.bonusMistakeAllowance > 0 ? (
          <p className="dg-muted">{t('v2_bonus_allowance')}</p>
        ) : null}

        {/*
          The Joker's stake, public to every seat. Reported from play: without
          the number nobody could see why voting him out by acclamation is
          suicidal — the wave punishes the whole group at once — so a table
          would hand him the case without ever knowing the odds.
        */}
        <div className="dg-stake" data-testid="joker-stake">
          <p className="dg-row">
            <span>{t('board_joker_stake')}</span>
            <strong className="dg-stake__number">
              {formatNumber(host.eligibleEliminationCount, language)}
              {' / '}
              {formatNumber(host.jokerTarget, language)}
            </strong>
          </p>
          <p className="dg-muted">
            {host.collectivePenaltyServed ? t('board_wave_served') : t('board_wave_armed')}
          </p>
        </div>
      </section>

      <section className="dg-panel" aria-labelledby="package-heading">
        <h3 className="dg-heading" id="package-heading">
          {t('ui_personal_package')}
        </h3>
        {host.receivedPackages.length === 0 ? (
          <p className="dg-muted">{t('v2_waiting_for_players')}</p>
        ) : (
          host.receivedPackages.map((pkg) => (
            <div key={pkg.id} data-signature={evidenceHand || undefined}>
              {pkg.questions.map((question, index) => (
                <div key={`${pkg.id}-${index}`} className="dg-panel">
                  <p className="dg-heading">{t('v2_question_label')}</p>
                  <p dir="auto" data-signature={host.hands?.[pkg.id]?.[0]}>{question}</p>
                  <p className="dg-heading">{t('v2_answer_label')}</p>
                  <p dir="auto" data-signature={host.hands?.[pkg.id]?.[1]}>{pkg.answers[index] ?? '—'}</p>
                </div>
              ))}
            </div>
          ))
        )}
      </section>

      <section aria-labelledby="mysteries-heading">
        <h3 className="dg-heading" id="mysteries-heading">
          {t('v2_mysteries_heading')}
        </h3>
        <ul className="dg-list">
          {MYSTERIES.map((mystery) => {
            const solved = host.solvedChallenges.includes(mystery.type)
            // The name this seat named when it cracked the mystery. The engine
            // keeps their own claim and sends it back to them only.
            const named = host.solvedSuspects[mystery.type]
            return (
              <li key={mystery.type} className="dg-row">
                <span>{t(mystery.label)}</span>
                {solved && named !== undefined ? (
                  <span className="dg-solved-name" data-testid={`solved-name-${mystery.type}`}>
                    {t('board_solved_by_name', { name: named })}
                  </span>
                ) : null}
                <span className={solved ? 'dg-tag dg-tag--turquoise' : 'dg-tag'}>
                  {solved ? t('v2_solved') : t('v2_unsolved')}
                </span>
                <button
                  type="button"
                  className="dg-btn dg-btn--ghost"
                  disabled={!canGuess || solved}
                  onClick={() => setPicking(mystery.type)}
                >
                  {t('v2_guess_button')}
                </button>
              </li>
            )
          })}
        </ul>
      </section>

      {picking === null ? null : (
        <SuspectPicker
          host={host}
          titleKey="v2_choose_suspect"
          onCancel={() => setPicking(null)}
          onPick={(suspectId) => {
            const challengeType = picking
            setPicking(null)
            void sendHostIntent({ type: 'guess', challengeType, suspectId })
          }}
        />
      )}

      <section className="dg-panel" aria-labelledby="accuse-heading">
        <h3 className="dg-heading" id="accuse-heading">
          {t('v2_accuse_title')}
        </h3>
        <p className="dg-muted">{t('v2_accuse_intro')}</p>
        {host.hasCorrectlyIdentifiedJoker ? (
          <p className="dg-tag dg-tag--gold">{t('v2_accusation_confirmed')}</p>
        ) : (
          <button
            type="button"
            className="dg-btn dg-btn--ghost"
            disabled={!canGuess || host.isJoker}
            onClick={() => setAccusing(true)}
          >
            {t('v2_accuse_button')}
          </button>
        )}
        {accusing ? (
          <SuspectPicker
            host={host}
            titleKey="v2_accuse_pick"
            onCancel={() => setAccusing(false)}
            onPick={(accusedPlayerId) => {
              setAccusing(false)
              void sendHostIntent({ type: 'accuseJoker', accusedPlayerId })
            }}
          />
        ) : null}
      </section>

      {host.isJoker && host.jokerCompleteDatabase !== null ? (
        <JokerDossier hands={host.hands} database={host.jokerCompleteDatabase} />
      ) : null}

      {host.pendingWill === null ? null : (
        <section className="dg-panel" aria-labelledby="will-heading">
          <h3 className="dg-heading" id="will-heading">
            {t('v2_will_title')}
          </h3>
          <p className="dg-muted">{t('v2_will_intro')}</p>
          <div className="dg-field-label">
            <span id="will-type-label">{t('v2_will_type')}</span>
            <ChoiceDrawer
              label={t('v2_will_type')}
              labelledBy="will-type-label"
              value={willType}
              options={WILL_TYPES.map((entry) => ({
                value: entry.type,
                label: t(entry.label),
              }))}
              onChange={(next) => setWillType(next as 'ACCUSATION' | 'REVELATION' | 'QUESTION')}
            />
          </div>
          {willType === 'ACCUSATION' ? (
            <div className="dg-field-label">
              <span id="will-target-label">{t('v2_will_target')}</span>
              <ChoiceDrawer
                label={t('v2_will_target')}
                labelledBy="will-target-label"
                value={willTarget}
                placeholder={t('v2_will_target_none')}
                options={host.players
                  .filter((player) => player.id !== host.playerId)
                  .map((player) => ({ value: player.id, label: player.nickname }))}
                onChange={setWillTarget}
              />
            </div>
          ) : null}
          <label className="dg-field-label" htmlFor="will-text">
            {t('v2_will_payload')}
            <input
              id="will-text"
              className="dg-input"
              value={willText}
              onChange={(event) => setWillText(event.target.value)}
            />
          </label>
          <div className="dg-row">
            <button
              type="button"
              className="dg-btn dg-btn--gold"
              onClick={() =>
                void sendHostIntent({
                  type: 'will',
                  willType,
                  payloadText: willText,
                  ...(willType === 'ACCUSATION' && willTarget !== ''
                    ? { targetPlayerId: willTarget }
                    : {}),
                })
              }
            >
              {t('btn_submit_will')}
            </button>
            <button
              type="button"
              className="dg-btn dg-btn--ghost"
              onClick={() => void sendHostIntent({ type: 'skipWill' })}
            >
              {t('btn_skip_will')}
            </button>
          </div>
        </section>
      )}

      <section aria-labelledby="evidence-heading">
        <h3 className="dg-heading" id="evidence-heading">
          {t('ui_evidence')}
        </h3>
        {host.publiclyRevealedPackages.length === 0 ? (
          <p className="dg-muted">{t('v2_evidence_empty')}</p>
        ) : (
          <ul className="dg-list">
            {host.publiclyRevealedPackages.map((pkg) => (
              <li key={pkg.packageId} className="dg-panel" data-signature={evidenceHand || undefined}>
                <p className="dg-heading">{pkg.eliminatedPlayerNickname}</p>
                {pkg.questions.map((question, index) => (
                  <p key={`${pkg.packageId}-${index}`}>
                    <bdi data-signature={host.hands?.[pkg.packageId]?.[0]}>{question}</bdi> — <bdi data-signature={host.hands?.[pkg.packageId]?.[1]}>{pkg.answers[index] ?? '—'}</bdi>
                  </p>
                ))}
              </li>
            ))}
          </ul>
        )}
      </section>

      {actionError === null ? null : (
        <p className="dg-error" role="alert">
          {actionError}
        </p>
      )}

      {/*
        Chat works in both rooms and both modes: the public room everybody can
        read, and a private line to one detective. On a local table the host
        still decides the audience, so a private line only appears on the screen
        of the seat it belongs to.
      */}
      <ChatPanel />

      {/* A local table also needs the hand-over control, under the chat. */}
      {isLocalTable() ? <LocalTurnBar /> : null}
    </main>
  )
}
