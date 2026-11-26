import { Presentation, Smile, Square, Upload } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { errorMessage } from '@/features/auth/errors'
import { DocViewer } from '@/features/documents/DocViewer'
import { docIcon } from '@/features/documents/DocumentsCard'
import { LetterInfo, LetterPicker } from '@/features/makharij/LetterPanel'
import { useQuery } from '@/lib/query'
import { cn } from '@/lib/utils'
import { DOC_TYPES, docProblem, getDocument, listDocuments, parseShared, setShared, titleFromFile, uploadDocument, type Shared } from '@/services/documents'
import type { LiveState } from '@/services/live'
import { useLive } from './store'

const Mouth3D = lazy(() => import('@/features/makharij/Mouth3D'))

/** Ce que le prof montre à toute la séance (document ou bouche 3D), ou null. */
export function useShared(): Shared | null {
  const raw = useLive((s) => (s.state?.session as { shared?: unknown } | undefined)?.shared)
  // même contenu = même objet (l'état est rechargé à chaque changement de la séance)
  const key = JSON.stringify(raw ?? null)
  const ref = useRef<{ key: string; value: Shared | null } | null>(null)
  if (!ref.current || ref.current.key !== key) ref.current = { key, value: parseShared(raw) }
  return ref.current.value
}

/** Comme un partage d'écran : quand le prof se met à montrer quelque chose, tout le monde le voit en grand. */
export function useFollowShared() {
  const shared = useShared()
  const kind = shared ? `${shared.kind}:${shared.id}` : null
  useEffect(() => {
    if (kind) useLive.getState().setView('call')
  }, [kind])
}

