import type { ReactElement } from 'react'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it } from 'vitest'
import i18n, { setLanguage } from '../i18n'
import { leaveActiveHost, setActiveHostLink } from '../state/activeHost'
import { useSession } from '../state/session'
import { parseHostView, type HostIntent, type HostLink, type HostView } from '../transport/hostApi'
import { AnsweringScreen } from '../ui/screens/AnsweringScreen'
import { FinishedScreen } from '../ui/screens/FinishedScreen'
import { InvestigationScreen } from '../ui/screens/InvestigationScreen'
import { QuestionsScreen } from '../ui/screens/QuestionsScreen'

/**
 * The game screens, played against a host that behaves like the real gateway.
 *
 * Every action is asserted at the wire: the test reads the JSON body the client
 * *sent*, not the text it rendered afterwards. That is the only way to prove a
 * button does something rather than looking like it does.
 */

interface SentIntent {
  readonly type: string
  readonly [key: string]: unknown
}

class FakeHostLink implements HostLink {
  readonly playerId = 'p1'
  readonly intents: SentIntent[] = []

  async connect(): Promise<void> {}

  subscribe(): () => void {
    return () => {}
  }

  subscribeStatus(): () => void {
    return () => {}
  }

  subscribeHost(): () => void {
    return () => {}
  }

  async sendIntent(intent: HostIntent): Promise<HostView | null> {
    this.intents.push(JSON.parse(JSON.stringify(intent)) as SentIntent)
    return null
  }

  close(): void {}
}

const PLAYERS = [
  { id: 'p1', nickname: 'Sherlock', avatarId: 'detective', isReady: true },
  { id: 'p2', nickname: 'Watson', avatarId: 'doctor', isReady: true },
  { id: 'p3', nickname: 'Moriarty', avatarId: 'joker', isReady: true },
]

const base = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  playerId: 'p1',
  phase: 'INVESTIGATION',
  roomPin: 'DG-0042',
  hostPlayerId: 'p1',
  players: PLAYERS.map((player) => ({ ...player, solvedChallengesCount: 0, mistakes: 0 })),
  roundState: {
    currentRound: 'ROUND_1',
    originalPlayerCount: 3,
    durationMinutes: 15,
    startedAtEpochMillis: Date.now(),
    deadlineEpochMillis: Date.now() + 60_000,
    isResolved: false,
  },
  assignedQuestionsToAnswer: [],
  receivedPackages: [],
  publiclyRevealedPackages: [],
  solvedChallenges: [],
  mistakes: 0,
  remainingMistakes: 2,
  bonusMistakeAllowance: 0,
  hasCorrectlyIdentifiedJoker: false,
  isEliminated: false,
  eliminationReason: null,
  winnerPlayerId: null,
  gameWinnerType: 'NONE',
  gameEndReason: null,
  publishedWills: [],
  pendingWill: null,
  isJoker: false,
  ...overrides,
})

async function renderScreen(
  element: ReactElement,
  view: Record<string, unknown>,
): Promise<{ intents: SentIntent[]; host: HostView }> {
  const link = new FakeHostLink()
  setActiveHostLink(link)

  const parsed = parseHostView(view)
  expect(parsed).not.toBeNull()
  await act(async () => {
    useSession.getState().setHost(parsed as HostView)
  })

  render(<I18nextProvider i18n={i18n}>{element}</I18nextProvider>)
  return { intents: link.intents, host: parsed as HostView }
}

beforeEach(async () => {
  await act(async () => {
    await setLanguage('en')
  })
  leaveActiveHost()
  useSession.setState({ host: null, actionError: null, chat: [] })
})

