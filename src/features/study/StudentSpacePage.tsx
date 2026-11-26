import { BarChart3, BookOpenCheck, CalendarDays, Mic, Radio, Users } from 'lucide-react'
import type { TFunction } from 'i18next'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { countsBySurah } from '@/core/progress/progress'
import { homeworkState } from '@/core/study/homework'
import { weekStart, type Portion } from '@/core/study/plan'
import { errorMessage } from '@/features/auth/errors'
import { useAuth } from '@/features/auth/store'
import { LiveBanner } from '@/features/live/LiveBanner'
import { Notice, PageShell } from '@/features/ui/PageShell'
import { useQuery } from '@/lib/query'
import { listClasses, listProgress } from '@/services/accounts'
import { getPlan, listHomework, upcomingSessions, type UpcomingSession } from '@/services/study'
import { DocumentsCard } from '@/features/documents/DocumentsCard'
import { HistoryCard } from './HistoryCard'
import { dayFmt, parseIsoDate, shortDayFmt, useMeta, usePortionLabel } from './shared'
import { WeekPlanView } from './WeekPlan'

const timeFmt = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' })

/** Espace élève : prochains cours, plan du jour, devoirs, progression, historique, classe. */
export function StudentSpacePage() {
  const { t } = useTranslation('study')
  const profile = useAuth((s) => s.profile)!
  return (
    <PageShell title={t('space.title')} wide>
      <div>
        <p className="text-lg font-medium">{t('space.hello', { name: profile.display_name })}</p>
        <p className="text-sm text-muted-foreground">{t('space.intro')}</p>
      </div>
      <LiveBanner />
      <div className="grid items-start gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="flex flex-col gap-4">
          <PlanCard studentId={profile.id} />
          <HomeworkCard studentId={profile.id} />
        </div>
        <div className="flex flex-col gap-4">
          <UpcomingCard />
          <ProgressSummaryCard studentId={profile.id} />
          <MyClassCard />
          <MyDocuments />
        </div>
      </div>
      <HistoryCard studentId={profile.id} />
    </PageShell>
  )
}

