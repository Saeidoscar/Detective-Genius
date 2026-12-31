import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n, { setLanguage } from '../i18n'
import { HISTORY_KEY, HISTORY_LIMIT, clearHistory, readHistory, recordMatch, summarise } from '../state/history'
import {
  AVATARS,
  PROFILE_KEY,
  emptyProfile,
  profileQuestions,
  readProfile,
  saveProfile,
} from '../state/profile'
import { QUESTIONS_PER_SET } from '../state/questionSets'
import { SETTINGS_KEY, readSettings, usesReducedMotion } from '../state/settings'
import { useSession } from '../state/session'
import { cue } from '../ui/feedback'
import { ArchiveScreen } from '../ui/screens/ArchiveScreen'
import { ProfileScreen } from '../ui/screens/ProfileScreen'
import { SettingsScreen } from '../ui/screens/SettingsScreen'

/**
 * The dossier: settings, identity, the question archive and the record.
 *
 * Every assertion here is about an *effect* — a stored value, a document
 * attribute, a field that is pre-filled — because a toggle that only changes
 * colour is the failure mode these screens are most likely to have.
 *
 * The dossier grew in the identity overhaul, so the tests did too: the theme
 * choice now has three values and a `matchMedia` listener behind it, the avatar
 * tray lives in the studio (it is no longer twenty-two buttons on the profile
 * page), the three saved questions became named sets of exactly three, and the
 * record kept fifty lines by silently deleting the oldest. Each of those is
 * asserted where it now lives rather than where it used to be.
 */

const wrap = (element: React.ReactElement) => (
  <I18nextProvider i18n={i18n}>{element}</I18nextProvider>
)

/** Which section of the settings screen owns a control. */
const section = (name: RegExp) => within(screen.getByRole('region', { name }))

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
  delete (globalThis as unknown as { matchMedia?: unknown }).matchMedia
})

