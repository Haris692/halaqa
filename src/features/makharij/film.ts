import { letterById, makhrajOf, REGIONS, type Letter } from '@/core/makharij/letters'
import { poseOf, type Pose } from './poses'

/**
 * Petit film d'une lettre, comme une vidéo de motion design : le titre, la caméra qui
 * s'approche du point de sortie, la langue qui se place lentement, l'air qui passe, un tour
 * autour de la bouche, puis « à ton tour ». Tout est calculé à partir des données de la
 * lettre ; la scène 3D le joue (et peut l'enregistrer en fichier vidéo).
 */

/** position de la caméra autour d'une cible : angle horizontal, angle vertical, distance */
export interface Cam {
  az: number
  pol: number
  dist: number
  target: readonly [number, number, number]
}

export type FilmEvent =
  | { at: number; do: 'rest' }
  | { at: number; do: 'hint' }
  | { at: number; do: 'pose'; dur: number }
  | { at: number; do: 'unpose'; dur: number }

export interface FilmStep {
  at: number
  kind: 'title' | 'where' | 'how' | 'air' | 'again'
  /** grande lettre arabe (titre, fin) */
  ar?: string
  text: string
  sub?: string
}

export interface Film {
  letter: Letter
  duration: number
  cams: { at: number; cam: Cam }[]
  events: FilmEvent[]
  steps: FilmStep[]
}

/** cible de la caméra en vue d'ensemble (la même que la vue normale) */
export const HOME_TARGET = [1.7, -0.5, -0.6] as const

/** centre de ce qui travaille pour cette lettre : le point de sortie, ou la bouche entière */
function focusOf(pose: Pose): [number, number] {
  const s = pose.spots[0]
  if (!s) return [1.2, 0.2]
  return [s[0], s[1]]
}

/** phrase sur le trajet de l'air, selon la position */
export function airText(letter: Letter, pose: Pose): string {
  if (pose.cavity) return "Rien ne bloque l'air : la voix s'allonge dans tout le vide de la bouche et de la gorge."
  if (pose.flow === 'nasal') return "Le voile du palais s'abaisse : le son passe par le nez (ghunna)."
  if (pose.glottis === 'closed') return "L'air est bloqué dans la gorge un instant, puis relâché d'un coup."
  if (pose.lateral) return "L'air passe sur le côté de la langue."
  if (pose.stop)
    return letter.qalqala
      ? "L'air est bloqué un instant puis relâché d'un coup ; sākina, la lettre rebondit (qalqala)."
      : "L'air est bloqué un instant, puis relâché."
  return "L'air passe par ce point de sortie sans être bloqué."
}

export function filmOf(id: string): Film | null {
  const letter = letterById(id)
  if (!letter) return null
  const pose = poseOf(id)
  const m = makhrajOf(letter)
  const region = REGIONS.find((r) => r.id === m.region)!
  const [fx, fy] = focusOf(pose)
  // on s'approche du point de sortie sans perdre de vue toute la bouche ; la caméra vise un peu
  // plus bas pour que le sujet reste au-dessus du sous-titre
  const near: Cam['target'] = [HOME_TARGET[0] + (fx - HOME_TARGET[0]) * 0.55, HOME_TARGET[1] + (fy - HOME_TARGET[1]) * 0.55 - 1.0, -0.4]
  const wide: Cam = { az: 0, pol: Math.PI / 2, dist: 25, target: [HOME_TARGET[0], -2.3, HOME_TARGET[2]] }
  const close: Cam = { az: 0.12, pol: 1.52, dist: 15, target: near }
  const turn: Cam = { az: 0.55, pol: 1.35, dist: 17, target: near }
  const side: Cam = { az: 0, pol: Math.PI / 2, dist: 16, target: near }

  const heavy = letter.heavy ? 'Lettre emphatique : le dos de la langue se relève, le son est plein.' : undefined
  return {
    letter,
    duration: 17,
    cams: [
      { at: 0, cam: wide },
      { at: 2.4, cam: wide },
      { at: 4.4, cam: close },
      { at: 7.6, cam: close },
      { at: 12.6, cam: turn },
      { at: 13.8, cam: side },
      { at: 17, cam: side },
    ],
    events: [
      { at: 0, do: 'rest' },
      { at: 3.0, do: 'hint' },
      { at: 5.4, do: 'pose', dur: 1.6 },
      { at: 13.0, do: 'unpose', dur: 0.7 },
      { at: 14.1, do: 'pose', dur: 0.8 },
    ],
    steps: [
      { at: 0, kind: 'title', ar: letter.char, text: letter.name, sub: `${m.ar} · ${region.label}` },
      { at: 2.6, kind: 'where', text: m.title, sub: `Point de sortie n° ${m.n} sur 17` },
      { at: 5.2, kind: 'how', text: letter.how },
      { at: 10.2, kind: 'air', text: airText(letter, pose), ...(heavy ? { sub: heavy } : {}) },
      { at: 13.6, kind: 'again', ar: letter.char, text: 'À ton tour : place ta langue comme ceci et prononce la lettre.' },
    ],
  }
}

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)

/** position de la caméra au temps t (glissée en douceur entre les plans ; sautée si `still`) */
export function camAt(film: Film, t: number, still = false): Cam {
  const c = film.cams
  let i = 0
  while (i < c.length - 1 && c[i + 1]!.at <= t) i++
  const a = c[i]!
  const b = c[Math.min(i + 1, c.length - 1)]!
  if (still || a === b) return a.cam
  const f = ease(Math.min(1, Math.max(0, (t - a.at) / (b.at - a.at))))
  const mix = (p: number, q: number) => p + (q - p) * f
  return {
    az: mix(a.cam.az, b.cam.az),
    pol: mix(a.cam.pol, b.cam.pol),
    dist: mix(a.cam.dist, b.cam.dist),
    target: [mix(a.cam.target[0], b.cam.target[0]), mix(a.cam.target[1], b.cam.target[1]), mix(a.cam.target[2], b.cam.target[2])],
  }
}

/** étape (sous-titre) affichée au temps t */
export function stepAt(film: Film, t: number): number {
  let i = 0
  while (i < film.steps.length - 1 && film.steps[i + 1]!.at <= t) i++
  return i
}
