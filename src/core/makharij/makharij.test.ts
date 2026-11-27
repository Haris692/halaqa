import { describe, expect, it } from 'vitest'
import { docProblem, formatSize, parseShared, titleFromFile } from '@/core/documents/documents'
import { BEATS } from './beats'
import { plainWord, splitWord, TONGUE_PART, WORDS } from './examples'
import { camAt, filmOf, keyAt, smoother, stepAt } from '@/features/makharij/film'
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
  it('a un film et trois temps pour chaque lettre', () => {
    for (const l of LETTERS) {
      expect(BEATS[l.id], l.id).toHaveLength(3)
      const f = filmOf(l.id)!
      expect(f.letter.id).toBe(l.id)
      expect(f.steps.map((s) => s.kind)).toEqual(['title', 'where', 'move', 'touch', 'air', 'again'])
      expect(f.steps.filter((s) => s.beat).map((s) => s.text)).toEqual([...BEATS[l.id]!])
      for (const keys of [f.steps.map((s) => s.at), f.cams.map((c) => c.at), f.poseKeys.map((k) => k[0]), f.airKeys.map((k) => k[0])]) {
        expect([...keys].sort((a, b) => a - b)).toEqual(keys)
        expect(Math.max(...keys)).toBeLessThanOrEqual(f.duration)
      }
    }
    expect(filmOf('inconnue')).toBeNull()
  })

  it('note ce qui distingue la lettre sous le temps de l’air', () => {
    const air = (id: string) => filmOf(id)!.steps.find((s) => s.kind === 'air')!
    expect(air('qaf').sub).toContain('emphatique')
    expect(air('qaf').sub).toContain('qalqala')
    expect(air('nun').sub).toContain('ghunna')
    expect(air('lam').sub).toBeUndefined()
  })

  it('adoucit les mouvements et glisse la caméra sans à-coup', () => {
    // vitesse nulle aux deux bouts, milieu à mi-chemin
    expect(smoother(0)).toBe(0)
    expect(smoother(1)).toBe(1)
    expect(smoother(0.5)).toBeCloseTo(0.5)
    expect(smoother(0.01)).toBeLessThan(0.0001)
    const keys = [
      [0, 0],
      [2, 1],
    ] as const
    expect(keyAt(keys, -1)).toBe(0)
    expect(keyAt(keys, 1)).toBeCloseTo(0.5)
    expect(keyAt(keys, 3)).toBe(1)
    const f = filmOf('ba')!
    expect(camAt(f, 0)).toEqual(f.cams[0]!.cam)
    // la caméra passe par ses clés et reste entre elles (pas de dépassement)
    expect(camAt(f, f.cams[2]!.at).dist).toBeCloseTo(f.cams[2]!.cam.dist)
    for (let t = 0; t <= f.duration; t += 0.05) {
      const d = camAt(f, t).dist
      expect(d).toBeLessThanOrEqual(27 + 1e-9)
      expect(d).toBeGreaterThanOrEqual(13.2 - 1e-9)
    }
    // vitesse continue : pas de saut entre deux images voisines
    let prev = camAt(f, 0).dist
    for (let t = 1 / 60; t <= f.duration; t += 1 / 60) {
      const d = camAt(f, t).dist
      expect(Math.abs(d - prev)).toBeLessThan(0.15)
      prev = d
    }
    expect(stepAt(f, 0)).toBe(0)
    expect(stepAt(f, f.duration)).toBe(f.steps.length - 1)
  })
})

describe('mots d’exemple et langue vue de dessus', () => {
  it('donne deux mots pour chaque lettre, la lettre travaillée marquée', () => {
    for (const l of LETTERS) {
      const words = WORDS[l.id]
      expect(words, l.id).toHaveLength(2)
      for (const w of words!) {
        const { letter } = splitWord(w)
        expect(letter, w).not.toBe('')
        expect(plainWord(w)).not.toMatch(/[[\]]/)
      }
    }
    expect(splitWord('الْحَ[قُّ]')).toEqual({ before: 'الْحَ', letter: 'قُّ', after: '' })
  })

  it('n’indique une partie de la langue que pour les lettres de la langue', () => {
    expect(TONGUE_PART.dad).toBe('side')
    expect(TONGUE_PART.qaf).toBe('back')
    expect(TONGUE_PART.ba).toBeUndefined()
    for (const id of Object.keys(TONGUE_PART)) expect(LETTERS.some((l) => l.id === id)).toBe(true)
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
