import { Download, Eye, Monitor, Smartphone, Film as FilmIcon, LoaderCircle, RotateCcw, Rotate3d, Square, Tag } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { cn } from '@/lib/utils'
import { BEAT_TITLES } from '@/core/makharij/beats'
import type { Film, FilmStep } from './film'
import { MouthScene } from './MouthScene'
import { canRecordVideo, recordFilm, saveBlob, type Layout } from './record'

/**
 * Commande du film depuis l'extérieur (séance) : `key` change à chaque lecture demandée par
 * le prof, null = pas de film. `play` / `stop` absents = on regarde sans commander (élève).
 */
export interface FilmControl {
  key: number | null
  play?: () => void
  stop?: () => void
  /** le film est allé jusqu'au bout chez celui qui commande */
  onEnded?: () => void
}

/** La bouche en 3D, avec ses petits boutons (animation, rejouer, de côté / en 3D, noms, vidéo). */
export default function Mouth3D({ letter, className, compact = false, control }: { letter: string | null; className?: string; compact?: boolean; control?: FilmControl }) {
  const { t } = useTranslation('makharij')
  const box = useRef<HTMLDivElement>(null)
  const scene = useRef<MouthScene | null>(null)
  const bar = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  const [labels, setLabels] = useState(!compact)
  const [view, setView] = useState<'side' | 'angle'>('angle')
  const [step, setStep] = useState<{ film: Film; index: number } | null>(null)
  const [localKey, setLocalKey] = useState<number | null>(null)
  const [recording, setRecording] = useState<{ progress: number; abort: AbortController } | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const [choosing, setChoosing] = useState(false)
  const played = useRef<number | null>(null)
  const [recordError, setRecordError] = useState(false)
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const canRecord = !compact && !control && canRecordVideo()

  const key = control ? control.key : localKey
  const canCommand = !control || !!control.play

  useEffect(() => {
    if (!box.current) return
    let s: MouthScene
    try {
      s = new MouthScene(box.current, { labels: t('parts', { returnObjects: true }) as Record<string, string>, reducedMotion: reduced })
    } catch {
      setFailed(true)
      return
    }
    scene.current = s
    played.current = null
    if (import.meta.env.DEV) (window as unknown as { __mouth?: MouthScene }).__mouth = s
    return () => {
      s.dispose()
      scene.current = null
    }
  }, [t, reduced])

  useEffect(() => {
    scene.current?.setLetter(letter)
    setStep(null)
    if (!control) setLocalKey(null)
  }, [letter, failed, reduced])
  useEffect(() => {
    scene.current?.setLabels(labels)
  }, [labels])

  // lecture du film : à chaque nouvelle demande ; arrêt quand la demande disparaît
  useEffect(() => {
    const s = scene.current
    if (!s || !letter) return
    if (key === null) {
      played.current = null
      if (s.isPlaying) s.stopFilm(false)
      setStep(null)
      return
    }
    if (played.current === key) return
    played.current = key
    s.play(letter, {
      onStep: (index, film) => setStep({ film, index }),
      onTime: (time, film) => {
        if (bar.current) bar.current.style.width = `${(100 * time) / film.duration}%`
      },
      onEnd: () => {
        setStep(null)
        if (!control) setLocalKey(null)
        control?.onEnded?.()
      },
    })
  }, [key, letter, failed, reduced])

  // en quittant la page pendant l'enregistrement
  useEffect(() => () => abortRef.current?.abort(), [])

  if (failed) return <p className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">{t('noWebgl')}</p>

  const playing = key !== null && step !== null
  const play = () => (control?.play ? control.play() : setLocalKey(Date.now()))
  const stop = () => (control?.stop ? control.stop() : setLocalKey(null))
  const record = async (layout: Layout) => {
    setChoosing(false)
    if (!letter) return
    const abort = new AbortController()
    abortRef.current = abort
    setRecordError(false)
    setRecording({ progress: 0, abort })
    try {
      const { blob, ext } = await recordFilm(letter, {
        labels: t('parts', { returnObjects: true }) as Record<string, string>,
        // comme dans les vidéos de tajwīd : pas de noms partout, une seule étiquette vers le point
        showLabels: false,
        layout,
        signal: abort.signal,
        onProgress: (progress) => setRecording((r) => (r ? { ...r, progress } : r)),
      })
      saveBlob(blob, `prononciation-${letter}${layout === 'landscape' ? '-ecran' : ''}.${ext}`)
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setRecordError(true)
    } finally {
      setRecording(null)
    }
  }

  const btn = 'flex h-9 items-center gap-1.5 rounded-full bg-card/90 px-3 text-foreground text-xs font-medium shadow-sm ring-1 ring-border backdrop-blur hover:bg-card disabled:opacity-60 [&_svg]:size-4'
  const current: FilmStep | null = step ? step.film.steps[step.index]! : null
  return (
    <div className={cn('mouth-3d relative overflow-hidden rounded-2xl', className)}>
      <div ref={box} className="absolute inset-0" data-testid="mouth-3d" />
      <div className="absolute top-2 left-2 z-10 flex flex-wrap gap-1.5">
        {canCommand &&
          (playing ? (
            <button type="button" className={cn(btn, 'bg-green-deep text-white hover:bg-green-soft')} onClick={stop}>
              <Square /> {t('film.stop')}
            </button>
          ) : (
            <button type="button" className={cn(btn, 'bg-green-deep text-white ring-green-deep hover:bg-green-soft')} title={t('film.hint')} onClick={play}>
              <FilmIcon /> {t('film.play')}
            </button>
          ))}
        {!playing && (
          <>
            <button type="button" className={btn} onClick={() => scene.current?.setLetter(letter, true)}>
              <RotateCcw /> {t('replay')}
            </button>
            <button
              type="button"
              className={btn}
              onClick={() => {
                const next = view === 'side' ? 'angle' : 'side'
                setView(next)
                scene.current?.setView(next)
              }}
            >
              {view === 'side' ? <Rotate3d /> : <Eye />} {view === 'side' ? t('angle') : t('side')}
            </button>
          </>
        )}
        <button type="button" className={btn} aria-pressed={labels} title={t('labelsShow')} onClick={() => setLabels(!labels)}>
          <Tag /> {t('labels')}
        </button>
        {canRecord &&
          (recording ? (
            <button type="button" className={btn} onClick={() => recording.abort.abort()} aria-label={t('film.recordCancel')}>
              <LoaderCircle className="animate-spin" /> {t('film.recording', { n: Math.round(recording.progress * 100) })}
            </button>
          ) : (
            <>
              <button type="button" className={btn} title={t('film.recordHint')} aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
                <Download /> {t('film.record')}
              </button>
              {choosing && (
                <>
                  <button type="button" className={cn(btn, 'ring-green-deep')} onClick={() => void record('portrait')}>
                    <Smartphone /> {t('film.portrait')}
                  </button>
                  <button type="button" className={cn(btn, 'ring-green-deep')} onClick={() => void record('landscape')}>
                    <Monitor /> {t('film.landscape')}
                  </button>
                </>
              )}
            </>
          ))}
      </div>
      {recordError && <p className="absolute top-14 left-2 z-10 rounded-lg bg-destructive/90 px-3 py-1.5 text-xs text-white">{t('film.recordError')}</p>}

      {current && (
        <div className="pointer-events-none absolute inset-0 z-10" data-testid="film-caption">
          {(current.kind === 'title' || current.kind === 'again') && (
            <div
              key={`ar-${current.kind}`}
              className={cn(
                'absolute left-3 flex items-center justify-center rounded-2xl bg-green-deep font-quran text-white shadow-lg duration-700 animate-in fade-in zoom-in-75',
                compact ? 'top-14 size-16 text-4xl' : 'top-14 size-24 text-6xl sm:size-28 sm:text-7xl',
              )}
              dir="rtl"
            >
              <span className="translate-y-[0.08em]">{step!.film.letter.char}</span>
            </div>
          )}
          {current.beat && (
            <ol className={cn('absolute inset-x-0 flex justify-center gap-1.5 duration-500 animate-in fade-in', 'top-14')} aria-label={t('film.steps')}>
              {BEAT_TITLES.map((title, k) => (
                <li
                  key={title}
                  aria-current={k + 1 === current.beat ? 'step' : undefined}
                  className={cn(
                    'flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold shadow-sm ring-1 transition-colors duration-500',
                    k + 1 === current.beat ? 'bg-green-deep text-white ring-green-deep' : k + 1 < (current.beat ?? 0) ? 'bg-card/95 text-green-deep ring-green-soft' : 'bg-card/90 text-muted-foreground ring-border',
                  )}
                >
                  <span className="flex size-4 items-center justify-center rounded-full bg-current/15 text-[10px]">{k + 1 < (current.beat ?? 0) ? '✓' : k + 1}</span>
                  {title}
                </li>
              ))}
            </ol>
          )}
          <div
            key={`t-${step!.index}`}
            className={cn('absolute inset-x-3 rounded-2xl border-l-4 border-gold bg-card/95 text-foreground shadow-lg duration-500 animate-in fade-in slide-in-from-bottom-4', compact ? 'bottom-3 px-3 py-2' : 'bottom-4 px-4 py-3')}
          >
            <p className={cn('flex items-start gap-2 font-semibold text-balance', current.kind === 'title' ? (compact ? 'text-lg' : 'text-2xl') : compact ? 'text-sm' : 'text-base sm:text-lg')}>
              {current.beat && <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-green-deep text-xs text-white">{current.beat}</span>}
              <span>{current.text}</span>
            </p>
            {current.sub && <p className={cn('mt-0.5 text-green-deep', compact ? 'text-xs' : 'text-sm')}>{current.sub}</p>}
          </div>
          <div className="absolute inset-x-0 bottom-0 h-1 bg-green-deep/15">
            <div ref={bar} className="h-full bg-gold" style={{ width: 0 }} />
          </div>
        </div>
      )}

      {!compact && !current && (
        <div className="pointer-events-none absolute right-2 bottom-2 left-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span>{t('drag')}</span>
          <span className="flex flex-wrap gap-3">
            <Legend color="bg-[#22d3ee]" label={t('legendSpot')} />
            <Legend color="bg-[#22c55e]" label={t('legendTongue')} />
            <Legend color="bg-[#38bdf8]" label={t('legendAir')} />
          </span>
        </div>
      )}
    </div>
  )
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className={cn('size-2.5 rounded-full', color)} />
      {label}
    </span>
  )
}
