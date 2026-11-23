/**
 * Plan de la semaine (logique pure, section 5.8) : sabaq (portion nouvelle), sabqî (révisions
 * récentes), manzil (révisions anciennes), découpés en petites sessions quotidiennes ;
 * propositions automatiques par une répétition espacée simple.
 */

export interface Portion {
  surah: number
  from: number
  to: number
}

export const PLAN_PARTS = ['sabaq', 'sabqi', 'manzil'] as const
export type PlanPart = (typeof PLAN_PARTS)[number]

export interface PlanContent {
  days: number
  sabaq: Portion[]
  sabqi: Portion[]
  manzil: Portion[]
}

export interface PlanTask {
  /** clé de la case « fait » : d<jour>-<partie>-<n°> (contrainte en base) */
  key: string
  day: number
  part: PlanPart
  portion: Portion
}

export interface VerseRef {
  surah: number
  ayah: number
}

// ---------------------------------------------------------------- semaines

const pad = (n: number) => String(n).padStart(2, '0')
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** Lundi de la semaine de `d` (heure locale), au format AAAA-MM-JJ. */
export function weekStart(d: Date): string {
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
  return isoDate(monday)
}

export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
  return isoDate(new Date(y, m - 1, d + n))
}

/** Jour de la semaine (1 = lundi … 7 = dimanche) de `d` dans la semaine qui commence `start`, ou null. */
export function dayOfWeek(start: string, d: Date): number | null {
  const [y, m, day] = start.split('-').map(Number) as [number, number, number]
  const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(y, m - 1, day).getTime()) / 86_400_000)
  return diff >= 0 && diff < 7 ? diff + 1 : null
}

// ---------------------------------------------------------------- portions

export const portionSize = (p: Portion) => p.to - p.from + 1
export const totalVerses = (list: readonly Portion[]) => list.reduce((n, p) => n + portionSize(p), 0)

export function isValidPortion(p: Portion, verseCount?: number): boolean {
  return (
    Number.isInteger(p.surah) &&
    Number.isInteger(p.from) &&
    Number.isInteger(p.to) &&
    p.surah >= 1 &&
    p.surah <= 114 &&
    p.from >= 1 &&
    p.from <= p.to &&
    (verseCount === undefined || p.to <= verseCount)
  )
}

/** Versets d'une liste de portions, dans l'ordre. */
export function versesOf(list: readonly Portion[]): VerseRef[] {
  const out: VerseRef[] = []
  for (const p of list) for (let a = p.from; a <= p.to; a++) out.push({ surah: p.surah, ayah: a })
  return out
}

/** Regroupe des versets consécutifs (même sourate) en portions, dans l'ordre donné. */
export function toPortions(verses: readonly VerseRef[]): Portion[] {
  const out: Portion[] = []
  for (const v of verses) {
    const last = out[out.length - 1]
    if (last && last.surah === v.surah && last.to + 1 === v.ayah) last.to = v.ayah
    else out.push({ surah: v.surah, from: v.ayah, to: v.ayah })
  }
  return out
}

/** Découpe une suite de versets en `n` parts consécutives aussi égales que possible (parts vides omises). */
export function splitEvenly<T>(items: readonly T[], n: number): T[][] {
  const parts = Math.max(1, Math.min(n, items.length))
  const out: T[][] = []
  let start = 0
  for (let i = 0; i < parts; i++) {
    const size = Math.floor(items.length / parts) + (i < items.length % parts ? 1 : 0)
    out.push(items.slice(start, start + size))
    start += size
  }
  return out.filter((p) => p.length > 0)
}

// ---------------------------------------------------------------- sessions quotidiennes

/**
 * Sessions quotidiennes du plan. Le sabaq et le manzil sont répartis sur les jours (petits
 * morceaux consécutifs) ; le sabqî se répète chaque jour. Si une partie a moins de versets que
 * de jours, les derniers jours n'en ont pas.
 */
export function dailyTasks(plan: PlanContent): PlanTask[] {
  const days = Math.max(1, Math.min(7, Math.floor(plan.days)))
  const byDay: PlanTask[][] = Array.from({ length: days }, () => [])
  const spread = (part: PlanPart, list: readonly Portion[]) => {
    splitEvenly(versesOf(list), days).forEach((chunk, i) => {
      toPortions(chunk).forEach((portion) => byDay[i]!.push({ key: '', day: i + 1, part, portion }))
    })
  }
  spread('sabaq', plan.sabaq)
  for (let d = 0; d < days; d++) for (const portion of plan.sabqi) byDay[d]!.push({ key: '', day: d + 1, part: 'sabqi', portion: { ...portion } })
  spread('manzil', plan.manzil)
  return byDay.flatMap((tasks) => {
    const order = (t: PlanTask) => PLAN_PARTS.indexOf(t.part)
    const sorted = [...tasks].sort((a, b) => order(a) - order(b))
    const count: Record<PlanPart, number> = { sabaq: 0, sabqi: 0, manzil: 0 }
    return sorted.map((t) => ({ ...t, key: `d${t.day}-${t.part}-${++count[t.part]}` }))
  })
}

