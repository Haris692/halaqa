import { describe, expect, it } from 'vitest'
import { audioExt, baseMime, errorsAt, formatDuration, homeworkState, pickRecorderMime, submissionPath, timedWordClasses } from './homework'
import {
  addDays,
  dailyTasks,
  dayOfWeek,
  planProgress,
  splitEvenly,
  suggestManzil,
  suggestSabaq,
  suggestSabqi,
  toPortions,
  totalVerses,
  trainingLink,
  weekStart,
  type ProgressRowWithDate,
} from './plan'

describe('semaines', () => {
  it('le lundi de la semaine', () => {
    expect(weekStart(new Date(2026, 10, 23))).toBe('2026-11-23') // lundi
    expect(weekStart(new Date(2026, 10, 29, 22))).toBe('2026-11-23') // dimanche soir
    expect(weekStart(new Date(2026, 11, 2))).toBe('2026-11-30')
    expect(addDays('2026-11-30', 7)).toBe('2026-12-07')
  })
  it('jour dans la semaine', () => {
    expect(dayOfWeek('2026-11-23', new Date(2026, 10, 23, 8))).toBe(1)
    expect(dayOfWeek('2026-11-23', new Date(2026, 10, 29))).toBe(7)
    expect(dayOfWeek('2026-11-23', new Date(2026, 10, 30))).toBeNull()
  })
})

describe('découpage', () => {
  it('parts aussi égales que possible', () => {
    expect(splitEvenly([1, 2, 3, 4, 5, 6, 7], 3)).toEqual([[1, 2, 3], [4, 5], [6, 7]])
    expect(splitEvenly([1, 2], 5)).toEqual([[1], [2]])
    expect(splitEvenly([], 5)).toEqual([])
  })
  it('regroupe les versets consécutifs', () => {
    expect(
      toPortions([
        { surah: 114, ayah: 5 },
        { surah: 114, ayah: 6 },
        { surah: 113, ayah: 1 },
        { surah: 113, ayah: 3 },
      ]),
    ).toEqual([
      { surah: 114, from: 5, to: 6 },
      { surah: 113, from: 1, to: 1 },
      { surah: 113, from: 3, to: 3 },
    ])
  })
})

describe('sessions quotidiennes', () => {
  const plan = {
    days: 5,
    sabaq: [{ surah: 78, from: 1, to: 10 }],
    sabqi: [{ surah: 112, from: 1, to: 4 }],
    manzil: [
      { surah: 114, from: 1, to: 6 },
      { surah: 113, from: 1, to: 5 },
    ],
  }
  const tasks = dailyTasks(plan)

  it('sabaq et manzil répartis, sabqî chaque jour', () => {
    const day1 = tasks.filter((t) => t.day === 1)
    expect(day1.map((t) => t.key)).toEqual(['d1-sabaq-1', 'd1-sabqi-1', 'd1-manzil-1'])
    expect(day1[0]!.portion).toEqual({ surah: 78, from: 1, to: 2 })
    expect(tasks.filter((t) => t.part === 'sabqi')).toHaveLength(5)
    // tout le sabaq et tout le manzil sont couverts une fois
    expect(totalVerses(tasks.filter((t) => t.part === 'sabaq').map((t) => t.portion))).toBe(10)
    expect(totalVerses(tasks.filter((t) => t.part === 'manzil').map((t) => t.portion))).toBe(11)
  })
  it('une part qui chevauche deux sourates donne deux sessions', () => {
    const day2 = tasks.filter((t) => t.day === 2 && t.part === 'manzil')
    // 11 versets sur 5 jours : 3, 2, 2, 2, 2 → jour 2 = 114:4-5
    expect(day2.map((t) => t.portion)).toEqual([{ surah: 114, from: 4, to: 5 }])
    const day3 = tasks.filter((t) => t.day === 3 && t.part === 'manzil')
    expect(day3.map((t) => t.key)).toEqual(['d3-manzil-1', 'd3-manzil-2'])
    expect(day3.map((t) => t.portion)).toEqual([
      { surah: 114, from: 6, to: 6 },
      { surah: 113, from: 1, to: 1 },
    ])
  })
  it('les clés respectent la contrainte de la base', () => {
    for (const t of tasks) expect(t.key).toMatch(/^d[1-7]-(sabaq|sabqi|manzil)-[0-9]{1,2}$/)
    expect(new Set(tasks.map((t) => t.key)).size).toBe(tasks.length)
  })
  it('lien vers l’entraînement et avancement', () => {
    expect(trainingLink(tasks[0]!, 'p1')).toBe('/entrainement/sourate/78?de=1&a=2&n=3&plan=p1&tache=d1-sabaq-1')
    expect(planProgress(tasks, new Set(['d1-sabaq-1', 'autre']))).toMatchObject({ total: tasks.length, checked: 1 })
  })
})