/** Panneau du prof : choisir le document (ou la bouche 3D) à montrer, en déposer un nouveau. */
export function PresentPanel() {
  const { t } = useTranslation('live')
  const state = useLive((s) => s.state)
  const shared = useShared()
  const classId = state?.session.class_id ?? null
  const docs = useQuery(classId ? `documents:${classId}` : null, () => listDocuments(classId!))
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!state || !classId) return null
  const close = () => useLive.getState().setPanel(null)

  const show = async (next: Shared | null) => {
    setError(null)
    try {
      await setShared(state.session.id, next)
      await useLive.getState().refresh()
      if (next) close()
    } catch (e) {
      setError(errorMessage(t, e))
    }
  }
  const upload = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    const problem = docProblem(file)
    if (problem) return setError(errorMessage(t, new Error(problem)))
    setBusy(true)
    try {
      const id = await uploadDocument(classId, file, titleFromFile(file.name))
      await show({ kind: 'doc', id, page: 1 })
    } catch (e) {
      setError(errorMessage(t, e))
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  const item = 'flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-start hover:bg-muted [&_svg]:size-5 [&_svg]:shrink-0 [&_svg]:text-green-deep'
  return (
    <Sheet open onOpenChange={(o) => !o && close()}>
      <SheetContent side="right" className="w-full overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{t('docs.panel')}</SheetTitle>
          <SheetDescription>{t('docs.panelHint')}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-3 px-4 pb-8">
          {error && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
          {shared && (
            <Button variant="destructive" size="touch" onClick={() => void show(null)}>
              <Square /> {t('docs.stop')}
            </Button>
          )}
          <button type="button" className={cn(item, shared?.kind === 'letter' && 'border-green-deep bg-green-deep/5')} onClick={() => void show({ kind: 'letter', id: shared?.kind === 'letter' ? shared.id : 'ba' })}>
            <Smile />
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{t('docs.mouth')}</span>
              <span className="block text-xs text-muted-foreground">{t('docs.mouthHint')}</span>
            </span>
            {shared?.kind === 'letter' && <span className="text-xs font-medium text-green-deep">{t('docs.showing')}</span>}
          </button>
          <p className="mt-2 text-sm font-semibold tracking-wide text-green-deep uppercase">{t('docs.title')}</p>
          {docs.status === 'ready' && docs.value.length === 0 && <p className="text-sm text-muted-foreground">{t('docs.none')}</p>}
          {docs.status === 'ready' &&
            docs.value.map((d) => {
              const on = shared?.kind === 'doc' && shared.id === d.id
              return (
                <button key={d.id} type="button" className={cn(item, on && 'border-green-deep bg-green-deep/5')} onClick={() => void show({ kind: 'doc', id: d.id, page: on ? shared.page : 1 })}>
                  {docIcon(d)}
                  <span className="min-w-0 flex-1 truncate font-medium">{d.title}</span>
                  <span className="text-xs font-medium text-green-deep">{on ? t('docs.showing') : t('docs.show')}</span>
                </button>
              )
            })}
          <input ref={input} type="file" accept={DOC_TYPES.join(',')} className="sr-only" data-testid="present-input" onChange={(e) => void upload(e.target.files?.[0])} />
          <Button variant="outline" size="touch" disabled={busy} onClick={() => input.current?.click()}>
            <Upload /> {busy ? t('docs.uploading') : t('docs.add')}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

/** Ce que le prof montre, en grand dans l'appel ; le prof tourne les pages ou change de lettre. */
export function SharedStage({ state, shared, teacher, className }: { state: LiveState; shared: Shared; teacher: boolean; className?: string }) {
  const { t } = useTranslation('live')
  const teacherName = state.participants.find((p) => p.is_teacher)?.display_name ?? ''
  const doc = useQuery(shared.kind === 'doc' ? `documents:one:${shared.id}` : null, () => getDocument(shared.id))
  // le prof voit sa page tout de suite ; la base la diffuse aux élèves
  const [local, setLocal] = useState<Shared>(shared)
  useEffect(() => setLocal(shared), [shared])
  const latest = useRef(local)
  latest.current = local
  const update = (next: Shared) => {
    setLocal(next)
    void setShared(state.session.id, next).catch(() => setLocal(shared))
  }
  const stop = () => void setShared(state.session.id, null).then(() => useLive.getState().refresh())
  const current = teacher ? local : shared
  const title =
    shared.kind === 'doc'
      ? t('docs.docShared', { name: teacherName, title: doc.status === 'ready' ? (doc.value?.title ?? '…') : '…' })
      : t('docs.letterShared', { name: teacherName })

  return (
    <div className={cn('flex min-h-0 flex-col gap-1 px-2', className)} data-testid="shared-stage">
      <div className="flex items-center gap-2 px-1 text-sm text-white/80">
        <Presentation className="size-4 shrink-0 text-gold-soft" />
        <p className="min-w-0 flex-1 truncate">{title}</p>
        {teacher && (
          <Button size="sm" variant="secondary" onClick={stop}>
            <Square /> {t('docs.stop')}
          </Button>
        )}
      </div>
      {current.kind === 'doc' ? (
        doc.status === 'ready' && doc.value ? (
          <DocViewer
            doc={doc.value}
            page={current.page}
            onPage={teacher ? (page) => update({ kind: 'doc', id: current.id, page }) : undefined}
            className="min-h-0 flex-1 rounded-xl bg-black/25"
            dark
          />
        ) : (
          <p className="flex-1 p-4 text-sm text-white/70">{doc.status === 'ready' ? t('docs.loadError') : t('docs.loading')}</p>
        )
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-2 lg:flex-row">
          <Suspense fallback={<div className="mouth-3d min-h-48 flex-1 rounded-2xl" />}>
            <Mouth3D
              letter={current.id}
              compact
              className="min-h-56 flex-1"
              control={
                teacher
                  ? {
                      key: current.play ?? null,
                      play: () => update({ kind: 'letter', id: current.id, play: Date.now() }),
                      stop: () => update({ kind: 'letter', id: current.id }),
                      // on laisse aux élèves (un peu en retard) le temps de finir
                      onEnded: () => {
                        const playing = latest.current
                        setTimeout(() => {
                          const now = latest.current
                          if (now.kind === 'letter' && playing.kind === 'letter' && now.play === playing.play && now.play !== undefined) update({ kind: 'letter', id: now.id })
                        }, 1500)
                      },
                    }
                  : { key: current.play ?? null }
              }
            />
          </Suspense>
          <div className="flex max-h-[45%] shrink-0 flex-col gap-2 overflow-y-auto rounded-2xl bg-card p-3 text-foreground lg:max-h-none lg:w-80">
            <LetterInfo id={current.id} compact />
            {teacher && <LetterPicker value={current.id} onPick={(id) => update({ kind: 'letter', id })} dense />}
          </div>
        </div>
      )}
    </div>
  )
}
