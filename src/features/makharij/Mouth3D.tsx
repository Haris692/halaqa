import { Eye, RotateCcw, Rotate3d, Tag } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { cn } from '@/lib/utils'
import { MouthScene } from './MouthScene'

/** La bouche en 3D, avec ses petits boutons (rejouer, de côté / en 3D, noms des parties). */
export default function Mouth3D({ letter, className, compact = false }: { letter: string | null; className?: string; compact?: boolean }) {
  const { t } = useTranslation('makharij')
  const box = useRef<HTMLDivElement>(null)
  const scene = useRef<MouthScene | null>(null)
  const [failed, setFailed] = useState(false)
  const [labels, setLabels] = useState(!compact)
  const [view, setView] = useState<'side' | 'angle'>('angle')
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')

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
    if (import.meta.env.DEV) (window as unknown as { __mouth?: MouthScene }).__mouth = s
    return () => {
      s.dispose()
      scene.current = null
    }
  }, [t, reduced])

  useEffect(() => {
    scene.current?.setLetter(letter)
  }, [letter, failed])
  useEffect(() => {
    scene.current?.setLabels(labels)
  }, [labels])

  if (failed) return <p className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">{t('noWebgl')}</p>

  const btn = 'flex h-9 items-center gap-1.5 rounded-full bg-card/90 px-3 text-foreground text-xs font-medium shadow-sm ring-1 ring-border backdrop-blur hover:bg-card [&_svg]:size-4'
  return (
    <div className={cn('mouth-3d relative overflow-hidden rounded-2xl', className)}>
      <div ref={box} className="absolute inset-0" data-testid="mouth-3d" />
      <div className="absolute top-2 left-2 flex flex-wrap gap-1.5">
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
        <button type="button" className={btn} aria-pressed={labels} title={t('labelsShow')} onClick={() => setLabels(!labels)}>
          <Tag /> {t('labels')}
        </button>
      </div>
      {!compact && (
        <div className="pointer-events-none absolute right-2 bottom-2 left-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span>{t('drag')}</span>
          <span className="flex flex-wrap gap-3">
            <Legend color="bg-[#ffc93c]" label={t('legendSpot')} />
            <Legend color="bg-[#f4b63f] opacity-70" label={t('legendTongue')} />
            <Legend color="bg-[#4fb0ff]" label={t('legendAir')} />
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
