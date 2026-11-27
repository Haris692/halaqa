import { BEATS } from '@/core/makharij/beats'
import { WORDS } from '@/core/makharij/examples'
import { letterById, makhrajOf, REGIONS, type Letter } from '@/core/makharij/letters'
import { poseOf, type Pose } from './poses'

/**
 * Petit film d'une lettre, façon motion design. Tout y est une fonction du temps : on peut
 * calculer n'importe quelle image (t = 3,25 s…) sans dépendre de la vitesse de l'appareil.
 * La vidéo est donc rendue image par image, parfaitement fluide.
 *
 * Déroulé : titre → la caméra glisse vers le point de sortie qui s'allume → le geste (flèche,
 * contour de départ, la langue se place) → le point (onde au contact) → l'air → « à ton tour ».
 */

/** position de la caméra autour d'une cible : angle horizontal, angle vertical, distance */
export interface Cam {
  az: number
  pol: number
  dist: number
  target: readonly [number, number, number]
}

export interface FilmStep {
  at: number
  kind: 'title' | 'where' | 'move' | 'touch' | 'air' | 'again'
  /** numéro du temps (1, 2, 3) pour le geste, le point et l'air */
  beat?: 1 | 2 | 3
  text: string
  sub?: string
}

/** courbe : valeurs aux instants clés, passage adouci entre deux clés */
export type Keys = readonly (readonly [number, number])[]

export interface Film {
  letter: Letter
  pose: Pose
  duration: number
  /** clés de la caméra, lissées sans à-coups (courbe monotone) */
  cams: readonly { at: number; cam: Cam }[]
  /** 0 = repos, 1 = position de la lettre */
  poseKeys: Keys
  /** point de sortie allumé */
  spotKeys: Keys
  /** partie de la langue qui travaille, en doré */
  tongueKeys: Keys
  /** contour de la langue au repos (en pointillés) */
  ghostKeys: Keys
  /** flèche du geste : tracé (0 → 1) et visibilité */
  arrowDrawKeys: Keys
  arrowKeys: Keys
  /** trajet de l'air */
  airKeys: Keys
  /** ondes au moment du contact */
  ripples: readonly number[]
  steps: readonly FilmStep[]
}

export const HOME_TARGET = [1.7, -0.5, -0.6] as const

/** adoucissement « smootherstep » : vitesse et accélération nulles aux deux bouts */
export const smoother = (x: number) => {
  const t = Math.min(1, Math.max(0, x))
  return t * t * t * (t * (t * 6 - 15) + 10)
}
/** petit rebond à l'arrivée (apparitions) */
export const backOut = (x: number) => {
  const t = Math.min(1, Math.max(0, x))
  const c = 1.6
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2
}

/** valeur d'une courbe au temps t (adoucie entre deux clés, constante avant et après) */
export function keyAt(keys: Keys, t: number, ease: (x: number) => number = smoother): number {
  if (!keys.length) return 0
  if (t <= keys[0]![0]) return keys[0]![1]
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i]!
    const [t1, v1] = keys[i + 1]!
    if (t <= t1) return t1 === t0 ? v1 : v0 + (v1 - v0) * ease((t - t0) / (t1 - t0))
  }
  return keys[keys.length - 1]![1]
}

/** avancement brut (linéaire) d'une courbe 0 → 1 : sert à décaler les parties qui bougent */
export function rawAt(keys: Keys, t: number) {
  return keyAt(keys, t, (x) => x)
}

/**
 * Interpolation cubique monotone (Fritsch–Carlson) : la caméra passe par chaque clé sans
 * dépasser, avec une vitesse continue — pas d'arrêt brusque entre deux plans.
 */
function monotone(times: readonly number[], values: readonly number[], t: number): number {
  const n = times.length
  if (t <= times[0]!) return values[0]!
  if (t >= times[n - 1]!) return values[n - 1]!
  const d: number[] = []
  for (let i = 0; i < n - 1; i++) d.push((values[i + 1]! - values[i]!) / (times[i + 1]! - times[i]!))
  const m: number[] = [0]
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1]! * d[i]! <= 0 ? 0 : (3 * (d[i - 1]! + d[i]!)) / (2 * (d[i - 1]! / d[i]! + 1) + (d[i]! / d[i - 1]! + 1)))
  m.push(0)
  let i = 0
  while (t > times[i + 1]!) i++
  const h = times[i + 1]! - times[i]!
  const s = (t - times[i]!) / h
  const h00 = 2 * s ** 3 - 3 * s ** 2 + 1
  const h10 = s ** 3 - 2 * s ** 2 + s
  const h01 = -2 * s ** 3 + 3 * s ** 2
  const h11 = s ** 3 - s ** 2
  return h00 * values[i]! + h10 * h * m[i]! + h01 * values[i + 1]! + h11 * h * m[i + 1]!
}