function UpcomingCard() {
  const { t } = useTranslation('study')
  const sessions = useQuery('sessions:upcoming', upcomingSessions)
  const label = usePortionLabel()
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarDays className="size-5 text-green-deep" /> {t('upcoming.title')}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {sessions.status === 'error' && <Notice tone="error">{errorMessage(t, sessions.error)}</Notice>}
        {sessions.status === 'ready' && sessions.value.length === 0 && <p className="text-sm text-muted-foreground">{t('upcoming.none')}</p>}
        {sessions.status === 'ready' && (
          <ul className="flex flex-col divide-y divide-border">
            {sessions.value.map((s) => (
              <li key={s.id} className="flex flex-col gap-1 py-2">
                <div className="flex items-center gap-2">
                  <p className="min-w-0 flex-1 truncate font-medium">{s.title || s.classes?.name}</p>
                  {s.status === 'live' ? (
                    <Badge variant="destructive" className="gap-1">
                      <Radio className="size-3" /> {t('upcoming.live')}
                    </Badge>
                  ) : null}
                </div>
                <p className="text-sm text-muted-foreground">
                  {when(t, s)}
                  {s.classes?.name ? ` · ${s.classes.name}` : ''}
                </p>
                {s.passage && <p className="text-sm">{t('upcoming.passage', { passage: label(s.passage) })}</p>}
                {s.tajweed_focus && <p className="text-sm">{t('upcoming.rule', { rule: t(`reader:tajweed.${s.tajweed_focus}`, { defaultValue: s.tajweed_focus }) })}</p>}
                <div className="flex flex-wrap gap-2">
                  {s.status === 'live' && (
                    <Button asChild size="sm">
                      <Link to={`/seance/${s.id}`}>{t('upcoming.join')}</Link>
                    </Button>
                  )}
                  {s.passage && (
                    <Button asChild size="sm" variant="outline">
                      <Link to={prepareLink(s.passage)}>
                        <BookOpenCheck /> {t('upcoming.prepare')}
                      </Link>
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

const prepareLink = (p: Portion) => `/entrainement/sourate/${p.surah}?de=${p.from}&a=${p.to}&n=3`

function when(t: TFunction<'study'>, s: UpcomingSession): string {
  if (s.status === 'live') return t('upcoming.live')
  if (!s.scheduled_at) return t('upcoming.noDate')
  const d = new Date(s.scheduled_at)
  const today = new Date()
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1)
  if (d.toDateString() === today.toDateString()) return t('upcoming.today', { time: timeFmt.format(d) })
  if (d.toDateString() === tomorrow.toDateString()) return t('upcoming.tomorrow', { time: timeFmt.format(d) })
  return `${dayFmt.format(d)} · ${timeFmt.format(d)}`
}

function PlanCard({ studentId }: { studentId: string }) {
  const { t } = useTranslation('study')
  const week = weekStart(new Date())
  const plan = useQuery(`plan:${studentId}:${week}`, () => getPlan(studentId, week))
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('plan.title')}</CardTitle>
        <CardDescription>{t('plan.weekOf', { date: shortDayFmt.format(parseIsoDate(week)) })}</CardDescription>
      </CardHeader>
      <CardContent>
        {plan.status === 'error' && <Notice tone="error">{errorMessage(t, plan.error)}</Notice>}
        {plan.status === 'ready' && !plan.value && <p className="text-sm text-muted-foreground">{t('plan.none')}</p>}
        {plan.status === 'ready' && plan.value && <WeekPlanView plan={plan.value} editable />}
      </CardContent>
    </Card>
  )
}

function HomeworkCard({ studentId }: { studentId: string }) {
  const { t } = useTranslation('study')
  const homework = useQuery(`homework:${studentId}`, () => listHomework(studentId))
  const label = usePortionLabel()
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Mic className="size-5 text-green-deep" /> {t('homework.title')}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {homework.status === 'error' && <Notice tone="error">{errorMessage(t, homework.error)}</Notice>}
        {homework.status === 'ready' && homework.value.length === 0 && <p className="text-sm text-muted-foreground">{t('homework.none')}</p>}
        {homework.status === 'ready' && <HomeworkList items={homework.value} label={label} />}
      </CardContent>
    </Card>
  )
}

export function HomeworkList({
  items,
  label,
}: {
  items: Awaited<ReturnType<typeof listHomework>>
  label: (p: Portion) => string
}) {
  const { t } = useTranslation('study')
  return (
    <ul className="flex flex-col divide-y divide-border">
      {items.map((h) => {
        const state = homeworkState(h.submissions)
        return (
          <li key={h.id}>
            <Link to={`/devoir/${h.id}`} className="flex items-center gap-2 rounded-md px-1 py-2 hover:bg-muted">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{label({ surah: h.surah, from: h.from_ayah, to: h.to_ayah })}</p>
                <p className="text-xs text-muted-foreground">
                  {h.show_text ? t('homework.withText') : t('homework.fromMemory')}
                  {h.due_on && ` · ${t('homework.dueOn', { date: shortDayFmt.format(parseIsoDate(h.due_on)) })}`}
                </p>
              </div>
              <Badge variant={state === 'todo' ? 'default' : state === 'reviewed' ? 'secondary' : 'outline'}>{t(`homework.states.${state}`)}</Badge>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

function ProgressSummaryCard({ studentId }: { studentId: string }) {
  const { t } = useTranslation('study')
  const meta = useMeta()
  const progress = useQuery(`progress:${studentId}`, () => listProgress(studentId))
  const totals = useMemo(() => {
    if (!meta || progress.status !== 'ready') return null
    return countsBySurah(progress.value, meta.map((m) => m.verses)).reduce(
      (acc, c) => ({ acquired: acc.acquired + c.acquired, learning: acc.learning + c.learning, review: acc.review + c.review }),
      { acquired: 0, learning: 0, review: 0 },
    )
  }, [meta, progress])
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <BarChart3 className="size-5 text-green-deep" /> {t('space.progress')}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {totals && <p className="text-sm">{t('space.progressTotals', totals)}</p>}
        <Button asChild variant="outline" size="sm" className="self-start">
          <Link to="/progression">{t('space.progressLink')}</Link>
        </Button>
      </CardContent>
    </Card>
  )
}

function MyClassCard() {
  const { t } = useTranslation('study')
  const classes = useQuery('classes:mine', listClasses)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Users className="size-5 text-green-deep" /> {t('space.myClass')}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {classes.status === 'ready' && classes.value.length === 0 && <p className="text-sm text-muted-foreground">{t('space.noClass')}</p>}
        {classes.status === 'ready' && (
          <ul className="flex flex-col gap-1">
            {classes.value.map((c) => (
              <li key={c.id}>
                <p className="font-medium">{c.name}</p>
                {c.teacher && <p className="text-sm text-muted-foreground">{t('space.teacher', { name: c.teacher.display_name })}</p>}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

/** Documents déposés par le prof, pour chacune de mes classes. */
function MyDocuments() {
  const classes = useQuery('classes:mine', listClasses)
  if (classes.status !== 'ready') return null
  return (
    <>
      {classes.value.map((c) => (
        <DocumentsCard key={c.id} classId={c.id} teacher={false} />
      ))}
    </>
  )
}