/** Écoutes avant récitation dans le mode entraînement : plus pour le nouveau. */
export const LISTEN_REPEAT: Record<PlanPart, number> = { sabaq: 3, sabqi: 1, manzil: 1 }

/** Lien vers le mode entraînement pour une session (la case se coche à la fin). */
export function trainingLink(task: PlanTask, planId: string): string {
  const p = task.portion
  return `/entrainement/sourate/${p.surah}?de=${p.from}&a=${p.to}&n=${LISTEN_REPEAT[task.part]}&plan=${planId}&tache=${task.key}`
}

/** Avancement : cases cochées / sessions (seules les clés du plan comptent). */
export function planProgress(tasks: readonly PlanTask[], done: ReadonlySet<string>) {
  const total = tasks.length
  const checked = tasks.filter((t) => done.has(t.key)).length
  return { total, checked, ratio: total ? checked / total : 0 }
}

// ---------------------------------------------------------------- répétition espacée

export interface ProgressRowWithDate extends VerseRef {
  status: 'new' | 'learning' | 'acquired' | 'review'
  last_reviewed_at: string | null
}

const key = (v: VerseRef) => `${v.surah}:${v.ayah}`

function excluded(list: readonly Portion[]): Set<string> {
  return new Set(versesOf(list).map(key))
}

/** Tri dans l'ordre du Mushaf, pour des portions lisibles. */
const mushafOrder = (a: VerseRef, b: VerseRef) => a.surah - b.surah || a.ayah - b.ayah

/**
 * Manzil proposé : d'abord les versets « à revoir », puis les versets acquis révisés il y a le
 * plus longtemps (jamais révisés en premier). Au plus `budget` versets, hors sabaq et sabqî.
 */
export function suggestManzil(rows: readonly ProgressRowWithDate[], opts: { exclude?: readonly Portion[]; budget: number }): Portion[] {
  const skip = excluded(opts.exclude ?? [])
  const age = (r: ProgressRowWithDate) => (r.last_reviewed_at ? Date.parse(r.last_reviewed_at) : 0)
  const picked = rows
    .filter((r) => (r.status === 'review' || r.status === 'acquired') && !skip.has(key(r)))
    .sort((a, b) => (a.status === b.status ? 0 : a.status === 'review' ? -1 : 1) || age(a) - age(b) || mushafOrder(a, b))
    .slice(0, Math.max(0, opts.budget))
  return toPortions([...picked].sort(mushafOrder))
}

/**
 * Sabqî proposé : versets « en cours », et versets acquis récemment (moins de `recentDays`
 * jours), hors sabaq. Au plus `budget` versets, les plus récents d'abord.
 */
export function suggestSabqi(
  rows: readonly ProgressRowWithDate[],
  opts: { exclude?: readonly Portion[]; budget: number; now: Date; recentDays?: number },
): Portion[] {
  const skip = excluded(opts.exclude ?? [])
  const limit = opts.now.getTime() - (opts.recentDays ?? 14) * 86_400_000
  const recent = (r: ProgressRowWithDate) => (r.last_reviewed_at ? Date.parse(r.last_reviewed_at) : 0)
  const picked = rows
    .filter((r) => !skip.has(key(r)) && (r.status === 'learning' || (r.status === 'acquired' && recent(r) >= limit)))
    .sort((a, b) => recent(b) - recent(a) || mushafOrder(a, b))
    .slice(0, Math.max(0, opts.budget))
  return toPortions([...picked].sort(mushafOrder))
}

/**
 * Sabaq proposé : les `size` versets qui suivent le dernier verset travaillé de la sourate en
 * cours d'apprentissage (Juz 'Amma d'An-Nâs vers An-Naba', ou ordre du Mushaf ailleurs).
 */
export function suggestSabaq(rows: readonly ProgressRowWithDate[], verseCounts: readonly number[], size: number): Portion[] {
  const known = new Set(rows.filter((r) => r.status !== 'new').map(key))
  // sourate commencée mais pas terminée, la plus récemment travaillée ; sinon la suivante après le Juz 'Amma appris
  const started = [...new Set(rows.filter((r) => r.status !== 'new').map((r) => r.surah))]
  const unfinished = started.filter((s) => {
    for (let a = 1; a <= (verseCounts[s - 1] ?? 0); a++) if (!known.has(`${s}:${a}`)) return true
    return false
  })
  const learningOrder = (s: number) => (s >= 78 ? 114 - s : 37 + s) // 114 → 0 … 78 → 36, puis 1, 2…
  const candidates = unfinished.length ? unfinished : Array.from({ length: 114 }, (_, i) => i + 1).filter((s) => !started.includes(s))
  const surah = [...candidates].sort((a, b) => learningOrder(a) - learningOrder(b))[0]
  if (!surah) return []
  const verses: VerseRef[] = []
  for (let a = 1; a <= (verseCounts[surah - 1] ?? 0) && verses.length < size; a++) if (!known.has(`${surah}:${a}`)) verses.push({ surah, ayah: a })
  return toPortions(verses)
}
