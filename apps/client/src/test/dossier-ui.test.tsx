import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n, { setLanguage } from '../i18n'
import { exportHistory, readHistory, recordMatch } from '../state/history'
import { readInventory } from '../state/cosmetics'
import { emptyProfile, readProfile, saveProfile } from '../state/profile'
import { DEFAULT_SETTINGS, readSettings, saveSettings } from '../state/settings'
import { useSession } from '../state/session'
import { ArchiveScreen } from '../ui/screens/ArchiveScreen'
import { HistoryScreen } from '../ui/screens/HistoryScreen'
import { SettingsScreen } from '../ui/screens/SettingsScreen'
import { StudioScreen } from '../ui/screens/StudioScreen'

/**
 * The dossier's interactive surfaces, driven the way a player drives them.
 *
 * The state modules are unit-tested elsewhere; what is tested here is the part
 * that can only break in a component: that a tap reaches the store, that a file
 * the player picks is previewed before anything is written, that a locked
 * cosmetic says why instead of ignoring the tap, and that the panels tell the
 * truth when the platform gives them no way to write a file.
 */

const wrap = (element: React.ReactElement) => (
  <I18nextProvider i18n={i18n}>{element}</I18nextProvider>
)

/** A `File` the way a file picker hands one over. */
const jsonFile = (value: unknown, name = 'data.json'): File =>
  new File([JSON.stringify(value)], name, { type: 'application/json' })

/**
 * A cosmetic tile, as opposed to the star beside it: both carry the item's name,
 * and only the tile is a toggle (`aria-pressed`), so that is the discriminator.
 */
const tile = (name: RegExp): HTMLElement => {
  const found = screen
    .getAllByRole('button', { name })
    .find((button) => button.hasAttribute('aria-pressed'))
  if (found === undefined) throw new Error(`no cosmetic tile named ${String(name)}`)
  return found
}

/**
 * jsdom has no object URL and no share sheet, so `saveJsonFile` would always
 * report `unavailable`. Both are stubbed where a test needs the other branches;
 * the "unavailable" branch is asserted as it is, because that is what a platform
 * without either really does.
 */
function withObjectUrl(): { clicked: string[] } {
  const clicked: string[] = []
  const create = vi.fn((blob: Blob) => {
    void blob
    return 'blob:dg-test'
  })
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: create })
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
  anchorClick = HTMLAnchorElement.prototype.click
  HTMLAnchorElement.prototype.click = function clickAnchor(this: HTMLAnchorElement) {
    clicked.push(this.download)
  }
  return { clicked }
}

/** Both stubs are global; one test installing them must not leak into the next. */
let anchorClick: typeof HTMLAnchorElement.prototype.click | null = null

afterEach(() => {
  delete (URL as unknown as { createObjectURL?: unknown }).createObjectURL
  delete (URL as unknown as { revokeObjectURL?: unknown }).revokeObjectURL
  if (anchorClick !== null) {
    HTMLAnchorElement.prototype.click = anchorClick
    anchorClick = null
  }
})

