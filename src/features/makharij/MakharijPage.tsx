import { lazy, Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { Card, CardContent } from '@/components/ui/card'
import { letterById } from '@/core/makharij/letters'
import { PageShell } from '@/features/ui/PageShell'
import { LetterInfo, LetterPicker } from './LetterPanel'

const Mouth3D = lazy(() => import('./Mouth3D'))

/** Les lettres et leur point de sortie : la bouche en 3D, la fiche de la lettre, la grille. */
export function MakharijPage() {
  const { t } = useTranslation('makharij')
  const [params, setParams] = useSearchParams()
  const id = letterById(params.get('l') ?? '') ? params.get('l') : 'ba'
  const pick = (l: string) => setParams({ l }, { replace: true })

  return (
    <PageShell title={t('short')} wide>
      <p className="text-sm text-muted-foreground">{t('intro')}</p>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex flex-col gap-3">
          <Suspense fallback={<div className="mouth-3d flex h-[min(70dvh,36rem)] items-center justify-center rounded-2xl text-sm text-muted-foreground">{t('loading')}</div>}>
            <Mouth3D letter={id} className="h-[min(70dvh,36rem)] min-h-80" />
          </Suspense>
        </div>
        <div className="flex flex-col gap-4">
          <Card>
            <CardContent>
              <LetterInfo id={id} />
            </CardContent>
          </Card>
          <Card>
            <CardContent>
              <LetterPicker value={id} onPick={pick} />
            </CardContent>
          </Card>
        </div>
      </div>
    </PageShell>
  )
}
