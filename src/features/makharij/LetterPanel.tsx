import { useTranslation } from 'react-i18next'
import { letterById, lettersByRegion, makhrajOf, REGIONS, regionOf, type Region } from '@/core/makharij/letters'
import { cn } from '@/lib/utils'
import { splitWord, WORDS } from '@/core/makharij/examples'
import { TongueMap, tonguePartOf } from './tongueMap'

/** couleur de chaque zone (pastilles de la grille et de la fiche) */
export const REGION_TONE: Record<Region, string> = {
  jawf: 'bg-sky-100 text-sky-900 ring-sky-300 dark:bg-sky-950 dark:text-sky-100 dark:ring-sky-800',
  halq: 'bg-violet-100 text-violet-900 ring-violet-300 dark:bg-violet-950 dark:text-violet-100 dark:ring-violet-800',
  lisan: 'bg-rose-100 text-rose-900 ring-rose-300 dark:bg-rose-950 dark:text-rose-100 dark:ring-rose-800',
  shafatan: 'bg-amber-100 text-amber-900 ring-amber-300 dark:bg-amber-950 dark:text-amber-100 dark:ring-amber-800',
  khayshum: 'bg-teal-100 text-teal-900 ring-teal-300 dark:bg-teal-950 dark:text-teal-100 dark:ring-teal-800',
}

/** Grille des lettres, rangées par zone (la cavité, la gorge, la langue, les lèvres, le nez). */
export function LetterPicker({ value, onPick, dense = false }: { value: string | null; onPick: (id: string) => void; dense?: boolean }) {
  const { t } = useTranslation('makharij')
  return (
    <div className="flex flex-col gap-3" role="group" aria-label={t('letters')}>
      {lettersByRegion().map(({ region, letters }) => (
        <div key={region.id} className="flex flex-col gap-1.5">
          <p className="flex items-baseline gap-2 text-xs font-semibold text-muted-foreground">
            <span>{region.label}</span>
            <span lang="ar" dir="rtl" className="font-normal">
              {region.ar}
            </span>
          </p>
          <div className="flex flex-wrap gap-1.5" dir="rtl">
            {letters.map((l) => (
              <button
                key={l.id}
                type="button"
                lang="ar"
                aria-pressed={value === l.id}
                aria-label={l.name}
                title={l.name}
                onClick={() => onPick(l.id)}
                className={cn(
                  'flex items-center justify-center rounded-xl font-quran ring-1 transition-colors',
                  dense ? 'h-10 min-w-10 px-2 text-xl' : 'h-12 min-w-12 px-2.5 text-2xl',
                  value === l.id ? 'bg-green-deep text-white ring-green-deep' : cn(REGION_TONE[region.id], 'hover:brightness-95'),
                )}
              >
                {l.char}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/** Fiche d'une lettre : nom, point de sortie, comment placer la langue. */
export function LetterInfo({ id, compact = false }: { id: string | null; compact?: boolean }) {
  const { t } = useTranslation('makharij')
  const letter = id ? letterById(id) : undefined
  if (!letter) return <p className="text-sm text-muted-foreground">{t('pick')}</p>
  const m = makhrajOf(letter)
  const region = REGIONS.find((r) => r.id === regionOf(letter))!
  const part = tonguePartOf(letter.id)
  const words = WORDS[letter.id] ?? []
  return (
    <div className="flex flex-col gap-2" data-testid="letter-info">
      <div className="flex items-center gap-3">
        <span lang="ar" className={cn('flex size-16 shrink-0 items-center justify-center rounded-2xl font-quran text-4xl ring-1', REGION_TONE[region.id])}>
          {letter.char}
        </span>
        <div className="min-w-0">
          <p className="text-lg font-semibold">
            {letter.name}{' '}
            <span lang="ar" dir="rtl" className="font-quran font-normal text-muted-foreground">
              {letter.nameAr}
            </span>
          </p>
          <p className="text-sm text-muted-foreground">
            {region.label} · {t('makhraj', { n: m.n })}
          </p>
        </div>
      </div>
      <p className="text-sm">
        <span className="font-medium">{m.title}</span>{' '}
        <span lang="ar" dir="rtl" className="text-muted-foreground">
          ({m.ar})
        </span>
      </p>
      <p className={cn('rounded-xl bg-muted px-3 py-2', compact ? 'text-sm' : 'text-base')}>
        <span className="sr-only">{t('how')} : </span>
        {letter.how}
      </p>
      {!compact && (
        <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
          {letter.heavy && <li>• {t('heavy')}</li>}
          {letter.qalqala && <li>• {t('qalqala')}</li>}
          {letter.ghunna && <li>• {t('ghunna')}</li>}
        </ul>
      )}
      {part && <TongueMap part={part} />}
      {words.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" data-testid="letter-words">
          <span className="text-xs text-muted-foreground">{t('examples')}</span>
          {words.map((w) => (
            <Word key={w} word={w} />
          ))}
        </div>
      )}
    </div>
  )
}

/** un mot du Coran, la lettre travaillée en vert */
export function Word({ word, className }: { word: string; className?: string }) {
  const { before, letter, after } = splitWord(word)
  return (
    <span lang="ar" dir="rtl" className={cn('rounded-lg bg-muted px-2.5 py-0.5 font-quran text-2xl leading-relaxed', className)}>
      {before}
      <span className="text-green-600 dark:text-green-400">{letter}</span>
      {after}
    </span>
  )
}
