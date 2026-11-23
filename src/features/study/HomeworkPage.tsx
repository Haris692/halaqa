import { Check, CircleStop, Mic, RotateCcw, Send, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ERROR_TYPES, TAJWEED_ERROR_RULES, type ErrorType } from '@/core/live/tools'
import { rangeRows } from '@/core/progress/progress'
import { parseWordId, type WordId } from '@/core/quran/types'
import { formatDuration, timedWordClasses } from '@/core/study/homework'
import { errorMessage } from '@/features/auth/errors'
import { useAuth } from '@/features/auth/store'
import { ReadingView } from '@/features/reader/ReadingView'
import { useSettings } from '@/features/settings/store'
import { Notice, PageShell } from '@/features/ui/PageShell'
import { invalidate, useQuery } from '@/lib/query'
import { useAsync } from '@/lib/useAsync'
import { setVerseStatus } from '@/services/accounts'
import { loadMeta, loadSurah } from '@/services/quran-data'
import {
  addHomeworkCorrection,
  audioUrl,
  completeReview,
  deleteHomeworkCorrection,
  getHomework,
  listHomeworkCorrections,
  reopenReview,
  submitRecording,
  withdrawSubmission,
  type Homework,
  type HomeworkCorrection,
  type Submission,
} from '@/services/study'
import { dateFmt, parseIsoDate, shortDayFmt, usePortionLabel } from './shared'
import { useRecorder } from './useRecorder'

/**
 * Un devoir audio (5.8). L'élève s'enregistre dans le lecteur (texte affiché ou masqué selon la
 * consigne) et l'envoie. Le prof écoute et touche le mot fautif : l'erreur est enregistrée avec
 * son moment dans l'audio. L'élève réécoute ensuite avec les erreurs surlignées au bon moment.
 */
export function HomeworkPage() {
  const { t } = useTranslation('study')
  const { id = '' } = useParams()
  const homework = useQuery(`homework:one:${id}`, () => getHomework(id))
  const label = usePortionLabel()
  if (homework.status === 'loading') return <div className="p-6 text-muted-foreground">{t('common:loading')}</div>
  if (homework.status === 'error' || !homework.value) {
    return (
      <PageShell title={t('homework.title')} back="/eleve">
        <Notice tone="error">{homework.status === 'error' ? errorMessage(t, homework.error) : t('homework.notFound')}</Notice>
      </PageShell>
    )
  }
  const h = homework.value
  return <HomeworkView key={h.id} h={h} title={t('homework.page', { portion: label({ surah: h.surah, from: h.from_ayah, to: h.to_ayah }) })} />
}

function HomeworkView({ h, title }: { h: Homework; title: string }) {
  const { t } = useTranslation('study')
  const profile = useAuth((s) => s.profile)!
  const isStudent = profile.id === h.student_id
  const submissions = useMemo(() => [...h.submissions].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)), [h.submissions])
  const latest = submissions[0] ?? null
  const [redo, setRedo] = useState(false)

  return (
    <PageShell title={title} back={isStudent ? '/eleve' : `/prof/eleve/${h.student_id}`} wide>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span>{h.show_text ? t('homework.withText') : t('homework.fromMemory')}</span>
        {h.due_on && <span>{t('homework.dueOn', { date: shortDayFmt.format(parseIsoDate(h.due_on)) })}</span>}
      </div>
      {h.instructions && <p className="rounded-lg border border-gold/60 bg-card px-3 py-2">{h.instructions}</p>}

      {isStudent && (!latest || redo) && <RecordPanel h={h} onSent={() => setRedo(false)} />}
      {isStudent && latest && !redo && <StudentResult h={h} s={latest} onRedo={() => setRedo(true)} />}
      {!isStudent && !latest && <Notice>{t('homework.notSubmitted')}</Notice>}
      {!isStudent && latest && <TeacherReview h={h} s={latest} />}
    </PageShell>
  )
}

