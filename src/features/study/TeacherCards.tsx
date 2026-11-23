import { Inbox, TrendingUp } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { parseWordId } from '@/core/quran/types'
import { formatDuration } from '@/core/study/homework'
import { errorMessage } from '@/features/auth/errors'
import { Choice } from '@/features/ui/Choice'
import { Notice } from '@/features/ui/PageShell'
import { useQuery } from '@/lib/query'
import { classOverview, homeworkInbox } from '@/services/study'
import { ErrorBars } from './HistoryCard'
import { dateFmt, usePortionLabel } from './shared'

/** Espace prof : devoirs envoyés qui attendent une correction. */
export function InboxCard() {
  const { t } = useTranslation('study')
  const inbox = useQuery('inbox', homeworkInbox)
  const label = usePortionLabel()
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Inbox className="size-5 text-green-deep" /> {t('inbox.title')}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {inbox.status === 'error' && <Notice tone="error">{errorMessage(t, inbox.error)}</Notice>}
        {inbox.status === 'ready' && inbox.value.length === 0 && <p className="text-sm text-muted-foreground">{t('inbox.none')}</p>}
        {inbox.status === 'ready' && (
          <ul className="flex flex-col divide-y divide-border">
            {inbox.value.map((i) => (
              <li key={i.submission_id}>
                <Link to={`/devoir/${i.homework_id}`} className="block rounded-md px-1 py-2 hover:bg-muted">
                  <p className="font-medium">{t('inbox.item', { name: i.student_name, portion: label({ surah: i.surah, from: i.from_ayah, to: i.to_ayah }) })}</p>
                  <p className="text-xs text-muted-foreground">
                    {t('inbox.submitted', { date: dateFmt.format(new Date(i.submitted_at)), duration: formatDuration(i.duration_ms) })}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

/** Page de classe : progression du groupe et erreurs fréquentes sur la période (5.9). */
export function ClassOverviewCard({ classId }: { classId: string }) {
  const { t } = useTranslation('study')
  const [days, setDays] = useState('30')
  const overview = useQuery(`overview:${classId}:${days}`, () => classOverview(classId, Number(days)))
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <TrendingUp className="size-5 text-green-deep" /> {t('overview.title')}
        </CardTitle>
        <CardDescription>{t('overview.hint')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        <Choice
          value={days}
          onChange={setDays}
          options={['7', '30', '90'].map((d) => ({ value: d, label: t('overview.period', { days: d }) }))}
        />
        {overview.status === 'error' && <Notice tone="error">{errorMessage(t, overview.error)}</Notice>}
        {overview.status === 'ready' && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-start">
                <thead className="text-xs text-muted-foreground">
                  <tr>
                    <th className="py-1 text-start font-medium">{t('overview.student')}</th>
                    <th className="px-2 text-end font-medium">{t('overview.acquired')}</th>
                    <th className="px-2 text-end font-medium">{t('overview.learning')}</th>
                    <th className="px-2 text-end font-medium">{t('overview.review')}</th>
                    <th className="px-2 text-end font-medium">{t('overview.pending')}</th>
                    <th className="px-2 text-end font-medium">{t('overview.errors')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {overview.value.students.map((s) => (
                    <tr key={s.student_id}>
                      <td className="py-1.5">
                        <Link to={`/prof/eleve/${s.student_id}`} className="font-medium hover:underline">
                          {s.display_name}
                        </Link>
                      </td>
                      <td className="px-2 text-end tabular-nums">{s.acquired}</td>
                      <td className="px-2 text-end tabular-nums">{s.learning}</td>
                      <td className="px-2 text-end tabular-nums">{s.review}</td>
                      <td className="px-2 text-end tabular-nums">{s.homework_pending}</td>
                      <td className="px-2 text-end tabular-nums">{s.errors}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">{t('overview.byType')}</p>
                <ErrorBars rows={overview.value.by_type} empty={t('overview.none')} />
              </div>
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">{t('overview.byWord')}</p>
                {overview.value.by_word.length === 0 ? (
                  <p className="text-muted-foreground">{t('overview.none')}</p>
                ) : (
                  <ul className="flex flex-col gap-0.5">
                    {overview.value.by_word.map((w) => {
                      const p = parseWordId(w.word)
                      return (
                        <li key={w.word} className="flex justify-between gap-2">
                          <span>
                            {p.surah}:{p.verse} ({p.position})
                          </span>
                          <span className="text-muted-foreground tabular-nums">
                            {w.count} · {t('overview.students', { count: w.students })}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
