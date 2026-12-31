import {removeStored} from '../../state/storage'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatNumber } from '../../i18n/format'
import { useLanguage } from '../../i18n/useLanguage'
import {
  applyPlayerData,
  buildPlayerData,
  playerDataFilename,
  previewPlayerData,
  saveJsonFile,
  summarisePlayerData,
  type PlayerDataPreview,
  type SaveOutcome,
} from '../../state/dataExport'
import { clearHistory } from '../../state/history'
import { clearInventory, readInventory, resetEquipped } from '../../state/cosmetics'
import { cue } from '../feedback'

/**
 * Local data, stated plainly.
 *
 * There is no account and no cloud, so "backup" would be the wrong word — this is
 * a file the player keeps. The panel therefore does three things and admits a
 * fourth: it exports, it imports after showing exactly what would be merged, it
 * offers scoped resets, and if the platform gives it no way to write a file it
 * says so and puts the JSON on screen to copy instead of showing a receipt for a
 * download that never happened.
 */
export function DataPanel({ onDataChanged }: { onDataChanged: () => void }) {
  const { t } = useTranslation()
  const language = useLanguage()
  const [status, setStatus] = useState('')
  const [manualJson, setManualJson] = useState('')
  const [preview, setPreview] = useState<PlayerDataPreview | null>(null)
  const [replaceIdentity, setReplaceIdentity] = useState(false)
  const [confirmErase, setConfirmErase] = useState(false)
  const fileInput = useRef<HTMLInputElement | null>(null)

  const summary = summarisePlayerData(buildPlayerData())
  const equippedCount = Object.keys(readInventory().equipped).length

  const report = (outcome: SaveOutcome, json: string): void => {
    if (outcome === 'unavailable') {
      setManualJson(json)
      setStatus(t('export_unavailable'))
      return
    }
    setManualJson('')
    setStatus(t('export_saved'))
  }

  return (
    <section className="dg-panel" aria-labelledby="data-heading" data-section="data">
      <h2 className="dg-heading" id="data-heading">
        {t('data_title')}
      </h2>
      <p className="dg-muted">{t('data_intro')}</p>

      <ul className="dg-list">
        <li>{t('data_contains_profile')}</li>
        <li>{t('data_contains_sets', { value: formatNumber(summary.questionSets, language) })}</li>
        <li>{t('data_contains_cases', { value: formatNumber(summary.matchRecords, language) })}</li>
        <li>{t('data_contains_look', { value: formatNumber(equippedCount, language) })}</li>
      </ul>

      <div className="dg-row">
        <button
          type="button"
          className="dg-btn dg-btn--gold"
          onClick={async () => {
            const payload = buildPlayerData()
            const json = JSON.stringify(payload, null, 2)
            report(await saveJsonFile(playerDataFilename(), json), json)
          }}
        >
          {t('data_export')}
        </button>
        <button type="button" className="dg-btn dg-btn--ghost" onClick={() => fileInput.current?.click()}>
          {t('data_import')}
        </button>
        <input
          ref={fileInput}
          id="data-import-file"
          type="file"
          accept="application/json,.json"
          className="dg-visually-hidden"
          aria-label={t('data_import')}
          onChange={async (event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file === undefined) return
            try {
              const parsed: unknown = JSON.parse(await file.text())
              const result = previewPlayerData(parsed)
              setPreview(result)
              setReplaceIdentity(false)
              setStatus(result.valid ? '' : t('import_bad_file'))
            } catch {
              setStatus(t('import_bad_file'))
              cue('error')
            }
          }}
        />
      </div>

      {manualJson === '' ? null : (
        <label className="dg-field-label" htmlFor="data-manual">
          {t('data_manual_label')}
          <textarea
            id="data-manual"
            className="dg-input dg-input--area"
            rows={6}
            readOnly
            value={manualJson}
          />
        </label>
      )}

      {preview === null ? null : (
        <section className="dg-panel dg-panel--tight" aria-labelledby="data-import-heading">
          <h3 className="dg-heading" id="data-import-heading">
            {t('data_import_preview')}
          </h3>
          {preview.valid ? (
            <>
              <p className="dg-muted">
                {t('data_import_counts', {
                  sets: formatNumber(preview.questionSets, language),
                  cases: formatNumber(preview.matchRecords, language),
                  rejected: formatNumber(preview.rejectedSets + preview.rejectedRecords, language),
                })}
              </p>
              <p className="dg-muted">{t('data_import_merge_note')}</p>
              <label className="dg-switch" htmlFor="data-replace-identity">
                <span>{t('data_import_replace')}</span>
                <input
                  id="data-replace-identity"
                  type="checkbox"
                  className="dg-switch__input"
                  checked={replaceIdentity}
                  onChange={(event) => setReplaceIdentity(event.target.checked)}
                />
                <span className="dg-switch__track" aria-hidden="true" />
              </label>
              <div className="dg-row">
                <button
                  type="button"
                  className="dg-btn dg-btn--gold"
                  onClick={() => {
                    const result = applyPlayerData(preview, { replaceIdentity })
                    setPreview(null)
                    onDataChanged()
                    setStatus(
                      t('data_imported', {
                        sets: formatNumber(result.addedSets, language),
                        cases: formatNumber(result.addedRecords, language),
                      }),
                    )
                    cue('success')
                  }}
                >
                  {t('import_apply')}
                </button>
                <button type="button" className="dg-btn dg-btn--ghost" onClick={() => setPreview(null)}>
                  {t('import_discard')}
                </button>
              </div>
            </>
          ) : (
            <div className="dg-row">
              <p className="dg-error-text">{t(`data_import_error_${preview.error ?? 'format'}`)}</p>
              <button type="button" className="dg-btn dg-btn--ghost" onClick={() => setPreview(null)}>
                {t('import_discard')}
              </button>
            </div>
          )}
        </section>
      )}

      <h3 className="dg-heading">{t('data_reset_heading')}</h3>
      <p className="dg-muted">{t('data_reset_note')}</p>
      <div className="dg-row">
        <button
          type="button"
          className="dg-btn dg-btn--ghost"
          onClick={() => {
            resetEquipped(readInventory())
            onDataChanged()
            setStatus(t('data_reset_look_done'))
          }}
        >
          {t('data_reset_look')}
        </button>
        <button
          type="button"
          className="dg-btn dg-btn--ghost"
          onClick={() => {
            clearHistory()
            onDataChanged()
            setStatus(t('data_reset_history_done'))
          }}
        >
          {t('data_reset_history')}
        </button>
      </div>

      {confirmErase ? (
        <div className="dg-panel dg-panel--tight">
          <p className="dg-error-text">{t('data_erase_confirm_text')}</p>
          <div className="dg-row">
            <button
              type="button"
              className="dg-btn dg-btn--danger"
              onClick={() => {
                clearHistory()
                clearInventory()
                removeStored('dg:campaign:1')
                onDataChanged()
                setConfirmErase(false)
                setStatus(t('data_erase_done'))
                cue('success')
              }}
            >
              {t('data_erase_yes')}
            </button>
            <button type="button" className="dg-btn dg-btn--ghost" onClick={() => setConfirmErase(false)}>
              {t('btn_cancel')}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="dg-btn dg-btn--danger" onClick={() => setConfirmErase(true)}>
          {t('data_erase')}
        </button>
      )}

      <p className="dg-muted" role="status">
        {status}
      </p>
    </section>
  )
}
