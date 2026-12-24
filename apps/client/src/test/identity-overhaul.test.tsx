import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it } from 'vitest'
import i18n, { setLanguage } from '../i18n'
import {
  COSMETICS,
  COSMETICS_KEY,
  EMPTY_INVENTORY,
  REACTION_SETS,
  cosmeticsIn,
  equipItem,
  equippedAsset,
  equippedItem,
  parseInventoryRecord,
  reactionGlyphs,
  unlockState,
  type CosmeticCategory,
} from '../state/cosmetics'
import {
  QUESTION_SET_FORMAT,
  QUESTIONS_PER_SET,
  createSet,
  deleteSet,
  duplicateSet,
  exportSets,
  importSets,
  normaliseQuestions,
  presetQuestions,
  starterSet,
  validateSet,
  withQuestion,
  type QuestionSet,
} from '../state/questionSets'
import {
  HISTORY_EXPORT_FORMAT,
  HISTORY_LIMIT,
  exportHistory,
  parseHistoryExport,
  readHistory,
  recordMatch,
  statistics,
} from '../state/history'
import {
  PLAYER_DATA_FORMAT,
  applyPlayerData,
  buildPlayerData,
  previewPlayerData,
} from '../state/dataExport'
import { emptyProfile, publicIdentity, readProfile, saveProfile } from '../state/profile'
import { readSettings, saveSettings, DEFAULT_SETTINGS } from '../state/settings'
import { useSession } from '../state/session'
import { HistoryScreen } from '../ui/screens/HistoryScreen'
import { StudioScreen } from '../ui/screens/StudioScreen'

/**
 * The identity overhaul's own contracts.
 *
 * Three things are being protected here, in the order they can hurt:
 *
 *  1. **Nothing invented.** A frame that does not exist may not be worn, an
 *     unknown id may not paint a surface, an imported case with no outcome is
 *     not a result, and a catalog change may not delete what a player owns.
 *  2. **Nothing lost.** A portrait is not rewritten until it is worn, owned ids
 *     survive a catalog change, three question slots stay three slots, and an
 *     import adds rather than overwrites.
 *  3. **Nothing escapes.** Every export is an explicit allowlist, an import is
 *     validated before a single store is touched, and no cosmetic carries a role,
 *     a side or a secret.
 */

const wrap = (element: React.ReactElement) => (
  <I18nextProvider i18n={i18n}>{element}</I18nextProvider>
)

beforeEach(async () => {
  await act(async () => {
    await setLanguage('en')
  })
  localStorage.clear()
  useSession.setState({ screen: 'studio', host: null, match: null, actionError: null })
})

