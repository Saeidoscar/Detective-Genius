import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../App'
import i18n, { setLanguage } from '../i18n'
import { useSession } from '../state/session'
import { ErrorBoundary } from '../ui/components/ErrorBoundary'

/**
 * Register item CLI-10: a render exception used to blank the app.
 *
 * A boundary cannot repair the bug, so what is asserted is the part it can
 * promise: a message, an honest statement about the match, a retry, and a
 * recovery when the screen changes.
 */

function Boom({ when = true }: { when?: boolean }) {
  if (when) throw new Error('synthetic render failure')
  return <p>recovered</p>
}

function renderWithBoundary(ui: React.ReactNode, resetKey?: string) {
  return render(
    <I18nextProvider i18n={i18n}>
      <ErrorBoundary resetKey={resetKey}>{ui}</ErrorBoundary>
    </I18nextProvider>,
  )
}

beforeEach(async () => {
  await act(async () => {
    await setLanguage('en')
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('error boundary', () => {
  it('shows a message instead of a blank page, and logs the crash', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderWithBoundary(<Boom />)

    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByText(/stopped working/i)).toBeInTheDocument()
    // The match is not lost: the host still has it. Saying so is the whole point.
    expect(screen.getByText(/host still holds the game state/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
    expect(consoleError).toHaveBeenCalled()
  })

  it('speaks the active language', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    renderWithBoundary(<Boom />)
    await act(async () => {
      await setLanguage('fa')
    })
    expect(screen.getByRole('alert').textContent ?? '').toMatch(/[\u0600-\u06FF]/)
    await act(async () => {
      await setLanguage('en')
    })
  })

  it('retries when asked instead of dead-ending', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const user = userEvent.setup()

    let renders = 0
    function AlwaysBoom(): React.ReactNode {
      renders += 1
      throw new Error('always')
    }
    renderWithBoundary(<AlwaysBoom />)
    expect(screen.getByRole('alert')).toBeInTheDocument()

    const before = renders
    await user.click(screen.getByRole('button', { name: /try again/i }))
    // The button really re-renders the failed screen: it is a retry, not a
    // decoration. A screen that fails again shows the same honest message.
    expect(renders).toBeGreaterThan(before)
    expect(screen.getByRole('alert')).toBeInTheDocument()
  })

  it('clears the failure when the screen changes', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { rerender } = render(
      <I18nextProvider i18n={i18n}>
        <ErrorBoundary resetKey="lobby">
          <Boom />
        </ErrorBoundary>
      </I18nextProvider>,
    )
    expect(screen.getByRole('alert')).toBeInTheDocument()

    act(() => {
      useSession.setState({ screen: 'table' })
    })
    rerender(
      <I18nextProvider i18n={i18n}>
        <ErrorBoundary resetKey="table">
          <Boom when={false} />
        </ErrorBoundary>
      </I18nextProvider>,
    )
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText('recovered')).toBeInTheDocument()
  })

  it('shows link health inside a room, outside the boundary', () => {
    // The banners sit above the boundary so a crashed screen cannot take the
    // one message that says what is happening to the connection with it.
    useSession.setState({
      screen: 'table',
      match: null,
      connection: 'offline',
      connectionError: null,
    })
    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    expect(document.body.textContent ?? '').toMatch(/Lost contact with the host/i)
    useSession.setState({ connection: 'connected' })
  })
})
