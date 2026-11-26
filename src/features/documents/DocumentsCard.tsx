import { FileText, Image as ImageIcon, Trash2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { errorMessage } from '@/features/auth/errors'
import { Notice } from '@/features/ui/PageShell'
import { useQuery } from '@/lib/query'
import { deleteDocument, DOC_TYPES, docProblem, formatSize, listDocuments, titleFromFile, uploadDocument, type ClassDocument } from '@/services/documents'
import { DocViewer } from './DocViewer'

export const docIcon = (d: Pick<ClassDocument, 'mime'>) => (d.mime === 'application/pdf' ? <FileText /> : <ImageIcon />)

/** Liste des documents d'une classe ; le prof en dépose et en retire. */
export function DocumentsCard({ classId, teacher }: { classId: string; teacher: boolean }) {
  const { t } = useTranslation('live')
  const docs = useQuery(`documents:${classId}`, () => listDocuments(classId))
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState<ClassDocument | null>(null)

  const upload = async (files: FileList | null) => {
    setError(null)
    for (const file of Array.from(files ?? [])) {
      const problem = docProblem(file)
      if (problem) {
        setError(errorMessage(t, new Error(problem)))
        continue
      }
      setBusy(true)
      try {
        await uploadDocument(classId, file, titleFromFile(file.name))
      } catch (e) {
        setError(errorMessage(t, e))
      } finally {
        setBusy(false)
      }
    }
    if (input.current) input.current.value = ''
  }

  const list = docs.status === 'ready' ? docs.value : []
  if (!teacher && docs.status === 'ready' && list.length === 0) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileText className="size-5 text-green-deep" /> {t('docs.title')}
        </CardTitle>
        <CardDescription>{teacher ? t('docs.hint') : t('docs.studentHint')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {error && <Notice tone="error">{error}</Notice>}
        {docs.status === 'error' && <Notice tone="error">{errorMessage(t, docs.error)}</Notice>}
        {docs.status === 'ready' && list.length === 0 && <p className="text-sm text-muted-foreground">{t('docs.none')}</p>}
        {list.length > 0 && (
          <ul className="flex flex-col divide-y divide-border">
            {list.map((d) => (
              <li key={d.id} className="flex items-center gap-2 py-1">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-2 text-start hover:bg-muted [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-green-deep"
                  onClick={() => setOpen(d)}
                  aria-label={t('docs.open', { title: d.title })}
                >
                  {docIcon(d)}
                  <span className="min-w-0 flex-1 truncate font-medium">{d.title}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{formatSize(d.size_bytes)}</span>
                </button>
                {teacher && (
                  <Button
                    variant="ghost"
                    size="icon-touch"
                    aria-label={t('docs.delete', { title: d.title })}
                    title={t('docs.delete', { title: d.title })}
                    onClick={() => {
                      if (confirm(t('docs.deleteConfirm', { title: d.title }))) void deleteDocument(d).catch((e: unknown) => setError(errorMessage(t, e)))
                    }}
                  >
                    <Trash2 />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {teacher && (
          <>
            <input ref={input} type="file" accept={DOC_TYPES.join(',')} multiple className="sr-only" data-testid="doc-input" onChange={(e) => void upload(e.target.files)} />
            <Button variant="outline" size="touch" className="self-start" disabled={busy} onClick={() => input.current?.click()}>
              <Upload /> {busy ? t('docs.uploading') : t('docs.add')}
            </Button>
          </>
        )}
      </CardContent>
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="flex h-[92dvh] max-w-[min(64rem,96vw)] flex-col gap-2 p-3 sm:max-w-[min(64rem,96vw)]">
          <DialogTitle className="pe-8 text-base">{open?.title}</DialogTitle>
          {open && <LocalViewer doc={open} />}
        </DialogContent>
      </Dialog>
    </Card>
  )
}

/** Hors séance : chacun tourne les pages pour soi. */
function LocalViewer({ doc }: { doc: ClassDocument }) {
  const [page, setPage] = useState(1)
  return <DocViewer doc={doc} page={page} onPage={setPage} className="min-h-0 flex-1" />
}
