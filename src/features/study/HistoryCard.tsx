import { History } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { parseWordId } from '@/core/quran/types'
import { errorMessage } from '@/features/auth/errors'
import { Notice } from '@/features/ui/PageShell'
import { useQuery } from '@/lib/query'
import { studentHistory, type ErrorCount } from '@/services/study'
import { shortDayFmt } from './shared'

/** Historique d'un élève (5.9) : séances, devoirs, corrections par type, dernières erreurs. */
export function HistoryCard({ studentId }: { studentId: string }) {
  const { t } = useTranslation('study')
  const history = useQuery(`history:${studentId}`, () => studentHistory(studentId))
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <History className="size-5 text-green-deep" /> {t('history.title')}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {history.status === 'error' && <Notice tone="error">{errorMessage(t, history.error)}</Notice>}
        {history.status === 'ready' && (
          <>
            <p>
              {t('history.sessions', { count: history.value.sessions })} ·{' '}
              {t('history.homework', {
                submitted: history.value.homework_submitted,
                assigned: history.value.homework_assigned,
                reviewed: history.value.homework_reviewed,
              })}
            </p>
            <div>
              <p className="mb-1 text-xs font-medium text-muted-foreground">{t('history.byType')}</p>
              <ErrorBars rows={history.value.by_type} empty={t('history.none')} />
            </div>
            {history.value.recent.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">{t('history.recent')}</p>
                <ul className="flex flex-col divide-y divide-border">
                  {history.value.recent.map((r, i) => {
                    const w = parseWordId(r.word)
                    return (
                      <li key={i} className="flex flex-wrap items-baseline gap-x-2 py-1.5">
                        <span className="font-medium">{t(`live:errorTypes.${r.error_type}`)}</span>
                        {r.tajweed_rule && <span>— {t(`live:tajweedRules.${r.tajweed_rule}`, { defaultValue: r.tajweed_rule })}</span>}
                        <span className="text-muted-foreground">
                          {w.surah}:{w.verse} · {shortDayFmt.format(new Date(r.created_at))} · {r.source === 'session' ? t('history.fromSession') : t('history.fromHomework')}
                        </span>
                        {r.comment && <span className="w-full text-xs text-muted-foreground">« {r.comment} »</span>}
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}

/** Barres horizontales : nombre d'erreurs par type (et règle de tajwid). */
export function ErrorBars({ rows, empty }: { rows: readonly ErrorCount[]; empty: string }) {
  const { t } = useTranslation('study')
  if (rows.length === 0) return <p className="text-muted-foreground">{empty}</p>
  const max = Math.max(...rows.map((r) => r.count))
  return (
    <ul className="flex flex-col gap-1">
      {rows.map((r, i) => (
        <li key={i} className="grid grid-cols-[minmax(8rem,12rem)_1fr_2rem] items-center gap-2">
          <span className="truncate">
            {t(`live:errorTypes.${r.error_type}`)}
            {r.tajweed_rule && ` — ${t(`live:tajweedRules.${r.tajweed_rule}`, { defaultValue: r.tajweed_rule })}`}
          </span>
          <span className="h-2 rounded-full bg-muted">
            <span className="block h-2 rounded-full bg-[var(--corr-error)]/70" style={{ width: `${(r.count / max) * 100}%` }} />
          </span>
          <span className="text-end tabular-nums">{r.count}</span>
        </li>
      ))}
    </ul>
  )
}
