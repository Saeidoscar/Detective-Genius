import { act, render, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../App'
import i18n, { setLanguage } from '../i18n'
import { saveResume } from '../state/resume'
import { useSession } from '../state/session'
import { investigationView, lobbyView } from './fixtures'
import type { MatchView } from '../transport/types'

/**
 * What can be proved about accessibility without a screen reader.
 *
 * Register item CLI-9 asks for "no screen reader pass, no focus order, no
 * contrast check, no keyboard path". None of those can be claimed from jsdom —
 * and none are claimed here. What *can* be proved mechanically is:
 *
 *   - every control has an accessible name and every field a label;
 *   - ids are unique, so `htmlFor` / `aria-describedby` resolve to one element;
 *   - the heading order is one h1 on the entry screen, h2 per screen;
 *   - the document carries the right `lang` and `dir`;
 *   - the link-health message is a live region, so it is announced.
 *
 * A device pass with TalkBack/VoiceOver remains an owner action: it needs a
 * phone, which this environment does not have.
 */

interface State {
  readonly name: string
  readonly apply: () => void
  readonly resume?: boolean
  /** The LAN-join section only exists in the shell build, so opt in per state. */
  readonly lanJoin?: boolean
}

const STATES: readonly State[] = [
  { name: 'home', apply: () => {} },
  { name: 'home + resume offer', apply: () => {}, resume: true },
  { name: 'home, LAN join', apply: () => {}, lanJoin: true },
  {
    name: 'lobby',
    apply: () =>
      useSession.setState({ screen: 'lobby', roomCode: lobbyView.roomCode, match: lobbyView }),
  },
  {
    name: 'table',
    apply: () => useSession.setState({ screen: 'table', match: investigationView }),
  },
  {
    name: 'table without state',
    apply: () => useSession.setState({ screen: 'table', match: null as MatchView | null }),
  },
  { name: 'settings', apply: () => useSession.setState({ screen: 'settings', match: null }) },
  { name: 'profile', apply: () => useSession.setState({ screen: 'profile', match: null }) },
  { name: 'studio', apply: () => useSession.setState({ screen: 'studio', match: null }) },
  { name: 'archive', apply: () => useSession.setState({ screen: 'archive', match: null }) },
  { name: 'history', apply: () => useSession.setState({ screen: 'history', match: null }) },
]

async function renderState(language: 'fa' | 'en', state: State) {
  await act(async () => {
    await setLanguage(language)
  })
  state.apply()
  if (state.resume === true) {
    saveResume({
      address: '192.168.1.5:8099',
      nickname: 'Watson',
      playerId: 'p2',
      roomCode: '4F2A',
    })
  }
  if (state.lanJoin === true) vi.stubEnv('VITE_LAN_JOIN', 'true')
  const rendered = render(
    <I18nextProvider i18n={i18n}>
      <App />
    </I18nextProvider>,
  )
  // The hub screens are lazily imported, so a state that opens one renders a
  // quiet placeholder for a microtask first. Every assertion below has to see
  // the real screen: an invariant checked against a fallback passes without
  // proving anything.
  await waitFor(() => {
    expect(document.querySelector('[aria-busy="true"]')).toBeNull()
  })
  return rendered
}

/** The accessible-name algorithm, in the subset these screens use. */
function accessibleName(element: Element): string {
  const label = element.getAttribute('aria-label')
  if (label !== null && label.trim() !== '') return label.trim()

  const labelledBy = element.getAttribute('aria-labelledby')
  if (labelledBy !== null) {
    const text = labelledBy
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join(' ')
      .trim()
    if (text !== '') return text
  }

  const id = element.getAttribute('id')
  if (id !== null) {
    const forLabel = document.querySelector(`label[for="${id}"]`)
    const text = forLabel?.textContent?.trim() ?? ''
    if (text !== '') return text
  }

  return (element.textContent ?? '').trim()
}

beforeEach(() => {
  localStorage.clear()
  useSession.setState({
    screen: 'home',
    roomCode: null,
    match: null,
    connectionError: null,
    connection: 'connected',
    nickname: '',
  })
})

afterEach(() => {
  vi.unstubAllEnvs()
  localStorage.clear()
})

describe('accessibility invariants', () => {
  it('gives every interactive element an accessible name', async () => {
    for (const state of STATES) {
      for (const language of ['fa', 'en'] as const) {
        const { unmount } = await renderState(language, state)
        for (const element of document.querySelectorAll('button, input, [role="button"]')) {
          expect(
            accessibleName(element),
            `${state.name}/${language}: unnamed <${element.tagName.toLowerCase()}>`,
          ).not.toBe('')
        }
        unmount()
        vi.unstubAllEnvs()
      }
    }
  })

  it('labels every input rather than relying on its placeholder', async () => {
    const lanState = STATES.find((s) => s.lanJoin === true) as State
    const { unmount } = await renderState('en', lanState)
    const inputs = [...document.querySelectorAll('input')]
    expect(inputs.length).toBeGreaterThan(0)
    for (const input of inputs) {
      const id = input.getAttribute('id')
      expect(document.querySelector(`label[for="${id}"]`), `input #${id}`).not.toBeNull()
    }
    unmount()
  })

  it('uses unique ids and resolves every reference', async () => {
    for (const state of STATES) {
      const { unmount } = await renderState('en', state)
      const ids = [...document.querySelectorAll('[id]')].map((el) => el.id)
      expect(new Set(ids).size, `${state.name} has duplicate ids`).toBe(ids.length)

      for (const element of document.querySelectorAll('[aria-describedby], [aria-labelledby]')) {
        for (const attribute of ['aria-describedby', 'aria-labelledby']) {
          const value = element.getAttribute(attribute)
          if (value === null) continue
          for (const id of value.split(/\s+/)) {
            expect(document.getElementById(id), `${state.name}: ${attribute}="${id}"`).not.toBeNull()
          }
        }
      }
      unmount()
      vi.unstubAllEnvs()
    }
  })

  it('has one h1 on the entry screen and an h2 per screen', async () => {
    const home = await renderState('en', STATES[0] as State)
    expect(document.querySelectorAll('h1')).toHaveLength(1)
    home.unmount()

    for (const name of ['lobby', 'table']) {
      const state = STATES.find((s) => s.name === name) as State
      const { unmount } = await renderState('en', state)
      expect(document.querySelectorAll('h1'), name).toHaveLength(0)
      expect(document.querySelectorAll('h2').length, name).toBeGreaterThan(0)
      unmount()
    }

    // The hubs — settings, the dossier, the studio and the two archives — are
    // destinations in their own right, so each owns exactly one h1 and sections
    // beneath it. A screen with no h1 is a screen a screen reader cannot name.
    for (const name of ['settings', 'profile', 'studio', 'archive', 'history']) {
      const state = STATES.find((s) => s.name === name) as State
      const { unmount } = await renderState('en', state)
      expect(document.querySelectorAll('h1'), name).toHaveLength(1)
      unmount()
    }
  })

  it('carries lang and dir on the document element', async () => {
    const fa = await renderState('fa', STATES[0] as State)
    expect(document.documentElement.lang).toBe('fa')
    expect(document.documentElement.dir).toBe('rtl')
    fa.unmount()

    const en = await renderState('en', STATES[0] as State)
    expect(document.documentElement.lang).toBe('en')
    expect(document.documentElement.dir).toBe('ltr')
    en.unmount()
  })

  it('announces link health through a live region', async () => {
    const lobby = STATES.find((s) => s.name === 'lobby') as State
    lobby.apply()
    useSession.setState({ connection: 'offline' })
    const { unmount } = await renderState('en', lobby)
    const banner = document.querySelector('[role="status"]')
    expect(banner?.getAttribute('aria-live')).toBe('polite')
    expect(banner?.textContent ?? '').toMatch(/Lost contact/i)
    unmount()
    useSession.setState({ connection: 'connected' })
  })
})