beforeEach(async () => {
  await act(async () => {
    await setLanguage('en')
  })
  localStorage.clear()
  useSession.setState({ screen: 'studio', host: null, match: null, actionError: null })
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('the studio', () => {
  it('shows the portrait tray, filters it, and stars a face from the tile', async () => {
    const user = userEvent.setup()
    const { container } = render(wrap(<StudioScreen />))

    expect(screen.getByRole('heading', { level: 1, name: /the studio/i })).toBeInTheDocument()
    expect(container.querySelectorAll('button.dg-avatar')).toHaveLength(37)

    // Search narrows the tray to the one face whose name matches.
    await user.type(screen.getByLabelText(/find a face/i), 'owl')
    expect(container.querySelectorAll('button.dg-avatar')).toHaveLength(1)

    await user.clear(screen.getByLabelText(/find a face/i))
    await user.type(screen.getByLabelText(/find a face/i), 'nothing like this')
    expect(screen.getByText(/no face matches/i)).toBeInTheDocument()
    await user.clear(screen.getByLabelText(/find a face/i))

    // A category is a filter, not a second catalogue.
    await user.click(screen.getByRole('button', { name: /^animals$/i }))
    expect(container.querySelectorAll('button.dg-avatar')).toHaveLength(7)
    await user.click(screen.getByRole('button', { name: /^everyone$/i }))

    // A star bookmarks without choosing: the draft is untouched.
    await user.click(screen.getByRole('button', { name: /star wise owl/i }))
    expect(readInventory().favoriteAvatars).toEqual(['owl'])
    expect(readProfile().avatarId).toBe('detective')

    // …and the starred filter reads exactly that list.
    await user.click(screen.getByRole('button', { name: /^starred$/i }))
    expect(container.querySelectorAll('button.dg-avatar')).toHaveLength(1)
    expect(screen.getByRole('button', { name: /remove the star from wise owl/i })).toBeInTheDocument()
  })

  it('wears a portrait, keeps the recent row, and never stores before "wear this"', async () => {
    const user = userEvent.setup()
    render(wrap(<StudioScreen />))

    await user.click(tile(/fox$/i))
    expect(readProfile().avatarId).toBe('detective')

    await user.click(screen.getByRole('button', { name: /wear this/i }))
    expect(readProfile().avatarId).toBe('fox')
    expect(readInventory().recentAvatars).toEqual(['fox'])
    expect(screen.getByText(/recently used/i)).toBeInTheDocument()

    // A second face goes to the front of the row, without duplicates.
    await user.click(tile(/cat$/i))
    await user.click(screen.getByRole('button', { name: /wear this/i }))
    expect(readInventory().recentAvatars).toEqual(['cat', 'fox'])
  })

  it('explains a locked frame and refuses a store-only one', async () => {
    const user = userEvent.setup()
    render(wrap(<StudioScreen />))

    await user.click(screen.getByRole('tab', { name: /^frame$/i }))

    // Locked tiles are disabled *and* labelled with the number of cases left.
    const locked = screen.getAllByRole('button', { name: /cases to go/i })[0]
    expect(locked).toBeDisabled()

    // The store-only frame is present, described, and not a dead tap either.
    const future = screen.getByRole('button', { name: /not in this build/i })
    expect(future).toBeDisabled()

    // A default frame is a real equip, with a receipt.
    await user.click(tile(/brass investigator/i))
    expect(screen.getByRole('status')).toHaveTextContent(/brass investigator is on/i)
    expect(JSON.parse(localStorage.getItem('dg:v2:cosmetics') ?? '{}').equipped.frame).toBe('frame-brass')
  })

  it('opens letters, table talk, backdrops and the signature without inventing a control', async () => {
    const user = userEvent.setup()
    render(wrap(<StudioScreen />))

    await user.click(screen.getByRole('tab', { name: /^letters$/i }))
    expect(screen.getByRole('heading', { name: /^envelope$/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /^paper$/i })).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: /^table talk$/i }))
    expect(screen.getByRole('heading', { name: /^wallpaper$/i })).toBeInTheDocument()
    expect(screen.getByText(/there is no reaction packet/i)).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: /^backdrop$/i }))
    expect(screen.getByRole('heading', { name: /^the title$/i })).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: /^signature$/i }))
    expect(screen.getByRole('heading', { name: /your signature/i })).toBeInTheDocument()

    // Signing is a switch plus a line, and both write the profile. An empty
    // line cannot be an enabled signature: the store refuses to keep one, and
    // the screen says which state it is actually in.
    expect(screen.getByText(/this signature is off/i)).toBeInTheDocument()
    await user.type(screen.getByLabelText(/^the line$/i), 'Irene')
    expect(readProfile().signature).toEqual({ enabled: false, text: 'Irene' })

    await user.click(screen.getByLabelText(/sign my letters/i))
    expect(readProfile().signature).toEqual({ enabled: true, text: 'Irene' })
    expect(screen.getByText(/this signature is on/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /clear the signature/i }))
    expect(readProfile().signature.text).toBe('')
  })

  it('stars and filters a cosmetic grid', async () => {
    const user = userEvent.setup()
    render(wrap(<StudioScreen />))

    await user.click(screen.getByRole('tab', { name: /^backdrop$/i }))
    await user.click(screen.getByRole('button', { name: /star midnight office/i }))
    expect(readInventory().favorites).toContain('bg-ink')

    // The grid's own filter is the starred list.
    const grids = screen.getAllByRole('list', { name: '' })
    expect(grids.length).toBeGreaterThan(0)
    await user.click(screen.getAllByRole('button', { name: /^starred$/i })[0]!)
    expect(screen.queryByRole('button', { name: /old newspaper/i })).not.toBeInTheDocument()
  })
})

