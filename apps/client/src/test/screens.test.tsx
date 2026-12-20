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
    expect(screen.getByLabelText('room code')).toHaveTextContent(lobbyView.roomCode)
  })

  it('renders the table purely from the snapshot', () => {
    useSession.setState({ screen: 'table', match: investigationView })
    renderApp()
    // round and time come from the view, not from a client-side clock
    expect(screen.getByText(/Round 2 of 3/)).toBeInTheDocument()
    expect(screen.getByText(/300/)).toBeInTheDocument()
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

  it('navigates home -> lobby and back', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.click(screen.getByRole('button', { name: /Host a Fresh Case/ }))
    expect(useSession.getState().screen).toBe('lobby')
    await user.click(screen.getByRole('button', { name: /Back/ }))
    expect(useSession.getState().screen).toBe('home')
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
