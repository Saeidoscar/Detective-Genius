import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, describe, expect, it, vi } from 'vitest'
import i18n, { setLanguage } from '../i18n'
import {
  exportHistory,
  HISTORY_EXPORT_FORMAT,
  HISTORY_EXPORT_SCHEMA,
  type MatchRecord,
} from '../state/history'
import { HistoryArchive } from '../ui/components/HistoryArchive'

/**
 * The archive, driven through its own component.
 *
 * `HistoryScreen` is tested for the wiring; this file is about the thing the
 * player reads: that a filter filters rather than hides, that a field a record
 * never had says "not recorded" instead of inventing a number, that an import is
 * counted and previewed before it is merged, and that clearing asks first.
 */

const wrap = (element: React.ReactElement) => (
  <I18nextProvider i18n={i18n}>{element}</I18nextProvider>
)

/** The first tab whose name matches; `getAllByRole` is `| undefined`-typed here. */
const tab = (name: RegExp): HTMLElement => {
  const found = screen.getAllByRole('tab', { name })[0]
  if (found === undefined) throw new Error(`no tab named ${String(name)}`)
  return found
}

const record = (overrides: Partial<MatchRecord> = {}): MatchRecord => ({
  schemaVersion: 2,
  matchId: 'pin:DG-1',
  roomPin: 'DG-1',
  finishedAt: 1_700_000_000_000,
  result: 'detectives',
  outcome: 'win',
  playerCount: 6,
  gameMode: 'lan',
  nickname: 'Irene',
  avatarId: 'owl',
  durationMs: 12 * 60_000,
  imported: false,
  ...overrides,
})

/** Renders the archive with real state so a merge is visible on the next render. */
function renderArchive(initial: readonly MatchRecord[]) {
  const seen: (readonly MatchRecord[])[] = []
  function Host() {
    const [records, setRecords] = useState<readonly MatchRecord[]>(initial)
    return (
      <HistoryArchive
        records={records}
        onChange={(next) => {
          seen.push(next)
          setRecords(next)
        }}
      />
    )
  }
  render(wrap(<Host />))
  return { seen }
}

function withObjectUrl(): { clicked: string[] } {
  const clicked: string[] = []
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    value: vi.fn(() => 'blob:dg-archive'),
  })
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
  const click = HTMLAnchorElement.prototype.click
  HTMLAnchorElement.prototype.click = function recordDownload(this: HTMLAnchorElement) {
    clicked.push(this.download)
  }
  restore = () => {
    delete (URL as unknown as { createObjectURL?: unknown }).createObjectURL
    delete (URL as unknown as { revokeObjectURL?: unknown }).revokeObjectURL
    HTMLAnchorElement.prototype.click = click
  }
  return { clicked }
}

let restore: (() => void) | null = null

afterEach(() => {
  restore?.()
  restore = null
  vi.restoreAllMocks()
  void setLanguage('en')
})

const fileOf = (value: unknown, name = 'history.json'): File =>
  new File([JSON.stringify(value)], name, { type: 'application/json' })