describe('the question archive', () => {
  it('creates, duplicates, defaults, archives and deletes a set', async () => {
    const user = userEvent.setup()
    render(wrap(<ArchiveScreen />))

    await user.click(screen.getByRole('button', { name: /new set/i }))
    await user.type(screen.getByLabelText(/set name/i), 'The station')
    await user.type(screen.getByRole('textbox', { name: /question 1/i }), 'Who missed the train?')
    await user.type(screen.getByRole('textbox', { name: /question 2/i }), 'Why the broken clock?')
    await user.type(screen.getByRole('textbox', { name: /question 3/i }), 'Where is the ticket?')
    await user.click(screen.getByRole('button', { name: /save the set/i }))

    expect(readProfile().questionSets).toHaveLength(2)
    expect(readProfile().questionSets[1]?.questions).toEqual([
      'Who missed the train?',
      'Why the broken clock?',
      'Where is the ticket?',
    ])

    // Duplicate makes a third, with the same three questions.
    await user.click(screen.getAllByRole('button', { name: /^duplicate$/i })[1]!)
    expect(readProfile().questionSets).toHaveLength(3)

    // Making a set the default is remembered by the profile, not by the screen.
    const makeDefault = screen.getAllByRole('button', { name: /make default/i })[2]!
    await user.click(makeDefault)
    expect(readProfile().defaultQuestionSetId).toBe(readProfile().questionSets[2]?.id)

    // Archive is a label, and unarchive removes it.
    await user.click(screen.getAllByRole('button', { name: /^archive$/i })[0]!)
    expect(readProfile().questionSets.some((set) => set.archived)).toBe(true)
    await user.click(screen.getAllByRole('button', { name: /^unarchive$/i })[0]!)
    expect(readProfile().questionSets.every((set) => !set.archived)).toBe(true)

    // Delete now works, because more than one set exists.
    await user.click(screen.getAllByRole('button', { name: /^delete$/i })[0]!)
    expect(readProfile().questionSets).toHaveLength(2)
    expect(readProfile().defaultQuestionSetId).toBeDefined()
  })

  it('exports a file, and previews an import before adding it', async () => {
    const user = userEvent.setup()
    const { clicked } = withObjectUrl()
    const { container } = render(wrap(<ArchiveScreen />))

    await user.click(screen.getByRole('button', { name: /export sets/i }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/written to a file/i))
    expect(clicked[0]).toMatch(/^detective-genius-question-sets\.json$/)

    // A file with two usable sets and one broken one.
    const payload = {
      format: 'detective-genius-question-sets',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      sets: [
        { name: 'First', questions: ['a', 'b', 'c'] },
        { name: 'Second', questions: ['d', 'e', 'f'] },
        { name: 'Broken', questions: ['only one'] },
      ],
    }
    const input = container.querySelector<HTMLInputElement>('#qset-import-file')!
    await user.upload(input, jsonFile(payload))

    expect(await screen.findByRole('heading', { name: /read before adding/i })).toBeInTheDocument()
    expect(screen.getByText(/2 sets ready/i)).toBeInTheDocument()
    // Nothing is written until the player says so.
    expect(readProfile().questionSets).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: /merge it/i }))
    await waitFor(() => expect(readProfile().questionSets).toHaveLength(3))
    expect(screen.getByRole('status')).toHaveTextContent(/2 sets added/i)
  })

  it('says when a file has nothing it can read', async () => {
    const user = userEvent.setup()
    const { container } = render(wrap(<ArchiveScreen />))
    const input = container.querySelector<HTMLInputElement>('#qset-import-file')!

    await user.upload(input, jsonFile({ format: 'something-else', schemaVersion: 1, sets: [] }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/nothing in that file/i))

    await user.upload(input, new File(['{ not json'], 'broken.json', { type: 'application/json' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/not readable json/i))
    expect(readProfile().questionSets).toHaveLength(1)
  })
})

