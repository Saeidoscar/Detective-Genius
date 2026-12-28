import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it } from 'vitest'
import { App } from '../App'
import i18n, { setLanguage } from '../i18n'
import { activeLocalHost, leaveLocalGame } from '../state/localGame'
import { useSession } from '../state/session'
import { HandoverCover, LocalTurnBar } from '../ui/components/LocalTurn'

/**
 * The pass-the-phone mode as a player meets it.
 *
 * The transport suite proves the rules; this one proves the phone. It walks the
 * real screens: the hub entry, seating four detectives, dealing the case, the
 * cover coming down, one person writing their three questions, and the cover
 * coming back up for the next person — with the board gone, not hidden.
 */

async function renderApp() {
  return render(
    <I18nextProvider i18n={i18n}>
      <App />
    </I18nextProvider>,
  )
}

beforeEach(async () => {
  leaveLocalGame()
  await act(async () => {
    await setLanguage('en')
  })
  useSession.setState({
    screen: 'home',
    roomCode: null,
    match: null,
    host: null,
    local: null,
    connectionError: null,
    nickname: '',
  })
})

/** Types the four call-signs the setup screen starts with. */
async function seatFour(user: ReturnType<typeof userEvent.setup>) {
  const names = ['Ana', 'Ben', 'Cleo', 'Dev']
  for (const [index, name] of names.entries()) {
    const field = screen.getByLabelText(`Player ${index + 1}`)
    await user.clear(field)
    await user.type(field, name)
  }
}

describe('pass-the-phone, as played', () => {
  it('opens the setup screen from the hub', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.click(screen.getByRole('button', { name: /play on this phone/i }))
    expect(await screen.findByRole('heading', { name: /pass the phone/i })).toBeInTheDocument()
    // Four seats are the fewest that can play, and they are offered ready to type.
    expect(screen.getByLabelText('Player 1')).toBeInTheDocument()
    expect(screen.getByLabelText('Player 4')).toBeInTheDocument()
  })

  it('lets a table grow and shrink inside the limits', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.click(screen.getByRole('button', { name: /play on this phone/i }))
    const add = await screen.findByRole('button', { name: /add another detective/i })
    await user.click(add)
    expect(screen.getByLabelText('Player 5')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /remove player 5/i }))
    expect(screen.queryByLabelText('Player 5')).not.toBeInTheDocument()
    // The floor of four cannot be edited away, and the ceiling of eight cannot
    // be typed past: a phone passed round a table is not a twenty-person format.
    expect(screen.getByRole('button', { name: /remove player 4/i })).toBeDisabled()
    for (let seat = 5; seat <= 8; seat += 1) {
      await user.click(await screen.findByRole('button', { name: /add another detective/i }))
    }
    expect(screen.getByLabelText('Player 8')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /add another detective/i })).toBeDisabled()
  })

  it('will not deal until every seat has a distinct call-sign', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.click(screen.getByRole('button', { name: /play on this phone/i }))
    const deal = await screen.findByRole('button', { name: /deal the case/i })
    expect(deal).toBeDisabled()
    await seatFour(user)
    expect(deal).toBeEnabled()
  })

  it('deals the case behind a cover, then hands the questions to the first seat', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.click(screen.getByRole('button', { name: /play on this phone/i }))
    await seatFour(user)
    await user.click(screen.getByRole('button', { name: /deal the case/i }))

    // The cover names the first detective and says which stage this is.
    const cover = await screen.findByRole('heading', { name: /pass the phone to ana/i })
    expect(cover).toBeInTheDocument()
    // Nothing of the board is mounted behind it.
    expect(screen.queryByRole('heading', { name: /your three questions/i })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /i am ana/i }))

    const questions = await screen.findAllByLabelText(/question 1/i)
    expect(questions.length).toBeGreaterThan(0)

    const inputs = screen.getAllByRole('textbox')
    for (const [index, input] of inputs.slice(0, 3).entries()) {
      await user.type(input, `Ana asks number ${index + 1}?`)
    }
    await user.click(screen.getByRole('button', { name: /seal/i }))

    // The phone moves on by itself, and the cover is back.
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /pass the phone to ben/i })).toBeInTheDocument(),
    )
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('shows whose turn it is during an investigation and hands over on demand', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.click(screen.getByRole('button', { name: /play on this phone/i }))
    await seatFour(user)
    await user.click(screen.getByRole('button', { name: /deal the case/i }))
    await screen.findByRole('heading', { name: /pass the phone to ana/i })

    const host = activeLocalHost()
    expect(host).not.toBeNull()
    if (host === null) return

    // Fast-forward the sealed phases through the same transport the screens use,
    // instead of typing twelve questions by hand. The UI follows along.
    await act(async () => {
      for (const seat of ['Ana', 'Ben', 'Cleo', 'Dev']) {
        host.revealTurn()
        await host.sendIntent({
          type: 'questions',
          questions: [`${seat} one?`, `${seat} two?`, `${seat} three?`],
        })
      }
      for (let index = 0; index < 4; index += 1) {
        host.revealTurn()
        const answers: Record<string, string> = {}
        for (const question of host.currentView()?.assignedQuestionsToAnswer ?? []) {
          answers[question.id] = `an answer for ${question.text}`
        }
        await host.sendIntent({ type: 'answers', answers })
      }
    })

    // The table is now in the investigation, and the cover is up for its first
    // detective until they say they are holding the phone.
    await screen.findByRole('heading', { name: /pass the phone to \w+/i })
    await user.click(screen.getByRole('button', { name: /^i am .+ — show my hand$/i }))

    const turnbar = await screen.findByRole('region', { name: /whose turn it is/i })
    expect(within(turnbar).getByText(/holding the phone/i)).toBeInTheDocument()
    const holder = within(turnbar).getByRole('strong').textContent

    await user.click(within(turnbar).getByRole('button', { name: /pass the phone on/i }))
    const next = await screen.findByRole('heading', { name: /pass the phone to/i })
    expect(next.textContent).not.toContain(holder ?? '\u0000')
    // And the board is gone while the phone changes hands.
    expect(screen.queryByRole('region', { name: /whose turn it is/i })).not.toBeInTheDocument()
  })

  it('keeps the hub entry honest about what it does', async () => {
    renderApp()
    const card = screen.getByRole('heading', { name: /local play/i }).closest('li')
    expect(card).not.toBeNull()
    expect(within(card as HTMLElement).getByText(/one phone passed around the table/i)).toBeInTheDocument()
    expect(
      within(card as HTMLElement).queryByText(/not built yet/i),
    ).not.toBeInTheDocument()
  })
})

