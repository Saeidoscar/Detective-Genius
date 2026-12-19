import { act, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it } from 'vitest'
import { App } from '../App'
import i18n, { setLanguage } from '../i18n'
import type { MatchView } from '../transport/types'
import { useSession } from '../state/session'
import { investigationView, lobbyView } from './fixtures'

/**
 * The standing requirement from V1, carried into V2:
 *
 *   Persian mode => 100% Persian. English mode => 100% English.
 *
 * The V1 implementation asserted this against a rewritten DOM. Here it is
 * asserted against rendered output, on every screen, in both directions.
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

async function renderAt(screenName: 'home' | 'lobby' | 'table', view = lobbyView) {
  useSession.setState({
    screen: screenName,
    roomCode: view.roomCode,
    match: screenName === 'lobby' ? null : view,
    connectionError: null,
  })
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
 * They are stripped before asserting language purity.
 */
function dataTokens(view: MatchView): string[] {
  return [view.roomCode, ...view.players.map((p) => p.nickname)]
}

function stripAllowed(text: string, allowed: readonly string[]): string {
  let result = text
  for (const token of allowed) result = result.split(token).join(' ')
  return result
}

describe('language purity', () => {
  beforeAll(async () => {
    await switchTo('en')
  })

  it('has no Persian text in English mode, on any screen', async () => {
    for (const screenName of ['home', 'lobby', 'table'] as const) {
      await switchTo('en')
      const { unmount } = await renderAt(screenName, investigationView)
      const text = stripAllowed(visibleText(), [
        ...ALLOWED_IN_ENGLISH,
        ...dataTokens(investigationView),
      ])
      expect(text, `screen "${screenName}" leaked Persian text`).not.toMatch(PERSIAN)
      unmount()
    }
  })

  it('has no Latin words in Persian mode, on any screen', async () => {
    for (const screenName of ['home', 'lobby', 'table'] as const) {
      await switchTo('fa')
      const { unmount } = await renderAt(screenName, investigationView)
      const text = stripAllowed(visibleText(), [
        ...ALLOWED_IN_PERSIAN,
        ...dataTokens(investigationView),
      ])
      const latin = text.match(LATIN_WORD)?.[0]
      expect(latin, `screen "${screenName}" leaked Latin text: "${latin}"`).toBeUndefined()
      unmount()
    }
  })

  it('switches the whole screen, not part of it', async () => {
    await switchTo('en')
    await renderAt('home')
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