describe('the record', () => {
  it('filters, opens the detail, and says what was never recorded', async () => {
    recordMatch({ roomPin: 'DG-1', at: 1_700_000_000_000, won: true, playerCount: 6, gameMode: 'lan' })
    recordMatch({ roomPin: 'DG-2', at: 1_700_000_100_000, won: false })

    const user = userEvent.setup()
    render(wrap(<HistoryScreen />))

    expect(screen.getByTestId('archive-games')).toHaveTextContent('2')
    expect(screen.getByTestId('archive-wins')).toHaveTextContent('1')
    expect(screen.getByTestId('archive-losses')).toHaveTextContent('1')

    // The filter is the record's own outcome, not a second list.
    await user.click(screen.getByRole('tab', { name: /^wins$/i }))
    expect(screen.getAllByRole('button', { name: /^details$/i })).toHaveLength(1)
    await user.click(screen.getByRole('tab', { name: /^all cases$/i }))
    expect(screen.getAllByRole('button', { name: /^details$/i })).toHaveLength(2)

    await user.click(screen.getAllByRole('button', { name: /^details$/i })[0]!)
    expect(screen.getByText(/winning side/i)).toBeInTheDocument()
    // Which side took the case was never published, and the screen says so
    // rather than guessing or showing a zero.
    expect(screen.getAllByText(/not recorded/i).length).toBeGreaterThan(0)
  })

  it('merges an imported file, counts what is already there, and clears only on confirm', async () => {
    recordMatch({ roomPin: 'DG-3', at: 1_700_000_000_000, won: true })
    const payload = exportHistory(
      [
        {
          ...readHistory()[0]!,
          matchId: 'pin:DG-4',
          roomPin: 'DG-4',
          finishedAt: 1_700_000_200_000,
        },
      ],
      '2.0.0',
    )

    const user = userEvent.setup()
    const { container } = render(wrap(<HistoryScreen />))
    const input = container.querySelector<HTMLInputElement>('#archive-import-file')!

    await user.upload(input, jsonFile(payload))
    expect(await screen.findByRole('heading', { name: /read before merging/i })).toBeInTheDocument()
    expect(screen.getByText(/1 records ready/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /merge it/i }))
    await waitFor(() => expect(readHistory()).toHaveLength(2))
    // The imported line is marked as such wherever it is shown.
    expect(screen.getAllByText(/^imported$/i).length).toBeGreaterThan(0)

    // Importing the same file again adds nothing and says so.
    await user.upload(input, jsonFile(payload))
    await waitFor(() => expect(screen.getByText(/already here/i)).toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: /discard/i }))

    // Clearing asks first, and cancelling leaves the record alone.
    await user.click(screen.getByRole('button', { name: /^clear the record$/i }))
    expect(screen.getByRole('button', { name: /permanently/i })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^cancel$/i }))
    expect(readHistory()).toHaveLength(2)

    await user.click(screen.getByRole('button', { name: /^clear the record$/i }))
    await user.click(screen.getByRole('button', { name: /permanently/i }))
    await waitFor(() => expect(readHistory()).toEqual([]))
    expect(screen.getByRole('status')).toHaveTextContent(/the record is empty/i)
  })

  it('tells the player when the platform cannot write a file', async () => {
    recordMatch({ roomPin: 'DG-5', at: 1_700_000_000_000, won: true })
    const user = userEvent.setup()
    render(wrap(<HistoryScreen />))

    // No object URL in jsdom, and no share sheet: the honest answer is "copy it".
    await user.click(screen.getByRole('button', { name: /export the record/i }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/no way to write a file/i))
  })
})