describe('QuestionsScreen', () => {
  it('fills a slot from the suggested questions, and still sends what was written', async () => {
    const user = userEvent.setup()
    const { intents } = await renderScreen(
      <QuestionsScreen />,
      base({ phase: 'QUESTION_CREATION' }),
    )

    // Three drawers, one per slot: the first belongs to question 1.
    const drawers = screen.getAllByRole('button', { name: /suggestions for question/i })
    expect(drawers).toHaveLength(3)
    await user.click(drawers[0]!)
    const options = screen.getAllByRole('option')
    expect(options).toHaveLength(10)
    // Read the label span, not the row's textContent: the row also carries the
    // tick, which is aria-hidden but still text.
    const picked = options[0]?.querySelector('.dg-drawer__label')?.textContent ?? ''
    expect(picked.length).toBeGreaterThan(10)
    await user.click(options[0]!)

    // The suggestion lands in the slot and stays editable text.
    const inputs = screen.getAllByRole('textbox')
    expect((inputs[0] as HTMLInputElement).value).toBe(picked)

    await user.type(inputs[1]!, 'Why does the clock stop at nine?')
    await user.type(inputs[2]!, 'Who left the garden gate open?')
    await user.click(screen.getByRole('button', { name: /seal and send/i }))

    expect(intents[0]).toEqual({
      type: 'questions',
      questions: [picked, 'Why does the clock stop at nine?', 'Who left the garden gate open?'],
    })
  })

  it('sends exactly the three questions that were typed', async () => {
    const user = userEvent.setup()
    const { intents } = await renderScreen(
      <QuestionsScreen />,
      base({ phase: 'QUESTION_CREATION' }),
    )

    const inputs = screen.getAllByRole('textbox')
    expect(inputs).toHaveLength(3)
    const submit = screen.getByRole('button', { name: /seal and send/i })
    expect(submit).toBeDisabled()

    await user.type(inputs[0]!, 'Who left the garden gate open?')
    await user.type(inputs[1]!, 'Why does the clock stop at nine?')
    await user.type(inputs[2]!, 'Which guest never arrived?')
    await user.click(screen.getByRole('button', { name: /seal and send/i }))

    expect(intents).toHaveLength(1)
    expect(intents[0]).toEqual({
      type: 'questions',
      questions: [
        'Who left the garden gate open?',
        'Why does the clock stop at nine?',
        'Which guest never arrived?',
      ],
    })
  })
})

describe('AnsweringScreen', () => {
  it('answers the questions the host assigned, keyed by their ids', async () => {
    const user = userEvent.setup()
    const { intents } = await renderScreen(
      <AnsweringScreen />,
      base({
        phase: 'ANSWERING',
        assignedQuestionsToAnswer: [
          { id: 'q7', text: 'Why is the lamp still warm?' },
          { id: 'q9', text: 'Who signed the ledger?' },
        ],
      }),
    )

    expect(screen.getByText('Why is the lamp still warm?')).toBeInTheDocument()
    const inputs = screen.getAllByRole('textbox')
    expect(inputs).toHaveLength(2)
    await user.type(inputs[0]!, 'Because it was lit twice')
    await user.type(inputs[1]!, 'The butler')

    await user.click(screen.getByRole('button', { name: /seal and send my answers/i }))
    expect(intents[0]).toEqual({
      type: 'answers',
      answers: { q7: 'Because it was lit twice', q9: 'The butler' },
    })
  })

  it('will not send a half-answered package', async () => {
    const user = userEvent.setup()
    const { intents } = await renderScreen(
      <AnsweringScreen />,
      base({
        phase: 'ANSWERING',
        assignedQuestionsToAnswer: [
          { id: 'q7', text: 'Why is the lamp still warm?' },
          { id: 'q9', text: 'Who signed the ledger?' },
        ],
      }),
    )
    await user.type(screen.getAllByRole('textbox')[0]!, 'Only one')
    expect(screen.getByRole('button', { name: /seal and send my answers/i })).toBeDisabled()
    expect(intents).toHaveLength(0)
  })
})

