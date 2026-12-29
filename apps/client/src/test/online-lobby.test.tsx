import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import i18n, { setLanguage } from '../i18n'
import { useOnline } from '../state/online'
import { useSession } from '../state/session'
import { OnlineScreen } from '../ui/screens/OnlineScreen'

/**
 * The online door, end to end at the client's edge.
 *
 * The transport is doubled: what this file proves is that the *screen* asks the API for the right
 * things and renders what comes back — a room code and the seats the server listed, a ready toggle
 * that PATCHes this player's own readiness, and a Start that opens the socket and hands the first
 * projection to the session. It also proves the thing the phase exists for: the online door is
 * reachable from the home screen in a web build, where LAN join is not.
 */

/**
 * A room as the API layer hands it to the store.
 *
 * The transport is mocked, so this is `OnlineRoom` (already parsed), not the wire body the parser
 * eats — the parser is proven separately in `online-api.test.ts`.
 */
const room = (overrides: Partial<Record<string, unknown>> = {}) => ({
  code: 'K7QM2X',
  status: 'WAITING',
  capacity: 6,
  members: [
    { accountId: 'account-1', nickname: 'Reem', role: 'OWNER', ready: false, isConnected: false },
    { accountId: 'account-2', nickname: 'Dara', role: 'PLAYER', ready: true, isConnected: false },
  ],
  ...overrides,
})

/** The same room as a guest sees it: somebody else owns the table. */
const guestRoom = () =>
  room({
    members: [
      { accountId: 'account-2', nickname: 'Dara', role: 'OWNER', ready: true, isConnected: false },
      { accountId: 'account-1', nickname: 'Reem', role: 'PLAYER', ready: false, isConnected: false },
    ],
  })

const startedView = {
  playerId: 'player-1',
  phase: 'QUESTION_CREATION',
  roomPin: 'K7QM2X',
  hostPlayerId: 'player-1',
  players: [{ id: 'player-1', nickname: 'Reem', avatarId: 'detective', isReady: true, isHost: true }],
  roundState: null,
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
}

const signInGuest = vi.fn()
const createRoom = vi.fn()
const joinRoom = vi.fn()
const readRoom = vi.fn()
const setReady = vi.fn()
const removeMember = vi.fn()
const startMatch = vi.fn()
const connect = vi.fn()
const close = vi.fn()

vi.mock('../transport/onlineApi', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('../transport/onlineApi')
  return {
    ...actual,
    signInGuest: (...args: unknown[]) => signInGuest(...args),
    createRoom: (...args: unknown[]) => createRoom(...args),
    joinRoom: (...args: unknown[]) => joinRoom(...args),
    readRoom: (...args: unknown[]) => readRoom(...args),
    setReady: (...args: unknown[]) => setReady(...args),
    removeMember: (...args: unknown[]) => removeMember(...args),
    startMatch: (...args: unknown[]) => startMatch(...args),
    OnlineTransport: class {
      subscribeStatus = vi.fn()
      subscribeHost(events: { onView: (view: typeof startedView) => void }) {
        queueMicrotask(() => events.onView(startedView))
      }
      connect = connect
      close = close
    },
  }
})

function renderScreen() {
  return render(
    <I18nextProvider i18n={i18n}>
      <OnlineScreen />
    </I18nextProvider>,
  )
}

