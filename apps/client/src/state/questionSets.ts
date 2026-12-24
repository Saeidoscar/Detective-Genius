/**
 * The question archive: named sets of exactly three questions.
 *
 * The rule that shaped this file is a game rule and is not this file's to
 * change: a detective writes **three** questions per case, and the host rejects
 * any other count. So a set has three positions, always, and an empty position
 * is a position — not a gap to be closed up. Reordering or compacting them would
 * silently move a question to a different slot on the authoring screen.
 *
 * The archive is held inside the profile record (one dossier, one write), and
 * every operation here is pure: it takes sets, returns sets. Storage and
 * validation of the surrounding profile belong to `state/profile.ts`.
 */

export const QUESTION_MAX_LENGTH = 140
export const QUESTIONS_PER_SET = 3

export interface QuestionSet {
  readonly id: string
  /** A literal name the player typed, or empty when `nameKey` supplies it. */
  readonly name: string
  /** Set for the set V1 shipped (`detective_saved_questions`), so its name
   *  follows the interface language instead of freezing one. */
  readonly nameKey?: string
  readonly questions: readonly string[]
  readonly updatedAt: number
  readonly archived: boolean
}

/** The name a set is shown under, resolved by the caller's `t()`. */
export function setLabel(set: QuestionSet, translate: (key: string) => string): string {
  if (set.nameKey !== undefined) return translate(set.nameKey)
  return set.name.trim() === '' ? translate('qset_untitled') : set.name
}

let counter = 0

function nextId(): string {
  counter += 1
  return `qs-${Date.now().toString(36)}-${counter}`
}

/** Three slots, filled in order, and nothing dropped. */
export function normaliseQuestions(questions: readonly string[]): string[] {
  return Array.from({ length: QUESTIONS_PER_SET }, (_, index) => {
    const value = questions[index]
    return typeof value === 'string' ? value : ''
  })
}

export function createSet(name: string, questions: readonly string[] = []): QuestionSet {
  return {
    id: nextId(),
    name: name.trim().slice(0, 60),
    questions: normaliseQuestions(questions),
    updatedAt: Date.now(),
    archived: false,
  }
}

/** The set every fresh profile starts with — the V1 question bank, renamed. */
export function starterSet(questions: readonly string[] = []): QuestionSet {
  return {
    id: 'qs-starter',
    name: '',
    nameKey: 'qset_starter_name',
    questions: normaliseQuestions(questions),
    updatedAt: Date.now(),
    archived: false,
  }
}

export function withQuestion(set: QuestionSet, index: number, text: string): QuestionSet {
  const questions = normaliseQuestions(set.questions)
  if (index < 0 || index >= QUESTIONS_PER_SET) return set
  questions[index] = text.slice(0, QUESTION_MAX_LENGTH)
  return { ...set, questions, updatedAt: Date.now() }
}

export function withName(set: QuestionSet, name: string): QuestionSet {
  // Renaming a starter set turns it into an ordinary named set: a player who
  // types a name wants that name, in the language they typed it in.
  const { nameKey: _dropped, ...rest } = set
  return { ...rest, name: name.slice(0, 60), updatedAt: Date.now() }
}

export function duplicateSet(set: QuestionSet, name: string): QuestionSet {
  return {
    id: nextId(),
    name: name.trim().slice(0, 60),
    questions: normaliseQuestions(set.questions),
    updatedAt: Date.now(),
    archived: false,
  }
}

export function replaceSet(sets: readonly QuestionSet[], next: QuestionSet): QuestionSet[] {
  return sets.map((set) => (set.id === next.id ? next : set))
}

/**
 * Deleting the last set would leave a match with nowhere to prefill from, so the
 * archive keeps at least one and the caller is told when it refused.
 */
export function deleteSet(
  sets: readonly QuestionSet[],
  id: string,
): { readonly sets: readonly QuestionSet[]; readonly removed: boolean } {
  if (sets.length <= 1) return { sets, removed: false }
  return { sets: sets.filter((set) => set.id !== id), removed: sets.some((set) => set.id === id) }
}

export interface SetProblem {
  readonly index: number
  readonly kind: 'empty' | 'duplicate' | 'too-long'
}

