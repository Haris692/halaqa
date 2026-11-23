import { Play } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Progress } from '@/components/ui/progress'
import { dailyTasks, dayOfWeek, planProgress, trainingLink, type PlanTask } from '@/core/study/plan'
import { errorMessage } from '@/features/auth/errors'
import { Notice } from '@/features/ui/PageShell'
import { useQuery } from '@/lib/query'
import { cn } from '@/lib/utils'
import { planChecks, setCheck, type StudyPlan } from '@/services/study'
import { usePortionLabel } from './shared'

/**
 * Plan de la semaine en sessions quotidiennes. L'élève coche (`editable`) et lance chaque
 * session en un clic dans le mode entraînement ; le prof voit l'avancement.
 */
export function WeekPlanView({ plan, editable }: { plan: StudyPlan; editable: boolean }) {
  const { t } = useTranslation('study')
  const checks = useQuery(`checks:${plan.id}`, () => planChecks(plan.id))
  const tasks = useMemo(() => dailyTasks(plan), [plan])
  const [showAll, setShowAll] = useState(!editable)
  const [error, setError] = useState<string | null>(null)
  const done = checks.status === 'ready' ? checks.value : new Set<string>()
  const progress = planProgress(tasks, done)
  const today = dayOfWeek(plan.week_start, new Date())
  const todayTasks = today !== null ? tasks.filter((x) => x.day === today) : []

  const toggle = async (task: PlanTask, value: boolean) => {
    setError(null)
    try {
      await setCheck(plan.id, task.key, value)
    } catch (e) {
      setError(errorMessage(t, e))
    }
  }

  const days = Array.from({ length: plan.days }, (_, i) => i + 1)
  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="text-sm text-muted-foreground">{t('plan.progress', { checked: progress.checked, total: progress.total })}</p>
        <Progress value={progress.ratio * 100} className="mt-1 h-2" aria-label={t('plan.progress', { checked: progress.checked, total: progress.total })} />
      </div>
      {plan.note && (
        <div className="rounded-lg border border-gold/60 bg-card px-3 py-2 text-sm">
          <p className="text-xs font-medium text-muted-foreground">{t('plan.note')}</p>
          <p className="whitespace-pre-line">{plan.note}</p>
        </div>
      )}
      {editable && today !== null && (
        <section className="flex flex-col gap-2" aria-label={t('plan.today', { day: today, days: plan.days })}>
          <h3 className="text-sm font-semibold">{t('plan.today', { day: today, days: plan.days })}</h3>
          {todayTasks.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('plan.rest')}</p>
          ) : todayTasks.every((x) => done.has(x.key)) ? (
            <Notice tone="success">{t('plan.allDone')}</Notice>
          ) : null}
          <TaskList tasks={todayTasks} done={done} planId={plan.id} editable onToggle={toggle} />
        </section>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      {editable && (
        <Button variant="ghost" size="sm" className="self-start" onClick={() => setShowAll((s) => !s)} aria-expanded={showAll}>
          {t('plan.otherDays')}
        </Button>
      )}
      {showAll &&
        days.map((d) => (
          <section key={d} className="flex flex-col gap-1.5">
            <h3 className={cn('text-sm font-semibold', d === today && 'text-green-deep')}>{t('plan.day', { n: d })}</h3>
            <TaskList tasks={tasks.filter((x) => x.day === d)} done={done} planId={plan.id} editable={editable} onToggle={toggle} />
          </section>
        ))}
    </div>
  )
}

function TaskList({
  tasks,
  done,
  planId,
  editable,
  onToggle,
}: {
  tasks: PlanTask[]
  done: ReadonlySet<string>
  planId: string
  editable: boolean
  onToggle: (task: PlanTask, value: boolean) => void
}) {
  const { t } = useTranslation('study')
  const label = usePortionLabel()
  if (tasks.length === 0) return <p className="text-sm text-muted-foreground">{t('plan.rest')}</p>
  return (
    <ul className="flex flex-col gap-1.5">
      {tasks.map((task) => {
        const isDone = done.has(task.key)
        const text = `${t(`plan.parts.${task.part}`)} · ${label(task.portion)}`
        return (
          <li key={task.key} className={cn('flex items-center gap-2 rounded-lg border border-border px-2 py-1.5', isDone && 'bg-muted/60')}>
            <Checkbox
              checked={isDone}
              disabled={!editable}
              onCheckedChange={(v) => onToggle(task, v === true)}
              aria-label={isDone ? t('plan.markUndone', { label: text }) : t('plan.markDone', { label: text })}
              className="size-6"
            />
            <div className="min-w-0 flex-1">
              <p className={cn('truncate text-sm font-medium', isDone && 'text-muted-foreground line-through')}>
                <Badge variant="secondary" className="me-1.5 align-middle">
                  {t(`plan.parts.${task.part}`)}
                </Badge>
                {label(task.portion)}
              </p>
              <p className="text-xs text-muted-foreground">{t(`plan.partHints.${task.part}`)}</p>
            </div>
            {editable && (
              <Button asChild size="sm" variant={isDone ? 'ghost' : 'default'}>
                <Link to={trainingLink(task, planId)}>
                  <Play /> {isDone ? t('plan.again') : t('plan.start')}
                </Link>
              </Button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
