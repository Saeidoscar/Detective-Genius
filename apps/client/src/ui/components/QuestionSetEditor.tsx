import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatNumber } from '../../i18n/format'
import { useLanguage } from '../../i18n/useLanguage'
import {
  createSet,
  deleteSet,
  duplicateSet,
  exportSets,
  importSets,
  isUsableSet,
  presetQuestions,
  QUESTION_MAX_LENGTH,
  QUESTIONS_PER_SET,
  replaceSet,
  setLabel,
  validateSet,
  withName,
  withQuestion,
  type QuestionSet,
} from '../../state/questionSets'
import { saveJsonFile } from '../../state/dataExport'
import type { Profile } from '../../state/profile'
import { suggestedQuestions } from '../../state/suggestedQuestions'
import { ChoiceDrawer } from './ChoiceDrawer'
import { cue } from '../feedback'

/**
 * The question archive.
 *
 * A player writes three questions before every case, and the same three rarely
 * suit two tables. This is where the good ones live: named sets, one marked as
 * the default that the authoring screen prefills from, duplicates for a variation
 * on a theme, and archive for the set that belongs to a group you no longer play
 * with.
 *
 * The count is not negotiable and the screen says so: a set has three positions
 * because a detective answers three questions, and the host rejects anything
 * else. Empty slots, duplicates and over-long lines are shown as problems before
 * the set is ever offered, and nothing here submits anything — the match screen
 * still does that, through the same host intent it always used.
 */