/**
 * What stops a set from being used as a match preset. Reported per slot so the
 * editor can mark the field rather than the whole set.
 */
export function validateSet(set: QuestionSet): readonly SetProblem[] {
  const problems: SetProblem[] = []
  const seen = new Map<string, number>()
  normaliseQuestions(set.questions).forEach((text, index) => {
    const trimmed = text.trim()
    if (trimmed === '') problems.push({ index, kind: 'empty' })
    if (text.length > QUESTION_MAX_LENGTH) problems.push({ index, kind: 'too-long' })
    const key = trimmed.toLocaleLowerCase()
    if (key !== '' && seen.has(key)) problems.push({ index, kind: 'duplicate' })
    if (key !== '') seen.set(key, index)
  })
  return problems
}

export function isUsableSet(set: QuestionSet): boolean {
  return validateSet(set).length === 0
}

/** The questions a match will receive, with the archive's own ordering kept. */
export function presetQuestions(set: QuestionSet): string[] {
  return normaliseQuestions(set.questions)
}

// ---------------------------------------------------------------- portability ---

export const QUESTION_SET_FORMAT = 'detective-genius-question-sets'
export const QUESTION_SET_SCHEMA = 1

export interface QuestionSetExport {
  readonly format: string
  readonly schemaVersion: number
  readonly exportedAt: string
  readonly sets: readonly { readonly name: string; readonly questions: readonly string[] }[]
}

export function exportSets(sets: readonly QuestionSet[], now = new Date()): QuestionSetExport {
  return {
    format: QUESTION_SET_FORMAT,
    schemaVersion: QUESTION_SET_SCHEMA,
    exportedAt: now.toISOString(),
    sets: sets
      .filter((set) => !set.archived)
      .map((set) => ({ name: set.name === '' ? '—' : set.name, questions: normaliseQuestions(set.questions) })),
  }
}

export interface SetImportResult {
  readonly sets: readonly QuestionSet[]
  readonly rejected: readonly string[]
  readonly duplicates: number
}

/**
 * Reads an exported archive. Imported sets are **new** sets — nothing is
 * overwritten and nothing is merged into an existing set, because a question
 * bank is the player's own writing and a silent overwrite would lose it.
 */
export function importSets(
  raw: unknown,
  existing: readonly QuestionSet[],
): SetImportResult {
  const rejected: string[] = []
  if (typeof raw !== 'object' || raw === null) {
    return { sets: [], rejected: ['format'], duplicates: 0 }
  }
  const record = raw as Record<string, unknown>
  if (record.format !== QUESTION_SET_FORMAT) return { sets: [], rejected: ['format'], duplicates: 0 }
  if (record.schemaVersion !== QUESTION_SET_SCHEMA) {
    return { sets: [], rejected: ['schemaVersion'], duplicates: 0 }
  }
  if (!Array.isArray(record.sets)) return { sets: [], rejected: ['sets'], duplicates: 0 }

  const known = new Set(
    existing.map((set) => normaliseQuestions(set.questions).map((text) => text.trim()).join('\u0000')),
  )
  const imported: QuestionSet[] = []
  let duplicates = 0

  record.sets.forEach((entry: unknown, index: number) => {
    if (typeof entry !== 'object' || entry === null) {
      rejected.push(`sets[${index}]`)
      return
    }
    const set = entry as Record<string, unknown>
    const questions = Array.isArray(set.questions) ? set.questions : null
    if (questions === null || questions.some((question) => typeof question !== 'string')) {
      rejected.push(`sets[${index}]`)
      return
    }
    if (questions.length !== QUESTIONS_PER_SET) {
      rejected.push(`sets[${index}]`)
      return
    }
    const name = typeof set.name === 'string' && set.name.trim() !== '—' ? set.name : ''
    const fingerprint = normaliseQuestions(questions as string[])
      .map((text) => text.trim())
      .join('\u0000')
    if (known.has(fingerprint)) {
      duplicates += 1
      return
    }
    known.add(fingerprint)
    imported.push(createSet(name, questions as string[]))
  })

  return { sets: imported, rejected, duplicates }
}
