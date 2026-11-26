/**
 * Anatomie de la bouche en coupe (plan médian), en centimètres : x vers l'avant (les lèvres),
 * y vers le haut, z vers le côté (la moitié gardée est en z ≤ 0, la coupe est à z = 0).
 * Un point suivi de 1 est un angle (pas d'arrondi).
 */

export type P = readonly [number, number] | readonly [number, number, 1]

/** Crâne, nez et paroi arrière de la gorge (au-dessus des fosses nasales, derrière le pharynx). */
export const SKULL: P[] = [
  [5.25, 2.2],
  [5.8, 2.3],
  [6.3, 2.75],
  [6.1, 3.35],
  [5.5, 4.1],
  [4.85, 4.85],
  [5.0, 5.3, 1],
  [-3.2, 5.3, 1],
  [-3.2, -6.6, 1],
  [-1.65, -6.6, 1],
  [-1.65, -4.5],
  [-1.6, -2],
  [-1.55, 0.5],
  [-1.45, 1.9],
  [-1.1, 2.85],
  [-0.4, 3.45],
  [0.9, 3.8],
  [2.6, 3.9],
  [4.1, 3.75],
  [5.0, 3.2],
  [5.35, 2.65],
]

/** Mâchoire du haut : le palais (côté bouche) et le plancher des fosses nasales. */
export const MAXILLA: P[] = [
  [0.6, 2.0, 1],
  [1.5, 2.05],
  [2.3, 2.0],
  [3.0, 1.82],
  [3.45, 1.45],
  [3.72, 1.08],
  [4.0, 0.88],
  [4.42, 0.92],
  [4.62, 1.4],
  [4.85, 1.95],
  [5.15, 2.2],
  [4.6, 2.48],
  [3.5, 2.6],
  [2.0, 2.55],
  [0.6, 2.4, 1],
]

/** Contour du palais (côté bouche), de l'avant vers l'arrière : sert au passage de l'air. */
export const PALATE: [number, number][] = [
  [4.0, 0.88],
  [3.72, 1.08],
  [3.45, 1.45],
  [3.0, 1.82],
  [2.3, 2.0],
  [1.5, 2.05],
  [0.6, 2.0],
]

/** Voile du palais et luette (au repos, abaissé) ; il pivote autour de VELUM_PIVOT. */
export const VELUM: P[] = [
  [0.6, 2.4, 1],
  [-0.2, 2.25],
  [-0.75, 1.75],
  [-0.98, 1.15],
  [-0.95, 0.8],
  [-0.78, 0.85],
  [-0.55, 1.35],
  [-0.1, 1.75],
  [0.6, 2.0, 1],
]
export const VELUM_PIVOT: [number, number] = [0.6, 2.2]
/** voile relevé (il ferme le passage du nez) / abaissé (le son passe par le nez) */
export const VELUM_UP = -0.5
export const VELUM_DOWN = 0

/** Lèvre du haut (au repos). */
export const UPPER_LIP: P[] = [
  [4.5, 1.65],
  [4.56, 0.6],
  [4.68, 0.12],
  [5.0, 0.08],
  [5.36, 0.22],
  [5.56, 0.62],
  [5.5, 1.2],
  [5.3, 1.85],
  [5.0, 2.08],
  [4.72, 1.95],
]

/** Lèvre du bas (au repos). */
export const LOWER_LIP: P[] = [
  [4.32, -0.24],
  [4.95, -0.2],
  [5.25, -0.4],
  [5.27, -0.82],
  [5.02, -1.25],
  [4.8, -1.42],
  [4.3, -1.32],
  [4.18, -0.72],
]

/** Menton et plancher de la bouche (bougent avec la mâchoire du bas). */
export const CHIN: P[] = [
  [4.12, -0.95],
  [4.32, -1.35],
  [4.82, -1.5],
  [5.12, -1.95],
  [5.2, -2.6],
  [4.9, -3.3],
  [4.0, -3.7],
  [2.6, -3.8],
  [1.3, -3.6],
  [0.6, -3.15],
  [1.4, -2.42],
  [2.6, -1.72],
  [3.3, -1.38],
  [3.62, -1.0],
  [3.78, -0.88],
]

