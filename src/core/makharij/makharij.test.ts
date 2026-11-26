import { describe, expect, it } from 'vitest'
import { docProblem, formatSize, parseShared, titleFromFile } from '@/core/documents/documents'
import { camAt, filmOf, stepAt } from '@/features/makharij/film'
import { POSE_IDS, poseOf, REST } from '@/features/makharij/poses'
import { LETTERS, lettersByRegion, MAKHARIJ, makhrajOf, regionOf } from './letters'

describe('points de sortie des lettres', () => {
  it('couvre les 28 lettres et la hamza, chacune une seule fois', () => {
    const chars = LETTERS.map((l) => l.char.replace('ْ', ''))
    for (const c of 'ءابتثجحخدذرزسشصضطظعغفقكلمنهوي') expect(chars).toContain(c)
    expect(new Set(LETTERS.map((l) => l.id)).size).toBe(LETTERS.length)
  })

  it('a 17 points de sortie, chacun utilisé', () => {
    expect(MAKHARIJ.map((m) => m.n)).toEqual(Array.from({ length: 17 }, (_, i) => i + 1))
    for (const m of MAKHARIJ) expect(LETTERS.some((l) => l.makhraj === m.n)).toBe(true)
  })

  it('range les lettres par zone, dans l’ordre', () => {
    const groups = lettersByRegion()
    expect(groups.map((g) => g.region.id)).toEqual(['jawf', 'halq', 'lisan', 'shafatan', 'khayshum'])
    expect(groups.flatMap((g) => g.letters)).toHaveLength(LETTERS.length)
    expect(groups.find((g) => g.region.id === 'halq')!.letters.map((l) => l.char)).toEqual(['ء', 'ه', 'ع', 'ح', 'غ', 'خ'])
  })

  it('classe correctement quelques lettres connues', () => {
    const by = (id: string) => LETTERS.find((l) => l.id === id)!
    expect(makhrajOf(by('qaf')).n).toBe(5)
    expect(makhrajOf(by('kaf')).n).toBe(6)
    expect(makhrajOf(by('dad')).n).toBe(8)
    expect(regionOf(by('fa'))).toBe('shafatan')
    // les lettres emphatiques (خص ضغط قظ)
    expect(LETTERS.filter((l) => l.heavy).map((l) => l.char).sort()).toEqual([...'خصضغطقظ'].sort())
    // qalqala : قطب جد
    expect(LETTERS.filter((l) => l.qalqala).map((l) => l.char).sort()).toEqual([...'قطبجد'].sort())
  })

  it('a une position de bouche pour chaque lettre', () => {
    for (const l of LETTERS) {
      expect(POSE_IDS).toContain(l.id)
      const p = poseOf(l.id)
      expect(p.tongue).toHaveLength(REST.tongue.length)
      // un point de sortie allumé (ou toute la cavité pour les lettres de prolongation)
      expect(p.spots.length > 0 || p.cavity).toBe(true)
    }
    expect(poseOf('inconnue')).toBe(REST)
  })

  it('fait passer le son par le nez pour la ghunna, le nūn et le mīm', () => {
    for (const id of ['ghunna', 'nun', 'mim']) {
      expect(poseOf(id).velum).toBe('down')
      expect(poseOf(id).flow).toBe('nasal')
    }
    expect(poseOf('ba').velum).toBe('up')
  })
})

describe('animation des lettres', () => {
  it('a un film pour chaque lettre, avec ses étapes dans l’ordre', () => {
    for (const l of LETTERS) {
      const f = filmOf(l.id)!
      expect(f.letter.id).toBe(l.id)
      expect(f.steps.map((s) => s.kind)).toEqual(['title', 'where', 'how', 'air', 'again'])
      expect(f.steps[2]!.text).toBe(l.how)
      for (const list of [f.steps, f.events, f.cams]) {
        const times = list.map((x) => x.at)
        expect([...times].sort((a, b) => a - b)).toEqual(times)
        expect(Math.max(...times)).toBeLessThanOrEqual(f.duration)
      }
    }
    expect(filmOf('inconnue')).toBeNull()
  })

  it('explique le trajet de l’air selon la lettre', () => {
    expect(filmOf('mim')!.steps[3]!.text).toContain('nez')
    expect(filmOf('qaf')!.steps[3]!.text).toContain('qalqala')
    expect(filmOf('qaf')!.steps[3]!.sub).toContain('emphatique')
    expect(filmOf('lam')!.steps[3]!.text).toContain('côté')
    expect(filmOf('alif')!.steps[3]!.text).toContain('allonge')
  })

  it('glisse la caméra en douceur et trouve l’étape du moment', () => {
    const f = filmOf('ba')!
    expect(camAt(f, 0)).toEqual(f.cams[0]!.cam)
    // à mi-chemin du plan large au gros plan : la caméra est entre les deux
    const mid = camAt(f, (f.cams[1]!.at + f.cams[2]!.at) / 2)
    expect(mid.dist).toBeLessThan(f.cams[1]!.cam.dist)
    expect(mid.dist).toBeGreaterThan(f.cams[2]!.cam.dist)
    expect(camAt(f, 3.5, true)).toEqual(f.cams[1]!.cam)
    expect(stepAt(f, 0)).toBe(0)
    expect(stepAt(f, f.duration)).toBe(f.steps.length - 1)
  })
})

describe('documents de classe', () => {
  it('lit le partage stocké en base avec prudence', () => {
    expect(parseShared(null)).toBeNull()
    expect(parseShared({ kind: 'doc', id: 'x', page: 3.7 })).toEqual({ kind: 'doc', id: 'x', page: 3 })
    expect(parseShared({ kind: 'doc', id: 'x' })).toEqual({ kind: 'doc', id: 'x', page: 1 })
    expect(parseShared({ kind: 'letter', id: 'qaf' })).toEqual({ kind: 'letter', id: 'qaf' })
    expect(parseShared({ kind: 'letter', id: 'qaf', play: 123 })).toEqual({ kind: 'letter', id: 'qaf', play: 123 })
    expect(parseShared({ kind: 'video', id: 'x' })).toBeNull()
  })

  it('n’accepte que les PDF et les images de 25 Mo au plus', () => {
    expect(docProblem({ type: 'application/pdf', size: 1000 })).toBeNull()
    expect(docProblem({ type: 'image/jpeg', size: 25 * 1024 * 1024 })).toBeNull()
    expect(docProblem({ type: 'application/zip', size: 10 })).toBe('doc_type')
    expect(docProblem({ type: 'application/pdf', size: 26 * 1024 * 1024 })).toBe('doc_size')
    expect(docProblem({ type: 'application/pdf', size: 0 })).toBe('doc_size')
  })

  it('propose un titre et une taille lisibles', () => {
    expect(titleFromFile('Leçon_3.pdf')).toBe('Leçon 3')
    expect(titleFromFile('.pdf')).toBe('Document')
    expect(formatSize(2048)).toBe('2 Ko')
    expect(formatSize(3.5 * 1024 * 1024)).toBe('3,5 Mo')
  })
})