describe('the cover and the turn bar in isolation', () => {
  const eliminatedHost = {
    playerId: 's2',
    phase: 'INVESTIGATION' as const,
    roomPin: 'DG-1234',
    hostPlayerId: 's1',
    players: [],
    roundState: null,
    assignedQuestionsToAnswer: [],
    myQuestions: [],
    myAnswers: [],
    solvedSuspects: {},
    receivedPackages: [],
    publiclyRevealedPackages: [],
    solvedChallenges: [],
    mistakes: 0,
    remainingMistakes: 0,
    maximumMistakeAllowance: 0,
    bonusMistakeAllowance: 0,
    forfeitedAllowance: 0,
    jokerRewardGranted: false,
    isOnLastChance: false,
    hasCorrectlyIdentifiedJoker: false,
    isEliminated: true,
    eliminationReason: 'ORDINARY_MISTAKES',
    winnerPlayerId: null,
    gameWinnerType: 'NONE',
    gameEndReason: null,
    publishedWills: [],
    pendingWill: null,
    isJoker: false,
    jokerCompleteDatabase: null,
    jokerLetter: null,
    jokerTarget: 3,
    eligibleEliminationCount: 0,
    collectivePenaltyServed: false,
    chatMessages: [],
    jokerReveal: null,
  }

  it('tells an eliminated detective they are out, and which stage it is', async () => {
    useSession.setState({
      local: { playerId: 's2', nickname: 'Ben', awaitingHandover: true },
      host: eliminatedHost,
    })
    render(
      <I18nextProvider i18n={i18n}>
        <HandoverCover />
      </I18nextProvider>,
    )
    expect(screen.getByText(/out of the case/i)).toBeInTheDocument()
    expect(screen.getByText(/investigation/i)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /pass the phone to ben/i })).toBeInTheDocument()
  })

  it('renders nothing at all without a local turn', () => {
    useSession.setState({ local: null, host: eliminatedHost })
    render(
      <I18nextProvider i18n={i18n}>
        <HandoverCover />
        <LocalTurnBar />
      </I18nextProvider>,
    )
    expect(screen.queryByRole('heading')).not.toBeInTheDocument()
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
  })

  it('lets the holder pass the phone in every stage, not only the investigation', async () => {
    // The phone used to be offered a hand-over control only while the table was
    // investigating; between question writing and answering the holder had no
    // say in who got it next.
    useSession.setState({
      local: { playerId: 's2', nickname: 'Ben', awaitingHandover: false },
      host: { ...eliminatedHost, phase: 'QUESTION_CREATION', isEliminated: false },
    })
    render(
      <I18nextProvider i18n={i18n}>
        <LocalTurnBar />
      </I18nextProvider>,
    )
    expect(screen.getByText('Ben')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /pass the phone on/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /choose who takes it/i })).toBeInTheDocument()
  })
})