describe('répétition espacée', () => {
  const row = (surah: number, ayah: number, status: ProgressRowWithDate['status'], last: string | null): ProgressRowWithDate => ({
    surah,
    ayah,
    status,
    last_reviewed_at: last,
  })
  const rows = [
    row(114, 1, 'acquired', '2026-11-20T10:00:00Z'),
    row(114, 2, 'acquired', '2026-10-01T10:00:00Z'),
    row(114, 3, 'acquired', '2026-10-01T10:00:00Z'),
    row(113, 1, 'review', '2026-11-22T10:00:00Z'),
    row(113, 2, 'acquired', null),
    row(112, 1, 'learning', '2026-11-21T10:00:00Z'),
  ]

  it('manzil : « à revoir » puis les plus anciens, dans l’ordre du Mushaf', () => {
    expect(suggestManzil(rows, { budget: 3 })).toEqual([
      { surah: 113, from: 1, to: 2 },
      { surah: 114, from: 2, to: 2 },
    ])
    expect(suggestManzil(rows, { budget: 10, exclude: [{ surah: 114, from: 1, to: 3 }] })).toEqual([{ surah: 113, from: 1, to: 2 }])
  })
  it('sabqî : en cours et acquis récemment', () => {
    expect(suggestSabqi(rows, { budget: 10, now: new Date('2026-11-23T10:00:00Z') })).toEqual([
      { surah: 112, from: 1, to: 1 },
      { surah: 114, from: 1, to: 1 },
    ])
  })
  it('sabaq : suite de la sourate commencée', () => {
    const counts = Array.from({ length: 114 }, (_, i) => (i === 111 ? 4 : i === 112 ? 5 : i === 113 ? 6 : 10))
    expect(suggestSabaq(rows, counts, 3)).toEqual([{ surah: 114, from: 4, to: 6 }])
    expect(suggestSabaq([], counts, 2)).toEqual([{ surah: 114, from: 1, to: 2 }])
  })
})

describe('devoirs audio', () => {
  it('format d’enregistrement', () => {
    expect(pickRecorderMime((m) => m === 'audio/mp4')).toBe('audio/mp4')
    expect(pickRecorderMime(() => false)).toBeNull()
    expect(baseMime('audio/webm;codecs=opus')).toBe('audio/webm')
    expect(audioExt('audio/mp4')).toBe('m4a')
    expect(submissionPath('e1', 's1', 'audio/webm;codecs=opus')).toBe('e1/s1.webm')
  })
  it('durée et état', () => {
    expect(formatDuration(75_400)).toBe('1:15')
    expect(homeworkState([])).toBe('todo')
    expect(
      homeworkState([
        { created_at: '2026-11-20T10:00:00Z', reviewed_at: '2026-11-21T10:00:00Z' },
        { created_at: '2026-11-22T10:00:00Z', reviewed_at: null },
      ]),
    ).toBe('submitted')
  })
  it('erreurs surlignées au bon moment', () => {
    const list = [
      { id: 'a', word: '112:2:1', at_ms: 4200 },
      { id: 'b', word: '112:3:2', at_ms: 7800 },
    ]
    expect(errorsAt(list, 5000).active.map((e) => e.id)).toEqual(['a'])
    expect(errorsAt(list, 9000)).toMatchObject({ active: [{ id: 'b' }], past: [{ id: 'a' }] })
    expect(timedWordClasses(list, 1000).size).toBe(0)
    expect(timedWordClasses(list, 8000).get('112:3:2')).toBe('corr-error corr-now')
    expect(timedWordClasses(list, null).get('112:2:1')).toBe('corr-error')
  })
})
