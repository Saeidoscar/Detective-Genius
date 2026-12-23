import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n, { setLanguage } from '../i18n'
import { clearHistory, readHistory, recordMatch, summarise, HISTORY_KEY } from '../state/history'
import {
  AVATARS,
  PROFILE_KEY,
  readProfile,
  saveProfile,
} from '../state/profile'
import { SETTINGS_KEY, readSettings } from '../state/settings'
import { useSession } from '../state/session'
import { cue } from '../ui/feedback'
import { ProfileScreen } from '../ui/screens/ProfileScreen'
import { SettingsScreen } from '../ui/screens/SettingsScreen'
import { QuestionsScreen } from '../ui/screens/QuestionsScreen'

/**
 * The hub V1 has and V2 did not: settings, profile, and the switches that are
 * supposed to do something.
 *
 * Every assertion here is about an *effect* — a stored value, a document
 * attribute, a pre-filled field — because a toggle that only changes colour is
 * the failure mode these screens are most likely to have.
 */

const wrap = (element: React.ReactElement) => (
  <I18nextProvider i18n={i18n}>{element}</I18nextProvider>
)

beforeEach(async () => {
  await act(async () => {
    await setLanguage('en')
  })
  localStorage.clear()
  useSession.setState({ screen: 'settings', host: null, match: null, actionError: null })
})

afterEach(() => {
  vi.restoreAllMocks()
  delete document.documentElement.dataset.dgTheme
})

describe('settings', () => {
  it('starts dark, with sound and haptics on — V1’s defaults', () => {
    expect(readSettings()).toEqual({ theme: 'dark', sfx: true, haptics: true })
  })

  it('applies the theme to the document and remembers it', async () => {
    const user = userEvent.setup()
    render(wrap(<SettingsScreen />))

    await user.click(screen.getByRole('button', { name: /light mode/i }))

    expect(document.documentElement.dataset.dgTheme).toBe('light')
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}').theme).toBe('light')
    expect(readSettings().theme).toBe('light')
  })

  it('turns sound off and keeps it off across a reload', async () => {
    const user = userEvent.setup()
    render(wrap(<SettingsScreen />))

    const sound = screen.getByLabelText(/sound effects/i)
    expect(sound).toBeChecked()
    await user.click(sound)

    expect(sound).not.toBeChecked()
    expect(readSettings().sfx).toBe(false)
    // A fresh read is what a relaunch does.
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}').sfx).toBe(false)
  })

  it('turns haptics off independently of sound', async () => {
    const user = userEvent.setup()
    render(wrap(<SettingsScreen />))
    await user.click(screen.getByLabelText(/^haptic feedback/i))

    expect(readSettings().haptics).toBe(false)
    expect(readSettings().sfx).toBe(true)
  })

  it('switches language from the settings screen', async () => {
    const user = userEvent.setup()
    render(wrap(<SettingsScreen />))
    await user.click(screen.getByRole('button', { name: /persian/i }))

    expect(useSession.getState().language).toBe('fa')
  })
})

describe('feedback cues', () => {
  it('does not build an audio context when sound is off', () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ theme: 'dark', sfx: false, haptics: false }))
    const constructor = vi.fn()
    ;(globalThis as unknown as { AudioContext?: unknown }).AudioContext = constructor

    cue('success')

    expect(constructor).not.toHaveBeenCalled()
    delete (globalThis as unknown as { AudioContext?: unknown }).AudioContext
  })

  it('vibrates when haptics are on, and never throws without a vibrator', () => {
    const vibrate = vi.fn()
    Object.defineProperty(globalThis.navigator, 'vibrate', { configurable: true, value: vibrate })
    cue('tap')
    expect(vibrate).toHaveBeenCalled()
    delete (globalThis.navigator as { vibrate?: unknown }).vibrate
    expect(() => cue('tap')).not.toThrow()
  })
})

