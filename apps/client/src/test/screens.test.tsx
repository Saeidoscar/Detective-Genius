import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it } from 'vitest'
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
  it('renders the home screen with the three mode entries', () => {
    renderApp()
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
    const buttons = screen.getAllByRole('button').map((b) => b.textContent ?? '')
    expect(buttons.some((label) => label.includes('Online'))).toBe(true)
    expect(buttons.some((label) => label.includes('Play on this phone'))).toBe(true)
  })

  it('shows exactly Online, Local and Campaign, with no address door', () => {
    renderApp()
    expect(screen.getByRole('heading', { name: 'Online' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Local' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Campaign' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Campaign' })).toBeEnabled()
    expect(screen.queryByLabelText(/host phone|ip address|server address/i)).toBeNull()
    expect(screen.queryByRole('link', { name: /campaign/i })).toBeNull()
    expect(document.body.textContent ?? '').not.toMatch(/wi-fi|hotspot|\bLAN\b/i)
  })

  it('renders the lobby from a host snapshot without inventing players', async () => {
    useSession.setState({ screen: 'lobby', roomCode: lobbyView.roomCode, match: lobbyView })
    renderApp()
    // The match screens load with the case, so the first paint is the quiet
    // fallback and the list arrives with the chunk.
    const list = await screen.findByRole('list')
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

  it('offers no hosting action; Online rooms are created on the server', () => {
    renderApp()
    const buttons = screen.getAllByRole('button').map((b) => b.textContent ?? '')
    expect(buttons.some((label) => label.includes('Host a Fresh Case'))).toBe(false)
    expect(screen.getByRole('button', { name: /Open Online/i })).toBeInTheDocument()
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

  it('keeps the rulebook available when hints are off', async () => {
    const first = await renderApp()
    expect(screen.getByText(/how to play/i)).toBeInTheDocument()
    first.unmount()

    localStorage.setItem('dg:v2:settings', JSON.stringify({ showTutorialHints: false }))
    await renderApp()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button',{name:/how to play/i}))
    const guide = within(screen.getByRole('dialog'))
    expect(await guide.findByText(/three in total/)).toBeVisible()
    expect(guide.getByText(/Both must agree/)).toBeVisible()
    expect(guide.queryByText(/browse public rooms/)).toBeNull()
    await user.click(guide.getByRole('button',{name:'Close'}))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(useSession.getState().screen).toBe('home')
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
