import { ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { documentUrl, type ClassDocument } from '@/services/documents'
import type { PdfDoc } from './pdf'

/**
 * Affiche un document de classe : un PDF page par page (pdf.js) ou une image.
 * `onPage` absent = on suit la page donnée (l'élève suit le prof), sans boutons de page.
 */
export function DocViewer({
  doc,
  page,
  onPage,
  className,
  dark = false,
}: {
  doc: ClassDocument
  page: number
  onPage?: ((page: number) => void) | undefined
  className?: string
  /** sur le fond sombre de l'appel */
  dark?: boolean
}) {
  const { t } = useTranslation('live')
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [pdf, setPdf] = useState<PdfDoc | null>(null)
  const [error, setError] = useState(false)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [zoom, setZoom] = useState(1)
  const isPdf = doc.mime === 'application/pdf'
  const pages = pdf?.numPages ?? 1
  const current = Math.min(Math.max(1, page), pages)

  useEffect(() => {
    let alive = true
    setUrl(null)
    setPdf(null)
    setError(false)
    documentUrl(doc.path).then(
      (u) => alive && setUrl(u),
      () => alive && setError(true),
    )
    return () => {
      alive = false
    }
  }, [doc.path])

  useEffect(() => {
    if (!url || !isPdf) return
    let alive = true
    let loaded: PdfDoc | null = null
    import('./pdf')
      .then((m) => m.openPdf(url))
      .then(
        (p) => {
          loaded = p
          if (alive) setPdf(p)
          else void p.loadingTask.destroy()
        },
        () => alive && setError(true),
      )
    return () => {
      alive = false
      void loaded?.loadingTask.destroy()
    }
  }, [url, isPdf])

  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ width: el.clientWidth, height: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    if (!pdf || !canvas.current || size.width < 10) return
    let task: { cancel: () => void } | null = null
    let alive = true
    void import('./pdf').then((m) =>
      m.drawPage(pdf, current, canvas.current!, { width: size.width - 16, height: size.height - 16 }, zoom).then(
        (t) => {
          task = t
          if (!alive) t.cancel()
        },
        () => undefined,
      ),
    )
    return () => {
      alive = false
      task?.cancel()
    }
  }, [pdf, current, size, zoom])

  // flèches du clavier pour tourner les pages (prof)
  useEffect(() => {
    if (!onPage || !isPdf) return
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target?.closest('input, textarea, [contenteditable]')) return
      if (e.key === 'ArrowRight' || e.key === 'PageDown') onPage(Math.min(pages, current + 1))
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') onPage(Math.max(1, current - 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onPage, isPdf, pages, current])

  const btn = cn(
    'flex size-10 items-center justify-center rounded-full disabled:opacity-30 [&_svg]:size-5',
    dark ? 'bg-white/15 text-white hover:bg-white/25' : 'bg-muted hover:bg-muted/70',
  )
  return (
    <div className={cn('flex min-h-0 flex-col', className)} data-testid="doc-viewer">
      <div ref={box} className={cn('relative flex min-h-0 flex-1 items-center justify-center overflow-auto', zoom > 1 && 'items-start justify-start')}>
        {error ? (
          <p className={cn('text-sm', dark ? 'text-white/70' : 'text-muted-foreground')}>{t('docs.loadError')}</p>
        ) : isPdf ? (
          <>
            <canvas ref={canvas} className="m-2 shrink-0 rounded bg-white shadow-lg" aria-label={t('docs.pageOf', { title: doc.title, page: current, pages })} />
            {!pdf && <p className={cn('absolute text-sm', dark ? 'text-white/70' : 'text-muted-foreground')}>{t('docs.loading')}</p>}
          </>
        ) : url ? (
          <img src={url} alt={doc.title} className="m-2 max-h-full max-w-full rounded object-contain shadow-lg" style={zoom > 1 ? { maxWidth: 'none', maxHeight: 'none', width: `${zoom * 100}%` } : undefined} />
        ) : (
          <p className={cn('text-sm', dark ? 'text-white/70' : 'text-muted-foreground')}>{t('docs.loading')}</p>
        )}
      </div>
      <div className={cn('flex shrink-0 items-center justify-center gap-2 py-1.5 text-sm', dark && 'text-white')}>
        {isPdf && onPage && (
          <button type="button" className={btn} disabled={current <= 1} onClick={() => onPage(current - 1)} aria-label={t('docs.prev')} title={t('docs.prev')}>
            <ChevronLeft />
          </button>
        )}
        {isPdf && (
          <span className="min-w-20 text-center tabular-nums" aria-live="polite">
            {t('docs.page', { page: current, pages })}
          </span>
        )}
        {isPdf && onPage && (
          <button type="button" className={btn} disabled={current >= pages} onClick={() => onPage(current + 1)} aria-label={t('docs.next')} title={t('docs.next')}>
            <ChevronRight />
          </button>
        )}
        <span className="mx-1 h-6 w-px bg-current opacity-20" />
        <button type="button" className={btn} disabled={zoom <= 1} onClick={() => setZoom(Math.max(1, zoom - 0.5))} aria-label={t('docs.zoomOut')} title={t('docs.zoomOut')}>
          <Minus />
        </button>
        <button type="button" className={btn} disabled={zoom >= 3} onClick={() => setZoom(Math.min(3, zoom + 0.5))} aria-label={t('docs.zoomIn')} title={t('docs.zoomIn')}>
          <Plus />
        </button>
      </div>
    </div>
  )
}