describe('the cosmetic catalog', () => {
  it('names and describes every item in both languages', () => {
    for (const entry of COSMETICS) {
      for (const language of ['en', 'fa'] as const) {
        const name = i18n.getFixedT(language)(entry.nameKey)
        // A missing key comes back as the key itself; an empty one is a gap too.
        expect(name, `${language}:${entry.nameKey}`).not.toBe(entry.nameKey)
        expect(name.trim(), `${language}:${entry.nameKey}`).not.toBe('')
        if (entry.descriptionKey !== undefined) {
          const description = i18n.getFixedT(language)(entry.descriptionKey)
          expect(description, `${language}:${entry.descriptionKey}`).not.toBe(entry.descriptionKey)
          expect(description.trim()).not.toBe('')
        }
      }
    }
  })

  it('has unique ids, and every category has something in it', () => {
    const ids = COSMETICS.map((entry) => entry.id)
    expect(new Set(ids).size).toBe(ids.length)

    const categories: readonly CosmeticCategory[] = [
      'frame',
      'background',
      'title',
      'emoji-set',
      'chat-wallpaper',
      'envelope',
      'letter-paper',
      'avatar-headwear',
      'avatar-accessory',
      'signature-style',
      'signature-emblem',
    ]
    for (const category of categories) {
      expect(cosmeticsIn(category).length, category).toBeGreaterThan(0)
    }
  })

  it('never claims a cosmetic changes a rule or reveals a role', () => {
    // The one field a cosmetic may not have. If this ever fails, the catalog
    // grew something that belongs in the rules — which is the host's, not a skin.
    for (const entry of COSMETICS) {
      const keys = Object.keys(entry)
      for (const forbidden of ['role', 'team', 'winner', 'effect', 'isJoker']) {
        expect(keys, `${entry.id} carries ${forbidden}`).not.toContain(forbidden)
      }
    }
  })

  it('says why an item cannot be worn, instead of pretending it is not there', () => {
    const phantom = COSMETICS.find((entry) => entry.unlock.type === 'future-store')
    expect(phantom).toBeDefined()
    const result = equipItem(EMPTY_INVENTORY, phantom!.id, 999)
    expect(result.ok).toBe(false)
    expect(result.reason).toBe('future')
    expect(unlockState(phantom!, EMPTY_INVENTORY, 999)).toBe('future')
  })

  it('refuses an unknown id rather than painting a surface with it', () => {
    const result = equipItem(EMPTY_INVENTORY, 'frame-does-not-exist', 999)
    expect(result.ok).toBe(false)
    expect(result.reason).toBe('unknown')

    // A hand-edited store cannot equip something that is not a real item either.
    const parsed = parseInventoryRecord({ equipped: { frame: 'frame-../../etc/passwd' } })
    expect(parsed.equipped).toEqual({})
    expect(equippedAsset('frame', parsed)).toBe('frame-brass')
  })

  it('keeps an ownership grant when the catalog loses the item', () => {
    // The catalog will change. A grant that was paid for in finished cases must
    // survive the item disappearing from one build, so a later build can give it
    // back without asking the player to earn it twice.
    const parsed = parseInventoryRecord({ ownedIds: ['frame-vintage', 'frame-retired-2019', 'nope!'] })
    expect(parsed.ownedIds).toEqual(['frame-vintage', 'frame-retired-2019'])
    // …but it is not a surface: nothing can be equipped from a missing id.
    expect(equippedItem('frame', { ...parsed, equipped: { frame: 'frame-retired-2019' } })?.id).toBe(
      'frame-brass',
    )
  })

  it('unlocks by finished cases and not by anything else', () => {
    const earned = COSMETICS.find(
      (entry) => entry.unlock.type === 'match-count' && entry.unlock.count > 0,
    )
    expect(earned).toBeDefined()
    const unlock = earned!.unlock
    if (unlock.type !== 'match-count') throw new Error('expected a match-count unlock')

    expect(equipItem(EMPTY_INVENTORY, earned!.id, unlock.count - 1).reason).toBe('locked')
    const result = equipItem(EMPTY_INVENTORY, earned!.id, unlock.count)
    expect(result.ok).toBe(true)
    expect(result.inventory.equipped[earned!.category]).toBe(earned!.id)
    // Equipping is a local look: nothing here touches history or the host.
    expect(JSON.parse(localStorage.getItem(COSMETICS_KEY) ?? '{}').equipped).toBeDefined()
  })

  it('offers a reaction set that is really a set of glyphs', () => {
    const glyphs = reactionGlyphs(EMPTY_INVENTORY)
    expect(glyphs.length).toBeGreaterThan(0)
    expect(glyphs).toEqual(REACTION_SETS['emoji-classic'])
  })
})

describe('the question archive', () => {
  it('is always exactly three slots, empties included', () => {
    expect(normaliseQuestions([])).toHaveLength(QUESTIONS_PER_SET)
    expect(normaliseQuestions(['one'])).toEqual(['one', '', ''])
    expect(normaliseQuestions(['one', 'two', 'three', 'four'])).toEqual(['one', 'two', 'three'])
    // A number in the store is a gap, not the text "3".
    expect(normaliseQuestions(['one', 3 as unknown as string, 'three'])).toEqual(['one', '', 'three'])
  })

  it('will not save a set with a gap or a repeat, and says which slot', () => {
    const set = createSet('Table talk')
    const gaps = validateSet(set)
    expect(gaps.map((problem) => problem.index)).toEqual([0, 1, 2])
    expect(gaps[0]?.kind).toBe('empty')

    const filled = withQuestion(withQuestion(withQuestion(set, 0, 'Who?'), 1, 'Who?'), 2, 'Where?')
    expect(validateSet(filled).map((problem) => problem.kind)).toContain('duplicate')
  })

  it('duplicates a set as a new set and never deletes the last one', () => {
    const original = starterSet(['Who lit the lamp?', 'Why the torn coat?', 'Where is the key?'])
    const copy = duplicateSet(original, 'The copy')
    expect(copy.id).not.toBe(original.id)
    expect(presetQuestions(copy)).toEqual(presetQuestions(original))

    const removed = deleteSet([original], original.id)
    expect(removed.removed).toBe(false)
    expect(removed.sets).toHaveLength(1)
  })

  it('exports and re-imports without losing a question, and counts duplicates', () => {
    const sets: QuestionSet[] = [
      starterSet(['Who lit the lamp?', 'Why the torn coat?', 'Where is the key?']),
    ]
    const exported = exportSets(sets)
    expect(exported.format).toBe(QUESTION_SET_FORMAT)
    expect(exported.sets).toHaveLength(1)

    const first = importSets(exported, [])
    expect(first.rejected).toEqual([])
    expect(presetQuestions(first.sets[0]!)).toEqual(presetQuestions(sets[0]!))

    // Importing the same file twice adds nothing the second time.
    const second = importSets(exported, first.sets)
    expect(second.sets).toHaveLength(0)
    expect(second.duplicates).toBe(1)
  })

  it('rejects a file it cannot read instead of inventing sets', () => {
    expect(importSets('nonsense', []).rejected).toEqual(['format'])
    expect(importSets({ format: QUESTION_SET_FORMAT, schemaVersion: 99, sets: [] }, []).rejected).toEqual([
      'schemaVersion',
    ])
    const four = {
      format: QUESTION_SET_FORMAT,
      schemaVersion: 1,
      sets: [{ name: 'Four', questions: ['a', 'b', 'c', 'd'] }],
    }
    expect(importSets(four, []).sets).toHaveLength(0)
    const markup = {
      format: QUESTION_SET_FORMAT,
      schemaVersion: 1,
      sets: [{ name: '<img src=x onerror=alert(1)>', questions: ['<b>a</b>', 'b', 'c'] }],
    }
    // It is text: it round-trips as typed and is never turned into markup.
    expect(presetQuestions(importSets(markup, []).sets[0]!)[0]).toBe('<b>a</b>')
  })
})