// ---------------------------------------------------------------- texte du devoir

function useHomeworkText(surah: number) {
  return useAsync(() => Promise.all([loadMeta(), loadSurah(surah), loadSurah(1)]), [surah])
}

function HomeworkText({
  h,
  hidden,
  wordClass,
  onWordClick,
}: {
  h: Homework
  hidden: boolean
  wordClass?: (id: WordId) => string | undefined
  onWordClick?: (id: WordId, e: React.MouseEvent) => void
}) {
  const s = useSettings()
  const data = useHomeworkText(h.surah)
  if (data.status !== 'ready') return <p className="text-muted-foreground">…</p>
  const [meta, text, fatiha] = data.value
  return (
    <ReadingView
      meta={meta[h.surah - 1]!}
      text={text}
      basmala={fatiha.verses[0]!.words}
      fontSize={s.fontSize}
      highlight="verse"
      activeVerse={null}
      activeWord={null}
      selectedVerse={null}
      player={null}
      tajweed={s.tajweed}
      mask={hidden ? 'hidden' : 'full'}
      verseRange={[h.from_ayah, h.to_ayah]}
      showHeader={false}
      wordClass={wordClass}
      onWordClick={onWordClick ?? (() => undefined)}
    />
  )
}

// ---------------------------------------------------------------- élève : enregistrer et envoyer

