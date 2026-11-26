import { TONGUE_REST, type Tongue } from './anatomy'

/**
 * Position de la bouche pour chaque lettre : langue (contour du dessus, mâchoire fermée),
 * ouverture de la mâchoire, lèvres, voile du palais, et ce qu'on met en lumière.
 */

export type LipShape = 'rest' | 'open' | 'closed' | 'pressed' | 'round' | 'spread' | 'labiodental'
export type Spot = readonly [number, number, number, number]

export interface Pose {
  tongue: Tongue
  /** ouverture de la mâchoire, en degrés */
  jaw: number
  lips: LipShape
  velum: 'up' | 'down'
  /** creux au milieu de la langue (sīn, shīn…) */
  groove?: number
  /** élargit (+) ou amincit (−) la langue sur les côtés */
  wide?: number
  /** point(s) de sortie : x, y, z, rayon */
  spots: Spot[]
  /** partie de la langue qui travaille : x, y, z, rayon */
  tongueHl?: Spot[]
  /** lèvres en lumière */
  lipHl?: boolean
  /** la cavité entière en lumière (lettres de prolongation) */
  cavity?: boolean
  flow: 'oral' | 'nasal'
  /** l'air est bloqué puis relâché */
  stop?: boolean
  /** l'air passe sur le côté de la langue */
  lateral?: boolean
  glottis?: 'closed' | 'open'
}

/** contour de la langue au repos, avec quelques points déplacés */
const t = (moves: Record<number, readonly [number, number]>): Tongue => TONGUE_REST.map((p, i) => moves[i] ?? p)

/** dos de la langue relevé vers le palais (itbāq) */
const RAISED = { 2: [2.85, 1.42], 3: [2.0, 1.72], 4: [1.1, 1.74], 5: [0.3, 1.38], 6: [-0.45, 0.25] } as const
/** fond de la langue relevé (isti'lā') */
const BACK_UP = { 4: [1.1, 1.18], 5: [0.25, 1.25], 6: [-0.55, 0.45] } as const

export const REST: Pose = { tongue: TONGUE_REST, jaw: 2, lips: 'rest', velum: 'up', spots: [], flow: 'oral' }