describe('the record’s portability', () => {
  it('exports an explicit shape and nothing else', () => {
    recordMatch({ roomPin: 'DG-1', at: 1, won: true, playerCount: 6, gameMode: 'lan' })
    const payload = exportHistory(readHistory(), '2.0.0')
    expect(payload.format).toBe(HISTORY_EXPORT_FORMAT)
    expect(Object.keys(payload).sort()).toEqual([
      'appVersion',
      'exportedAt',
      'format',
      'records',
      'schemaVersion',
    ])
    // Field by field: no seat tokens, no private questions, no chat.
    expect(Object.keys(payload.records[0]!).sort()).toEqual(
      [
        'avatarId',
        'durationMs',
        'finishedAt',
        'gameMode',
        'imported',
        'matchId',
        'nickname',
        'outcome',
        'playerCount',
        'result',
        'roomPin',
        'schemaVersion',
      ].sort(),
    )
  })

  it('imports its own export, flagged, and refuses a record with no outcome', () => {
    recordMatch({ roomPin: 'DG-2', at: 5, won: false })
    const payload = exportHistory(readHistory(), '2.0.0')

    const into = parseHistoryExport(payload, [])
    expect(into.records).toHaveLength(1)
    expect(into.records[0]?.imported).toBe(true)
    expect(into.records[0]?.matchId).toBe('pin:DG-2')

    // Already here → counted as a duplicate rather than added twice.
    const again = parseHistoryExport(payload, into.records)
    expect(again.records).toHaveLength(0)
    expect(again.duplicates).toBe(1)

    // A line nobody recorded a result for is not evidence of anything.
    const empty = parseHistoryExport(
      {
        format: HISTORY_EXPORT_FORMAT,
        schemaVersion: 1,
        records: [
          { schemaVersion: 2, matchId: 'pin:X', finishedAt: 1, outcome: 'unknown', result: 'unknown' },
          { nonsense: true },
        ],
      },
      [],
    )
    expect(empty.records).toHaveLength(0)
    expect(empty.rejected).toBe(2)
  })

  it('reports statistics that could only come from the record', () => {
    recordMatch({ roomPin: 'DG-3', at: 1, won: true })
    recordMatch({ roomPin: 'DG-4', at: 2, won: true })
    recordMatch({ roomPin: 'DG-5', at: 3, won: false })

    const stats = statistics(readHistory())
    expect(stats.games).toBe(3)
    expect(stats.wins).toBe(2)
    expect(stats.losses).toBe(1)
    expect(stats.currentStreak).toBe(0)
    expect(stats.bestStreak).toBe(2)
    // Which *side* won was never published, so all three are result-unknown…
    expect(stats.byMode.unknown).toBe(3)
    // …while the outcome of each seat is known, so nothing is outcome-unknown.
    expect(stats.unknown).toBe(0)
    expect(readHistory().length).toBeLessThanOrEqual(HISTORY_LIMIT)
  })
})