describe('settings', () => {
  it('starts dark, with sound and haptics on — V1’s defaults', () => {
    expect(readSettings()).toEqual({
      schemaVersion: 2,
      theme: 'dark',
      accent: 'brass',
      textScale: 'default',
      density: 'comfortable',
      sfx: true,
      music: false,
      haptics: true,
      reduceMotion: false,
      highContrast: false,
      decorativeEffects: true,
      confirmLeaveMatch: true,
      showTutorialHints: true,
    })
  })

  it('applies the theme to the document and remembers it', async () => {
    const user = userEvent.setup()
    render(wrap(<SettingsScreen />))

    await user.click(screen.getByRole('button', { name: /light mode/i }))

    expect(document.documentElement.dataset.dgTheme).toBe('light')
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}').theme).toBe('light')
    expect(readSettings().theme).toBe('light')
  })

  it('follows the phone when the theme is set to system', async () => {
    const user = userEvent.setup()
    const listeners: (() => void)[] = []
    Object.defineProperty(globalThis, 'matchMedia', {
      configurable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        addEventListener: (_: string, listener: () => void) => listeners.push(listener),
        removeEventListener: vi.fn(),
      }),
    })
    render(wrap(<SettingsScreen />))

    await user.click(screen.getByRole('button', { name: /follow the phone/i }))

    // The choice is remembered, and the resolved palette is what the stylesheet sees.
    expect(document.documentElement.dataset.dgThemeChoice).toBe('system')
    expect(document.documentElement.dataset.dgTheme).toBe('light')
    expect(listeners).toHaveLength(1)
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

  it('writes the accent, the type size and the density onto the document', async () => {
    const user = userEvent.setup()
    render(wrap(<SettingsScreen />))

    await user.click(section(/appearance/i).getByRole('button', { name: /lapis/i }))
    await user.click(section(/appearance/i).getByRole('button', { name: /^large$/i }))
    await user.click(section(/appearance/i).getByRole('button', { name: /compact/i }))

    const root = document.documentElement
    expect(root.dataset.dgAccent).toBe('lapis')
    expect(root.dataset.dgTextScale).toBe('large')
    expect(root.dataset.dgDensity).toBe('compact')
    expect(readSettings()).toMatchObject({ accent: 'lapis', textScale: 'large', density: 'compact' })
  })

  it('reduces motion for the code as well as for the stylesheet', async () => {
    const user = userEvent.setup()
    render(wrap(<SettingsScreen />))

    expect(usesReducedMotion()).toBe(false)
    await user.click(screen.getByLabelText(/reduce motion/i))

    expect(document.documentElement.dataset.dgMotion).toBe('reduced')
    expect(usesReducedMotion()).toBe(true)
    expect(readSettings().reduceMotion).toBe(true)
  })

  it('turns decoration and high contrast into document attributes', async () => {
    const user = userEvent.setup()
    render(wrap(<SettingsScreen />))

    await user.click(screen.getByLabelText(/decorative effects/i))
    await user.click(screen.getByLabelText(/high contrast/i))

    expect(document.documentElement.dataset.dgDecor).toBe('off')
    expect(document.documentElement.dataset.dgContrast).toBe('high')
  })

  it('resets one section without touching the others', async () => {
    const user = userEvent.setup()
    render(wrap(<SettingsScreen />))
    await user.click(section(/appearance/i).getByRole('button', { name: /light mode/i }))
    await user.click(screen.getByLabelText(/sound effects/i))

    await user.click(section(/appearance/i).getByRole('button', { name: /reset this section/i }))

    // The appearance section is back to the palette the stylesheet ships.
    expect(readSettings().theme).toBe('dark')
    expect(document.documentElement.dataset.dgTheme).toBe('dark')
    // The feedback section was not reset with it.
    expect(readSettings().sfx).toBe(false)
  })

  it('leaves the leave guard on by default and remembers turning it off', async () => {
    const user = userEvent.setup()
    render(wrap(<SettingsScreen />))

    const guard = screen.getByLabelText(/confirm before leaving/i)
    expect(guard).toBeChecked()
    await user.click(guard)

    expect(readSettings().confirmLeaveMatch).toBe(false)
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
  it('saves a call-sign and a motto, and survives a reload', async () => {
    const user = userEvent.setup()
    render(wrap(<ProfileScreen />))

    await user.type(screen.getByRole('textbox', { name: /call-sign/i }), 'Irene')
    await user.type(screen.getByRole('textbox', { name: /motto/i }), 'Nothing is lost')
    await user.click(screen.getByRole('button', { name: /^save$/i }))

    expect(readProfile().nickname).toBe('Irene')
    expect(readProfile().motto).toBe('Nothing is lost')
    expect(JSON.parse(localStorage.getItem(PROFILE_KEY) ?? '{}').nickname).toBe('Irene')
  })

  it('says what a room would see, and stops editing while previewing', async () => {
    const user = userEvent.setup()
    render(wrap(<ProfileScreen />))

    await user.click(screen.getByRole('button', { name: /^preview$/i }))

    // The editor is replaced by the explanation of what would actually be shared.
    expect(screen.queryByRole('textbox', { name: /call-sign/i })).not.toBeInTheDocument()
    expect(screen.getByText(/nothing here leaves the device today/i)).toBeInTheDocument()
    expect(screen.getByText(/shared at/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /exit preview/i }))
    expect(screen.getByRole('textbox', { name: /call-sign/i })).toBeInTheDocument()
  })

  it('offers Society and Shahnameh portraits, each translated, in the studio', () => {
    const user = userEvent.setup()
    const { container } = render(wrap(<ProfileScreen />))
    void user

    // The same 22 ids V1's AVATARS table carries, in the same order.
    expect(AVATARS.slice(0,16).map(a=>a.id)).toEqual(['detective', 'laleh', 'sterling', 'agatha', 'ryu', 'celeste', 'arjun', 'vera', 'santiago', 'noir', 'magnus', 'elias', 'zahra', 'flynn', 'chen', 'rose'])
    expect(AVATARS.filter((_,i)=>i===0||i>=32).map((avatar) => avatar.id)).toEqual([
      'detective', 'owl', 'fox', 'cat', 'robot', 'ghost', 'artist', 'scientist',
      'pirate', 'knight', 'alien', 'penguin', 'raven', 'explorer', 'jester',
      'ninja', 'wizard', 'inventor', 'wolf', 'panda', 'time_traveler', 'phantom',
    ])
    expect(container.querySelectorAll('button.dg-avatar')).toHaveLength(0)

    act(() => {
      screen.getByRole('button', { name: /change portrait/i }).click()
    })

    expect(container.querySelectorAll('button.dg-avatar')).toHaveLength(32)
    for (const avatar of AVATARS.slice(0,32)) {
      expect(screen.getByText(i18n.t(`avatar_name_${avatar.id}`))).toBeInTheDocument()
    }
  })

  it('wears a portrait from the studio and remembers it in the tray', async () => {
    const user = userEvent.setup()
    render(wrap(<ProfileScreen />))

    await user.click(screen.getByRole('button', { name: /change portrait/i }))
    // The star beside the tile carries the same name; the tile is the toggle.
    const laleh = screen
      .getAllByRole('button', { name: /laleh/i })
      .find((button) => button.hasAttribute('aria-pressed'))
    if (laleh === undefined) throw new Error('no laleh tile')
    await user.click(laleh)
    // Nothing is stored until the draft is worn: a portrait is an identity.
    expect(readProfile().avatarId).toBe('detective')

    await user.click(screen.getByRole('button', { name: /wear this/i }))

    expect(readProfile().avatarId).toBe('laleh')
    expect(JSON.parse(localStorage.getItem('dg:v2:cosmetics') ?? '{}').recentAvatars[0]).toBe('laleh')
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

  it('shows the three questions of the default set, in slot order', () => {
    render(wrap(<ProfileScreen />))
    // A fresh dossier has one set with three empty slots, never two or four.
    expect(screen.getAllByText(/empty slot/i)).toHaveLength(QUESTIONS_PER_SET)
  })
})

describe('question archive', () => {
  it('writes three questions into the default set and pre-fills the authoring screen from it', async () => {
    const user = userEvent.setup()
    render(wrap(<ArchiveScreen />))

    await user.click(screen.getByRole('button', { name: /^edit$/i }))
    await user.type(screen.getByRole('textbox', { name: /question 1/i }), 'Who lit the lamp?')
    await user.type(screen.getByRole('textbox', { name: /question 2/i }), 'Why the torn coat?')
    await user.type(screen.getByRole('textbox', { name: /question 3/i }), 'Where is the key?')
    await user.click(screen.getByRole('button', { name: /save the set/i }))

    // The archive is the profile's, not a second copy of it.
    expect(profileQuestions(readProfile())).toEqual([
      'Who lit the lamp?',
      'Why the torn coat?',
      'Where is the key?',
    ])
    // …and this is the function the authoring screen reads its three fields from.
    expect(JSON.parse(localStorage.getItem(PROFILE_KEY) ?? '{}').questionSets[0].questions).toEqual([
      'Who lit the lamp?',
      'Why the torn coat?',
      'Where is the key?',
    ])
  })

  it('refuses to save a set with an empty slot, and says which one', async () => {
    const user = userEvent.setup()
    render(wrap(<ArchiveScreen />))

    await user.click(screen.getByRole('button', { name: /^edit$/i }))
    await user.type(screen.getByRole('textbox', { name: /question 1/i }), 'Who lit the lamp?')
    await user.click(screen.getByRole('button', { name: /save the set/i }))

    // Two empty slots are two problems, said where they are.
    expect(screen.getAllByText(/empty slot cannot be used/i)).toHaveLength(2)
    expect(profileQuestions(readProfile())).toEqual(['', '', ''])
  })

  it('never deletes the last set', () => {
    render(wrap(<ArchiveScreen />))
    // One set exists, so its delete button is disabled rather than destructive.
    expect(screen.getByRole('button', { name: /^delete$/i })).toBeDisabled()
  })
})

describe('match history', () => {
  it('records a room once, however often the host replays its final state', () => {
    recordMatch({ roomPin: 'DG-9', at: 1, won: true })
    recordMatch({ roomPin: 'DG-9', at: 2, won: true })
    recordMatch({ roomPin: 'DG-9', at: 3, won: true })

    expect(readHistory()).toHaveLength(1)
    expect(summarise(readHistory())).toEqual({ games: 1, wins: 1, winRate: 100 })
    // A result nobody could verify is "unknown", not a win.
    expect(readHistory()[0]?.result).toBe('unknown')
  })

  it('keeps the stated retention limit and survives a corrupted store', () => {
    for (let index = 0; index < HISTORY_LIMIT + 10; index += 1) {
      recordMatch({ roomPin: `DG-${index}`, at: index, won: index % 2 === 0 })
    }
    expect(readHistory()).toHaveLength(HISTORY_LIMIT)

    localStorage.setItem(HISTORY_KEY, '{"not":"an array"}')
    expect(readHistory()).toEqual([])
    clearHistory()
    expect(readHistory()).toEqual([])
  })

  it('migrates a v1 line instead of dropping it, and never invents a result', () => {
    localStorage.setItem(HISTORY_KEY, JSON.stringify([{ at: 1, won: true }, { roomPin: 'DG-3', won: 'yes' }]))

    // The line with no pin is unmigratable; the other keeps its outcome and
    // admits that nobody recorded which side took the case.
    expect(readHistory()).toEqual([
      expect.objectContaining({
        matchId: 'pin:DG-3',
        outcome: 'loss',
        result: 'unknown',
        gameMode: 'unknown',
        imported: false,
      }),
    ])
  })
})

describe('profile storage', () => {
  it('migrates a v1 profile into the archive without losing a slot', () => {
    localStorage.setItem(
      PROFILE_KEY,
      JSON.stringify({ nickname: 'Irene', avatarId: 'owl', savedQuestions: ['A', '', 'C'] }),
    )

    const profile = readProfile()
    expect(profile.schemaVersion).toBe(2)
    expect(profile.nickname).toBe('Irene')
    expect(profile.avatarId).toBe('owl')
    expect(profile.questionSets).toHaveLength(1)
    expect(profile.questionSets[0]?.questions).toEqual(['A', '', 'C'])
    // An empty slot stays an empty slot: the bytes are preserved, not compacted.
    expect(profile.defaultQuestionSetId).toBe(profile.questionSets[0]?.id)

    // Idempotent: a second read is the same profile, not a second migration.
    expect(readProfile()).toEqual(profile)
    expect(JSON.parse(localStorage.getItem(PROFILE_KEY) ?? '{}').schemaVersion).toBe(2)
  })

  it('repairs an unknown avatar and drops junk questions', () => {
    localStorage.setItem(
      PROFILE_KEY,
      JSON.stringify({ nickname: 7, avatarId: 'unicorn', savedQuestions: ['ok', 3, null] }),
    )
    const profile = readProfile()
    expect(profile.nickname).toBe('')
    expect(profile.avatarId).toBe('detective')
    expect(profileQuestions(profile)).toEqual(['ok', '', ''])
  })

  it('never stores an unknown avatar', () => {
    saveProfile({ ...emptyProfile(), nickname: 'Irene', avatarId: 'unicorn' })
    expect(readProfile().avatarId).toBe('detective')
  })

  it('reads an empty store as an empty profile', () => {
    const profile = readProfile()
    expect(profile.nickname).toBe('')
    expect(profile.avatarId).toBe('detective')
    expect(profile.motto).toBe('')
    expect(profile.visibility).toBe('standard')
    expect(profile.signature).toEqual({ enabled: false, text: '' })
    expect(profileQuestions(profile)).toEqual(['', '', ''])
    localStorage.setItem(PROFILE_KEY, 'not json')
    expect(readProfile().nickname).toBe('')
  })
})
