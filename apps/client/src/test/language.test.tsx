import { act, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../App'
import i18n, { setLanguage } from '../i18n'
import type { MatchView } from '../transport/types'
import { useSession } from '../state/session'
import { saveResume } from '../state/resume'
import { investigationView, lobbyView } from './fixtures'

/**
 * The standing requirement from V1, carried into V2:
 *
 *   Persian mode => 100% Persian. English mode => 100% English.
 *
 * The V1 implementation asserted this against a rewritten DOM. Here it is
 * asserted against rendered output, on every screen, in both directions — and
 * since register item I18N-4, across the states a player actually reaches:
 * a failed join, a degraded link, a resume offer, an eliminated player and a
 * closed case, not only the happy path.
 */

// Persian/Arabic script range.
const PERSIAN = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/
// Latin words (two or more letters) — single letters and digits are allowed.
const LATIN_WORD = /[A-Za-z]{2,}/

/**
 * Language endonyms are the one legitimate exception: a picker must show each
 * language in its own script, and the brand is a proper noun written in Latin
 * script in some contexts. These are declared explicitly, not by loose regex.
 */
const ALLOWED_IN_ENGLISH = ['فارسی']
const ALLOWED_IN_PERSIAN = ['Sherlock', 'Watson', 'English', 'DET', 'FAQ']

function visibleText(): string {
  return document.body.textContent ?? ''
}

interface State {
  readonly name: string
  readonly screen: 'home' | 'lobby' | 'table'
  readonly match: MatchView | null
  readonly connectionError: string | null
  readonly connection: 'connected' | 'unstable' | 'offline'
  readonly withResume: boolean
}

const finishedView: MatchView = { ...investigationView, phase: 'finished', secondsLeft: null }

const STATES: readonly State[] = [
  { name: 'home', screen: 'home', match: null, connectionError: null, connection: 'connected', withResume: false },
  { name: 'home, join failed', screen: 'home', match: null, connectionError: 'v2_join_failed', connection: 'connected', withResume: false },
  { name: 'home, resume offer', screen: 'home', match: null, connectionError: null, connection: 'connected', withResume: true },
  { name: 'lobby', screen: 'lobby', match: lobbyView, connectionError: null, connection: 'connected', withResume: false },
  { name: 'lobby, link unstable', screen: 'lobby', match: lobbyView, connectionError: null, connection: 'unstable', withResume: false },
  { name: 'lobby, host gone', screen: 'lobby', match: lobbyView, connectionError: null, connection: 'offline', withResume: false },
  { name: 'table, investigation', screen: 'table', match: investigationView, connectionError: null, connection: 'connected', withResume: false },
  { name: 'table, finished', screen: 'table', match: finishedView, connectionError: null, connection: 'connected', withResume: false },
  { name: 'table, no state yet', screen: 'table', match: null, connectionError: null, connection: 'connected', withResume: false },
]

async function renderState(state: State) {
  useSession.setState({
    screen: state.screen,
    roomCode: state.match?.roomCode ?? null,
    match: state.match,
    connectionError: state.connectionError,
    connection: state.connection,
  })
  if (state.withResume) {
    saveResume({ address: '192.168.1.5:8099', nickname: 'Watson', playerId: 'p2', roomCode: '4F2A' })
  }
  return render(
    <I18nextProvider i18n={i18n}>
      <App />
    </I18nextProvider>,
  )
}

async function switchTo(language: 'fa' | 'en'): Promise<void> {
  await act(async () => {
    await setLanguage(language)
  })
}

/**
 * Values that come from the host are data, not UI copy: room codes are Latin
 * even in Persian mode, and player nicknames are whatever the player typed.
 * They are stripped before asserting language purity. So is the host address on
 * the resume card, which is an IP address whatever language the app is in.
 */
function dataTokens(state: State): string[] {
  const tokens: string[] = []
  if (state.match) {
    tokens.push(state.match.roomCode, ...state.match.players.map((p) => p.nickname))
  }
  if (state.withResume) tokens.push('192.168.1.5:8099', 'Watson')
  return tokens
}

function stripAllowed(text: string, allowed: readonly string[]): string {
  let result = text
  for (const token of allowed) result = result.split(token).join(' ')
  return result
}

beforeEach(() => {
  localStorage.clear()
  useSession.setState({
    screen: 'home',
    roomCode: null,
    match: null,
    connectionError: null,
    connection: 'connected',
  })
})

describe('language purity', () => {
  beforeAll(async () => {
    await switchTo('en')
  })

  it('has no Persian text in English mode, in any state', async () => {
    for (const state of STATES) {
      await switchTo('en')
      localStorage.clear()
      const { unmount } = await renderState(state)
      const text = stripAllowed(visibleText(), [...ALLOWED_IN_ENGLISH, ...dataTokens(state)])
      expect(text, `state "${state.name}" leaked Persian text`).not.toMatch(PERSIAN)
      unmount()
      localStorage.clear()
    }
  })

  it('has no Latin words in Persian mode, in any state', async () => {
    for (const state of STATES) {
      await switchTo('fa')
      localStorage.clear()
      const { unmount } = await renderState(state)
      const text = stripAllowed(visibleText(), [...ALLOWED_IN_PERSIAN, ...dataTokens(state)])
      const latin = text.match(LATIN_WORD)?.[0]
      expect(latin, `state "${state.name}" leaked Latin text: "${latin}"`).toBeUndefined()
      unmount()
      localStorage.clear()
    }
  })

  it('translates aria-labels too, not only visible text', async () => {
    // An English aria-label on a Persian screen is invisible to a text scan and
    // audible to a screen reader: exactly the kind of gap CLI-9 was opened for.
    for (const language of ['fa', 'en'] as const) {
      await switchTo(language)
      for (const state of STATES) {
        localStorage.clear()
        const { unmount } = await renderState(state)
        const labels = [...document.querySelectorAll('[aria-label]')].map(
          (element) => element.getAttribute('aria-label') ?? '',
        )
        for (const label of labels) {
          if (language === 'en') {
            expect(label, `state "${state.name}"`).not.toMatch(PERSIAN)
          } else {
            const stripped = stripAllowed(label, ALLOWED_IN_PERSIAN)
            expect(stripped.match(LATIN_WORD)?.[0], `aria-label "${label}"`).toBeUndefined()
          }
        }
        unmount()
      }
    }
    await switchTo('en')
  })

  it('switches the whole screen, not part of it', async () => {
    await switchTo('en')
    await renderState(STATES[0] as State)
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
    expect(visibleText()).toMatch(/Detective Genius/)

    await switchTo('fa')
    expect(visibleText()).not.toMatch(/Detective Genius/)
    expect(visibleText()).toMatch(/کارآگاه نابغه/)
  })

  it('sets document direction and language', async () => {
    await switchTo('fa')
    expect(document.documentElement.dir).toBe('rtl')
    expect(document.documentElement.lang).toBe('fa')

    await switchTo('en')
    expect(document.documentElement.dir).toBe('ltr')
    expect(document.documentElement.lang).toBe('en')
  })
})

describe('numeral policy in the rendered app', () => {
  it('shows Persian digits in Persian mode and Latin digits in English mode', async () => {
    await switchTo('fa')
    const fa = await renderState(STATES[6] as State) // table, investigation (round 2, 300 s)
    expect(visibleText()).toMatch(/[\u06F0-\u06F9]/)
    expect(visibleText()).not.toMatch(/\d\s*$/)
    fa.unmount()

    await switchTo('en')
    const en = await renderState(STATES[6] as State)
    expect(visibleText()).not.toMatch(/[\u06F0-\u06F9]/)
    expect(visibleText()).toMatch(/5:00/)
    en.unmount()
  })
})

describe('missing keys are loud', () => {
  it('never renders a raw translation key in any state', async () => {
    for (const language of ['fa', 'en'] as const) {
      await switchTo(language)
      for (const state of STATES) {
        localStorage.clear()
        const { unmount } = await renderState(state)
        expect(visibleText(), `state "${state.name}" / ${language}`).not.toMatch(
          /\b(v2|ui|home|lobby|btn|host|join|onboarding)_[a-z0-9_]+/,
        )
        unmount()
      }
    }
    await switchTo('en')
    vi.restoreAllMocks()
  })
})
