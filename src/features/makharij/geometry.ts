import * as THREE from 'three'
import type { P } from './anatomy'

/**
 * Formes de la bouche en coupe : un contour du plan médian, « épaissi » vers l'arrière (z ≤ 0)
 * avec des bords arrondis. La face de coupe (z = 0) est le groupe 0, le reste le groupe 1.
 */

export type Pt = [number, number]

/** Contour lissé (Catmull-Rom) puis rééchantillonné à pas régulier ; les angles sont gardés. */
export function outline(points: readonly P[], n: number): Pt[] {
  const corners = points.map((p, i) => (p.length === 3 ? i : -1)).filter((i) => i >= 0)
  const v = (p: P) => new THREE.Vector3(p[0], p[1], 0)
  if (corners.length === 0) {
    const curve = new THREE.CatmullRomCurve3(points.map(v), true, 'centripetal')
    return curve.getSpacedPoints(n).slice(0, n).map((q) => [q.x, q.y])
  }
  // chaînes entre deux angles, lissées séparément
  const chains: THREE.Vector3[][] = []
  for (let c = 0; c < corners.length; c++) {
    const from = corners[c]!
    const to = corners[(c + 1) % corners.length]!
    const chain: THREE.Vector3[] = []
    for (let i = from; ; i = (i + 1) % points.length) {
      chain.push(v(points[i]!))
      if (i === to && chain.length > 1) break
    }
    chains.push(chain)
  }
  const lengths = chains.map((ch) => ch.reduce((s, p, i) => (i ? s + p.distanceTo(ch[i - 1]!) : 0), 0))
  const total = lengths.reduce((a, b) => a + b, 0)
  const out: Pt[] = []
  chains.forEach((ch, i) => {
    const count = Math.max(2, Math.round((n * lengths[i]!) / total))
    const pts = ch.length === 2 ? new THREE.LineCurve3(ch[0]!, ch[1]!).getSpacedPoints(count) : new THREE.CatmullRomCurve3(ch, false, 'centripetal').getSpacedPoints(count)
    for (const q of pts.slice(0, -1)) out.push([q.x, q.y])
  })
  return out
}

/** Courbe ouverte lissée à travers des points, n échantillons réguliers. */
export function smoothChain(points: readonly (readonly [number, number])[], n: number): Pt[] {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(p[0], p[1], 0)),
    false,
    'centripetal',
  )
  return curve.getSpacedPoints(n - 1).map((q) => [q.x, q.y])
}

export interface SlabOptions {
  /** épaisseur vers l'arrière (selon le point du contour) */
  depth: number | ((x: number, y: number, i: number) => number)
  /** rayon des bords arrondis */
  round?: number
  steps?: number
  /** déformation finale d'un sommet (courbure de l'arcade, dôme de la langue…) */
  deform?: (v: THREE.Vector3, i: number, layer: number) => void
  /** couleur d'un sommet (sinon pas d'attribut de couleur) */
  color?: (v: THREE.Vector3, out: THREE.Color) => void
}

function signedArea(pts: readonly Pt[]) {
  let a = 0
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!
    const q = pts[(i + 1) % pts.length]!
    a += p[0] * q[1] - q[0] * p[1]
  }
  return a / 2
}