describe('InvestigationScreen', () => {
  it('prints the host’s mistake count out of what the match dealt', async () => {
    // A bare "1" cannot tell a detective whether one mistake is left of one or
    // one of five, and the risk they are weighing is exactly that difference. The
    // numerator and the denominator both come from the host; nothing is derived.
    await renderScreen(
      <InvestigationScreen />,
      base({ mistakes: 2, remainingMistakes: 1, maximumMistakeAllowance: 3, bonusMistakeAllowance: 1 }),
    )
    expect(screen.getByTestId('remaining-mistakes')).toHaveTextContent('1 / 3')
    expect(screen.getByText(/Golden Envelope reward/i)).toBeInTheDocument()
    expect(screen.queryByTestId('last-chance')).not.toBeInTheDocument()
  })

  it('warns on the last tolerated mistake, from the host’s own verdict', async () => {
    await renderScreen(
      <InvestigationScreen />,
      base({ mistakes: 2, remainingMistakes: 0, maximumMistakeAllowance: 2, isOnLastChance: true }),
    )
    expect(screen.getByTestId('remaining-mistakes')).toHaveTextContent('0 / 2')
    expect(screen.getByTestId('last-chance')).toHaveTextContent(/one more wrong guess/i)
  })

  it('says when a wrong accusation forfeited the envelope', async () => {
    await renderScreen(
      <InvestigationScreen />,
      base({ remainingMistakes: 2, maximumMistakeAllowance: 2, bonusMistakeAllowance: 1, forfeitedAllowance: 1 }),
    )
    expect(screen.getByTestId('allowance-forfeited')).toHaveTextContent(/forfeited/i)
  })

  it('shows solved mysteries as solved, from the host’s list', async () => {
    await renderScreen(
      <InvestigationScreen />,
      base({ solvedChallenges: ['Q1_WHO_ANSWERED_MY_QUESTIONS'] }),
    )
    const rows = screen.getAllByRole('listitem')
    const solvedRow = rows.find((row) => row.textContent?.includes('Who answered my questions?'))
    expect(solvedRow).toBeDefined()
    expect(within(solvedRow as HTMLElement).getByText(/solved/i)).toBeInTheDocument()
    expect(within(solvedRow as HTMLElement).getByRole('button', { name: /guess/i })).toBeDisabled()
  })

  it('sends a guess carrying the challenge type and the named suspect', async () => {
    const user = userEvent.setup()
    const { intents } = await renderScreen(<InvestigationScreen />, base())

    const rows = screen.getAllByRole('listitem')
    const openRow = rows.find((row) => row.textContent?.includes('Whose questions did I answer?'))
    await user.click(within(openRow as HTMLElement).getByRole('button', { name: /guess/i }))
    await user.click(screen.getByRole('button', { name: 'Watson' }))

    expect(intents[0]).toEqual({
      type: 'guess',
      challengeType: 'Q2_WHOSE_QUESTIONS_DID_I_ANSWER',
      suspectId: 'p2',
    })
  })

  it('asks the host to settle an accusation, not to decide it', async () => {
    const user = userEvent.setup()
    const { intents } = await renderScreen(<InvestigationScreen />, base())

    await user.click(screen.getByRole('button', { name: /accuse the joker/i }))
    await user.click(screen.getByRole('button', { name: 'Moriarty' }))

    expect(intents[0]).toEqual({ type: 'accuseJoker', accusedPlayerId: 'p3' })
  })

  it('offers the will form only while the host says one is pending, and sends it', async () => {
    const user = userEvent.setup()
    const { intents } = await renderScreen(
      <InvestigationScreen />,
      base({ isEliminated: true, pendingWill: { deadlineSeconds: 45 } }),
    )

    // An eliminated detective is told why, in the verdict letter rather than a
    // bare red sentence. This host sends no reason, so the letter says it does
    // not know rather than inventing one.
    expect(screen.getByTestId('elimination-letter')).toBeInTheDocument()
    expect(screen.getByText(/you are off this case/i)).toBeInTheDocument()
    // The will's two pickers are the in-game drawer, not the phone's own list:
    // open the drawer by its label, then choose the option by name.
    await user.click(screen.getByRole('button', { name: /^type$/i }))
    await user.click(screen.getByRole('option', { name: /accuse a fellow detective/i }))
    await user.click(screen.getByRole('button', { name: /^accuse$/i }))
    await user.click(screen.getByRole('option', { name: /^Watson$/ }))
    await user.type(screen.getByLabelText(/your words/i), 'It was Watson.')
    await user.click(screen.getByRole('button', { name: /seal & drop the will/i }))

    expect(intents[0]).toEqual({
      type: 'will',
      willType: 'ACCUSATION',
      targetPlayerId: 'p2',
      payloadText: 'It was Watson.',
    })
  })

  it('lets an eliminated player skip the will', async () => {
    const user = userEvent.setup()
    const { intents } = await renderScreen(
      <InvestigationScreen />,
      base({ isEliminated: true, pendingWill: { deadlineSeconds: 45 } }),
    )
    await user.click(screen.getByRole('button', { name: /grab popcorn/i }))
    expect(intents[0]).toEqual({ type: 'skipWill' })
  })

  it('publishes evidence the host revealed, and the package it dealt', async () => {
    await renderScreen(
      <InvestigationScreen />,
      base({
        receivedPackages: [{ id: 'pkg1', questions: ['Why the warm lamp?'], answers: ['Lit twice'] }],
        publiclyRevealedPackages: [
          {
            packageId: 'pkg9',
            eliminatedPlayerNickname: 'Watson',
            authorNickname: 'Moriarty',
            answererNickname: 'Watson',
            questions: ['Who signed the ledger?'],
            answers: ['The butler'],
          },
        ],
      }),
    )
    expect(screen.getByText('Why the warm lamp?')).toBeInTheDocument()
    expect(screen.getByText(/who signed the ledger\?/i)).toBeInTheDocument()
    expect(screen.getByText(/watson$/i)).toBeInTheDocument()
  })

  it('shows the full database to the Joker and to nobody else', async () => {
    const jokerView = base({
      isJoker: true,
      jokerCompleteDatabase: {
        allQuestions: [{ id: 'q1', authorNickname: 'Moriarty', text: 'Who moved the body?' }],
        allAnswers: [],
        allPackages: [],
      },
    })
    await renderScreen(<InvestigationScreen />, jokerView)
    expect(screen.getByText(/full database/i)).toBeInTheDocument()
    expect(screen.getByText(/who moved the body\?/i)).toBeInTheDocument()
  })

  it('prints every answer under the question it belongs to', async () => {
    // Reported from play: the dossier listed questions only, so the Joker knew
    // what was asked and not what was answered.
    await renderScreen(
      <InvestigationScreen />,
      base({
        isJoker: true,
        jokerCompleteDatabase: {
          allQuestions: [
            { id: 'q1', authorNickname: 'Moriarty', text: 'Who moved the body?' },
            { id: 'q2', authorNickname: 'Sherlock', text: 'Why the warm lamp?' },
          ],
          allAnswers: [
            { id: 'a1', questionId: 'q1', answererNickname: 'Watson', text: 'The gardener, before midnight.' },
            { id: 'a2', questionId: 'q2', answererNickname: 'Moriarty', text: 'Because the window was open.' },
          ],
          allPackages: [
            {
              id: 'k1',
              authorNickname: 'Moriarty',
              answererNickname: 'Watson',
              recipientIds: ['p1'],
              questions: ['Who moved the body?'],
              answers: ['The gardener, before midnight.'],
            },
          ],
        },
      }),
    )

    const questions = screen.getByTestId('joker-dossier-questions')
    expect(within(questions).getByText(/the gardener, before midnight/i)).toBeInTheDocument()
    expect(within(questions).getByText(/because the window was open/i)).toBeInTheDocument()
    expect(within(questions).getAllByText(/answered by/i)).toHaveLength(2)

    const packages = screen.getByTestId('joker-dossier-packages')
    expect(within(packages).getByText(/moriarty's questions, answered by watson/i)).toBeInTheDocument()
    expect(within(packages).getByText(/the gardener, before midnight/i)).toBeInTheDocument()
  })

  it('hands the Joker their commission letter, and folds it away on request', async () => {
    const user = userEvent.setup()
    await renderScreen(
      <InvestigationScreen />,
      base({
        isJoker: true,
        jokerLetter: {
          recipientId: 'p1',
          recipientNickname: 'Sherlock',
          roomPin: 'DG-0042',
          jokerTarget: 3,
          issuedAtEpochMillis: 1,
        },
      }),
    )

    expect(screen.getByRole('heading', { name: /you are the joker/i })).toBeInTheDocument()
    expect(screen.getByText(/to Sherlock, and to nobody else/i)).toBeInTheDocument()
    expect(screen.getByText(/your number is 3/i)).toBeInTheDocument()
    expect(screen.getByText(/sealed for case DG-0042/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /fold the letter/i }))
    expect(screen.queryByRole('heading', { name: /you are the joker/i })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /read the letter again/i }))
    expect(screen.getByRole('heading', { name: /you are the joker/i })).toBeInTheDocument()
  })

  it('never shows the Joker\'s letter to a detective', async () => {
    await renderScreen(
      <InvestigationScreen />,
      base({
        jokerLetter: {
          recipientId: 'p3',
          recipientNickname: 'Moriarty',
          roomPin: 'DG-0042',
          jokerTarget: 3,
          issuedAtEpochMillis: 1,
        },
      }),
    )
    expect(screen.queryByRole('heading', { name: /you are the joker/i })).not.toBeInTheDocument()
  })

  it('shows every detective how many eliminations the Joker needs, and how many are in', async () => {
    await renderScreen(
      <InvestigationScreen />,
      base({ jokerTarget: 4, eligibleEliminationCount: 2, collectivePenaltyServed: false }),
    )

    const stake = screen.getByTestId('joker-stake')
    expect(within(stake).getByText(/the joker needs/i)).toBeInTheDocument()
    expect(within(stake).getByText('2 / 4')).toBeInTheDocument()
    expect(within(stake).getByText(/trap is set/i)).toBeInTheDocument()
  })

  it('says when the one-shot half-wave has already been spent', async () => {
    await renderScreen(
      <InvestigationScreen />,
      base({ jokerTarget: 4, eligibleEliminationCount: 3, collectivePenaltyServed: true }),
    )
    const stake = screen.getByTestId('joker-stake')
    expect(within(stake).getByText(/trap has sprung/i)).toBeInTheDocument()
    expect(within(stake).queryByText(/trap is set/i)).not.toBeInTheDocument()
  })

  it('hands a player back their own papers, and only theirs', async () => {
    // Reported from play: "players must be able to check again what they wrote,
    // and to which questions — without seeing an answer."
    await renderScreen(
      <InvestigationScreen />,
      base({
        myQuestions: [
          { text: 'Which of us last lied to the table?' },
          { text: 'Who here would recognise my handwriting?' },
          { text: 'Whose alibi would you trust with your keys?' },
        ],
        myAnswers: [
          { questionText: 'Who keeps their promises?', answerText: 'Not the one asking.' },
          { questionText: 'Who is always late?', answerText: 'The one with the best excuse.' },
          { questionText: 'Who reads other people’s letters?', answerText: 'Everyone at this table.' },
        ],
      }),
    )

    const notebook = screen.getByTestId('notebook')
    expect(within(notebook).getByText(/three questions i wrote/i)).toBeInTheDocument()
    expect(within(notebook).getByText('Who here would recognise my handwriting?')).toBeInTheDocument()

    // The replies, each under the question they answered.
    const answers = screen.getByTestId('notebook-answers')
    expect(within(answers).getByText('Who reads other people’s letters?')).toBeInTheDocument()
    expect(within(answers).getByText('Everyone at this table.')).toBeInTheDocument()

    // And never the answer to the player's own question: the engine does not send
    // it, and the card says why.
    expect(within(notebook).getByText(/someone else holds the replies/i)).toBeInTheDocument()
  })

  it('prints the name that solved a mystery beside the solved mark', async () => {
    await renderScreen(
      <InvestigationScreen />,
      base({
        solvedChallenges: ['Q1_WHO_ANSWERED_MY_QUESTIONS'],
        solvedSuspects: { Q1_WHO_ANSWERED_MY_QUESTIONS: 'Watson' },
      }),
    )

    expect(screen.getByTestId('solved-name-Q1_WHO_ANSWERED_MY_QUESTIONS')).toHaveTextContent(
      'named Watson',
    )
    // The other three are still open, so they carry no name.
    expect(screen.queryByTestId('solved-name-Q2_WHOSE_QUESTIONS_DID_I_ANSWER')).toBeNull()
  })

  it('explains why a detective was eliminated, in a letter', async () => {
    await renderScreen(
      <InvestigationScreen />,
      base({ isEliminated: true, eliminationReason: 'COLLECTIVE_JOKER_IDENTIFICATION_PENALTY' }),
    )

    const letter = screen.getByTestId('elimination-letter')
    expect(within(letter).getByText(/caught in the joker’s trap/i)).toBeInTheDocument()
    // The rule underneath, so the next case goes differently.
    expect(within(letter).getByText(/fires once per case/i)).toBeInTheDocument()
    expect(within(letter).getByText(/your original dossier is public/i)).toBeInTheDocument()
  })

  it('keeps a dismissed verdict closed, so a passing phone does not re-read it', async () => {
    const user = userEvent.setup()
    await renderScreen(
      <InvestigationScreen />,
      // A different room pin, so the dismissal cannot leak into another test's
      // meeting with the same verdict.
      base({ roomPin: 'DG-0099', isEliminated: true, eliminationReason: 'ORDINARY_MISTAKES' }),
    )
    await user.click(screen.getByRole('button', { name: /understood/i }))
    expect(screen.queryByTestId('elimination-letter')).toBeNull()
  })

  it('offers no language or palette switch during a case — those live in Settings', async () => {
    await renderScreen(<InvestigationScreen />, base())

    // The board is a table, not a settings page. The two switches were removed
    // from every screen outside Settings; this pins that they stayed removed,
    // because a header that quietly grows one back is the regression.
    expect(screen.queryByRole('button', { name: /switch to/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /^English$/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /فارسی/ })).toBeNull()
  })

  it('sends public and private chat through the host', async () => {
    const user = userEvent.setup()
    const { intents } = await renderScreen(<InvestigationScreen />, base())

    await user.type(screen.getByPlaceholderText(/write a message/i), 'Anyone seen the key?')
    await user.click(screen.getByRole('button', { name: /^send$/i }))
    expect(intents[0]).toEqual({ type: 'chat', text: 'Anyone seen the key?' })

    await user.click(screen.getByRole('tab', { name: /personal letter/i }))
    await user.click(screen.getByRole('button', { name: /send a letter to/i }))
    await user.click(screen.getByRole('option', { name: /^Watson$/ }))
    await user.type(screen.getByPlaceholderText(/write a message/i), 'Meet me in the hall')
    await user.click(screen.getByRole('button', { name: /^send$/i }))
    expect(intents[1]).toEqual({ type: 'chat', text: 'Meet me in the hall', to: 'p2' })
    expect(screen.getByTestId('chat-messages')).toHaveTextContent(/To Watson/i)
  })

  it('renders in Persian, right to left, with the host’s numbers', async () => {
    await act(async () => {
      await setLanguage('fa')
    })
    await renderScreen(<InvestigationScreen />, base({ remainingMistakes: 0 }))

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('تختهٔ پرونده')
    expect(screen.getByTestId('remaining-mistakes')).toBeInTheDocument()
    expect(document.documentElement.dir).toBe('rtl')
  })
})

