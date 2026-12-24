import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { APP_VERSION } from '../../config'
import { formatNumber } from '../../i18n/format'
import { useLanguage } from '../../i18n/useLanguage'
import {
  HISTORY_LIMIT,
  exportHistory,
  mergeHistory,
  parseHistoryExport,
  statistics,
  type MatchRecord,
} from '../../state/history'
import { historyFilename, saveJsonFile } from '../../state/dataExport'
import { cue } from '../feedback'

/** Persian numerals read right when the locale is asked for 'fa', not 'fa-IR-u-nu-latn'. */
function dateLabel(language: 'fa' | 'en', at: number): string {
  if (at <= 0) return '—'
  try {
    return new Intl.DateTimeFormat(language === 'fa' ? 'fa-IR' : 'en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(at))
  } catch {
    return new Date(at).toISOString()
  }
}

function durationLabel(language: 'fa' | 'en', ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60000))
  return `${formatNumber(minutes, language)} ${language === 'fa' ? 'دقیقه' : 'min'}`
}

/**
 * The detective's archive: what actually happened, not a trophy shelf.
 *
 * Every number on this screen is derived from records this device wrote when a
 * host said a match was over, and every field a record may be missing is shown as
 * "not recorded" instead of as a zero. That is why the cards are plain: a case
 * card that invents a duration or a player count reads better for one second and
 * is a lie forever after.
 *
 * Export is the escape hatch the old 50-line cap never had: a player can take the
 * file away before retention trims anything, and an import can only *add*
 * records, never overwrite a local one.
 */