describe('the data panel', () => {
  /** The settings screen has its own status line; the panel has the other one. */
  const panel = () => within(screen.getByRole('region', { name: /your data/i }))

  it('exports the dossier as a file when the platform allows it', async () => {
    const user = userEvent.setup()
    const { clicked } = withObjectUrl()
    render(wrap(<SettingsScreen />))

    await user.click(screen.getByRole('button', { name: /export everything/i }))
    await waitFor(() => expect(panel().getByRole('status')).toHaveTextContent(/saved to a file/i))
    expect(clicked[0]).toMatch(/^detective-genius-player-\d{4}-\d{2}-\d{2}\.json$/)
  })

  it('offers the JSON to copy when there is no file path at all', async () => {
    const user = userEvent.setup()
    render(wrap(<SettingsScreen />))

    await user.click(screen.getByRole('button', { name: /export everything/i }))
    await waitFor(() => expect(panel().getByRole('status')).toHaveTextContent(/no way to write a file/i))
    const manual = screen.getByLabelText(/copy this text into a file/i)
    expect((manual as HTMLTextAreaElement).value).toContain('detective-genius-player-data')
  })

  it('previews an import, merges it, and only replaces identity on request', async () => {
    saveProfile({ ...emptyProfile(), nickname: 'Irene' })
    const payload = {
      format: 'detective-genius-player-data',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      appVersion: '2.0.0',
      profile: { ...emptyProfile(), nickname: 'Vahid' },
      settings: { ...DEFAULT_SETTINGS, theme: 'light' },
      cosmetics: { schemaVersion: 1, ownedIds: [], equipped: {}, favorites: [], favoriteAvatars: [], recentAvatars: [] },
      questionSets: readProfile().questionSets,
      matchHistory: [],
    }

    const user = userEvent.setup()
    const { container } = render(wrap(<SettingsScreen />))
    const input = container.querySelector<HTMLInputElement>('#data-import-file')!

    await user.upload(input, jsonFile(payload))
    expect(await screen.findByRole('heading', { name: /read before importing/i })).toBeInTheDocument()
    expect(screen.getByText(/never count as verified results/i)).toBeInTheDocument()

    // Merging without the identity choice leaves the player who they were.
    await user.click(screen.getByRole('button', { name: /merge it/i }))
    await waitFor(() => expect(panel().getByRole('status')).toHaveTextContent(/added/i))
    expect(readProfile().nickname).toBe('Irene')
    expect(readSettings().theme).toBe('dark')

    // Asking for the identity replaces it, settings included.
    await user.upload(input, jsonFile(payload))
    await screen.findByRole('heading', { name: /read before importing/i })
    await user.click(screen.getByLabelText(/also replace my identity/i))
    await user.click(screen.getByRole('button', { name: /merge it/i }))
    await waitFor(() => expect(readProfile().nickname).toBe('Vahid'))
    expect(readSettings().theme).toBe('light')
  })

  it('says a file is not ours, and writes nothing', async () => {
    saveProfile({ ...emptyProfile(), nickname: 'Irene' })
    const user = userEvent.setup()
    const { container } = render(wrap(<SettingsScreen />))
    const input = container.querySelector<HTMLInputElement>('#data-import-file')!

    await user.upload(input, jsonFile({ format: 'someone-elses-app', schemaVersion: 1 }))
    expect(await screen.findByText(/not a detective genius data file/i)).toBeInTheDocument()
    expect(readProfile().nickname).toBe('Irene')
    await user.click(screen.getByRole('button', { name: /discard/i }))
    expect(screen.queryByText(/not a detective genius data file/i)).not.toBeInTheDocument()
  })

  it('resets one thing at a time, and erases only after a confirmation', async () => {
    recordMatch({ roomPin: 'DG-6', at: 1_700_000_000_000, won: true })
    saveSettings({ ...DEFAULT_SETTINGS, theme: 'light' })

    const user = userEvent.setup()
    render(wrap(<SettingsScreen />))

    await user.click(screen.getByRole('button', { name: /reset cosmetics to defaults/i }))
    expect(panel().getByRole('status')).toHaveTextContent(/back to the defaults/i)
    expect(readHistory()).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: /^clear the record$/i }))
    await waitFor(() => expect(readHistory()).toEqual([]))
    // The scoped reset did not touch the settings it does not own.
    expect(readSettings().theme).toBe('light')

    // Erasing asks first; cancelling keeps everything.
    await user.click(screen.getByRole('button', { name: /erase local data/i }))
    expect(screen.getByText(/cannot be undone/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^cancel$/i }))
    expect(screen.queryByText(/cannot be undone/i)).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /erase local data/i }))
    const confirmation = within(screen.getByText(/cannot be undone/i).closest('div') as HTMLElement)
    await user.click(confirmation.getByRole('button', { name: /^erase it$/i }))
    await waitFor(() =>
      expect(screen.getAllByRole('status').some((line) => /local data erased/i.test(line.textContent ?? ''))).toBe(
        true,
      ),
    )
    expect(readHistory()).toEqual([])
  })
})