export function QuestionSetEditor({
  profile,
  onChange,
}: {
  profile: Profile
  onChange: (next: Profile) => void
}) {
  const { t } = useTranslation()
  const language = useLanguage()
  const [draft, setDraft] = useState<QuestionSet | null>(null)
  const [status, setStatus] = useState<string>('')
  const [importPreview, setImportPreview] = useState<readonly QuestionSet[] | null>(null)
  const [importCounts, setImportCounts] = useState<{ rejected: number; duplicates: number } | null>(
    null,
  )
  const fileInput = useRef<HTMLInputElement | null>(null)

  const suggestions = suggestedQuestions(t)
  const sets = profile.questionSets
  const commit = (nextSets: readonly QuestionSet[], defaultId = profile.defaultQuestionSetId): void => {
    const repaired = nextSets.some((set) => set.id === defaultId) ? defaultId : nextSets[0]?.id ?? defaultId
    onChange({ ...profile, questionSets: nextSets, defaultQuestionSetId: repaired })
  }

  const startEdit = (set: QuestionSet): void => {
    setDraft({ ...set, questions: presetQuestions(set) })
    setStatus('')
  }

  const saveDraft = (): void => {
    if (draft === null) return
    const problems = validateSet(draft)
    if (problems.length > 0) {
      setStatus(t('qset_not_ready'))
      cue('error')
      return
    }
    commit(replaceSet(sets, draft))
    setDraft(null)
    setStatus(t('qset_saved'))
    cue('success')
  }

  const problems = draft === null ? [] : validateSet(draft)

  return (
    <section className="dg-panel" aria-labelledby="qset-heading">
      <div className="dg-row">
        <h2 className="dg-heading" id="qset-heading">
          {t('qset_title')}
        </h2>
        <div className="dg-spacer" />
        <button
          type="button"
          className="dg-btn"
          onClick={() => {
            const created = createSet(t('qset_new_name'))
            commit([...sets, created])
            startEdit(created)
          }}
        >
          {t('qset_create')}
        </button>
      </div>

      <p className="dg-muted">{t('qset_intro')}</p>

      {draft === null ? (
        <ul className="dg-list">
          {sets.map((set) => {
            const isDefault = set.id === profile.defaultQuestionSetId
            const usable = isUsableSet(set)
            return (
              <li key={set.id} className="dg-panel dg-panel--tight" data-set={set.id}>
                <div className="dg-row">
                  <strong>{setLabel(set, t)}</strong>
                  {isDefault ? <span className="dg-tag dg-tag--gold">{t('qset_default_badge')}</span> : null}
                  {set.archived ? <span className="dg-tag">{t('qset_archived_badge')}</span> : null}
                  <div className="dg-spacer" />
                  {usable ? null : <span className="dg-tag dg-tag--danger">{t('qset_incomplete')}</span>}
                </div>

                <ol className="dg-qset-preview">
                  {presetQuestions(set).map((question, index) => (
                    <li key={index} className={question.trim() === '' ? 'dg-muted' : ''}>
                      {question.trim() === '' ? t('qset_empty_slot') : question}
                    </li>
                  ))}
                </ol>

                <div className="dg-row">
                  <button type="button" className="dg-btn dg-btn--ghost" onClick={() => startEdit(set)}>
                    {t('qset_edit')}
                  </button>
                  <button
                    type="button"
                    className="dg-btn dg-btn--ghost"
                    onClick={() => {
                      const copy = duplicateSet(set, `${setLabel(set, t)} · ${t('qset_copy_suffix')}`)
                      commit([...sets, copy])
                      cue('tap')
                    }}
                  >
                    {t('qset_duplicate')}
                  </button>
                  <button
                    type="button"
                    className="dg-btn dg-btn--ghost"
                    aria-pressed={isDefault}
                    disabled={isDefault || set.archived}
                    onClick={() => {
                      commit(sets, set.id)
                      cue('tap')
                    }}
                  >
                    {t('qset_make_default')}
                  </button>
                  <button
                    type="button"
                    className="dg-btn dg-btn--ghost"
                    onClick={() => {
                      commit(replaceSet(sets, { ...set, archived: !set.archived }))
                      cue('tap')
                    }}
                  >
                    {set.archived ? t('qset_unarchive') : t('qset_archive')}
                  </button>
                  <button
                    type="button"
                    className="dg-btn dg-btn--ghost"
                    disabled={sets.length <= 1}
                    onClick={() => {
                      const result = deleteSet(sets, set.id)
                      if (!result.removed) {
                        setStatus(t('qset_keep_one'))
                        return
                      }
                      commit(result.sets)
                      cue('tap')
                    }}
                  >
                    {t('qset_delete')}
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <section className="dg-panel" aria-labelledby="qset-editor-heading">
          <h3 className="dg-heading" id="qset-editor-heading">
            {t('qset_editor_title')}
          </h3>
          <label className="dg-field-label" htmlFor="qset-name">
            {t('qset_name_label')}
            <input
              id="qset-name"
              className="dg-input"
              value={draft.name}
              maxLength={60}
              placeholder={t('qset_name_placeholder')}
              onChange={(event) => setDraft(withName(draft, event.target.value))}
            />
          </label>

          {Array.from({ length: QUESTIONS_PER_SET }, (_, index) => {
            const value = draft.questions[index] ?? ''
            const problem = problems.find((entry) => entry.index === index)
            return (
              <div className="dg-field" key={index}>
                <label className="dg-field-label" htmlFor={`qset-q-${index}`}>
                  {t('v2_question_n', { n: index + 1 })}
                  <textarea
                    id={`qset-q-${index}`}
                    className="dg-input dg-input--area"
                    value={value}
                    maxLength={QUESTION_MAX_LENGTH}
                    rows={2}
                    onChange={(event) => setDraft(withQuestion(draft, index, event.target.value))}
                  />
                  <span className="dg-counter">
                    {
                      t('qset_counter', {
                        used: formatNumber(value.length, language),
                        max: formatNumber(QUESTION_MAX_LENGTH, language),
                      })
                    }
                  </span>
                  {problem === undefined ? null : (
                    <span className="dg-error-text">{t(`qset_problem_${problem.kind}`)}</span>
                  )}
                </label>
                <ChoiceDrawer
                  className="dg-choice--suggest"
                  label={t('suggest_for_slot', { n: index + 1 })}
                  triggerLabel={t('suggest_for_slot', { n: index + 1 })}
                  value=""
                  placeholder={t('suggest_button')}
                  options={suggestions.map((question, at) => ({
                    value: String(at),
                    label: question,
                  }))}
                  onChange={(chosen) => {
                    const picked = suggestions[Number(chosen)]
                    if (picked === undefined) return
                    setDraft(withQuestion(draft, index, picked.slice(0, QUESTION_MAX_LENGTH)))
                  }}
                />
              </div>
            )
          })}

          <div className="dg-row">
            <button type="button" className="dg-btn dg-btn--gold" onClick={saveDraft}>
              {t('qset_save')}
            </button>
            <button
              type="button"
              className="dg-btn dg-btn--ghost"
              onClick={() => {
                setDraft(null)
                setStatus('')
              }}
            >
              {t('btn_cancel')}
            </button>
          </div>
        </section>
      )}

      <p className="dg-muted" role="status">
        {status}
      </p>

      <div className="dg-row">
        <button
          type="button"
          className="dg-btn dg-btn--ghost"
          onClick={async () => {
            const payload = exportSets(sets)
            const outcome = await saveJsonFile(
              'detective-genius-question-sets.json',
              JSON.stringify(payload, null, 2),
            )
            setStatus(
              outcome === 'unavailable'
                ? t('export_unavailable')
                : t('qset_export_done', { value: payload.sets.length }),
            )
          }}
        >
          {t('qset_export')}
        </button>
        <button
          type="button"
          className="dg-btn dg-btn--ghost"
          onClick={() => fileInput.current?.click()}
        >
          {t('qset_import')}
        </button>
        <input
          ref={fileInput}
          id="qset-import-file"
          type="file"
          accept="application/json,.json"
          className="dg-visually-hidden"
          aria-label={t('qset_import')}
          onChange={async (event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file === undefined) return
            try {
              const parsed: unknown = JSON.parse(await file.text())
              const result = importSets(parsed, sets)
              setImportCounts({ rejected: result.rejected.length, duplicates: result.duplicates })
              setImportPreview(result.sets)
              if (result.sets.length === 0) {
                setStatus(t('qset_import_none'))
              }
            } catch {
              setStatus(t('import_bad_file'))
              cue('error')
            }
          }}
        />
      </div>

      {importPreview === null ? null : (
        <section className="dg-panel dg-panel--tight" aria-labelledby="qset-import-heading">
          <h3 className="dg-heading" id="qset-import-heading">
            {t('qset_import_preview')}
          </h3>
          <p className="dg-muted">
            {t('qset_import_counts', {
              accepted: importPreview.length,
              rejected: importCounts?.rejected ?? 0,
              duplicates: importCounts?.duplicates ?? 0,
            })}
          </p>
          <ul className="dg-list">
            {importPreview.map((entry) => (
              <li key={entry.id}>
                <strong>{setLabel(entry, t)}</strong>
                <ol className="dg-qset-preview">
                  {presetQuestions(entry).map((question, position) => (
                    <li key={position}>{question.trim() === '' ? '—' : question}</li>
                  ))}
                </ol>
              </li>
            ))}
          </ul>
          <div className="dg-row">
            <button
              type="button"
              className="dg-btn dg-btn--gold"
              onClick={() => {
                // The sets were parsed and validated when the file was read; this
                // is the confirmation step, not a second parse.
                const imported = importPreview
                commit([...sets, ...imported])
                setImportPreview(null)
                setImportCounts(null)
                setStatus(t('qset_imported', { value: imported.length }))
                cue('success')
              }}
            >
              {t('import_apply')}
            </button>
            <button
              type="button"
              className="dg-btn dg-btn--ghost"
              onClick={() => {
                setImportPreview(null)
                setImportCounts(null)
              }}
            >
              {t('import_discard')}
            </button>
          </div>
        </section>
      )}
    </section>
  )
}