describe('FinishedScreen', () => {
  it('names the winner and reveals the Joker, both from the host', async () => {
    await renderScreen(
      <FinishedScreen />,
      base({
        phase: 'FINISHED',
        winnerPlayerId: 'p2',
        gameWinnerType: 'DETECTIVES',
        jokerReveal: {
          jokerPlayerId: 'p3',
          jokerTarget: 2,
          eligibleEliminationCount: 1,
          jokerWon: false,
        },
        publishedWills: [
          {
            id: 'w1',
            playerId: 'p1',
            playerNickname: 'Sherlock',
            willType: 'REVELATION',
            targetPlayerId: null,
            payloadText: 'The clock was the clue.',
            answerText: null,
            timestamp: 1,
          },
        ],
      }),
    )

    expect(screen.getByTestId('winner-name')).toHaveTextContent('Watson')
    expect(screen.getByText(/the detectives won/i)).toBeInTheDocument()
    expect(screen.getByText(/the clock was the clue/i)).toBeInTheDocument()
  })

  it('says there is no winner rather than inventing one', async () => {
    await renderScreen(<FinishedScreen />, base({ phase: 'FINISHED', winnerPlayerId: null }))
    expect(screen.queryByTestId('winner-name')).toBeNull()
    expect(screen.getByText(/no winner/i)).toBeInTheDocument()
  })
})

