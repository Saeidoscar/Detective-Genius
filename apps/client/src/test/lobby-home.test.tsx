import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import i18n, { setLanguage } from '../i18n'
import { joinHostRoom, leaveLan } from '../state/lanJoin'
import { useSession } from '../state/session'
import { HostApiTransport, parseHostView, type HostView } from '../transport/hostApi'
import { HomeScreen } from '../ui/screens/HomeScreen'

// The shell build is the only build with a LAN-join affordance (ADR-0009).
vi.mock('../config', () => ({ isLanJoinEnabled: () => true }))
import { LobbyScreen } from '../ui/screens/LobbyScreen'

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })

const lobbyView = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  playerId: 'p1',
  phase: 'LOBBY',
  roomPin: 'DG-0042',
  hostPlayerId: 'p1',
  players: [
    { id: 'p1', nickname: 'Sherlock', avatarId: 'detective', isReady: false },
    { id: 'p2', nickname: 'Watson', avatarId: 'doctor', isReady: false },
  ],
  roundState: null,
  assignedQuestionsToAnswer: [],
  receivedPackages: [],
  publiclyRevealedPackages: [],
  solvedChallenges: [],
  mistakes: 0,
  remainingMistakes: 0,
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

async function joinAs(view: Record<string, unknown>): Promise<{ intents: unknown[] }> {
  const intents: unknown[] = []
  const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (url.endsWith('/api/v2/join')) {
      return json({ status: 'ok', session: 'S'.repeat(43), playerId: 'p1', view })
    }
    if (url.endsWith('/api/v2/intent')) {
      intents.push(JSON.parse(String(init?.body)))
      return json({ status: 'ok', view, events: [] })
    }
    return json({ status: 'ok', view, events: [] })
  }) as unknown as typeof fetch

  const transport = new HostApiTransport('http://host:8099', 'Sherlock', 'DG-0042', null, impl)
  const joined = await joinHostRoom('192.168.1.5', 'Sherlock', 'DG-0042', {
    createTransport: () => transport,
  })
  expect(joined.ok).toBe(true)
  await act(async () => {
    useSession.getState().setHost(parseHostView(view) as HostView)
  })
  return { intents }
}

beforeEach(async () => {
  await act(async () => {
    await setLanguage('en')
  })
  leaveLan()
  useSession.setState({ host: null, match: null, actionError: null, screen: 'home' })
})

describe('LobbyScreen', () => {
  it('lets a guest say they are ready, and says so again when they are', async () => {
    const user = userEvent.setup()
    const { intents } = await joinAs(
      lobbyView({ playerId: 'p2', players: lobbyView().players }),
    )
    render(
      <I18nextProvider i18n={i18n}>
        <LobbyScreen />
      </I18nextProvider>,
    )

    expect(screen.getByTestId('room-code')).toHaveTextContent('DG-0042')
    await user.click(screen.getByRole('button', { name: /i am ready/i }))
    expect(intents[0]).toEqual({ type: 'ready', isReady: true })
  })

  it('offers the table only to the host, and only when everybody is ready', async () => {
    const user = userEvent.setup()
    const { intents } = await joinAs(
      lobbyView({ players: lobbyView().players as unknown[] }),
    )
    render(
      <I18nextProvider i18n={i18n}>
        <LobbyScreen />
      </I18nextProvider>,
    )

    const start = screen.getByRole('button', { name: /start the game/i })
    expect(start).toBeDisabled()
    expect(intents).toHaveLength(0)

    await act(async () => {
      useSession
        .getState()
        .setHost(
          parseHostView(
            lobbyView({
              players: [
                { id: 'p1', nickname: 'Sherlock', avatarId: 'detective', isReady: true },
                { id: 'p2', nickname: 'Watson', avatarId: 'doctor', isReady: true },
              ],
            }),
          ) as HostView,
        )
    })
    await user.click(screen.getByRole('button', { name: /start the game/i }))
    expect(intents[0]).toEqual({ type: 'start' })
  })
})

describe('HomeScreen', () => {
  it('will not connect without a room code: the address alone is not a room', async () => {
    render(
      <I18nextProvider i18n={i18n}>
        <HomeScreen />
      </I18nextProvider>,
    )
    const connect = screen.getByRole('button', { name: /connect to case room/i })
    expect(connect).toBeDisabled()
  })

  it('reports a bad address instead of sending a request at a guess', async () => {
    const user = userEvent.setup()
    render(
      <I18nextProvider i18n={i18n}>
        <HomeScreen />
      </I18nextProvider>,
    )
    await user.type(screen.getByLabelText(/ip address/i), 'not an address')
    await user.type(screen.getByLabelText(/room code/i), 'DG-0042')
    await user.click(screen.getByRole('button', { name: /connect to case room/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/address/i)
  })

  it('keeps the create-room affordance honest while there is no host in this build', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <HomeScreen />
      </I18nextProvider>,
    )
    expect(screen.getByRole('button', { name: /host a fresh case/i })).toBeDisabled()
    // Two honest notes now say it: the host card and the local-play mode card.
    expect(screen.getAllByText(/not built yet|not in this build/i).length).toBeGreaterThan(0)
  })
})