describe('profile', () => {
  it('saves a call-sign and an avatar, and survives a reload', async () => {
    const user = userEvent.setup()
    render(wrap(<ProfileScreen />))

    await user.type(screen.getByRole('textbox', { name: /call-sign/i }), 'Irene')
    await user.click(screen.getByRole('button', { name: /wise owl/i }))
    await user.click(screen.getAllByRole('button', { name: /^save$/i })[0]!)

    expect(readProfile().nickname).toBe('Irene')
    expect(readProfile().avatarId).toBe('owl')
    expect(JSON.parse(localStorage.getItem(PROFILE_KEY) ?? '{}').nickname).toBe('Irene')
  })

  it('offers exactly the avatars V1 ships, each translated', () => {
    const { container } = render(wrap(<ProfileScreen />))
    // The same 22 ids V1's AVATARS table carries, in the same order.
    expect(AVATARS.map((avatar) => avatar.id)).toEqual([
      'detective', 'owl', 'fox', 'cat', 'robot', 'ghost', 'artist', 'scientist',
      'pirate', 'knight', 'alien', 'penguin', 'raven', 'explorer', 'jester',
      'ninja', 'wizard', 'inventor', 'wolf', 'panda', 'time_traveler', 'phantom',
    ])
    expect(container.querySelectorAll('button.dg-avatar')).toHaveLength(22)
    for (const avatar of AVATARS) {
      expect(screen.getByText(i18n.t(`avatar_name_${avatar.id}`))).toBeInTheDocument()
    }
  })

  it('keeps a question bank and pre-fills the authoring screen from it', async () => {
    const user = userEvent.setup()
    render(wrap(<ProfileScreen />))

    const fields = screen.getAllByLabelText(/^question \d$/i)
    await user.type(fields[0]!, 'Who lit the lamp?')
    await user.type(fields[1]!, 'Why the torn coat?')
    await user.type(fields[2]!, 'Where is the key?')
    await user.click(screen.getAllByRole('button', { name: /^save$/i })[1]!)

    expect(readProfile().savedQuestions).toEqual([
      'Who lit the lamp?',
      'Why the torn coat?',
      'Where is the key?',
    ])

    render(wrap(<QuestionsScreen />))
    expect(screen.getByDisplayValue('Who lit the lamp?')).toBeInTheDocument()
  })

  it('counts only matches this device finished, and says so when there are none', () => {
    render(wrap(<ProfileScreen />))
    expect(screen.getByTestId('profile-games')).toHaveTextContent('0')
    expect(screen.getByTestId('profile-win-rate')).toHaveTextContent('0%')
    expect(screen.getByText(/no finished match/i)).toBeInTheDocument()
  })

  it('shows the real record once a match has been played', () => {
    recordMatch({ roomPin: 'DG-1', at: 1, won: true })
    recordMatch({ roomPin: 'DG-2', at: 2, won: false })

    render(wrap(<ProfileScreen />))

    expect(screen.getByTestId('profile-games')).toHaveTextContent('2')
    expect(screen.getByTestId('profile-wins')).toHaveTextContent('1')
    expect(screen.getByTestId('profile-win-rate')).toHaveTextContent('50%')
  })

  it('labels the tiles that have no service behind them instead of faking them', () => {
    render(wrap(<ProfileScreen />))
    const unavailable = screen.getAllByText(/not in this build/i)
    expect(unavailable.length).toBe(5)
  })
})

describe('match history', () => {
  it('records a room once, however often the host replays its final state', () => {
    recordMatch({ roomPin: 'DG-9', at: 1, won: true })
    recordMatch({ roomPin: 'DG-9', at: 2, won: true })
    recordMatch({ roomPin: 'DG-9', at: 3, won: true })

    expect(readHistory()).toHaveLength(1)
    expect(summarise(readHistory())).toEqual({ games: 1, wins: 1, winRate: 100 })
  })

  it('keeps the newest fifty and survives a corrupted store', () => {
    for (let index = 0; index < 60; index += 1) {
      recordMatch({ roomPin: `DG-${index}`, at: index, won: index % 2 === 0 })
    }
    expect(readHistory()).toHaveLength(50)

    localStorage.setItem(HISTORY_KEY, '{"not":"an array"}')
    expect(readHistory()).toEqual([])
    clearHistory()
    expect(readHistory()).toEqual([])
  })

  it('ignores a half-written record rather than counting it', () => {
    localStorage.setItem(HISTORY_KEY, JSON.stringify([{ at: 1, won: true }, { roomPin: 'DG-3', won: 'yes' }]))
    expect(readHistory()).toEqual([{ roomPin: 'DG-3', at: 0, won: false }])
  })
})

describe('profile storage', () => {
  it('repairs an unknown avatar and drops junk questions', () => {
    localStorage.setItem(
      PROFILE_KEY,
      JSON.stringify({ nickname: 7, avatarId: 'unicorn', savedQuestions: ['ok', 3, null] }),
    )
    expect(readProfile()).toEqual({ nickname: '', avatarId: 'detective', savedQuestions: ['ok'] })
  })

  it('never stores an unknown avatar', () => {
    saveProfile({ nickname: 'Irene', avatarId: 'unicorn', savedQuestions: [] })
    expect(readProfile().avatarId).toBe('detective')
  })

  it('reads an empty store as an empty profile', () => {
    expect(readProfile()).toEqual({ nickname: '', avatarId: 'detective', savedQuestions: [] })
    localStorage.setItem(PROFILE_KEY, 'not json')
    expect(readProfile().nickname).toBe('')
  })
})
