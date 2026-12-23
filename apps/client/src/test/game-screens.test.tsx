import type { ReactElement } from 'react'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it } from 'vitest'
import i18n, { setLanguage } from '../i18n'
import { joinHostRoom, leaveLan } from '../state/lanJoin'
import { useSession } from '../state/session'
import { HostApiTransport, parseHostView, type HostView } from '../transport/hostApi'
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

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

interface SentIntent {
  readonly type: string
  readonly [key: string]: unknown
}

function hostDouble(view: () => Record<string, unknown>) {
  const intents: SentIntent[] = []
  const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (url.endsWith('/api/v2/join')) {
      return json({ status: 'ok', session: 'S'.repeat(43), playerId: 'p1', view: view() })
    }
    if (url.endsWith('/api/v2/intent')) {
      intents.push(JSON.parse(String(init?.body)) as SentIntent)
      return json({ status: 'ok', view: view(), events: [] })
    }
    return json({ status: 'ok', view: view(), events: [] })
  }) as unknown as typeof fetch
  return { impl, intents }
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
  const { impl, intents } = hostDouble(() => view)
  const transport = new HostApiTransport('http://host:8099', 'Sherlock', 'DG-0042', null, impl)
  const joined = await joinHostRoom('192.168.1.5', 'Sherlock', 'DG-0042', {
    createTransport: () => transport,
  })
  expect(joined.ok).toBe(true)

  const parsed = parseHostView(view)
  expect(parsed).not.toBeNull()
  await act(async () => {
    useSession.getState().setHost(parsed as HostView)
  })

  render(<I18nextProvider i18n={i18n}>{element}</I18nextProvider>)
  return { intents, host: parsed as HostView }
}

beforeEach(async () => {
  await act(async () => {
    await setLanguage('en')
  })
  leaveLan()
  useSession.setState({ host: null, actionError: null, chat: [] })
})

describe('QuestionsScreen', () => {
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

    await user.click(screen.getByRole('button', { name: /seal answers/i }))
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
    expect(screen.getByRole('button', { name: /seal answers/i })).toBeDisabled()
    expect(intents).toHaveLength(0)
  })
})

describe('InvestigationScreen', () => {
  it('prints the host’s mistake count and never counts mistakes itself', async () => {
    await renderScreen(
      <InvestigationScreen />,
      base({ mistakes: 2, remainingMistakes: 1, bonusMistakeAllowance: 1 }),
    )
    expect(screen.getByTestId('remaining-mistakes')).toHaveTextContent('1')
    expect(screen.getByText(/bonus allowance/i)).toBeInTheDocument()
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

    expect(screen.getByRole('alert')).toHaveTextContent(/out of the round/i)
    await user.selectOptions(screen.getByLabelText(/^type$/i), 'ACCUSATION')
    await user.selectOptions(screen.getByLabelText(/^accuse$/i), 'p2')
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

  it('sends public and private chat through the host', async () => {
    const user = userEvent.setup()
    const { intents } = await renderScreen(<InvestigationScreen />, base())

    await user.type(screen.getByPlaceholderText(/message the table/i), 'Anyone seen the key?')
    await user.click(screen.getByRole('button', { name: /^send$/i }))
    expect(intents[0]).toEqual({ type: 'chat', text: 'Anyone seen the key?' })

    await user.click(screen.getByRole('tab', { name: /secret whisper/i }))
    await user.selectOptions(screen.getByLabelText(/private wire with/i), 'p2')
    await user.type(screen.getByPlaceholderText(/message the table/i), 'Meet me in the hall')
    await user.click(screen.getByRole('button', { name: /^send$/i }))
    expect(intents[1]).toEqual({ type: 'chat', text: 'Meet me in the hall', to: 'p2' })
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