describe('the archive', () => {
  it('says a field was never recorded instead of showing a zero', () => {
    renderArchive([
      record({
        matchId: 'pin:DG-7',
        roomPin: null,
        result: 'unknown',
        gameMode: 'unknown',
        playerCount: null,
        nickname: null,
        durationMs: null,
      }),
    ])

    expect(screen.getByTestId('archive-games')).toHaveTextContent('1')
    // No duration anywhere: the average is not a number, so it is a word.
    expect(screen.getAllByText(/not recorded/i).length).toBeGreaterThan(0)
    // A null pin is simply absent rather than "DG-null".
    expect(screen.queryByText(/DG-7/)).not.toBeInTheDocument()
  })

  it('filters by outcome, and expands one case at a time', async () => {
    const user = userEvent.setup()
    renderArchive([
      record(),
      record({
        matchId: 'pin:DG-2',
        roomPin: 'DG-2',
        outcome: 'loss',
        result: 'joker',
        imported: true,
        nickname: null,
      }),
    ])

    expect(screen.getAllByText(/^details$/i)).toHaveLength(2)

    await user.click(tab(/^wins$/i))
    // One card left: the loss is filtered out, not deleted.
    expect(screen.getAllByText(/^details$/i)).toHaveLength(1)
    expect(screen.getByTestId('archive-games')).toHaveTextContent('2')

    await user.click(tab(/^losses$/i))
    expect(screen.getAllByText(/^details$/i)).toHaveLength(1)
    // The imported record says so, and its missing name says "not recorded".
    expect(screen.getByText(/^imported$/i)).toBeInTheDocument()

    const details = screen.getAllByRole('button', { name: /^details$/i })[0]
    if (details === undefined) throw new Error('no details button')
    await user.click(details)
    expect(screen.getByText(/not recorded/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^hide$/i }))
    expect(screen.queryByText(/not recorded/i)).not.toBeInTheDocument()
  })

  it('shows the empty state when a filter has nothing in it', async () => {
    const user = userEvent.setup()
    renderArchive([record()])

    await user.click(tab(/^losses$/i))
    expect(screen.getByText(/no case in this filter/i)).toBeInTheDocument()
  })

  it('exports the record as a file, and names the count', async () => {
    const user = userEvent.setup()
    const { clicked } = withObjectUrl()
    renderArchive([record(), record({ matchId: 'pin:DG-3', roomPin: 'DG-3' })])

    await user.click(screen.getByRole('button', { name: /export the record/i }))
    await waitFor(() => expect(clicked).toHaveLength(1))
    expect(clicked[0]).toMatch(/\.json$/)
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(/2/),
    )
  })

  it('previews an import with its counts before anything is written', async () => {
    const user = userEvent.setup()
    const { seen } = renderArchive([record()])
    const input = document.querySelector<HTMLInputElement>('#archive-import-file')!

    const payload = exportHistory(
      [record({ matchId: 'pin:DG-9', roomPin: 'DG-9', imported: true }), record()],
      'test',
    )
    // One new record, one duplicate of something already here, and one entry that
    // is not a record at all.
    const mixed = {
      format: HISTORY_EXPORT_FORMAT,
      schemaVersion: HISTORY_EXPORT_SCHEMA,
      exportedAt: payload.exportedAt,
      appVersion: 'test',
      records: [payload.records[0], payload.records[1], { matchId: 7 }],
    }

    await user.upload(input, fileOf(mixed))
    expect(await screen.findByRole('heading', { name: /read before merging/i })).toBeInTheDocument()
    expect(screen.getByText(/1 records ready, 1 rejected, 1 already here/i)).toBeInTheDocument()
    // Preview is not an import.
    expect(seen).toHaveLength(0)
  })

  it('merges what it previewed, and discards without writing', async () => {
    const user = userEvent.setup()
    const { seen } = renderArchive([record()])
    const input = document.querySelector<HTMLInputElement>('#archive-import-file')!

    const payload = exportHistory(
      [record({ matchId: 'pin:DG-9', roomPin: 'DG-9', imported: true })],
      'test',
    )
    await user.upload(input, fileOf(payload))
    await screen.findByRole('heading', { name: /read before merging/i })
    await user.click(screen.getByRole('button', { name: /discard/i }))
    expect(screen.queryByRole('heading', { name: /read before merging/i })).not.toBeInTheDocument()
    expect(seen).toHaveLength(0)

    await user.upload(input, fileOf(payload))
    await screen.findByRole('heading', { name: /read before merging/i })
    await user.click(screen.getByRole('button', { name: /^merge it$/i }))
    await waitFor(() => expect(seen).toHaveLength(1))
    expect(seen[0]).toHaveLength(2)
    // The imported copy keeps its provenance: a file is not evidence.
    expect(seen[0]?.some((entry) => entry.imported)).toBe(true)
  })

  it('reports a file it cannot read, and a file with nothing new', async () => {
    const user = userEvent.setup()
    const { seen } = renderArchive([record()])
    const input = document.querySelector<HTMLInputElement>('#archive-import-file')!

    await user.upload(input, new File(['{ not json'], 'broken.json', { type: 'application/json' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/not readable json/i))

    // A file of our own format whose only record is already here: nothing to add.
    const duplicates = exportHistory([record()], 'test')
    await user.upload(input, fileOf(duplicates))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/nothing in that file/i))
    expect(seen).toHaveLength(0)
  })

  it('clears only after a confirmation, and can be talked out of it', async () => {
    const user = userEvent.setup()
    const { seen } = renderArchive([record()])

    await user.click(screen.getByRole('button', { name: /^clear the record$/i }))
    await user.click(screen.getByRole('button', { name: /cancel/i }))
    expect(seen).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: /^clear the record$/i }))
    await user.click(screen.getByRole('button', { name: /clear it, permanently/i }))
    await waitFor(() => expect(seen).toEqual([[]]))
    expect(screen.getByRole('status')).toHaveTextContent(/the record is empty/i)
  })

  it('offers no clear button when there is nothing to clear', () => {
    renderArchive([])
    const clear = screen.getByRole('button', { name: /^clear the record$/i })
    expect(clear).toBeDisabled()
  })
})

describe('the archive in Persian', () => {
  it('writes its counters in Persian digits', async () => {
    await setLanguage('fa')
    renderArchive([record(), record({ matchId: 'pin:DG-2', roomPin: 'DG-2', outcome: 'loss' })])

    const games = screen.getByTestId('archive-games')
    expect(within(games).queryByText('2')).not.toBeInTheDocument()
    expect(games.textContent).toBe('\u06f2')
  })
})