describe('Office papers', () => {
  it('keeps two hands on a single page and offers an exchange from evidence', async () => {
    const user = userEvent.setup()
    await renderScreen(<InvestigationScreen/>,base({
      receivedPackages:[{id:'letter',questions:['Which train?'],answers:['قطار شب']}],
      hands:{letter:['sig-roman','sig-poster']}, exchange:{match:'case',offers:[],files:[]}
    }))
    await user.click(screen.getAllByRole('button',{name:'Evidence'})[0]!)
    const paper = document.querySelector('article.case-paper')!
    expect(paper.querySelector('[data-signature="sig-roman"]')).toHaveTextContent('Which train?')
    expect(paper.querySelector('[data-signature="sig-poster"]')).toHaveTextContent('قطار شب')
    expect(screen.getByRole('button',{name:'Exchange evidence'})).toBeEnabled()
  })
  it('shows a private commission even when the optional letter is missing', async () => {
    await renderScreen(<InvestigationScreen/>,base({isJoker:true,jokerLetter:null}))
    expect(screen.getByText(/tell one small truth/i)).toBeInTheDocument()
  })

  it('keeps pins and notes per seat, without sending a guess', async () => {
    const user = userEvent.setup()
    const {host,intents} = await renderScreen(<InvestigationScreen/>,base({
      receivedPackages:[{id:'letter',questions:['Who?'],answers:['Rose']}]
    }))
    await user.click(screen.getAllByRole('button',{name:'Case board'})[0] as HTMLElement)
    const suspect = screen.getByRole('button',{name:'Watson'})
    await user.click(suspect)
    expect(suspect).toHaveAttribute('aria-pressed','true')
    await user.click(screen.getByRole('button',{name:'Whose answers am I holding?'}))
    expect(suspect).toHaveAttribute('aria-pressed','false')
    await act(async()=>useSession.getState().setHost({...host,playerId:'p2'}))
    await user.click(screen.getAllByRole('button',{name:'Notebook'})[0] as HTMLElement)
    await user.type(screen.getByRole('textbox',{name:/Only you can see these notes/}), 'blue key')
    await act(async()=>useSession.getState().setHost(host))
    await user.click(screen.getAllByRole('button',{name:'Notebook'})[0] as HTMLElement)
    expect(screen.getByRole('textbox',{name:/Only you can see these notes/})).toHaveValue('')
    await act(async()=>useSession.getState().setHost({...host,playerId:'p2'}))
    await user.click(screen.getAllByRole('button',{name:'Notebook'})[0] as HTMLElement)
    expect(screen.getByRole('textbox',{name:/Only you can see these notes/})).toHaveValue('blue key')
    expect(intents).toEqual([])
  })
})

