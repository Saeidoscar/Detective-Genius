import { Component, type ErrorInfo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * The last line of defence for a render crash (register item CLI-10).
 *
 * Before this existed, one throwing component blanked the whole app: a white
 * page with no message and no way back. A boundary cannot fix the bug, so it
 * does the two things that are actually true:
 *
 *   - it says the screen failed and that the match is not lost — the host holds
 *     the state, so a reload really does recover the game;
 *   - it offers a retry, and resets itself when the screen changes, so the user
 *     is never trapped on the failure.
 *
 * It reports the error to the console with its component stack. There is no
 * telemetry endpoint, and inventing one would be a claim this project cannot
 * back.
 */

interface Props {
  readonly children: ReactNode
  /** Changing this clears a previous failure, e.g. when the screen changes. */
  readonly resetKey?: string | undefined
}

interface State {
  readonly failed: boolean
}

function Fallback({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation()
  return (
    <main className="dg-screen" role="alert">
      <h2 className="dg-heading">{t('v2_error_title')}</h2>
      <p className="dg-muted">{t('v2_error_body')}</p>
      <button type="button" className="dg-btn" onClick={onRetry}>
        {t('btn_retry')}
      </button>
    </main>
  )
}

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // The only channel available offline, in a WebView, with no crash reporter.
    console.error('[dg] screen crashed:', error, info.componentStack)
  }

  override componentDidUpdate(previous: Props): void {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) {
      this.setState({ failed: false })
    }
  }

  private retry = (): void => {
    this.setState({ failed: false })
  }

  override render(): ReactNode {
    return this.state.failed ? <Fallback onRetry={this.retry} /> : this.props.children
  }
}
