import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../App'
import i18n, { setLanguage } from '../i18n'
import { InMemoryTransport } from '../transport/InMemoryTransport'
import { useSession } from '../state/session'
import { investigationView, lobbyView } from './fixtures'

async function renderApp() {
  return render(
    <I18nextProvider i18n={i18n}>
      <App />
    </I18nextProvider>,
  )
}

beforeEach(async () => {
  await act(async () => {
    await setLanguage('en')
  })
  useSession.setState({
    screen: 'home',
    roomCode: null,
    match: null,
    connectionError: null,
    nickname: '',
  })
})

describe('screens', () => {
  it('renders the home screen with the host path', () => {
    renderApp()
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
    const buttons = screen.getAllByRole('button').map((b) => b.textContent ?? '')
    expect(buttons.some((label) => label.includes('Host'))).toBe(true)
  })

  it('shows the LAN-join affordance only when the shell build enables it', () => {
    // Proves the flag actually gates the UI, in both directions.
    vi.stubEnv('VITE_LAN_JOIN', 'true')
    try {
      renderApp()
      // The shell asks for the host's address, not a room code: a guest joins a
      // device on the LAN, and the host screen shows that address.
      expect(screen.getByLabelText(/host phone/i)).toBeInTheDocument()
      const buttons = screen.getAllByRole('button').map((b) => b.textContent ?? '')
      expect(buttons.some((label) => label.includes('Connect'))).toBe(true)
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('offers no LAN-join affordance in the web build (ADR-0009)', () => {
    // An HTTPS page cannot reach a plain-HTTP LAN host: mixed content is blocked
    // by the browser. The affordance must be absent, not merely disabled.
    renderApp()
    const buttons = screen.getAllByRole('button').map((b) => b.textContent ?? '')
    expect(buttons.some((label) => label.includes('Connect'))).toBe(false)
    expect(screen.queryByLabelText(/host phone/i)).toBeNull()
  })

  it('renders the lobby from a host snapshot without inventing players', () => {
    useSession.setState({ screen: 'lobby', roomCode: lobbyView.roomCode, match: lobbyView })
    renderApp()
    const list = screen.getByRole('list')
    expect(within(list).getAllByRole('listitem')).toHaveLength(lobbyView.players.length)
    expect(screen.getByLabelText(/room code/i)).toHaveTextContent(lobbyView.roomCode)
  })

  it('renders the table purely from the snapshot', () => {
    useSession.setState({ screen: 'table', match: investigationView })
    renderApp()
    // round and time come from the view, not from a client-side clock
    expect(screen.getByText(/Round 2 of 3/)).toBeInTheDocument()
    // 300 seconds from the host, formatted — not 300 raw, and not a local clock.
    expect(screen.getByText(/5:00/)).toBeInTheDocument()
    const list = screen.getByRole('list')
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
  })

  it('marks eliminated players from the snapshot', () => {
    useSession.setState({ screen: 'table', match: investigationView })
    renderApp()
    const list = screen.getByRole('list')
    const eliminated = within(list).getAllByRole('listitem')[1]
    expect(eliminated?.className).toContain('dg-player--eliminated')
  })

  it('never renders a raw translation key', () => {
    useSession.setState({ screen: 'table', match: investigationView })
    renderApp()
    expect(document.body.textContent ?? '').not.toMatch(/\b(v2|ui|home|lobby|btn)_[a-z_]+/)
  })

  it('does not offer to host a room this build cannot host (CLI-4)', async () => {
    const user = userEvent.setup()
    renderApp()
    const host = screen.getByRole('button', { name: /Host a Fresh Case/ })
    // Disabled *and* explained: a dead end that says why is honest, a button that
    // opens an empty lobby is not.
    expect(host).toBeDisabled()
    expect(host).toHaveAccessibleDescription(/not built yet/i)

    await user.click(host)
    expect(useSession.getState().screen).toBe('home')
  })

  it('leaves the room when the player goes back from the lobby', async () => {
    const user = userEvent.setup()
    useSession.setState({ screen: 'lobby', roomCode: lobbyView.roomCode, match: lobbyView })
    renderApp()
    // Leaving is a two-tap decision by default (settings → "Confirm before
    // leaving"), and the second tap is a labelled choice, not a timeout.
    await user.click(screen.getByRole('button', { name: /Back/ }))
    expect(screen.getByText(/leave the case you are in/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Leave$/ }))
    expect(useSession.getState().screen).toBe('home')
    // Leaving is final: the rejoin offer goes too.
    expect(localStorage.getItem('dg:v2:resume')).toBeNull()
  })

  it('leaves on one tap when the player turned the guard off', async () => {
    const user = userEvent.setup()
    localStorage.setItem('dg:v2:settings', JSON.stringify({ confirmLeaveMatch: false }))
    useSession.setState({ screen: 'lobby', roomCode: lobbyView.roomCode, match: lobbyView })
    renderApp()

    await user.click(screen.getByRole('button', { name: /Back/ }))
    expect(useSession.getState().screen).toBe('home')
  })

  it('drops the hub hint when the player turned hints off', async () => {
    const first = await renderApp()
    expect(screen.getByText(/how to play/i)).toBeInTheDocument()
    first.unmount()

    localStorage.setItem('dg:v2:settings', JSON.stringify({ showTutorialHints: false }))
    await renderApp()
    expect(screen.queryByText(/how to play/i)).not.toBeInTheDocument()
  })

  it('says when the link to the host is degraded', () => {
    useSession.setState({ screen: 'lobby', roomCode: lobbyView.roomCode, match: lobbyView, connection: 'unstable' })
    renderApp()
    expect(screen.getByRole('status')).toHaveTextContent(/unstable/i)

    act(() => {
      useSession.setState({ connection: 'offline' })
    })
    expect(screen.getByRole('status')).toHaveTextContent(/Lost contact/i)

    act(() => {
      useSession.setState({ connection: 'connected' })
    })
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('offers no link health on the home screen: there is no link yet', () => {
    useSession.setState({ screen: 'home', connection: 'offline' })
    renderApp()
    expect(screen.queryByRole('status')).toBeNull()
    act(() => {
      useSession.setState({ connection: 'connected' })
    })
  })
})

describe('transport', () => {
  it('replays a recorded view and stops on close', async () => {
    const transport = new InMemoryTransport([lobbyView, investigationView])
    const seen: string[] = []
    const unsubscribe = transport.subscribe((view) => seen.push(view.phase))
    await transport.connect()
    transport.send({ type: 'start' })
    unsubscribe()
    transport.close()
    expect(seen).toEqual(['lobby', 'lobby', 'investigation'])
  })
})