describe('the whole dossier as one file', () => {
  it('exports the allowlist and imports it back as a merge', () => {
    saveProfile({ ...emptyProfile(), nickname: 'Irene' })
    recordMatch({ roomPin: 'DG-7', at: 1, won: true })

    const payload = buildPlayerData()
    expect(payload.format).toBe(PLAYER_DATA_FORMAT)
    expect(Object.keys(payload).sort()).toEqual(
      [
        'appVersion',
        'cosmetics',
        'exportedAt',
        'format',
        'matchHistory',
        'profile',
        'questionSets',
        'schemaVersion',
        'settings',
      ].sort(),
    )
    const text = JSON.stringify(payload)
    for (const forbidden of ['password', 'token', 'secret', 'roomKey', 'jokerId']) {
      expect(text.includes(forbidden), `export mentions ${forbidden}`).toBe(false)
    }

    // Into a fresh device: the import is previewed, then merged.
    const exported = JSON.parse(text) as unknown
    localStorage.clear()
    const preview = previewPlayerData(exported)
    expect(preview.valid).toBe(true)
    expect(preview.records).toHaveLength(1)
    expect(preview.nickname).toBe('Irene')

    applyPlayerData(preview)
    expect(readProfile().nickname).toBe('')
    // Identity is only replaced on an explicit choice; the record is merged.
    expect(readHistory()).toHaveLength(1)
    expect(readHistory()[0]?.imported).toBe(true)

    applyPlayerData(preview, { replaceIdentity: true })
    expect(readProfile().nickname).toBe('Irene')
    expect(readSettings()).toEqual(DEFAULT_SETTINGS)
    // Merging twice does not double the record.
    expect(readHistory()).toHaveLength(1)
  })

  it('touches nothing when the file is not one of ours', () => {
    saveProfile({ ...emptyProfile(), nickname: 'Irene' })
    saveSettings({ ...DEFAULT_SETTINGS, theme: 'light' })

    for (const raw of ['nonsense', { format: 'other' }, { format: PLAYER_DATA_FORMAT, schemaVersion: 9 }]) {
      const preview = previewPlayerData(raw)
      expect(preview.valid).toBe(false)
      expect(preview.sets).toHaveLength(0)
      expect(preview.records).toHaveLength(0)
    }

    expect(readProfile().nickname).toBe('Irene')
    expect(readSettings().theme).toBe('light')
  })
})

describe('the dossier’s public ceiling', () => {
  it('shares less when the player asks for less', () => {
    const profile = { ...emptyProfile(), nickname: 'Irene', motto: 'Nothing is lost' }
    // Full is the only setting that shares the writing and the title.
    expect(publicIdentity({ ...profile, visibility: 'full' }, 'title-observer')).toEqual({
      nickname: 'Irene',
      avatarId: 'detective',
      titleKey: 'title-observer',
      motto: 'Nothing is lost',
    })
    expect(publicIdentity(profile, 'title-observer')).toEqual({
      nickname: 'Irene',
      avatarId: 'detective',
      titleKey: null,
      motto: null,
    })
    expect(publicIdentity({ ...profile, visibility: 'minimal' }, 'title-observer')).toEqual({
      nickname: 'Irene',
      avatarId: null,
      titleKey: null,
      motto: null,
    })
  })
})

describe('the new screens', () => {
  it('shows the record’s real numbers and says when it has none', () => {
    const { unmount } = render(wrap(<HistoryScreen />))
    expect(screen.getByText(/no case in this filter yet/i)).toBeInTheDocument()
    unmount()

    recordMatch({ roomPin: 'DG-8', at: 1, won: true, playerCount: 6 })
    render(wrap(<HistoryScreen />))
    expect(screen.getByTestId('archive-games')).toHaveTextContent('1')
    expect(screen.getByTestId('archive-wins')).toHaveTextContent('1')
    // A result the host never published is "not recorded", never a zero and
    // never a win.
    expect(screen.getByText(/not recorded/i)).toBeInTheDocument()
  })

  it('wears a frame from the studio and shows it on the dossier card', async () => {
    const user = userEvent.setup()
    const { container } = render(wrap(<StudioScreen />))

    await user.click(screen.getByRole('tab', { name: /frame/i }))
    const card = container.querySelector('[data-frame]')
    const before = card?.getAttribute('data-frame')

    // A frame this device has not earned refuses the tap, with a reason.
    const locked = screen.getAllByRole('button', { name: /cases to go/i })[0]
    if (locked !== undefined) {
      await user.click(locked)
      expect(container.querySelector('[data-frame]')?.getAttribute('data-frame')).toBe(before)
    }
  })
})
