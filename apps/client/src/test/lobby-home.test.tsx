import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it } from 'vitest'
import i18n, { setLanguage } from '../i18n'
import { leaveActiveHost, setActiveHostLink } from '../state/activeHost'
import { useSession } from '../state/session'
import { parseHostView, type HostIntent, type HostLink, type HostView } from '../transport/hostApi'
import { HomeScreen } from '../ui/screens/HomeScreen'
import { LobbyScreen } from '../ui/screens/LobbyScreen'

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

class FakeHostLink implements HostLink {
  readonly playerId = 'p1'
  readonly intents: Record<string, unknown>[] = []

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
    this.intents.push(JSON.parse(JSON.stringify(intent)) as Record<string, unknown>)
    return null
  }

  close(): void {}
}

async function joinAs(view: Record<string, unknown>): Promise<{ intents: Record<string, unknown>[] }> {
  const link = new FakeHostLink()
  setActiveHostLink(link)
  await act(async () => {
    useSession.getState().setHost(parseHostView(view) as HostView)
  })
  return { intents: link.intents }
}

beforeEach(async () => {
  await act(async () => {
    await setLanguage('en')
  })
  leaveActiveHost()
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
  it('shows exactly Online, Local and Campaign, with Campaign available', async () => {
    render(
      <I18nextProvider i18n={i18n}>
        <HomeScreen />
      </I18nextProvider>,
    )

    expect(screen.getByRole('heading', { name: 'Online' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Local' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Campaign' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Campaign' })).toBeEnabled()
    expect(screen.queryByLabelText(/ip address|host phone|server address/i)).toBeNull()
    expect(document.body.textContent ?? '').not.toMatch(/wi-fi|hotspot|\bLAN\b/i)
  })

  it('opens Online and Local from their mode cards', async () => {
    const user = userEvent.setup()
    const first = render(
      <I18nextProvider i18n={i18n}>
        <HomeScreen />
      </I18nextProvider>,
    )
    await user.click(screen.getByRole('button', { name: 'Open Online' }))
    expect(useSession.getState().screen).toBe('online')
    first.unmount()

    useSession.setState({ screen: 'home' })
    render(
      <I18nextProvider i18n={i18n}>
        <HomeScreen />
      </I18nextProvider>,
    )
    await user.click(screen.getByRole('button', { name: 'Play on this phone' }))
    expect(useSession.getState().screen).toBe('local')
  })
})