export function camAt(film: Film, t: number, still = false): Cam {
  if (still) return film.cams[2]!.cam
  const times = film.cams.map((c) => c.at)
  const ch = (f: (c: Cam) => number) =>
    monotone(
      times,
      film.cams.map((c) => f(c.cam)),
      t,
    )
  return { az: ch((c) => c.az), pol: ch((c) => c.pol), dist: ch((c) => c.dist), target: [ch((c) => c.target[0]), ch((c) => c.target[1]), ch((c) => c.target[2])] }
}

/** étape (sous-titre) affichée au temps t */
export function stepAt(film: Film, t: number): number {
  let i = 0
  while (i < film.steps.length - 1 && film.steps[i + 1]!.at <= t) i++
  return i
}

/** ce qui distingue la lettre, en une ligne (sous le temps de l'air) */
function traits(letter: Letter): string | undefined {
  const t: string[] = []
  if (letter.heavy) t.push('lettre emphatique : son plein (tafkhīm)')
  if (letter.qalqala) t.push('sākina, elle rebondit (qalqala)')
  if (letter.ghunna && letter.id !== 'ghunna') t.push('son du nez (ghunna)')
  if (!t.length) return undefined
  const s = t.join(' · ')
  return s[0]!.toUpperCase() + s.slice(1)
}

export function filmOf(id: string): Film | null {
  const letter = letterById(id)
  if (!letter) return null
  const pose = poseOf(id)
  const m = makhrajOf(letter)
  const region = REGIONS.find((r) => r.id === m.region)!
  const beats = BEATS[id] ?? [letter.how, m.title, '']
  const s = pose.spots[0]
  const [fx, fy] = s ? [s[0], s[1]] : [1.2, 0.2]
  // on s'approche du point de sortie sans perdre de vue la bouche ; la caméra vise un peu plus
  // bas pour que le sujet reste au-dessus du sous-titre
  const near = (k: number, drop: number): Cam['target'] => [HOME_TARGET[0] + (fx - HOME_TARGET[0]) * k, HOME_TARGET[1] + (fy - HOME_TARGET[1]) * k - drop, -0.4]
  const wideT: Cam['target'] = [HOME_TARGET[0], -2.2, HOME_TARGET[2]]
  const sub = traits(letter)

  return {
    letter,
    pose,
    duration: 21,
    cams: [
      { at: 0, cam: { az: 0.1, pol: 1.56, dist: 27, target: wideT } },
      { at: 2.6, cam: { az: 0.04, pol: 1.565, dist: 24.5, target: wideT } },
      { at: 5.0, cam: { az: 0.1, pol: 1.53, dist: 15.5, target: near(0.55, 1.0) } },
      { at: 8.4, cam: { az: 0.06, pol: 1.55, dist: 14.6, target: near(0.6, 1.0) } },
      { at: 11.4, cam: { az: 0.02, pol: 1.56, dist: 13.2, target: near(0.7, 0.9) } },
      { at: 15.2, cam: { az: 0.5, pol: 1.38, dist: 16.5, target: near(0.55, 1.0) } },
      { at: 17.2, cam: { az: 0.08, pol: 1.55, dist: 15.5, target: near(0.55, 1.0) } },
      { at: 21, cam: { az: 0.02, pol: 1.56, dist: 14.8, target: near(0.55, 1.0) } },
    ],
    poseKeys: [
      [0, 0],
      [6.2, 0],
      [8.6, 1],
      [16.0, 1],
      [17.0, 0],
      [17.5, 0],
      [18.9, 1],
    ],
    spotKeys: [
      [3.6, 0],
      [4.2, 1],
    ],
    tongueKeys: [
      [5.4, 0],
      [6.0, 1],
    ],
    ghostKeys: [
      [5.4, 0],
      [5.9, 1],
      [11.0, 1],
      [11.8, 0],
    ],
    arrowDrawKeys: [
      [5.6, 0],
      [6.6, 1],
    ],
    arrowKeys: [
      [5.6, 0],
      [5.7, 1],
      [8.2, 1],
      [8.9, 0],
    ],
    airKeys: [
      [11.6, 0],
      [12.2, 1],
      [15.8, 1],
      [16.2, 0],
      [18.9, 0],
      [19.3, 1],
    ],
    ripples: [8.5, 9.1, 18.8],
    steps: [
      { at: 0, kind: 'title', text: letter.name, sub: `${m.ar} · ${region.label}` },
      { at: 3.0, kind: 'where', text: m.title, sub: `Point de sortie n° ${m.n} sur 17` },
      { at: 5.4, kind: 'move', beat: 1, text: beats[0] },
      { at: 8.8, kind: 'touch', beat: 2, text: beats[1] },
      { at: 11.8, kind: 'air', beat: 3, text: beats[2], ...(sub ? { sub } : {}) },
      { at: 16.0, kind: 'again', text: WORDS[id] ? 'À ton tour : place ta langue comme ceci et lis ces mots.' : 'À ton tour : place ta langue comme ceci et prononce la lettre.' },
    ],
  }
}
