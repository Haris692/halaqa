import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Portion } from '@/core/study/plan'
import type { SurahMeta } from '@/core/quran/types'
import { useAsync } from '@/lib/useAsync'
import { loadMeta } from '@/services/quran-data'

/** Métadonnées des sourates (chargées une fois, en cache). */
export function useMeta(): SurahMeta[] | null {
  const meta = useAsync(loadMeta, [])
  return meta.status === 'ready' ? meta.value : null
}

/** « Al-Ikhlâs 1-4 » (ou « Al-Ikhlâs 3 » pour un seul verset). */
export function usePortionLabel() {
  const meta = useMeta()
  return useCallback(
    (p: Portion) => {
      const name = meta?.[p.surah - 1]?.translit ?? `Sourate ${p.surah}`
      return p.from === p.to ? `${name} ${p.from}` : `${name} ${p.from}-${p.to}`
    },
    [meta],
  )
}

export const dateFmt = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })
export const dayFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
export const shortDayFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' })

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
  return new Date(y, m - 1, d)
}

/** Choix d'une portion : sourate, puis premier et dernier verset. */
export function PortionPicker({ value, onChange, idPrefix }: { value: Portion; onChange: (p: Portion) => void; idPrefix: string }) {
  const { t } = useTranslation('study')
  const meta = useMeta() ?? []
  const count = meta[value.surah - 1]?.verses ?? Math.max(value.to, 1)
  const verses = Array.from({ length: count }, (_, i) => i + 1)
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
      <Select
        value={String(value.surah)}
        onValueChange={(v) => {
          const n = Number(v)
          const max = meta[n - 1]?.verses ?? 1
          onChange({ surah: n, from: 1, to: Math.min(max, 5) })
        }}
      >
        <SelectTrigger className="w-48" aria-label={t('portion.surah')} id={`${idPrefix}-surah`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {meta.map((m) => (
            <SelectItem key={m.n} value={String(m.n)}>
              {m.n}. {m.translit}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {(['from', 'to'] as const).map((k) => (
        <Select
          key={k}
          value={String(value[k])}
          onValueChange={(v) => {
            const n = Number(v)
            onChange(k === 'from' ? { ...value, from: n, to: Math.max(n, value.to) } : { ...value, to: n, from: Math.min(n, value.from) })
          }}
        >
          <SelectTrigger className="w-28" aria-label={t(`portion.${k}`)}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {verses.map((n) => (
              <SelectItem key={n} value={String(n)}>
                {t(`portion.${k}`)} {n}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ))}
    </div>
  )
}
