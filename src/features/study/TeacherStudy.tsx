import { ClipboardCopy, Mic, Plus, Sparkles, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import {
  addDays,
  isValidPortion,
  suggestManzil,
  suggestSabaq,
  suggestSabqi,
  totalVerses,
  weekStart,
  type PlanPart,
  type Portion,
} from '@/core/study/plan'
import { errorMessage } from '@/features/auth/errors'
import { Choice } from '@/features/ui/Choice'
import { Field, inputClass, Notice } from '@/features/ui/PageShell'
import { useQuery } from '@/lib/query'
import {
  assignHomework,
  deletePlan,
  getPlan,
  listHomework,
  progressWithDates,
  recentPlans,
  savePlan,
  type StudyPlan,
} from '@/services/study'
import { HistoryCard } from './HistoryCard'
import { parseIsoDate, PortionPicker, shortDayFmt, useMeta, usePortionLabel } from './shared'
import { HomeworkList } from './StudentSpacePage'
import { WeekPlanView } from './WeekPlan'

/** Côté prof, sur la page d'un élève : plan de la semaine, devoirs audio, historique. */
export function TeacherStudySection({ studentId }: { studentId: string }) {
  return (
    <>
      <div className="grid items-start gap-4 lg:grid-cols-[1.4fr_1fr]">
        <PlanEditorCard studentId={studentId} />
        <div className="flex flex-col gap-4">
          <HomeworkCard studentId={studentId} />
          <HistoryCard studentId={studentId} />
        </div>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- plan de la semaine

function PlanEditorCard({ studentId }: { studentId: string }) {
  const { t } = useTranslation('study')
  const thisWeek = weekStart(new Date())
  const [week, setWeek] = useState(thisWeek)
  const plan = useQuery(`plan:${studentId}:${week}`, () => getPlan(studentId, week))
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('editor.title')}</CardTitle>
        <CardDescription>{t('editor.hint')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Choice
          value={week}
          onChange={setWeek}
          options={[
            { value: thisWeek, label: `${t('editor.thisWeek')} (${shortDayFmt.format(parseIsoDate(thisWeek))})` },
            { value: addDays(thisWeek, 7), label: `${t('editor.nextWeek')} (${shortDayFmt.format(parseIsoDate(addDays(thisWeek, 7)))})` },
          ]}
        />
        {plan.status === 'error' && <Notice tone="error">{errorMessage(t, plan.error)}</Notice>}
        {plan.status === 'ready' && <PlanForm key={week} studentId={studentId} week={week} plan={plan.value} />}
      </CardContent>
    </Card>
  )
}

function PlanForm({ studentId, week, plan }: { studentId: string; week: string; plan: StudyPlan | null }) {
  const { t } = useTranslation('study')
  const meta = useMeta()
  const progress = useQuery(`progress-dates:${studentId}`, () => progressWithDates(studentId))
  const previous = useQuery(plan ? null : `plan:${studentId}:recent`, () => recentPlans(studentId))
  const [days, setDays] = useState(plan?.days ?? 5)
  const [parts, setParts] = useState<Record<PlanPart, Portion[]>>({
    sabaq: plan?.sabaq ?? [],
    sabqi: plan?.sabqi ?? [],
    manzil: plan?.manzil ?? [],
  })
  const [note, setNote] = useState(plan?.note ?? '')
  const [msg, setMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const rows = progress.status === 'ready' ? progress.value : []
  const counts = meta?.map((m) => m.verses) ?? []
  const suggest = (part: PlanPart) => {
    const next =
      part === 'sabaq'
        ? suggestSabaq(rows, counts, 5)
        : part === 'sabqi'
          ? suggestSabqi(rows, { exclude: parts.sabaq, budget: 20, now: new Date() })
          : suggestManzil(rows, { exclude: [...parts.sabaq, ...parts.sabqi], budget: 30 })
    setParts((p) => ({ ...p, [part]: next }))
  }
  const last = previous.status === 'ready' ? previous.value.find((p) => p.week_start < week) : undefined
  const valid = (['sabaq', 'sabqi', 'manzil'] as const).every((k) => parts[k].every((p) => isValidPortion(p, counts[p.surah - 1])))

  const save = async () => {
    setBusy(true)
    setMsg(null)
    try {
      await savePlan({ student_id: studentId, week_start: week, days, ...parts, note: note.trim() || null })
      setMsg({ tone: 'success', text: t('editor.saved') })
    } catch (e) {
      setMsg({ tone: 'error', text: errorMessage(t, e) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {!plan && last && (
        <Button
          variant="outline"
          size="sm"
          className="self-start"
          onClick={() => {
            setDays(last.days)
            setParts({ sabaq: last.sabaq, sabqi: last.sabqi, manzil: last.manzil })
          }}
        >
          <ClipboardCopy /> {t('editor.copyLast')}
        </Button>
      )}
      <Field label={t('editor.days')} htmlFor="plan-days">
        <Select value={String(days)} onValueChange={(v) => setDays(Number(v))}>
          <SelectTrigger id="plan-days" className="w-24">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <SelectItem key={n} value={String(n)}>
                {n}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {(['sabaq', 'sabqi', 'manzil'] as const).map((part) => (
        <PortionList
          key={part}
          part={part}
          days={days}
          value={parts[part]}
          onChange={(list) => setParts((p) => ({ ...p, [part]: list }))}
          onSuggest={() => suggest(part)}
        />
      ))}
      <Field label={t('editor.note')} htmlFor="plan-note">
        <Textarea id="plan-note" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button size="touch" onClick={save} disabled={busy || !valid}>
          {t('editor.save')}
        </Button>
        {plan && (
          <Button
            variant="ghost"
            size="touch"
            className="ms-auto text-destructive"
            onClick={() => {
              if (confirm(t('editor.deleteConfirm'))) void deletePlan(plan.id, studentId).catch((e: unknown) => setMsg({ tone: 'error', text: errorMessage(t, e) }))
            }}
          >
            <Trash2 /> {t('editor.delete')}
          </Button>
        )}
      </div>
      {plan && (
        <div className="border-t border-border pt-3">
          <p className="mb-2 text-sm font-semibold">{t('editor.preview')}</p>
          <WeekPlanView plan={plan} editable={false} />
        </div>
      )}
    </div>
  )
}

function PortionList({
  part,
  days,
  value,
  onChange,
  onSuggest,
}: {
  part: PlanPart
  days: number
  value: Portion[]
  onChange: (list: Portion[]) => void
  onSuggest: () => void
}) {
  const { t } = useTranslation('study')
  const n = totalVerses(value)
  const perDay = part === 'sabqi' ? n : Math.ceil(n / Math.max(1, days))
  return (
    <section className="flex flex-col gap-2 rounded-lg border border-border p-3" aria-label={t(`plan.parts.${part}`)}>
      <div className="flex flex-wrap items-baseline gap-2">
        <h3 className="font-semibold">{t(`plan.parts.${part}`)}</h3>
        <span className="text-xs text-muted-foreground">{t(`plan.partHints.${part}`)}</span>
        <span className="ms-auto text-xs text-muted-foreground">
          {t('editor.verses', { count: n })}
          {n > 0 && ` · ${t('editor.perDay', { count: perDay })}`}
        </span>
      </div>
      {value.length === 0 && <p className="text-sm text-muted-foreground">{t('editor.empty')}</p>}
      {value.map((p, i) => (
        <div key={i} className="flex items-start gap-1">
          <PortionPicker idPrefix={`${part}-${i}`} value={p} onChange={(np) => onChange(value.map((x, j) => (j === i ? np : x)))} />
          <Button variant="ghost" size="icon" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label={t('editor.remove')} title={t('editor.remove')}>
            <Trash2 />
          </Button>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => onChange([...value, value[value.length - 1] ? { ...value[value.length - 1]! } : { surah: 114, from: 1, to: 6 }])} disabled={value.length >= 30}>
          <Plus /> {t('editor.add')}
        </Button>
        <Button variant="ghost" size="sm" onClick={onSuggest} aria-label={t('editor.suggest')} title={t('editor.suggestHint')}>
          <Sparkles /> {t('editor.suggest')}
        </Button>
      </div>
    </section>
  )
}

// ---------------------------------------------------------------- devoirs

function HomeworkCard({ studentId }: { studentId: string }) {
  const { t } = useTranslation('study')
  const homework = useQuery(`homework:${studentId}`, () => listHomework(studentId))
  const label = usePortionLabel()
  const [open, setOpen] = useState(false)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Mic className="size-5 text-green-deep" /> {t('homework.title')}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {!open ? (
          <Button size="touch" className="self-start" onClick={() => setOpen(true)}>
            <Plus /> {t('homework.assign')}
          </Button>
        ) : (
          <AssignForm studentId={studentId} onDone={() => setOpen(false)} />
        )}
        {homework.status === 'error' && <Notice tone="error">{errorMessage(t, homework.error)}</Notice>}
        {homework.status === 'ready' && homework.value.length === 0 && <p className="text-sm text-muted-foreground">{t('homework.none')}</p>}
        {homework.status === 'ready' && <HomeworkList items={homework.value} label={label} />}
      </CardContent>
    </Card>
  )
}

function AssignForm({ studentId, onDone }: { studentId: string; onDone: () => void }) {
  const { t } = useTranslation('study')
  const [portion, setPortion] = useState<Portion>({ surah: 112, from: 1, to: 4 })
  const [showText, setShowText] = useState(false)
  const [instructions, setInstructions] = useState('')
  const [due, setDue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const give = async () => {
    setBusy(true)
    setError(null)
    try {
      await assignHomework({
        student_id: studentId,
        surah: portion.surah,
        from_ayah: portion.from,
        to_ayah: portion.to,
        show_text: showText,
        instructions: instructions.trim() || null,
        due_on: due || null,
      })
      onDone()
    } catch (e) {
      setError(errorMessage(t, e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border p-3">
      <p className="text-sm text-muted-foreground">{t('homework.assignHint')}</p>
      <PortionPicker idPrefix="homework" value={portion} onChange={setPortion} />
      <label className="flex items-center gap-2 text-sm">
        <Switch checked={showText} onCheckedChange={setShowText} /> {t('homework.showText')}
      </label>
      <Field label={t('homework.instructions')} htmlFor="hw-instructions">
        <Input id="hw-instructions" maxLength={1000} value={instructions} onChange={(e) => setInstructions(e.target.value)} className={inputClass} />
      </Field>
      <Field label={t('homework.due')} htmlFor="hw-due">
        <Input id="hw-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} className={`${inputClass} w-48`} />
      </Field>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex gap-2">
        <Button size="touch" onClick={give} disabled={busy}>
          {t('homework.give')}
        </Button>
        <Button variant="ghost" size="touch" onClick={onDone}>
          {t('account:cancel')}
        </Button>
      </div>
    </div>
  )
}