function RecordPanel({ h, onSent }: { h: Homework; onSent: () => void }) {
  const { t } = useTranslation('study')
  const rec = useRecorder()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const send = async () => {
    if (rec.state.status !== 'ready') return
    setBusy(true)
    setError(null)
    try {
      await submitRecording(h, rec.state.blob, rec.state.durationMs)
      rec.reset()
      onSent()
    } catch (e) {
      setError(errorMessage(t, e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <Card className="sticky top-2 z-20">
        <CardContent className="flex flex-wrap items-center gap-2">
          {rec.state.status === 'recording' ? (
            <>
              <span className="flex items-center gap-2 font-medium text-destructive" role="status">
                <span className="size-3 animate-pulse rounded-full bg-destructive" /> {t('homework.recording', { time: formatDuration(rec.elapsed) })}
              </span>
              <Button size="touch" variant="destructive" className="ms-auto" onClick={rec.stop}>
                <CircleStop /> {t('homework.stop')}
              </Button>
            </>
          ) : rec.state.status === 'ready' ? (
            <>
              <audio controls src={rec.state.url} className="h-10 min-w-0 flex-1" aria-label={t('homework.yourRecording')} />
              <Button variant="ghost" size="touch" onClick={rec.reset} disabled={busy}>
                <RotateCcw /> {t('homework.redo')}
              </Button>
              <Button size="touch" onClick={send} disabled={busy}>
                <Send /> {busy ? t('homework.sending') : t('homework.send')}
              </Button>
            </>
          ) : (
            <Button size="touch" onClick={() => void rec.start()}>
              <Mic /> {t('homework.record')}
            </Button>
          )}
        </CardContent>
      </Card>
      {rec.state.status === 'error' && <Notice tone="error">{rec.state.reason === 'denied' ? t('homework.micDenied') : t('homework.unsupported')}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      <HomeworkText h={h} hidden={!h.show_text} />
    </>
  )
}

// ---------------------------------------------------------------- réécoute avec les erreurs au bon moment

/** Instant de lecture (ms) d'un élément audio, mis à jour finement pendant la lecture ; null au repos au début. */
function useAudioClock(audio: React.RefObject<HTMLAudioElement | null>, src: string | null) {
  const [ms, setMs] = useState<number | null>(null)
  useEffect(() => {
    const el = audio.current
    if (!el) return
    let raf = 0
    const tick = () => {
      setMs(el.currentTime * 1000)
      if (!el.paused) raf = requestAnimationFrame(tick)
    }
    const onPlay = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(tick)
    }
    const onSeek = () => setMs(el.currentTime * 1000)
    el.addEventListener('play', onPlay)
    el.addEventListener('seeked', onSeek)
    el.addEventListener('timeupdate', onSeek)
    return () => {
      cancelAnimationFrame(raf)
      el.removeEventListener('play', onPlay)
      el.removeEventListener('seeked', onSeek)
      el.removeEventListener('timeupdate', onSeek)
    }
  }, [audio, src])
  return ms
}

function useSignedUrl(path: string | null) {
  return useQuery(path ? `audio:${path}` : null, () => audioUrl(path!))
}

const seek = (audio: HTMLAudioElement | null, ms: number, play = true) => {
  if (!audio) return
  audio.currentTime = Math.max(0, ms - 1000) / 1000
  if (play) void audio.play().catch(() => undefined)
}

function CorrectionsList({
  corrections,
  audio,
  onRemove,
}: {
  corrections: HomeworkCorrection[]
  audio: React.RefObject<HTMLAudioElement | null>
  onRemove?: (c: HomeworkCorrection) => void
}) {
  const { t } = useTranslation('study')
  if (corrections.length === 0) return <p className="text-sm text-muted-foreground">{t('homework.noErrors')}</p>
  return (
    <ul className="flex flex-col gap-1">
      {corrections.map((c) => {
        const w = parseWordId(c.word)
        return (
          <li key={c.id} className="flex items-start gap-2 rounded-lg bg-destructive/10 px-2 py-1.5 text-sm">
            <button type="button" className="min-w-0 flex-1 text-start" onClick={() => seek(audio.current, c.at_ms)}>
              <span className="me-2 font-mono text-xs tabular-nums">{formatDuration(c.at_ms)}</span>
              <span className="font-medium">{t(`live:errorTypes.${c.error_type}`)}</span>
              {c.tajweed_rule && ` — ${t(`live:tajweedRules.${c.tajweed_rule}`, { defaultValue: c.tajweed_rule })}`}
              <span className="text-muted-foreground">
                {' '}
                · {w.surah}:{w.verse} ({w.position})
              </span>
              {c.comment && <span className="block text-xs">« {c.comment} »</span>}
            </button>
            {onRemove && (
              <Button size="icon" variant="ghost" onClick={() => onRemove(c)} aria-label={t('homework.remove')} title={t('homework.remove')}>
                <Trash2 />
              </Button>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function StudentResult({ h, s, onRedo }: { h: Homework; s: Submission; onRedo: () => void }) {
  const { t } = useTranslation('study')
  const audio = useRef<HTMLAudioElement>(null)
  const url = useSignedUrl(s.audio_path)
  const replyUrl = useSignedUrl(s.reply_path)
  const corrections = useQuery(s.reviewed_at ? `hwcorr:${s.id}` : null, () => listHomeworkCorrections(s.id))
  const src = url.status === 'ready' ? url.value : null
  const clock = useAudioClock(audio, src)
  const list = corrections.status === 'ready' ? corrections.value : []
  const classes = useMemo(() => timedWordClasses(list, clock !== null && clock > 0 ? clock : null), [list, clock])
  const [error, setError] = useState<string | null>(null)

  return (
    <>
      <Card className="sticky top-2 z-20">
        <CardContent className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">
            {t('homework.yourRecording')} · {t('homework.sentAt', { date: dateFmt.format(new Date(s.created_at)), duration: formatDuration(s.duration_ms) })}
          </p>
          {src && <audio ref={audio} controls src={src} preload="auto" className="h-10 w-full" />}
        </CardContent>
      </Card>
      {!s.reviewed_at ? (
        <div className="flex flex-wrap items-center gap-2">
          <Notice>{t('homework.waiting')}</Notice>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              if (confirm(t('homework.withdrawConfirm')))
                void withdrawSubmission(s)
                  .then(() => invalidate(`homework:one:${h.id}`))
                  .catch((e: unknown) => setError(errorMessage(t, e)))
            }}
          >
            <Trash2 /> {t('homework.withdraw')}
          </Button>
        </div>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>{t('homework.reviewedAt', { date: dateFmt.format(new Date(s.reviewed_at)) })}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {(s.reply_path || s.reply_text) && (
              <div className="flex flex-col gap-1 rounded-lg border border-gold/60 px-3 py-2">
                <p className="text-xs font-medium text-muted-foreground">{t('homework.reply')}</p>
                {s.reply_text && <p className="whitespace-pre-line">{s.reply_text}</p>}
                {replyUrl.status === 'ready' && <audio controls src={replyUrl.value} className="h-10 w-full" aria-label={t('homework.reply')} />}
              </div>
            )}
            <p className="text-sm font-medium">{t('homework.errors', { count: list.length })}</p>
            {list.length > 0 && <p className="text-sm text-muted-foreground">{t('homework.listenHint')}</p>}
            <CorrectionsList corrections={list} audio={audio} />
            <Button variant="outline" size="sm" className="self-start" onClick={onRedo}>
              <Mic /> {t('homework.record')}
            </Button>
          </CardContent>
        </Card>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      <HomeworkText h={h} hidden={false} wordClass={(id) => classes.get(id)} />
    </>
  )
}

// ---------------------------------------------------------------- prof : correction différée

interface MenuState {
  word: WordId
  atMs: number
  x: number
  y: number
}

function TeacherReview({ h, s }: { h: Homework; s: Submission }) {
  const { t } = useTranslation('study')
  const audio = useRef<HTMLAudioElement>(null)
  const url = useSignedUrl(s.audio_path)
  const corrections = useQuery(`hwcorr:${s.id}`, () => listHomeworkCorrections(s.id))
  const src = url.status === 'ready' ? url.value : null
  const clock = useAudioClock(audio, src)
  const list = corrections.status === 'ready' ? corrections.value : []
  const classes = useMemo(() => timedWordClasses(list, clock !== null && clock > 0 && !audio.current?.paused ? clock : null), [list, clock])
  const [menu, setMenu] = useState<MenuState | null>(null)
  const [error, setError] = useState<string | null>(null)

  const onWordClick = useCallback((id: WordId, e: React.MouseEvent) => {
    const el = audio.current
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    // l'instant est pris au toucher, puis l'écoute s'interrompt le temps de choisir
    const atMs = el ? el.currentTime * 1000 : 0
    el?.pause()
    setMenu({ word: id, atMs, x: rect.left + rect.width / 2, y: rect.bottom })
  }, [])

  return (
    <>
      <Card className="sticky top-2 z-20">
        <CardContent className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">
            {t('homework.studentRecording')} · {t('homework.sentAt', { date: dateFmt.format(new Date(s.created_at)), duration: formatDuration(s.duration_ms) })}
          </p>
          {src && <audio ref={audio} controls src={src} preload="auto" className="h-10 w-full" data-testid="homework-audio" />}
          {url.status === 'error' && <Notice tone="error">{errorMessage(t, url.error)}</Notice>}
        </CardContent>
      </Card>
      <p className="text-sm text-muted-foreground">{t('homework.teacherHint')}</p>
      <div className="grid items-start gap-4 lg:grid-cols-[1.5fr_1fr]">
        <HomeworkText h={h} hidden={false} wordClass={(id) => classes.get(id)} onWordClick={onWordClick} />
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>{t('homework.errors', { count: list.length })}</CardTitle>
            </CardHeader>
            <CardContent>
              <CorrectionsList
                corrections={list}
                audio={audio}
                onRemove={(c) => void deleteHomeworkCorrection(c.id, s.id).catch((e: unknown) => setError(errorMessage(t, e)))}
              />
            </CardContent>
          </Card>
          <ProgressButtons h={h} />
          <FinishCard s={s} homeworkId={h.id} />
        </div>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {menu && (
        <HomeworkCorrectionMenu
          menu={menu}
          existing={list.filter((c) => c.word === menu.word)}
          onClose={() => setMenu(null)}
          onSave={async (error_type, tajweed_rule, comment) => {
            try {
              await addHomeworkCorrection({ submission_id: s.id, word: menu.word, error_type, tajweed_rule, comment, at_ms: menu.atMs })
              setMenu(null)
            } catch (e) {
              setError(errorMessage(t, e))
            }
          }}
          onRemove={(c) => void deleteHomeworkCorrection(c.id, s.id).catch((e: unknown) => setError(errorMessage(t, e)))}
        />
      )}
    </>
  )
}

/** Le prof met à jour le statut des versets du devoir (suivi de progression). */
function ProgressButtons({ h }: { h: Homework }) {
  const { t } = useTranslation('study')
  const label = usePortionLabel()
  const [note, setNote] = useState<{ tone: 'error' | 'success'; text: string } | null>(null)
  const apply = async (status: 'acquired' | 'review') => {
    try {
      await setVerseStatus(h.student_id, rangeRows(h.surah, h.from_ayah, h.to_ayah, status))
      setNote({ tone: 'success', text: t('homework.progressSaved', { portion: label({ surah: h.surah, from: h.from_ayah, to: h.to_ayah }) }) })
    } catch (e) {
      setNote({ tone: 'error', text: errorMessage(t, e) })
    }
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('homework.validate')}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => void apply('acquired')}>
            <Check /> {t('homework.validated')}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => void apply('review')}>
            {t('homework.toReview')}
          </Button>
        </div>
        {note && <Notice tone={note.tone}>{note.text}</Notice>}
      </CardContent>
    </Card>
  )
}

function FinishCard({ s, homeworkId }: { s: Submission; homeworkId: string }) {
  const { t } = useTranslation('study')
  const rec = useRecorder(5 * 60_000)
  const [message, setMessage] = useState('')
  const [msg, setMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const finish = async () => {
    setBusy(true)
    setMsg(null)
    try {
      await completeReview(s, rec.state.status === 'ready' ? { blob: rec.state.blob, durationMs: rec.state.durationMs } : null, message)
      rec.reset()
      invalidate(`homework:one:${homeworkId}`)
      setMsg({ tone: 'success', text: t('homework.finished') })
    } catch (e) {
      setMsg({ tone: 'error', text: errorMessage(t, e) })
    } finally {
      setBusy(false)
    }
  }

  if (s.reviewed_at) {
    return (
      <Card>
        <CardContent className="flex flex-col gap-2">
          <Notice tone="success">{t('homework.reviewedAt', { date: dateFmt.format(new Date(s.reviewed_at)) })}</Notice>
          {s.reply_text && <p className="text-sm">« {s.reply_text} »</p>}
          <Button
            variant="outline"
            size="sm"
            className="self-start"
            onClick={() =>
              void reopenReview(s.id)
                .then(() => invalidate(`homework:one:${homeworkId}`))
                .catch((e: unknown) => setMsg({ tone: 'error', text: errorMessage(t, e) }))
            }
          >
            {t('homework.reopen')}
          </Button>
          {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        </CardContent>
      </Card>
    )
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('homework.finish')}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">{t('homework.finishHint')}</p>
        {rec.state.status === 'recording' ? (
          <Button variant="destructive" size="sm" className="self-start" onClick={rec.stop}>
            <CircleStop /> {t('homework.stop')} ({formatDuration(rec.elapsed)})
          </Button>
        ) : rec.state.status === 'ready' ? (
          <div className="flex items-center gap-2">
            <audio controls src={rec.state.url} className="h-10 min-w-0 flex-1" aria-label={t('homework.replyRecorded', { time: formatDuration(rec.state.durationMs) })} />
            <Button variant="ghost" size="icon" onClick={rec.reset} aria-label={t('homework.redo')}>
              <RotateCcw />
            </Button>
          </div>
        ) : (
          <Button variant="outline" size="sm" className="self-start" onClick={() => void rec.start()}>
            <Mic /> {t('homework.recordReply')}
          </Button>
        )}
        {rec.state.status === 'error' && <Notice tone="error">{rec.state.reason === 'denied' ? t('homework.micDenied') : t('homework.unsupported')}</Notice>}
        <Textarea rows={2} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t('homework.message')} aria-label={t('homework.message')} />
        <Button size="touch" onClick={finish} disabled={busy || rec.state.status === 'recording'}>
          <Send /> {t('homework.finish')}
        </Button>
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      </CardContent>
    </Card>
  )
}

const WIDTH = 320

/** Menu rapide sur un mot, comme en séance : type d'erreur, règle de tajwid, commentaire. */
function HomeworkCorrectionMenu({
  menu,
  existing,
  onClose,
  onSave,
  onRemove,
}: {
  menu: MenuState
  existing: HomeworkCorrection[]
  onClose: () => void
  onSave: (type: ErrorType, rule: string | null, comment: string | null) => Promise<void>
  onRemove: (c: HomeworkCorrection) => void
}) {
  const { t } = useTranslation('study')
  const [comment, setComment] = useState('')
  const [askRule, setAskRule] = useState(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  const w = parseWordId(menu.word)
  const save = (type: ErrorType, rule: string | null = null) => void onSave(type, rule, comment.trim() || null)
  const left = Math.min(Math.max(8, menu.x - WIDTH / 2), window.innerWidth - WIDTH - 8)
  const top = Math.max(8, Math.min(menu.y + 8, window.innerHeight - 380))

  return createPortal(
    <>
      <div className="fixed inset-0 z-50" onPointerDown={onClose} aria-hidden />
      <div
        role="dialog"
        aria-label={t('homework.correctTitle', { verse: `${w.surah}:${w.verse}`, position: w.position })}
        className="fixed z-50 flex flex-col gap-2 rounded-xl border border-border bg-card p-3 text-sm shadow-xl"
        style={{ left, top, width: WIDTH }}
      >
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{t('homework.correctTitle', { verse: `${w.surah}:${w.verse}`, position: w.position })}</p>
            <p className="text-xs text-muted-foreground">{t('homework.correctAt', { time: formatDuration(menu.atMs) })}</p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label={t('homework.close')}>
            <X />
          </Button>
        </div>
        {existing.map((c) => (
          <div key={c.id} className="flex items-center gap-2 rounded-lg bg-destructive/10 px-2 py-1">
            <span className="min-w-0 flex-1">
              {formatDuration(c.at_ms)} · {t(`live:errorTypes.${c.error_type}`)}
            </span>
            <Button size="icon" variant="ghost" onClick={() => onRemove(c)} aria-label={t('homework.remove')}>
              <Trash2 />
            </Button>
          </div>
        ))}
        {!askRule ? (
          <>
            <Input value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t('homework.comment')} maxLength={500} />
            <div className="grid grid-cols-2 gap-1.5">
              {ERROR_TYPES.map((type) => (
                <Button key={type} variant="outline" size="sm" className="h-auto min-h-9 py-1.5 whitespace-normal" onClick={() => (type === 'tajweed' ? setAskRule(true) : save(type))}>
                  {t(`live:errorTypes.${type}`)}
                </Button>
              ))}
            </div>
          </>
        ) : (
          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-medium text-muted-foreground">{t('homework.chooseRule')}</p>
            <div className="grid grid-cols-3 gap-1.5">
              {TAJWEED_ERROR_RULES.map((rule) => (
                <Button key={rule} variant="outline" size="sm" onClick={() => save('tajweed', rule)}>
                  {t(`live:tajweedRules.${rule}`)}
                </Button>
              ))}
            </div>
          </div>
        )}
      </div>
    </>,
    document.body,
  )
}