const POSES: Record<string, Pose> = {
  alif: {
    tongue: t({ 0: [3.55, -0.45], 1: [3.2, -0.22], 2: [2.6, 0.08], 3: [1.9, 0.3], 4: [1.1, 0.36], 5: [0.3, 0.15], 6: [-0.5, -0.5] }),
    jaw: 9,
    lips: 'open',
    velum: 'up',
    spots: [],
    cavity: true,
    flow: 'oral',
  },
  'waw-madd': { tongue: t({ 4: [1.1, 1.08], 5: [0.3, 1.0], 6: [-0.5, 0.1] }), jaw: 4, lips: 'round', velum: 'up', spots: [], cavity: true, flow: 'oral' },
  'ya-madd': { tongue: t({ 1: [3.2, 0.2], 2: [2.6, 1.0], 3: [1.9, 1.38], 4: [1.1, 1.3], 5: [0.3, 0.85] }), jaw: 3, lips: 'spread', velum: 'up', spots: [], cavity: true, flow: 'oral' },

  hamza: { tongue: TONGUE_REST, jaw: 4, lips: 'rest', velum: 'up', spots: [[-1.05, -5.38, 0, 0.32]], flow: 'oral', stop: true, glottis: 'closed' },
  ha2: { tongue: TONGUE_REST, jaw: 4, lips: 'rest', velum: 'up', spots: [[-1.05, -5.38, 0, 0.32]], flow: 'oral', glottis: 'open' },
  ayn: {
    tongue: t({ 6: [-0.75, -0.35], 7: [-1.22, -1.4], 8: [-0.95, -2.45] }),
    jaw: 5,
    lips: 'rest',
    velum: 'up',
    spots: [[-1.42, -1.6, 0, 0.36]],
    tongueHl: [[-1.15, -1.5, 0, 0.55]],
    flow: 'oral',
  },
  ha: {
    tongue: t({ 6: [-0.75, -0.35], 7: [-1.22, -1.4], 8: [-0.95, -2.45] }),
    jaw: 5,
    lips: 'rest',
    velum: 'up',
    spots: [[-1.42, -1.6, 0, 0.36]],
    tongueHl: [[-1.15, -1.5, 0, 0.55]],
    flow: 'oral',
  },
  ghayn: {
    tongue: t({ 4: [1.1, 1.22], 5: [0.25, 1.3], 6: [-0.55, 0.55], 7: [-0.85, -1.0] }),
    jaw: 4,
    lips: 'rest',
    velum: 'up',
    spots: [[-1.12, 0.72, 0, 0.32]],
    tongueHl: [[-0.35, 0.8, 0, 0.6]],
    flow: 'oral',
  },
  kha: {
    tongue: t({ 4: [1.1, 1.22], 5: [0.25, 1.3], 6: [-0.55, 0.55], 7: [-0.85, -1.0] }),
    jaw: 4,
    lips: 'rest',
    velum: 'up',
    spots: [[-1.12, 0.72, 0, 0.32]],
    tongueHl: [[-0.35, 0.8, 0, 0.6]],
    flow: 'oral',
  },

  qaf: {
    tongue: t({ 2: [2.6, 0.5], 3: [1.9, 1.08], 4: [1.0, 1.58], 5: [0.08, 1.98], 6: [-0.6, 1.0], 7: [-0.85, -0.9] }),
    jaw: 4,
    lips: 'rest',
    velum: 'up',
    spots: [[-0.2, 2.12, 0, 0.3]],
    tongueHl: [[0.0, 1.85, 0, 0.6]],
    flow: 'oral',
    stop: true,
  },
  kaf: {
    tongue: t({ 2: [2.6, 0.78], 3: [1.8, 1.5], 4: [1.0, 1.94], 5: [0.25, 1.52], 6: [-0.5, 0.4] }),
    jaw: 3,
    lips: 'rest',
    velum: 'up',
    spots: [[0.95, 2.04, 0, 0.3]],
    tongueHl: [[1.0, 1.85, 0, 0.6]],
    flow: 'oral',
    stop: true,
  },
  jim: {
    tongue: t({ 0: [3.5, -0.35], 1: [3.1, 0.32], 2: [2.6, 1.5], 3: [1.9, 1.98], 4: [1.1, 1.86], 5: [0.3, 1.1], 6: [-0.45, 0.05] }),
    jaw: 3,
    lips: 'rest',
    velum: 'up',
    spots: [[2.1, 2.02, 0, 0.3]],
    tongueHl: [[2.1, 1.9, 0, 0.6]],
    flow: 'oral',
    stop: true,
  },
  shin: {
    tongue: t({ 1: [3.15, 0.25], 2: [2.6, 1.32], 3: [1.9, 1.76], 4: [1.1, 1.68], 5: [0.3, 1.0], 6: [-0.45, 0.0] }),
    jaw: 2,
    lips: 'spread',
    velum: 'up',
    groove: 0.12,
    spots: [[2.1, 2.02, 0, 0.32]],
    tongueHl: [[2.1, 1.75, 0, 0.6]],
    flow: 'oral',
  },
  ya: {
    tongue: t({ 1: [3.15, 0.2], 2: [2.6, 1.18], 3: [1.9, 1.6], 4: [1.1, 1.55], 5: [0.3, 0.95] }),
    jaw: 3,
    lips: 'spread',
    velum: 'up',
    spots: [[2.1, 2.02, 0, 0.3]],
    tongueHl: [[2.1, 1.6, 0, 0.6]],
    flow: 'oral',
  },
  dad: {
    tongue: t({ 0: [3.6, 0.28], 1: [3.25, 0.82], ...RAISED }),
    jaw: 3,
    lips: 'rest',
    velum: 'up',
    wide: 0.22,
    spots: [[1.5, 0.95, -1.9, 0.34]],
    tongueHl: [[1.5, 1.05, -1.75, 0.65]],
    flow: 'oral',
    lateral: true,
  },
  lam: {
    tongue: t({ 0: [3.72, 0.98], 1: [3.35, 1.12], 2: [2.7, 0.92], 3: [1.9, 0.8], 4: [1.1, 0.8] }),
    jaw: 3,
    lips: 'rest',
    velum: 'up',
    wide: -0.35,
    spots: [
      [3.74, 1.08, 0, 0.28],
      [3.25, 1.05, -1.15, 0.24],
    ],
    tongueHl: [
      [3.6, 0.95, 0, 0.5],
      [3.1, 0.9, -0.75, 0.45],
    ],
    flow: 'oral',
    lateral: true,
  },
  nun: {
    tongue: t({ 0: [3.88, 0.78], 1: [3.45, 0.95], 2: [2.7, 0.76], 3: [1.9, 0.75], 4: [1.1, 0.75] }),
    jaw: 2,
    lips: 'rest',
    velum: 'down',
    spots: [[3.95, 0.86, 0, 0.28]],
    tongueHl: [[3.8, 0.75, 0, 0.45]],
    flow: 'nasal',
  },
  ra: {
    tongue: t({ 0: [3.62, 1.1], 1: [3.32, 1.36], 2: [2.7, 1.0], 3: [1.9, 0.8], 4: [1.1, 0.78] }),
    jaw: 3,
    lips: 'rest',
    velum: 'up',
    spots: [[3.55, 1.26, 0, 0.3]],
    tongueHl: [[3.45, 1.22, 0, 0.45]],
    flow: 'oral',
  },
  ta: {
    tongue: t({ 0: [3.98, 0.72], 1: [3.6, 0.9], 2: [2.9, 0.95], 3: [1.9, 0.8], 4: [1.1, 0.78] }),
    jaw: 2,
    lips: 'rest',
    velum: 'up',
    spots: [[4.04, 0.8, 0, 0.25]],
    tongueHl: [[3.92, 0.72, 0, 0.4]],
    flow: 'oral',
    stop: true,
  },
  dal: {
    tongue: t({ 0: [3.98, 0.72], 1: [3.6, 0.9], 2: [2.9, 0.95], 3: [1.9, 0.8], 4: [1.1, 0.78] }),
    jaw: 2,
    lips: 'rest',
    velum: 'up',
    spots: [[4.04, 0.8, 0, 0.25]],
    tongueHl: [[3.92, 0.72, 0, 0.4]],
    flow: 'oral',
    stop: true,
  },
  tta: {
    tongue: t({ 0: [3.98, 0.72], 1: [3.6, 0.95], ...RAISED }),
    jaw: 2,
    lips: 'rest',
    velum: 'up',
    spots: [[4.04, 0.8, 0, 0.25]],
    tongueHl: [
      [3.92, 0.72, 0, 0.4],
      [1.6, 1.7, 0, 0.8],
    ],
    flow: 'oral',
    stop: true,
  },
  tha: {
    tongue: t({ 0: [4.3, -0.18], 1: [3.9, 0.05], 2: [3.0, 0.45], 3: [1.9, 0.68] }),
    jaw: 4,
    lips: 'open',
    velum: 'up',
    spots: [[4.28, -0.1, 0, 0.24]],
    tongueHl: [[4.2, -0.12, 0, 0.38]],
    flow: 'oral',
  },
  dhal: {
    tongue: t({ 0: [4.3, -0.18], 1: [3.9, 0.05], 2: [3.0, 0.45], 3: [1.9, 0.68] }),
    jaw: 4,
    lips: 'open',
    velum: 'up',
    spots: [[4.28, -0.1, 0, 0.24]],
    tongueHl: [[4.2, -0.12, 0, 0.38]],
    flow: 'oral',
  },
  zza: {
    tongue: t({ 0: [4.3, -0.18], 1: [3.9, 0.1], ...RAISED, 2: [3.0, 1.0] }),
    jaw: 4,
    lips: 'open',
    velum: 'up',
    spots: [[4.28, -0.1, 0, 0.24]],
    tongueHl: [
      [4.2, -0.12, 0, 0.38],
      [1.6, 1.7, 0, 0.8],
    ],
    flow: 'oral',
  },
  sin: {
    tongue: t({ 0: [3.7, -0.2], 1: [3.42, 0.45], 2: [2.8, 0.95], 3: [1.9, 0.85], 4: [1.1, 0.8] }),
    jaw: 1,
    lips: 'spread',
    velum: 'up',
    groove: 0.15,
    spots: [[3.95, -0.03, 0, 0.24]],
    tongueHl: [[3.66, -0.1, 0, 0.38]],
    flow: 'oral',
  },
  zay: {
    tongue: t({ 0: [3.7, -0.2], 1: [3.42, 0.45], 2: [2.8, 0.95], 3: [1.9, 0.85], 4: [1.1, 0.8] }),
    jaw: 1,
    lips: 'spread',
    velum: 'up',
    groove: 0.15,
    spots: [[3.95, -0.03, 0, 0.24]],
    tongueHl: [[3.66, -0.1, 0, 0.38]],
    flow: 'oral',
  },
  sad: {
    tongue: t({ 0: [3.7, -0.2], 1: [3.42, 0.5], ...RAISED, 2: [2.85, 1.25] }),
    jaw: 1,
    lips: 'rest',
    velum: 'up',
    groove: 0.15,
    spots: [[3.95, -0.03, 0, 0.24]],
    tongueHl: [
      [3.66, -0.1, 0, 0.38],
      [1.6, 1.7, 0, 0.8],
    ],
    flow: 'oral',
  },

  fa: { tongue: TONGUE_REST, jaw: 3, lips: 'labiodental', velum: 'up', spots: [[4.3, -0.12, 0, 0.26]], lipHl: true, flow: 'oral' },
  ba: { tongue: TONGUE_REST, jaw: 1, lips: 'pressed', velum: 'up', spots: [[5.05, 0.0, 0, 0.3]], lipHl: true, flow: 'oral', stop: true },
  mim: { tongue: TONGUE_REST, jaw: 1, lips: 'closed', velum: 'down', spots: [[5.05, 0.0, 0, 0.3]], lipHl: true, flow: 'nasal' },
  waw: { tongue: t({ ...BACK_UP, 4: [1.1, 1.0] }), jaw: 2, lips: 'round', velum: 'up', spots: [[5.25, 0.0, 0, 0.3]], lipHl: true, flow: 'oral' },
  ghunna: {
    tongue: t({ 0: [3.88, 0.78], 1: [3.45, 0.95], 2: [2.7, 0.76], 3: [1.9, 0.75], 4: [1.1, 0.75] }),
    jaw: 2,
    lips: 'rest',
    velum: 'down',
    spots: [
      [2.4, 3.2, 0, 0.55],
      [5.5, 2.45, 0, 0.3],
    ],
    flow: 'nasal',
  },
}

export function poseOf(id: string | null | undefined): Pose {
  return (id && POSES[id]) || REST
}
export const POSE_IDS = Object.keys(POSES)