export function HistoryArchive({
  records,
  onChange,
}: {
  records: readonly MatchRecord[]
  onChange: (records: readonly MatchRecord[]) => void
}) {
  const { t } = useTranslation()
  const language = useLanguage()
  const [filter, setFilter] = useState<'all' | 'win' | 'loss'>('all')
  const [openId, setOpenId] = useState<string | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const [status, setStatus] = useState('')
  const [pending, setPending] = useState<{
    records: readonly MatchRecord[]
    rejected: number
    duplicates: number
  } | null>(null)
  const fileInput = useRef<HTMLInputElement | null>(null)

  const stats = statistics(records)
  const visible = records.filter((record) => filter === 'all' || record.outcome === filter)

  return (
    <section className="dg-panel" aria-labelledby="archive-heading">
      <h2 className="dg-heading" id="archive-heading">
        {t('archive_title')}
      </h2>
      <p className="dg-muted">{t('archive_intro')}</p>

      <dl className="dg-stats dg-stats--grid">
        <div>
          <dt>{t('ui_games')}</dt>
          <dd data-testid="archive-games">{formatNumber(stats.games, language)}</dd>
        </div>
        <div>
          <dt>{t('ui_wins')}</dt>
          <dd data-testid="archive-wins">{formatNumber(stats.wins, language)}</dd>
        </div>
        <div>
          <dt>{t('archive_losses')}</dt>
          <dd data-testid="archive-losses">{formatNumber(stats.losses, language)}</dd>
        </div>
        <div>
          <dt>{t('ui_win_rate')}</dt>
          <dd>{formatNumber(stats.winRate, language)}%</dd>
        </div>
        <div>
          <dt>{t('archive_streak_now')}</dt>
          <dd>{formatNumber(stats.currentStreak, language)}</dd>
        </div>
        <div>
          <dt>{t('archive_streak_best')}</dt>
          <dd>{formatNumber(stats.bestStreak, language)}</dd>
        </div>
        <div>
          <dt>{t('archive_mode_lan')}</dt>
          <dd>{formatNumber(stats.byMode.lan, language)}</dd>
        </div>
        <div>
          <dt>{t('archive_mode_local')}</dt>
          <dd>{formatNumber(stats.byMode['pass-and-play'], language)}</dd>
        </div>
        <div>
          <dt>{t('archive_average_case')}</dt>
          <dd>
            {stats.averageDurationMs === null
              ? t('archive_not_recorded')
              : durationLabel(language, stats.averageDurationMs)}
          </dd>
        </div>
      </dl>

      {stats.unknown > 0 ? (
        <p className="dg-muted">{t('archive_unknown_count', { value: formatNumber(stats.unknown, language) })}</p>
      ) : null}
      <p className="dg-muted">{t('archive_retention', { limit: formatNumber(HISTORY_LIMIT, language) })}</p>

      <div className="dg-row" role="tablist" aria-label={t('archive_filter_label')}>
        {(['all', 'win', 'loss'] as const).map((entry) => (
          <button
            key={entry}
            type="button"
            role="tab"
            aria-selected={filter === entry}
            className={filter === entry ? 'dg-btn dg-btn--gold' : 'dg-btn dg-btn--ghost'}
            onClick={() => setFilter(entry)}
          >
            {t(`archive_filter_${entry}`)}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="dg-muted">{t('archive_empty')}</p>
      ) : (
        <ul className="dg-list">
          {visible.map((record) => {
            const open = openId === record.matchId
            return (
              <li key={record.matchId} className="dg-panel dg-panel--tight" data-match={record.matchId}>
                <div className="dg-row">
                  <span className={`dg-tag ${record.outcome === 'win' ? 'dg-tag--gold' : 'dg-tag--danger'}`}>
                    {record.outcome === 'win' ? t('archive_won') : t('archive_lost')}
                  </span>
                  <strong>{dateLabel(language, record.finishedAt)}</strong>
                  {record.roomPin === null ? null : (
                    <span className="dg-muted">{t('archive_pin', { pin: record.roomPin })}</span>
                  )}
                  {record.imported ? <span className="dg-tag">{t('archive_imported_badge')}</span> : null}
                  <div className="dg-spacer" />
                  <button
                    type="button"
                    className="dg-btn dg-btn--ghost"
                    aria-expanded={open}
                    onClick={() => setOpenId(open ? null : record.matchId)}
                  >
                    {open ? t('archive_hide_detail') : t('archive_show_detail')}
                  </button>
                </div>
                {open ? (
                  <dl className="dg-stats">
                    <div>
                      <dt>{t('archive_detail_result')}</dt>
                      <dd>{t(`archive_result_${record.result}`)}</dd>
                    </div>
                    <div>
                      <dt>{t('archive_detail_players')}</dt>
                      <dd>
                        {record.playerCount === null
                          ? t('archive_not_recorded')
                          : formatNumber(record.playerCount, language)}
                      </dd>
                    </div>
                    <div>
                      <dt>{t('archive_detail_mode')}</dt>
                      <dd>
                        {record.gameMode === 'lan'
                          ? t('archive_mode_lan')
                          : record.gameMode === 'pass-and-play'
                            ? t('archive_mode_local')
                            : t('archive_not_recorded')}
                      </dd>
                    </div>
                    <div>
                      <dt>{t('archive_detail_duration')}</dt>
                      <dd>
                        {record.durationMs === null
                          ? t('archive_not_recorded')
                          : durationLabel(language, record.durationMs)}
                      </dd>
                    </div>
                    <div>
                      <dt>{t('archive_detail_identity')}</dt>
                      <dd>
                        {record.nickname === null
                          ? t('archive_not_recorded')
                          : t('archive_detail_identity_value', { name: record.nickname })}
                      </dd>
                    </div>
                  </dl>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}

      <div className="dg-row">
        <button
          type="button"
          className="dg-btn dg-btn--ghost"
          onClick={async () => {
            const payload = exportHistory(records, APP_VERSION)
            const outcome = await saveJsonFile(historyFilename(), JSON.stringify(payload, null, 2))
            setStatus(
              outcome === 'unavailable'
                ? t('export_unavailable')
                : t('archive_export_done', { value: formatNumber(payload.records.length, language) }),
            )
          }}
        >
          {t('archive_export')}
        </button>
        <button type="button" className="dg-btn dg-btn--ghost" onClick={() => fileInput.current?.click()}>
          {t('archive_import')}
        </button>
        <input
          ref={fileInput}
          id="archive-import-file"
          type="file"
          accept="application/json,.json"
          className="dg-visually-hidden"
          aria-label={t('archive_import')}
          onChange={async (event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file === undefined) return
            try {
              const parsed: unknown = JSON.parse(await file.text())
              const result = parseHistoryExport(parsed, records)
              setPending({
                records: result.records,
                rejected: result.rejected,
                duplicates: result.duplicates,
              })
              if (result.records.length === 0) setStatus(t('archive_import_none'))
            } catch {
              setStatus(t('import_bad_file'))
              cue('error')
            }
          }}
        />
        {confirmClear ? (
          <>
            <button
              type="button"
              className="dg-btn dg-btn--danger"
              onClick={() => {
                onChange([])
                setConfirmClear(false)
                setStatus(t('archive_cleared'))
                cue('success')
              }}
            >
              {t('archive_clear_confirm')}
            </button>
            <button type="button" className="dg-btn dg-btn--ghost" onClick={() => setConfirmClear(false)}>
              {t('btn_cancel')}
            </button>
          </>
        ) : (
          <button
            type="button"
            className="dg-btn dg-btn--ghost"
            disabled={records.length === 0}
            onClick={() => setConfirmClear(true)}
          >
            {t('archive_clear')}
          </button>
        )}
      </div>

      {pending === null ? null : (
        <section className="dg-panel dg-panel--tight" aria-labelledby="archive-import-heading">
          <h3 className="dg-heading" id="archive-import-heading">
            {t('archive_import_preview')}
          </h3>
          <p className="dg-muted">
            {t('archive_import_counts', {
              ready: formatNumber(pending.records.length, language),
              rejected: formatNumber(pending.rejected, language),
              duplicates: formatNumber(pending.duplicates, language),
            })}
          </p>
          <div className="dg-row">
            <button
              type="button"
              className="dg-btn dg-btn--gold"
              onClick={() => {
                const merged = mergeHistory(records, pending.records)
                onChange(merged.records)
                setPending(null)
                setStatus(t('archive_imported', { value: formatNumber(merged.added, language) }))
                cue('success')
              }}
            >
              {t('import_apply')}
            </button>
            <button type="button" className="dg-btn dg-btn--ghost" onClick={() => setPending(null)}>
              {t('import_discard')}
            </button>
          </div>
        </section>
      )}

      <p className="dg-muted" role="status">
        {status}
      </p>
    </section>
  )
}