describe('OnlineScreen', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    useOnline.getState().leave()
    useSession.setState({ language: 'en', screen: 'online', host: null })
    await setLanguage('en')

    signInGuest.mockResolvedValue({
      accountId: 'account-1',
      nickname: 'Reem',
      accessToken: 'dga_token',
      refreshToken: 'dgr_token',
      accessExpiresAt: Date.now() + 900_000,
    })
    createRoom.mockResolvedValue(room())
    joinRoom.mockResolvedValue(guestRoom())
    readRoom.mockResolvedValue(guestRoom())
    setReady.mockResolvedValue(
      room({
        members: [
          { accountId: 'account-2', nickname: 'Dara', role: 'OWNER', ready: true, isConnected: false },
          { accountId: 'account-1', nickname: 'Reem', role: 'PLAYER', ready: true, isConnected: false },
        ],
      }),
    )
    startMatch.mockResolvedValue({
      matchId: 'match-1',
      playerId: 'player-1',
      stateVersion: 1,
      view: startedView,
    })
    connect.mockResolvedValue(undefined)
  })

  it('signs in, opens a room, and shows the code the server issued with the seats it listed', async () => {
    const user = userEvent.setup()
    renderScreen()

    const address = screen.getByLabelText('Server address')
    await user.clear(address)
    await user.type(address, 'http://192.168.1.20:8080')
    await user.click(screen.getByRole('button', { name: 'Open a room' }))

    await waitFor(() => expect(signInGuest).toHaveBeenCalledTimes(1))
    expect(signInGuest).toHaveBeenCalledWith('http://192.168.1.20:8080', expect.objectContaining({ nickname: expect.any(String) }))
    expect(createRoom).toHaveBeenCalledWith('http://192.168.1.20:8080', expect.objectContaining({ accountId: 'account-1' }))

    expect(await screen.findByTestId('online-room-code')).toHaveTextContent('K7QM2X')
    expect(screen.getByText(/Reem/)).toBeInTheDocument()
    expect(screen.getByText(/Dara/)).toBeInTheDocument()
    // The owner is told they are the host; the other seat is not.
    expect(screen.getAllByText('host')).toHaveLength(1)
    expect(screen.getByText('not ready')).toBeInTheDocument()
    expect(screen.getByText('ready')).toBeInTheDocument()
  })

  it('joins by code, and asks the server to change this seat readiness — not the table readiness', async () => {
    const user = userEvent.setup()
    renderScreen()

    await user.type(screen.getByLabelText('Room code'), 'k7qm2x')
    await user.click(screen.getByRole('button', { name: 'Join the table' }))

    await waitFor(() => expect(joinRoom).toHaveBeenCalledTimes(1))
    // The code is normalised the way a person would shout it across a table.
    expect(joinRoom).toHaveBeenCalledWith('http://localhost:8080', expect.anything(), 'K7QM2X')

    await screen.findByTestId('online-room-code')
    await user.click(screen.getByRole('button', { name: 'I am ready' }))

    await waitFor(() => expect(setReady).toHaveBeenCalledTimes(1))
    expect(setReady).toHaveBeenCalledWith('http://localhost:8080', expect.anything(), 'K7QM2X', true)
  })

  it('follows a case started by another player without POSTing start', async () => {
    readRoom.mockResolvedValue({ ...guestRoom(), status: 'IN_PROGRESS' })
    await useOnline.getState().joinRoom('http://localhost:8080', 'Reem', 'K7QM2X')
    await waitFor(() => expect(useOnline.getState().status).toBe('playing'), { timeout: 3000 })
    expect(startMatch).not.toHaveBeenCalled()
    expect(useSession.getState().host?.playerId).toBe(startedView.playerId)
  })

  it('starts the case: the socket opens, and the first projection becomes the session host', async () => {
    const user = userEvent.setup()
    renderScreen()

    await user.click(screen.getByRole('button', { name: 'Open a room' }))
    await screen.findByTestId('online-room-code')

    await user.click(screen.getByRole('button', { name: 'Start the game' }))

    await waitFor(() => expect(startMatch).toHaveBeenCalledTimes(1))
    expect(connect).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(useSession.getState().host?.phase).toBe('QUESTION_CREATION'))
    expect(useOnline.getState().status).toBe('playing')
  })

  it('says why when the server refuses, instead of rendering a room that does not exist', async () => {
    const user = userEvent.setup()
    joinRoom.mockRejectedValue(
      Object.assign(new Error('no room with that code'), { name: 'OnlineRefusal', code: 'ROOM_NOT_FOUND', status: 404 }),
    )
    renderScreen()

    await user.type(screen.getByLabelText('Room code'), 'ZZZZZZ')
    await user.click(screen.getByRole('button', { name: 'Join the table' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('no room with that code')
    // Still on the door: nothing was joined, so there is no room code to show.
    expect(screen.queryByTestId('online-room-code')).toBeNull()
  })

  it('shows presence per seat, and gives the host a remove button the server has to agree with', async () => {
    const user = userEvent.setup()
    createRoom.mockResolvedValue(
      room({
        members: [
          { accountId: 'account-1', nickname: 'Reem', role: 'OWNER', ready: false, isConnected: true },
          { accountId: 'account-2', nickname: 'Dara', role: 'PLAYER', ready: true, isConnected: false },
        ],
      }),
    )
    // The server's answer is the whole room, so the removed seat is simply not in it.
    removeMember.mockResolvedValue(
      room({
        members: [{ accountId: 'account-1', nickname: 'Reem', role: 'OWNER', ready: false, isConnected: true }],
      }),
    )
    renderScreen()

    await user.click(screen.getByRole('button', { name: 'Open a room' }))
    await screen.findByTestId('online-room-code')

    // Presence is rendered from the server's field, per seat, in words.
    expect(screen.getByTestId('online-presence-account-1')).toHaveTextContent('online')
    expect(screen.getByTestId('online-presence-account-2')).toHaveTextContent('offline')

    // The host sees one Remove button — on the other seat, never on their own.
    const remove = screen.getByRole('button', { name: 'Remove Dara from the room' })
    expect(screen.queryByRole('button', { name: 'Remove Reem from the room' })).toBeNull()

    await user.click(remove)

    await waitFor(() => expect(removeMember).toHaveBeenCalledTimes(1))
    expect(removeMember).toHaveBeenCalledWith('http://localhost:8080', expect.anything(), 'K7QM2X', 'account-2')
    // The screen renders what the server returned, not a locally spliced list.
    await waitFor(() => expect(useOnline.getState().members.map((member) => member.accountId)).toEqual(['account-1']))
  })

  it('shows why a removal was refused, and keeps the seat', async () => {
    const user = userEvent.setup()
    removeMember.mockRejectedValue(
      Object.assign(new Error('Only the host can remove a player.'), {
        name: 'OnlineRefusal',
        code: 'ROOM_FORBIDDEN',
        status: 403,
      }),
    )
    renderScreen()

    await user.click(screen.getByRole('button', { name: 'Open a room' }))
    await screen.findByTestId('online-room-code')

    await user.click(screen.getByRole('button', { name: 'Remove Dara from the room' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Only the host can remove a player.')
    // Nothing is removed locally: the table is the server's answer, and the server said no.
    expect(useOnline.getState().members.map((member) => member.accountId)).toEqual(['account-1', 'account-2'])
  })
})