/** Épaissit un contour fermé vers z < 0, avec la face de coupe plate à z = 0. */
export function halfSlab(input: readonly Pt[], o: SlabOptions): THREE.BufferGeometry {
  const pts = signedArea(input) < 0 ? [...input].reverse() : [...input]
  const reversed = signedArea(input) < 0
  const n = pts.length
  const steps = o.steps ?? 4
  const layers = steps + 2
  // normales vers l'intérieur (contour dans le sens trigonométrique)
  const inward = pts.map((_, i) => {
    const a = pts[(i - 1 + n) % n]!
    const b = pts[(i + 1) % n]!
    const tx = b[0] - a[0]
    const ty = b[1] - a[1]
    const l = Math.hypot(tx, ty) || 1
    return [-ty / l, tx / l] as const
  })
  const idx = (i: number) => (reversed ? n - 1 - i : i)

  const pos: number[] = []
  const v = new THREE.Vector3()
  const push = (i: number, layer: number) => {
    const p = pts[i]!
    const d = typeof o.depth === 'number' ? o.depth : o.depth(p[0], p[1], idx(i))
    const r = Math.min(o.round ?? 0.2, d * 0.45)
    let z = 0
    let inset = 0
    if (layer === 1) z = -(d - r)
    else if (layer > 1) {
      const th = ((layer - 1) / steps) * (Math.PI / 2)
      z = -(d - r) - r * Math.sin(th)
      inset = r * (1 - Math.cos(th))
    }
    v.set(p[0] + inward[i]![0] * inset, p[1] + inward[i]![1] * inset, z)
    o.deform?.(v, idx(i), layer)
    pos.push(v.x, v.y, v.z)
  }
  // côtés (sommets partagés : ombrage lisse)
  for (let l = 0; l < layers; l++) for (let i = 0; i < n; i++) push(i, l)
  const capFront = pos.length / 3
  for (let i = 0; i < n; i++) push(i, 0)
  const capBack = pos.length / 3
  for (let i = 0; i < n; i++) push(i, layers - 1)

  const tris = THREE.ShapeUtils.triangulateShape(
    pts.map((p) => new THREE.Vector2(p[0], p[1])),
    [],
  ) as [number, number, number][]
  const index: number[] = []
  // face de coupe, tournée vers +z
  for (const [a, b, c] of tris) {
    const pa = pts[a]!
    const pb = pts[b]!
    const pc = pts[c]!
    const ccw = (pb[0] - pa[0]) * (pc[1] - pa[1]) - (pb[1] - pa[1]) * (pc[0] - pa[0]) > 0
    if (ccw) index.push(capFront + a, capFront + b, capFront + c)
    else index.push(capFront + a, capFront + c, capFront + b)
  }
  const frontCount = index.length
  for (let l = 0; l < layers - 1; l++) {
    for (let i = 0; i < n; i++) {
      const a = l * n + i
      const b = l * n + ((i + 1) % n)
      const c = (l + 1) * n + ((i + 1) % n)
      const d = (l + 1) * n + i
      index.push(a, d, c, a, c, b)
    }
  }
  for (const [a, b, c] of tris) {
    const pa = pts[a]!
    const pb = pts[b]!
    const pc = pts[c]!
    const ccw = (pb[0] - pa[0]) * (pc[1] - pa[1]) - (pb[1] - pa[1]) * (pc[0] - pa[0]) > 0
    if (ccw) index.push(capBack + a, capBack + c, capBack + b)
    else index.push(capBack + a, capBack + b, capBack + c)
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(index)
  g.addGroup(0, frontCount, 0)
  g.addGroup(frontCount, index.length - frontCount, 1)
  g.computeVertexNormals()
  if (o.color) {
    const col = new Float32Array(pos.length)
    const c = new THREE.Color()
    for (let i = 0; i < pos.length / 3; i++) {
      v.set(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!)
      o.color(v, c)
      col[i * 3] = c.r
      col[i * 3 + 1] = c.g
      col[i * 3 + 2] = c.b
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  }
  return g
}

/** Courbure de l'arcade : ce qui est devant recule sur les côtés. */
export const bend = (k: number, from: number, to: number) => (v: THREE.Vector3) => {
  const w = THREE.MathUtils.smoothstep(v.x, from, to)
  v.x -= k * v.z * v.z * w
}

/** Profil latéral d'une incisive (face externe vers +x), pointe en (0, 0). */
export const INCISOR: Pt[] = [
  [0, 0],
  [0.07, 0.25],
  [0.13, 0.55],
  [0.17, 0.95],
  [0.12, 1.2],
  [-0.12, 1.2],
  [-0.24, 0.95],
  [-0.3, 0.72],
  [-0.22, 0.42],
  [-0.07, 0.08],
]