it('separates all four theories and recolors one suspect without submitting a guess', async () => {
  const user = userEvent.setup()
  const {intents}=await renderScreen(<InvestigationScreen/>,base({
    receivedPackages:[{id:'color-test',questions:['Q'],answers:['A']}]
  }))
  await user.click(screen.getAllByRole('button',{name:'Case board'})[0]!)
  const suspect=screen.getByRole('button',{name:'Watson'})
  const colors=['red','green','yellow','blue']
  const names=['Suspect','Ruled out','Unsure','Lead']
  for(let i=0;i<4;i++){
    await user.click(screen.getByRole('button',{name:i18n.t('v2_mystery_q'+(i+1))}))
    expect(suspect).toHaveAttribute('aria-pressed','false')
    await user.click(screen.getByRole('button',{name:names[i]!}))
    await user.click(suspect)
    expect(suspect).toHaveAttribute('data-pin',colors[i])
  }
  await user.click(screen.getByRole('button',{name:'Who answered my questions?'}))
  expect(suspect).toHaveAttribute('data-pin','red')
  await user.click(suspect)
  expect(suspect).toHaveAttribute('data-pin','blue')
  await user.click(suspect)
  expect(suspect).toHaveAttribute('aria-pressed','false')
  expect(intents).toEqual([])
}, 10_000) // Four complete board interactions can take longer on a loaded CI runner.