/** Cou et larynx (devant la gorge, sous la langue). */
export const NECK: P[] = [
  [0.55, -3.3],
  [1.3, -3.7],
  [2.4, -3.95],
  [2.4, -6.6, 1],
  [-0.35, -6.6, 1],
  [-0.35, -5.6],
  [-0.3, -4.6],
  [-0.15, -3.75],
  [0.2, -3.35],
]

/** Épiglotte. */
export const EPIGLOTTIS: P[] = [
  [-0.2, -3.7],
  [-0.55, -3.0],
  [-0.85, -2.25],
  [-0.95, -2.15],
  [-0.75, -2.7],
  [-0.35, -3.55],
]

/** Cordes vocales (de face, de chaque côté de la glotte). */
export const FOLD_FRONT: P[] = [
  [-0.35, -5.2, 1],
  [-0.95, -5.33],
  [-0.95, -5.43],
  [-0.35, -5.5, 1],
]
export const FOLD_BACK: P[] = [
  [-1.65, -5.2, 1],
  [-1.65, -5.5, 1],
  [-1.15, -5.43],
  [-1.15, -5.33],
]

/** Fond des cavités (bouche, gorge, fosses nasales), vu à travers la coupe. */
export const AIRWAY: [number, number][] = [
  [-1.65, -6.6],
  [-1.65, -4.5],
  [-1.6, -2],
  [-1.55, 0.5],
  [-1.45, 1.9],
  [-1.1, 2.85],
  [-0.4, 3.45],
  [0.9, 3.8],
  [2.6, 3.9],
  [4.1, 3.75],
  [5.0, 3.2],
  [5.3, 2.6],
  [4.9, 2.2],
  [4.55, 1.6],
  [4.5, 0.6],
  [4.6, -0.3],
  [4.4, -1.3],
  [3.4, -1.7],
  [2.4, -2.1],
  [1.2, -2.8],
  [0.4, -3.4],
  [-0.2, -3.9],
  [-0.35, -4.6],
  [-0.35, -6.6],
]

/** Pivot de la mâchoire du bas (articulation, sur le côté). */
export const JAW_PIVOT: [number, number] = [-1.0, 2.8]

/** Arcade dentaire (centre des dents), en x selon z : x = A - K z². */
export const ARCH_UPPER = { a: 4.2, k: 0.55, y: 0 }
export const ARCH_LOWER = { a: 3.92, k: 0.6, y: 0 }

/**
 * Langue, contour du dessus de la pointe vers la racine (10 points) ; le dessous est fixe.
 * Au repos, la pointe derrière les incisives du bas.
 */
export type Tongue = readonly (readonly [number, number])[]
export const TONGUE_REST: Tongue = [
  [3.55, -0.35],
  [3.2, -0.02],
  [2.6, 0.38],
  [1.9, 0.68],
  [1.1, 0.78],
  [0.3, 0.55],
  [-0.45, -0.25],
  [-0.75, -1.35],
  [-0.62, -2.5],
  [-0.3, -3.0],
]
/** dessous de la langue, de la racine vers la pointe (le dernier point suit la pointe) */
export const TONGUE_BELOW: [number, number][] = [
  [0.3, -3.05],
  [1.4, -2.38],
  [2.6, -1.68],
  [3.25, -1.25],
]

/** Demi-largeur de la langue selon x (fine à la pointe, large au milieu). */
export function tongueWidth(x: number) {
  if (x > 3.3) return 0.55 + 0.25 * Math.max(0, 3.9 - x)
  if (x > 2.2) return 0.7 + ((3.3 - x) / 1.1) * 1.1
  if (x > 0.3) return 1.8
  return 1.8 - Math.min(0.5, (0.3 - x) * 0.35)
}

export const LABELS: { key: string; at: [number, number, number] }[] = [
  { key: 'lips', at: [5.9, -0.15, 0] },
  { key: 'teeth', at: [4.35, -0.75, 0] },
  { key: 'gum', at: [3.85, 1.45, 0] },
  { key: 'palate', at: [2.2, 2.25, 0] },
  { key: 'velum', at: [-0.3, 2.55, 0] },
  { key: 'tongue', at: [1.6, -0.4, 0] },
  { key: 'throat', at: [-1.15, -1.0, 0] },
  { key: 'glottis', at: [-1.0, -5.85, 0] },
  { key: 'nose', at: [2.4, 3.3, 0] },
]
