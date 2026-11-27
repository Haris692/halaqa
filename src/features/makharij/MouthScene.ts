import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import {
  AIRWAY,
  ARCH_LOWER,
  ARCH_UPPER,
  CHIN,
  EPIGLOTTIS,
  FOLD_BACK,
  FOLD_FRONT,
  JAW_PIVOT,
  LABELS,
  LOWER_LIP,
  MAXILLA,
  NECK,
  PALATE,
  SKULL,
  TONGUE_BELOW,
  UPPER_LIP,
  VELUM,
  VELUM_DOWN,
  VELUM_PIVOT,
  VELUM_UP,
  tongueWidth,
  type Tongue,
} from './anatomy'
import { backOut, camAt, filmOf, keyAt, rawAt, smoother, stepAt, type Cam, type Film } from './film'
import { bend, halfSlab, INCISOR, outline, smoothChain, type Pt } from './geometry'
import { poseOf, REST, type LipShape, type Pose, type Spot } from './poses'

/**
 * Bouche en coupe, en 3D (three.js) : on voit la coupe du milieu comme sur un schéma des
 * makhārij, et l'on peut tourner pour voir la langue, les dents et le palais en volume.
 * Pour chaque lettre, la langue, la mâchoire, les lèvres et le voile du palais prennent leur
 * position ; le point de sortie s'allume et de petites bulles montrent le trajet de l'air.
 */

const LIPS: Record<LipShape, { u: [number, number, number, number]; l: [number, number, number, number] }> = {
  // décalage x, décalage y, échelle y, échelle z (largeur de la bouche)
  rest: { u: [0, 0, 1, 1], l: [0, 0, 1, 1] },
  open: { u: [0, 0.08, 1, 1], l: [0, -0.08, 1, 1] },
  closed: { u: [0, -0.1, 1, 1], l: [0, 0.19, 1, 1] },
  pressed: { u: [0.02, -0.13, 0.92, 1], l: [0.02, 0.25, 0.92, 1] },
  round: { u: [0.34, -0.03, 1.05, 0.62], l: [0.32, 0.1, 1.05, 0.62] },
  spread: { u: [-0.08, 0.04, 0.96, 1.12], l: [-0.08, -0.04, 0.96, 1.12] },
  labiodental: { u: [0, 0.05, 1, 1], l: [-0.3, 0.14, 1, 1] },
}

/** forme numérique d'une position (pour passer en douceur de l'une à l'autre) */
type State = number[]
const TONGUE_N = 10
function toState(p: Pose): State {
  const lips = LIPS[p.lips]
  return [
    ...p.tongue.flatMap((q) => [q[0], q[1]]),
    p.jaw,
    ...lips.u,
    ...lips.l,
    p.velum === 'up' ? VELUM_UP : VELUM_DOWN,
    p.groove ?? 0,
    p.wide ?? 0,
    p.glottis === 'closed' ? 0.1 : p.glottis === 'open' ? -0.15 : 0,
  ]
}
const S = { jaw: TONGUE_N * 2, upper: TONGUE_N * 2 + 1, lower: TONGUE_N * 2 + 5, velum: TONGUE_N * 2 + 9, groove: TONGUE_N * 2 + 10, wide: TONGUE_N * 2 + 11, fold: TONGUE_N * 2 + 12 }

/** retourne une forme de haut en bas en gardant ses faces tournées vers l'extérieur */
function flipY(g: THREE.BufferGeometry) {
  g.scale(1, -1, 1)
  for (const name of ['position', 'normal', 'uv']) {
    const a = g.getAttribute(name) as THREE.BufferAttribute | undefined
    if (!a) continue
    for (let t = 0; t < a.count; t += 3)
      for (let k = 0; k < a.itemSize; k++) {
        const tmp = a.array[(t + 1) * a.itemSize + k]!
        a.array[(t + 1) * a.itemSize + k] = a.array[(t + 2) * a.itemSize + k]!
        a.array[(t + 2) * a.itemSize + k] = tmp
      }
  }
}

const deg = Math.PI / 180
/** un point de la mâchoire du bas, mâchoire ouverte de `angle` degrés */
function jawMove(p: readonly [number, number], angle: number): Pt {
  const a = -angle * deg
  const dx = p[0] - JAW_PIVOT[0]
  const dy = p[1] - JAW_PIVOT[1]
  return [JAW_PIVOT[0] + dx * Math.cos(a) - dy * Math.sin(a), JAW_PIVOT[1] + dx * Math.sin(a) + dy * Math.cos(a)]
}
const ss = THREE.MathUtils.smoothstep
/** la langue suit la mâchoire, surtout à l'avant */
const jawShare = (x: number) => 0.85 * ss(x, -0.5, 3.0)

// couleurs sobres pour l'anatomie ; seules les parties qui travaillent sont vives
// (point de sortie : lueur bleu clair ; partie de la langue : vert ; air : bleu)
const COLORS = {
  flesh: 0xdccfc6,
  fleshCut: 0xf0e8e2,
  mucosa: 0xd2b4b0,
  palateCut: 0xeddcd6,
  tongue: new THREE.Color(0xd9868d),
  tongueHl: new THREE.Color(0x22c55e),
  lips: 0xcf9497,
  lipsCut: 0xe2b3b4,
  teeth: 0xfbf8f2,
  velum: 0xd8a3a5,
  deep: 0x4d3a40,
  air: 0x38bdf8,
  spot: 0x22d3ee,
}

/** halo doux (dégradé radial), pour la lueur du point de sortie */
let glowTexture: THREE.Texture | null = null
function glow() {
  if (glowTexture) return glowTexture
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.25, 'rgba(255,255,255,0.75)')
  grad.addColorStop(0.6, 'rgba(255,255,255,0.18)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  glowTexture = new THREE.CanvasTexture(c)
  glowTexture.colorSpace = THREE.SRGBColorSpace
  return glowTexture
}

export interface MouthOptions {
  labels: Record<string, string>
  reducedMotion?: boolean
  /** densité de pixels imposée (enregistrement vidéo) */
  pixelRatio?: number
  /** pas de boucle d'animation : les images sont dessinées à la demande (renderAt) */
  manual?: boolean
}

export interface FilmCallbacks {
  onStep?: (index: number, film: Film) => void
  onTime?: (time: number, film: Film) => void
  onEnd?: () => void
}

interface Playing extends FilmCallbacks {
  film: Film
  /** heure de l'horloge où le film est à t = 0 */
  start: number
  step: number
}

/** ce que le film ajoute à la scène */
interface FilmFx {
  film: Film
  rest: State
  target: State
  ghost: THREE.Line
  arrows: { show: (draw: number, opacity: number) => void }[]
  ripples: THREE.Mesh[]
  trail: THREE.Mesh | null
  /** temps déjà simulé pour les bulles d'air */
  airT: number
}

/** décalage de départ de chaque valeur : la mâchoire part d'abord, puis les lèvres, le voile, la langue */
const DELAY: number[] = Array.from({ length: TONGUE_N * 2 + 13 }, (_, i) => {
  if (i < TONGUE_N * 2) return 0.12 // langue
  const k = i - TONGUE_N * 2
  if (k === 0 || k === 12) return 0 // mâchoire, gorge
  if (k <= 8) return 0.04 // lèvres
  if (k === 9) return 0.08 // voile
  return 0.12 // creux et largeur de la langue
})
const AIR_N = 30
const freshAir = () => Array.from({ length: AIR_N }, (_, i) => ({ u: i / AIR_N, hold: false }))

export class MouthScene {
  private renderer: THREE.WebGLRenderer
  private labelRenderer: CSS2DRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(30, 1, 0.5, 200)
  private controls: OrbitControls
  private resize: ResizeObserver
  private clock = new THREE.Clock()
  private disposables: { dispose: () => void }[] = []

  private jaw = new THREE.Group()
  private velum = new THREE.Group()
  private upperLip = new THREE.Group()
  private lowerLip = new THREE.Group()
  private foldFront!: THREE.Mesh
  private foldBack!: THREE.Mesh
  private tongue: THREE.Mesh
  private lipMats: THREE.MeshStandardMaterial[] = []
  private spots = new THREE.Group()
  private labels = new THREE.Group()
  private particles: THREE.InstancedMesh
  private flow: { curve: THREE.CatmullRomCurve3; stopAt: number | null; lateral: [number, number] | null } | null = null
  private air: { u: number; hold: boolean }[] = []

  private from: State = toState(REST)
  private to: State = toState(REST)
  private cur: State = toState(REST)
  private t = 1
  private dur = 0.7
  private pose: Pose = REST
  private shownPose: Pose | null = null
  private dirty = true
  private playing: Playing | null = null
  private fx: FilmFx | null = null
  private fxGroup = new THREE.Group()
  private hlK = { value: 1 }
  /** appelé juste après chaque image dessinée (pour l'enregistrement vidéo) */
  onRendered: (() => void) | null = null

  constructor(
    private container: HTMLElement,
    private options: MouthOptions,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    this.renderer.setPixelRatio(options.pixelRatio ?? Math.min(2, window.devicePixelRatio))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    container.appendChild(this.renderer.domElement)
    this.renderer.domElement.style.display = 'block'
    this.renderer.domElement.style.touchAction = 'none'

    this.labelRenderer = new CSS2DRenderer()
    Object.assign(this.labelRenderer.domElement.style, { position: 'absolute', inset: '0', pointerEvents: 'none' })
    container.appendChild(this.labelRenderer.domElement)

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb07868, 1.6))
    const key = new THREE.DirectionalLight(0xffffff, 2.2)
    key.position.set(8, 9, 14)
    this.scene.add(key)
    const fill = new THREE.DirectionalLight(0xffeedd, 0.7)
    fill.position.set(-8, 1, 6)
    this.scene.add(fill)

    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.enablePan = false
    this.controls.minDistance = 9
    this.controls.maxDistance = 32
    this.controls.minAzimuthAngle = -0.55
    this.controls.maxAzimuthAngle = 0.95
    this.controls.minPolarAngle = 0.9
    this.controls.maxPolarAngle = 2.1
    this.controls.target.set(1.7, -0.5, -0.6)
    this.setView('angle')

    this.buildStatic()
    this.tongue = new THREE.Mesh(
      new THREE.BufferGeometry(),
      [this.tongueMat(0.6), this.tongueMat(0.5)],
    )
    this.scene.add(this.tongue)
    this.scene.add(this.spots)
    this.scene.add(this.labels)
    this.scene.add(this.fxGroup)

    const dot = new THREE.SphereGeometry(0.075, 10, 8)
    this.disposables.push(dot)
    this.particles = new THREE.InstancedMesh(dot, this.mat(COLORS.air, { transparent: true, opacity: 0.9, depthTest: false, emissive: 0x0b6fa8 }), 30)
    this.particles.renderOrder = 10
    this.particles.frustumCulled = false
    this.scene.add(this.particles)
    this.air = freshAir()

    this.buildLabels()
    this.resize = new ResizeObserver(() => this.fit())
    this.resize.observe(container)
    this.fit()
    if (!options.manual) this.renderer.setAnimationLoop(() => this.frame())
  }

  // ------------------------------------------------------------ API

  setLetter(id: string | null, replay = false) {
    this.stopFilm(false)
    if (replay) this.cur = toState(REST)
    this.go(poseOf(id), 0.7)
    this.clearSpots()
  }

  /** Joue le petit film d'une lettre (à partir de `from` secondes, pour qui arrive en cours). */
  play(id: string, callbacks: FilmCallbacks = {}, from = 0): Film | null {
    const film = this.prepare(id)
    if (!film) return null
    this.playing = { ...callbacks, film, start: this.clock.getElapsedTime() - Math.max(0, from), step: -1 }
    return film
  }

  /** Prépare le film sans le lancer : renderAt(t) dessine ensuite l'image du temps t. */
  prepare(id: string): Film | null {
    const film = filmOf(id)
    if (!film) return null
    this.stopFilm(false)
    this.loadFilm(film)
    this.controls.enabled = false
    return film
  }

  /** Dessine l'image du film au temps t (rendu image par image, pour la vidéo). */
  renderAt(t: number) {
    if (!this.fx) return
    this.applyFilm(t)
    this.draw()
  }

  get isPlaying() {
    return !!this.playing
  }

  /** Arrête le film ; la bouche reste sur la position de la lettre. */
  stopFilm(notify = true) {
    const p = this.playing
    const film = p?.film ?? this.fx?.film
    this.playing = null
    if (!film) return
    this.unloadFilm()
    this.controls.enabled = true
    this.controls.update()
    this.go(film.pose, 0.5)
    if (notify) p?.onEnd?.()
  }

  /** la toile 3D (pour l'enregistrement) */
  get canvas() {
    return this.renderer.domElement
  }

  /** position à l'écran (pixels du cadre) d'un point de la scène */
  project(x: number, y: number, z: number): { x: number; y: number } {
    const v = new THREE.Vector3(x, y, z).project(this.camera)
    return { x: ((v.x + 1) / 2) * this.container.clientWidth, y: ((1 - v.y) / 2) * this.container.clientHeight }
  }

  /** nom des parties, placés à l'écran (pour les dessiner dans la vidéo) */
  projectedLabels(): { text: string; x: number; y: number }[] {
    if (!this.labels.visible) return []
    const w = this.container.clientWidth
    const h = this.container.clientHeight
    const v = new THREE.Vector3()
    const out: { text: string; x: number; y: number }[] = []
    for (const o of this.labels.children) {
      if (!(o instanceof CSS2DObject)) continue
      o.getWorldPosition(v).project(this.camera)
      if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) continue
      out.push({ text: o.element.textContent ?? '', x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h })
    }
    return out
  }

  setLabels(show: boolean) {
    this.labels.visible = show
  }

  setView(view: 'side' | 'angle') {
    if (this.playing) return
    const t = this.controls.target
    const [az, pol] = view === 'side' ? [0, Math.PI / 2] : [0.32, 1.4]
    this.placeCamera({ az, pol, dist: 22, target: [t.x, t.y, t.z] })
    this.controls.update()
  }

  /** cadre étroit (téléphone, vidéo verticale) : la caméra recule pour que la coupe tienne */
  private distScale = 1

  private placeCamera({ az, pol, dist: d, target }: Cam, scale = 1) {
    const dist = d * scale
    this.controls.target.set(...target)
    this.camera.position.set(
      target[0] + dist * Math.sin(pol) * Math.sin(az),
      target[1] + dist * Math.cos(pol),
      target[2] + dist * Math.sin(pol) * Math.cos(az),
    )
    this.camera.lookAt(this.controls.target)
  }

  /** passe en douceur à une position */
  private go(pose: Pose, dur: number) {
    this.from = [...this.cur]
    this.to = toState(pose)
    this.pose = pose
    this.dur = dur
    this.t = this.options.reducedMotion || dur <= 0 ? 1 : 0
    if (this.t === 1) this.cur = [...this.to]
    this.shownPose = null
    this.dirty = true
  }

  dispose() {
    this.playing = null
    this.onRendered = null
    this.unloadFilm()
    this.renderer.setAnimationLoop(null)
    this.resize.disconnect()
    this.controls.dispose()
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose()
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose()
      }
    })
    for (const d of this.disposables) d.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
    this.labelRenderer.domElement.remove()
  }

  // ------------------------------------------------------------ film

  /** ajoute à la scène ce que le film montre : contour de départ, flèches, ondes, trajet de l'air */
  private loadFilm(film: Film) {
    this.unloadFilm()
    const rest = toState(REST)
    const target = toState(film.pose)
    // trajet de l'air calculé sur la position finale
    this.cur = [...target]
    this.flow = this.flowPath(film.pose)
    this.showSpots(film.pose)
    this.air = freshAir()

    const where = (st: State) => {
      const jaw = st[S.jaw]!
      const tongue = Array.from({ length: TONGUE_N }, (_, i) => jawMove([st[i * 2]!, st[i * 2 + 1]!], jaw * jawShare(st[i * 2]!)))
      const lower = jawMove([4.95 + st[S.lower]!, -0.2 * st[S.lower + 2]! + st[S.lower + 1]!], jaw)
      const upper: Pt = [5.0 + st[S.upper]!, 0.08 * st[S.upper + 2]! + st[S.upper + 1]!]
      const a = st[S.velum]!
      const [vx, vy] = [-0.95 - VELUM_PIVOT[0], 0.8 - VELUM_PIVOT[1]]
      const velum: Pt = [VELUM_PIVOT[0] + vx * Math.cos(a) - vy * Math.sin(a), VELUM_PIVOT[1] + vx * Math.sin(a) + vy * Math.cos(a)]
      return { tongue, lower, upper, velum }
    }
    const a = where(rest)
    const b = where(target)
    const dist = (p: Pt, q: Pt) => Math.hypot(q[0] - p[0], q[1] - p[1])

    // contour de la langue au repos, en pointillés
    const ghostPts = smoothChain(a.tongue, 64).map(([x, y]) => new THREE.Vector3(x, y, 0.15))
    const ghost = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(ghostPts),
      new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.16, gapSize: 0.11, transparent: true, depthTest: false, depthWrite: false }),
    )
    ghost.computeLineDistances()
    ghost.renderOrder = 9
    this.fxGroup.add(ghost)

    // flèches du geste : la partie de la langue qui bouge le plus, les lèvres, le voile
    const moves: [Pt, Pt][] = []
    let best = -1
    let bestD = 0.3
    a.tongue.forEach((p, i) => {
      const d = dist(p, b.tongue[i]!)
      if (d > bestD) [best, bestD] = [i, d]
    })
    if (best >= 0) moves.push([a.tongue[best]!, b.tongue[best]!])
    // les lèvres seulement quand ce sont elles qui travaillent (pas quand la mâchoire bouge un peu)
    if (film.pose.lipHl || film.pose.lips === 'round') {
      if (dist(a.lower, b.lower) > 0.12) moves.push([a.lower, b.lower])
      if (dist(a.upper, b.upper) > 0.12) moves.push([a.upper, b.upper])
    }
    if (film.pose.velum === 'down' && dist(a.velum, b.velum) > 0.2) moves.push([a.velum, b.velum])
    const arrows = moves.slice(0, 3).map(([p, q]) => this.arrow(p, q))

    // ondes au contact
    const spot = film.pose.spots[0]
    const ripples = spot
      ? film.ripples.map(() => {
          const ring = new THREE.Mesh(
            new THREE.RingGeometry(0.86, 1, 64),
            new THREE.MeshBasicMaterial({ color: COLORS.spot, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }),
          )
          ring.position.set(spot[0], spot[1], spot[2] + 0.1)
          ring.renderOrder = 12
          ring.visible = false
          this.fxGroup.add(ring)
          return ring
        })
      : []

    // le trajet de l'air, comme une traînée de lumière
    let trail: THREE.Mesh | null = null
    if (this.flow) {
      trail = new THREE.Mesh(
        new THREE.TubeGeometry(this.flow.curve, 160, 0.1, 8),
        new THREE.MeshBasicMaterial({ color: COLORS.air, transparent: true, opacity: 0, depthTest: false, depthWrite: false }),
      )
      trail.renderOrder = 8
      this.fxGroup.add(trail)
    }

    this.fx = { film, rest, target, ghost, arrows, ripples, trail, airT: 0 }
    this.cur = [...rest]
    this.apply()
  }

  private unloadFilm() {
    for (const o of [...this.fxGroup.children]) {
      this.fxGroup.remove(o)
      o.traverse((c) => {
        if (c instanceof THREE.Mesh || c instanceof THREE.Line) {
          c.geometry.dispose()
          ;(c.material as THREE.Material).dispose()
        }
      })
    }
    this.fx = null
    this.hlK.value = 1
  }

  /** flèche courbe qui se dessine de p vers q (tracé de 0 à 1) */
  private arrow(p: Pt, q: Pt) {
    let [dx, dy] = [q[0] - p[0], q[1] - p[1]]
    const len = Math.hypot(dx, dy) || 1
    ;[dx, dy] = [dx / len, dy / len]
    // une flèche trop courte ne se voit pas : on la fait partir un peu plus loin
    const L = Math.max(len, 0.7)
    const start = new THREE.Vector3(q[0] - dx * L, q[1] - dy * L, 0.4)
    const end = new THREE.Vector3(q[0] - dx * 0.12, q[1] - dy * 0.12, 0.4)
    const bulge = 0.18 * L
    const ctrl = new THREE.Vector3((start.x + end.x) / 2 - dy * bulge, (start.y + end.y) / 2 + dx * bulge, 0.4)
    const curve = new THREE.QuadraticBezierCurve3(start, ctrl, end)
    const SEG = 48
    const RAD = 10
    const group = new THREE.Group()
    const mat = (color: number) => new THREE.MeshBasicMaterial({ color, transparent: true, depthTest: false, depthWrite: false })
    const outline = new THREE.Mesh(new THREE.TubeGeometry(curve, SEG, 0.075, RAD), mat(0x0b3d26))
    const line = new THREE.Mesh(new THREE.TubeGeometry(curve, SEG, 0.045, RAD), mat(0x4ade80))
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.4, 20), mat(0x4ade80))
    const headOut = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 20), mat(0x0b3d26))
    outline.renderOrder = 13
    headOut.renderOrder = 13
    line.renderOrder = 14
    head.renderOrder = 14
    group.add(outline, line, headOut, head)
    this.fxGroup.add(group)
    const up = new THREE.Vector3(0, 1, 0)
    const tan = new THREE.Vector3()
    return {
      show: (draw: number, opacity: number) => {
        group.visible = opacity > 0.01 && draw > 0.02
        if (!group.visible) return
        const n = Math.max(1, Math.round(draw * SEG)) * RAD * 6
        outline.geometry.setDrawRange(0, n)
        line.geometry.setDrawRange(0, n)
        const u = Math.min(1, Math.max(0.02, draw))
        const tip = curve.getPointAt(u)
        curve.getTangentAt(u, tan).normalize()
        for (const h of [head, headOut]) {
          h.position.copy(tip).addScaledVector(tan, -0.12)
          h.quaternion.setFromUnitVectors(up, tan)
          h.scale.setScalar(backOut(Math.min(1, draw * 4)))
        }
        for (const m of [outline, line, head, headOut]) (m.material as THREE.MeshBasicMaterial).opacity = opacity
      },
    }
  }

  /** met toute la scène dans l'état du film au temps t */
  private applyFilm(t: number) {
    const fx = this.fx!
    const f = fx.film
    const still = !!this.options.reducedMotion
    const ease = still ? (x: number) => (x < 0.5 ? 0 : 1) : smoother
    // la position : chaque partie part un peu après l'autre (la mâchoire, puis la langue)
    const r = rawAt(f.poseKeys, t)
    const state = fx.rest.map((v, i) => {
      const w = still ? (r < 0.5 ? 0 : 1) : smoother((r - DELAY[i]!) / 0.88)
      return v + (fx.target[i]! - v) * w
    })
    if (state.some((v, i) => Math.abs(v - this.cur[i]!) > 1e-6)) {
      this.cur = state
      this.apply()
    }
    this.t = 1
    this.pose = f.pose
    this.shownPose = f.pose
    this.placeCamera(camAt(f, t, still), this.distScale)

    this.animateSpots(t, keyAt(f.spotKeys, t, ease))
    this.hlK.value = keyAt(f.tongueKeys, t, ease)
    const ghost = keyAt(f.ghostKeys, t, ease)
    ;(fx.ghost.material as THREE.LineDashedMaterial).opacity = 0.9 * ghost
    fx.ghost.visible = ghost > 0.01
    const draw = keyAt(f.arrowDrawKeys, t, still ? () => 1 : (x) => 1 - (1 - x) ** 3)
    const vis = keyAt(f.arrowKeys, t, ease)
    for (const a of fx.arrows) a.show(draw, vis)
    const spot = f.pose.spots[0]
    fx.ripples.forEach((ring, i) => {
      const age = t - f.ripples[i]!
      ring.visible = !!spot && age >= 0 && age < 1.2 && !still
      if (!ring.visible) return
      const k = age / 1.2
      ring.scale.setScalar(spot![3] * (1 + 3.2 * (1 - (1 - k) ** 3)))
      ;(ring.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k) ** 1.5
    })
    // bulles d'air : simulées à pas fixe, donc identiques à chaque rendu
    if (t < fx.airT - 1e-6) {
      this.air = freshAir()
      fx.airT = 0
    }
    const H = 1 / 120
    while (fx.airT + H <= t) {
      this.stepAir(H, fx.airT)
      fx.airT += H
    }
    const air = keyAt(f.airKeys, t, ease)
    if (fx.trail) {
      ;(fx.trail.material as THREE.MeshBasicMaterial).opacity = 0.2 * air
      fx.trail.visible = air > 0.01
    }
    this.drawAir(air)
  }

  // ------------------------------------------------------------ construction

  /** partie de la langue qui travaille : jusqu'à 3 taches dorées calculées au pixel près */
  private hl = { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }
  private tongueMat(roughness: number) {
    const m = this.mat(COLORS.tongue.getHex(), { roughness })
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uHl = this.hl
      shader.uniforms.uHlK = this.hlK
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vPos;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPos = position;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vPos;\nuniform vec4 uHl[3];\nuniform float uHlK;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float k = 0.0;
          for (int i = 0; i < 3; i++) {
            if (uHl[i].w > 0.0) { vec3 d = vPos - uHl[i].xyz; k = max(k, exp(-dot(d, d) / (uHl[i].w * uHl[i].w))); }
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${COLORS.tongueHl.r.toFixed(3)}, ${COLORS.tongueHl.g.toFixed(3)}, ${COLORS.tongueHl.b.toFixed(3)}), smoothstep(0.25, 0.75, k) * 0.9 * uHlK);`,
        )
    }
    return m
  }

  private mat(color: number, extra: THREE.MeshStandardMaterialParameters = {}) {
    return new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...extra })
  }

  private slab(points: Parameters<typeof outline>[0], n: number, depth: number, cut: number, side: number, extra: Partial<Parameters<typeof halfSlab>[1]> = {}) {
    const g = halfSlab(outline(points, n), { depth, round: 0.25, ...extra })
    return new THREE.Mesh(g, [this.mat(cut, { roughness: 0.9 }), this.mat(side)])
  }

  private buildStatic() {
    const s = this.scene
    // fond des cavités (joues, arrière de la gorge)
    const wall = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(AIRWAY.map(([x, y]) => new THREE.Vector2(x, y)))), this.mat(COLORS.deep, { roughness: 1 }))
    wall.position.z = -2.7
    s.add(wall)

    s.add(this.slab(SKULL, 140, 4.5, COLORS.fleshCut, COLORS.flesh, { round: 0.6, deform: bend(0.12, 2.5, 6) }))
    s.add(this.slab(NECK, 60, 3.2, COLORS.fleshCut, COLORS.flesh, { round: 0.5 }))
    s.add(this.slab(EPIGLOTTIS, 30, 1.2, COLORS.palateCut, COLORS.mucosa, { round: 0.08 }))
    this.foldFront = this.slab(FOLD_FRONT, 16, 0.9, COLORS.palateCut, COLORS.mucosa, { round: 0.05 })
    this.foldBack = this.slab(FOLD_BACK, 16, 0.9, COLORS.palateCut, COLORS.mucosa, { round: 0.05 })
    s.add(this.foldFront, this.foldBack)

    // mâchoire du haut : le palais redescend sur les côtés jusqu'à la gencive des dents
    const upperJaw = bend(ARCH_UPPER.k, 1.0, 3.9)
    s.add(
      this.slab(MAXILLA, 90, 2.9, COLORS.palateCut, COLORS.mucosa, {
        round: 0.3,
        deform: (v) => {
          if (v.y < 2.25) v.y = THREE.MathUtils.lerp(v.y, Math.min(v.y, 1.0), ss(-v.z, 0.6, 2.0))
          upperJaw(v)
        },
      }),
    )
    this.teeth(s, ARCH_UPPER, true)

    // voile du palais (pivote)
    this.velum.position.set(VELUM_PIVOT[0], VELUM_PIVOT[1], 0)
    const velum = this.slab(VELUM, 50, 1.7, COLORS.palateCut, COLORS.velum, { round: 0.12 })
    velum.position.set(-VELUM_PIVOT[0], -VELUM_PIVOT[1], 0)
    this.velum.add(velum)
    s.add(this.velum)

    // lèvres
    const lipBend = bend(0.2, 3.5, 5.0)
    const upper = this.slab(UPPER_LIP, 60, 2.5, COLORS.lipsCut, COLORS.lips, { round: 0.3, deform: lipBend })
    const lower = this.slab(LOWER_LIP, 60, 2.5, COLORS.lipsCut, COLORS.lips, { round: 0.3, deform: lipBend })
    for (const m of [upper, lower]) this.lipMats.push(...(m.material as THREE.MeshStandardMaterial[]))
    this.upperLip.add(upper)
    this.lowerLip.add(lower)
    s.add(this.upperLip)

    // mâchoire du bas (pivote) : menton, dents et lèvre du bas
    this.jaw.position.set(JAW_PIVOT[0], JAW_PIVOT[1], 0)
    const inner = new THREE.Group()
    inner.position.set(-JAW_PIVOT[0], -JAW_PIVOT[1], 0)
    const lowerJaw = bend(ARCH_LOWER.k, 1.0, 3.9)
    inner.add(
      this.slab(CHIN, 90, 2.9, COLORS.fleshCut, COLORS.mucosa, {
        round: 0.3,
        deform: (v) => {
          if (v.y > -1.95 && v.x < 3.9) v.y = THREE.MathUtils.lerp(v.y, Math.max(v.y, -0.95), ss(-v.z, 0.6, 2.0))
          lowerJaw(v)
        },
      }),
    )
    this.teeth(inner, ARCH_LOWER, false)
    inner.add(this.lowerLip)
    this.jaw.add(inner)
    s.add(this.jaw)
  }

  /** Dents d'une demi-arcade, de l'incisive centrale à la deuxième molaire. */
  private teeth(parent: THREE.Object3D, arch: { a: number; k: number }, upper: boolean) {
    const mat = this.mat(COLORS.teeth, { roughness: 0.3 })
    // [type, largeur, hauteur du bord (y), hauteur de la couronne, épaisseur]
    const list: [string, number, number, number, number][] = upper
      ? [
          ['i', 0.62, -0.12, 1, 1],
          ['i', 0.5, -0.06, 0.92, 0.9],
          ['c', 0.56, -0.08, 1.05, 1.05],
          ['p', 0.52, 0.12, 0.75, 0.62],
          ['p', 0.5, 0.15, 0.72, 0.62],
          ['m', 0.72, 0.2, 0.68, 0.78],
          ['m', 0.66, 0.24, 0.64, 0.74],
        ]
      : [
          ['i', 0.42, 0.06, 0.82, 0.85],
          ['i', 0.46, 0.04, 0.84, 0.85],
          ['c', 0.52, 0.02, 0.95, 1],
          ['p', 0.52, 0.08, 0.72, 0.6],
          ['p', 0.52, 0.11, 0.7, 0.62],
          ['m', 0.78, 0.16, 0.66, 0.78],
          ['m', 0.72, 0.19, 0.64, 0.74],
        ]
    // arcade échantillonnée : longueur cumulée
    const samples: { x: number; z: number; s: number }[] = []
    let len = 0
    for (let i = 0; i <= 300; i++) {
      const z = (-3.2 * i) / 300
      const x = arch.a - arch.k * z * z
      if (i) len += Math.hypot(x - samples[i - 1]!.x, z - samples[i - 1]!.z)
      samples.push({ x, z, s: len })
    }
    const at = (s: number) => {
      const j = Math.max(1, samples.findIndex((p) => p.s >= s))
      const a = samples[j - 1]!
      const b = samples[j]!
      const f = (s - a.s) / (b.s - a.s || 1)
      return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, tx: b.x - a.x, tz: b.z - a.z }
    }
    let s = 0.03
    for (const [kind, w, edge, h, thick] of list) {
      const p = at(s + w / 2)
      s += w + 0.02
      const l = Math.hypot(p.tx, p.tz) || 1
      const n = { x: -p.tz / l, z: p.tx / l }
      let g: THREE.BufferGeometry
      if (kind === 'i' || kind === 'c') {
        const shape = new THREE.Shape(INCISOR.map(([x, y]) => new THREE.Vector2(x * thick * (kind === 'c' ? 1.15 : 1), y * h)))
        g = new THREE.ExtrudeGeometry(shape, { depth: w * 0.86, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2 })
        g.translate(0, 0, -w * 0.43)
        if (!upper) flipY(g)
        g.translate(0, edge, 0)
      } else {
        g = new RoundedBoxGeometry(thick, h, w * 0.92, 3, 0.12)
        g.translate(0, upper ? edge + h / 2 : edge - h / 2, 0)
      }
      const mesh = new THREE.Mesh(g, mat)
      mesh.position.set(p.x, 0, p.z)
      mesh.rotation.y = Math.atan2(-n.z, n.x)
      parent.add(mesh)
    }
  }

  private buildLabels() {
    for (const { key, at } of LABELS) {
      const text = this.options.labels[key]
      if (!text) continue
      const el = document.createElement('span')
      el.textContent = text
      el.className = 'mouth-label'
      const o = new CSS2DObject(el)
      o.position.set(at[0], at[1], at[2] + 0.05)
      this.labels.add(o)
    }
  }

  // ------------------------------------------------------------ animation

  private fit() {
    const w = this.container.clientWidth || 1
    const h = this.container.clientHeight || 1
    this.renderer.setSize(w, h)
    this.labelRenderer.setSize(w, h)
    this.camera.aspect = w / h
    // assez loin pour que toute la coupe tienne, même sur un écran étroit
    this.camera.fov = w / h < 0.8 ? 42 : 30
    // le film est cadré pour un écran large : sur un cadre plus étroit, on recule pour garder
    // la même largeur de vue (un peu moins, la bouche remplit alors la largeur)
    const halfW = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * (w / h)
    this.distScale = Math.min(2.4, Math.max(1, (0.476 / halfW) ** 0.8))
    this.camera.updateProjectionMatrix()
  }

  private draw() {
    this.renderer.render(this.scene, this.camera)
    this.labelRenderer.render(this.scene, this.camera)
    this.onRendered?.()
  }

  private frame() {
    const dt = Math.min(0.05, this.clock.getDelta())
    const time = this.clock.elapsedTime
    const p = this.playing
    if (p) {
      // le film suit l'horloge réelle : chaque image montre le bon moment, même si l'appareil rame
      const t = time - p.start
      this.applyFilm(Math.min(t, p.film.duration))
      const step = stepAt(p.film, t)
      if (step !== p.step) {
        p.step = step
        p.onStep?.(step, p.film)
      }
      p.onTime?.(Math.min(t, p.film.duration), p.film)
      this.draw()
      if (t >= p.film.duration) this.stopFilm()
      return
    }
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / this.dur)
      const e = this.t < 0.5 ? 4 * this.t ** 3 : 1 - (-2 * this.t + 2) ** 3 / 2
      this.cur = this.from.map((a, i) => a + (this.to[i]! - a) * e)
      this.dirty = true
    }
    if (this.dirty) {
      this.dirty = false
      this.apply()
    }
    if (this.t >= 1 && this.shownPose !== this.pose) {
      this.shownPose = this.pose
      this.showSpots(this.pose)
      this.flow = this.flowPath(this.pose)
      for (const a of this.air) a.hold = false
    }
    this.animateSpots(time)
    if (this.flow && this.t >= 1) {
      this.stepAir(dt, time)
      this.drawAir(1)
    } else this.particles.count = 0
    this.controls.update()
    this.draw()
  }

  /** applique la position courante (interpolée) aux pièces mobiles */
  private apply() {
    const c = this.cur
    this.jaw.rotation.z = -c[S.jaw]! * deg
    this.velum.rotation.z = c[S.velum]!
    const [ux, uy, usy, usz] = c.slice(S.upper, S.upper + 4) as [number, number, number, number]
    const [lx, ly, lsy, lsz] = c.slice(S.lower, S.lower + 4) as [number, number, number, number]
    this.upperLip.position.set(ux, uy, 0)
    this.upperLip.scale.set(1, usy, usz)
    this.lowerLip.position.set(lx, ly, 0)
    this.lowerLip.scale.set(1, lsy, lsz)
    this.foldFront.position.x = -c[S.fold]!
    this.foldBack.position.x = c[S.fold]!
    const tongue: Tongue = Array.from({ length: TONGUE_N }, (_, i) => [c[i * 2]!, c[i * 2 + 1]!] as const)
    this.buildTongue(tongue, c[S.jaw]!, c[S.groove]!, c[S.wide]!)
  }

  private buildTongue(points: Tongue, jaw: number, groove: number, wide: number) {
    const pts = points.map((p) => jawMove(p, jaw * jawShare(p[0])))
    const below = TONGUE_BELOW.map((p) => jawMove(p, jaw * jawShare(p[0])))
    const tip = pts[0]!
    const UP = 64
    const upper = smoothChain(pts, UP)
    const lower = smoothChain([pts[TONGUE_N - 1]!, ...below, [tip[0] - 0.14, tip[1] - 0.4], tip], 30)
    const contour = [...upper, ...lower.slice(1, -1)]
    const body = (x: number) => ss(x, 0.3, 1.0) * (1 - ss(x, 2.4, 3.2))
    const width = (x: number) => tongueWidth(x) + wide * body(x)
    const g = halfSlab(contour, {
      depth: (x) => width(x),
      round: 0.35,
      steps: 5,
      deform: (v, i) => {
        if (i >= UP) return
        const ends = ss(i, 0, 8) * (1 - ss(i, UP - 14, UP - 2))
        const w = width(v.x)
        const f = Math.min(1, -v.z / w)
        // dôme (les bords descendent) et creux au milieu (sīn, shīn)
        v.y += ends * (groove * ss(f, 0, 0.4) - 0.32 * ss(v.x, 0, 1.2) * f * f)
      },
    })
    this.tongue.geometry.dispose()
    this.tongue.geometry = g
  }

  private clearSpots() {
    for (const o of [...this.spots.children]) {
      this.spots.remove(o)
      if (o instanceof THREE.Mesh) o.geometry.dispose()
      if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) (o.material as THREE.Material).dispose()
    }
    for (const m of this.lipMats) m.emissive.setHex(0)
    for (const v of this.hl.value) v.set(0, 0, 0, 0)
  }

  private showSpots(p: Pose) {
    this.clearSpots()
    const add = ([x, y, z, r]: Spot, core: boolean) => {
      // lueur bleu clair, et un cœur blanc brillant
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: COLORS.spot, transparent: true, opacity: 0.8, depthTest: false, depthWrite: false }))
      halo.position.set(x, y, z + 0.3)
      halo.renderOrder = 11
      halo.userData.halo = true
      halo.userData.size = r * 4
      this.spots.add(halo)
      if (!core) return
      const dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: 0xffffff, transparent: true, depthTest: false, depthWrite: false }))
      dot.position.copy(halo.position)
      dot.renderOrder = 12
      dot.userData.size = Math.min(0.55, r * 1.6)
      this.spots.add(dot)
    }
    for (const s of p.spots) add(s, true)
    ;(p.tongueHl ?? []).slice(0, 3).forEach(([x, y, z, r], i) => this.hl.value[i]!.set(x, y, z, r))
    // bord de la langue (ḍād, lām) : la coupe devient transparente pour voir le côté
    const cut = (this.tongue.material as THREE.MeshStandardMaterial[])[0]!
    cut.transparent = !!p.lateral
    cut.opacity = p.lateral ? 0.45 : 1
    cut.depthWrite = !p.lateral
    cut.needsUpdate = true
    if (p.cavity) {
      for (const s of [
        [1.7, 1.15, 0, 0.95],
        [0.1, 1.1, 0, 0.7],
        [-1.1, -0.6, 0, 0.6],
        [-1.1, -2.6, 0, 0.5],
      ] as Spot[])
        add(s, false)
    }
  }

  /** halo qui pulse ; k (0 → 1) le fait apparaître avec un petit rebond */
  private animateSpots(time: number, k = 1) {
    const pulse = this.options.reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(time * 4)
    const pop = backOut(k)
    for (const o of this.spots.children) {
      o.visible = k > 0.01
      const size = (o.userData.size as number | undefined) ?? 1
      const m = (o as THREE.Sprite).material
      if (!o.userData.halo) {
        o.scale.setScalar(size * pop * (0.9 + 0.15 * pulse))
        m.opacity = k
        continue
      }
      m.opacity = (0.55 + 0.35 * pulse) * k
      o.scale.setScalar(size * (0.85 + 0.25 * pulse) * pop)
    }
    if (this.shownPose?.lipHl) for (const m of this.lipMats) m.emissive.setRGB(0.05 * pulse * k, 0.35 * pulse * k, 0.15 * pulse * k)
  }

  /** trajet de l'air pour une position : de la glotte vers la bouche (ou le nez) */
  private flowPath(p: Pose) {
    const c = this.cur
    const jaw = c[S.jaw]!
    const tongue = Array.from({ length: TONGUE_N }, (_, i) => jawMove([c[i * 2]!, c[i * 2 + 1]!], jaw * jawShare(c[i * 2]!)))
    const glottis: [number, number][] = [
      [-1.05, -6.4],
      [-1.05, -5.38],
      [-1.05, -4.3],
    ]
    // dans la gorge : entre la paroi et la racine de la langue
    const rootX = (y: number) => {
      for (let i = 6; i < TONGUE_N - 1; i++) {
        const a = tongue[i]!
        const b = tongue[i + 1]!
        if ((y <= a[1] && y >= b[1]) || (y >= a[1] && y <= b[1])) return a[0] + ((y - a[1]) / (b[1] - a[1] || 1)) * (b[0] - a[0])
      }
      return -0.6
    }
    const throat: [number, number][] = [-3, -2, -1].map((y) => [(-1.62 + rootX(y)) / 2, y])
    let pts: [number, number][]
    if (p.flow === 'nasal') {
      pts = [
        ...glottis,
        ...throat,
        [-1.22, 0.4],
        [-1.2, 1.9],
        [-0.9, 2.75],
        [0.2, 3.2],
        [1.8, 3.3],
        [3.6, 3.25],
        [4.8, 2.9],
        [5.45, 2.4],
        [6.6, 2.0],
      ]
    } else {
      // dans la bouche : à mi-chemin entre le dessus de la langue et le palais
      const topY = (x: number) => {
        let best = -Infinity
        for (let i = 0; i < 7; i++) {
          const a = tongue[i]!
          const b = tongue[i + 1]!
          const lo = Math.min(a[0], b[0])
          const hi = Math.max(a[0], b[0])
          if (x >= lo && x <= hi) best = Math.max(best, a[1] + ((x - a[0]) / (b[0] - a[0] || 1)) * (b[1] - a[1]))
        }
        return best === -Infinity ? 0 : best
      }
      const palY = (x: number) => {
        if (x <= PALATE[PALATE.length - 1]![0]) return 2.0
        for (let i = 0; i < PALATE.length - 1; i++) {
          const a = PALATE[i]!
          const b = PALATE[i + 1]!
          if (x <= a[0] && x >= b[0]) return a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1])
        }
        return 0.9
      }
      const mouth: [number, number][] = [-0.4, 0.4, 1.2, 2.0, 2.8, 3.4].map((x) => [x, (topY(x) + palY(x)) / 2])
      const upperLipY = 0.1 + c[S.upper + 1]!
      const lowerLipY = jawMove([5.0, -0.2 + c[S.lower + 1]!], jaw)[1]
      const lipsY = (upperLipY + lowerLipY) / 2
      const teethY = (-0.12 + jawMove([3.95, 0.06], jaw)[1]) / 2
      pts = [...glottis, ...throat, [-1.0, 0.2], ...mouth, [3.95, Math.max(teethY, -0.05)], [4.7, lipsY], [5.4, lipsY], [6.6, lipsY - 0.05]]
    }
    const curve = new THREE.CatmullRomCurve3(
      pts.map(([x, y]) => new THREE.Vector3(x, y, 0.12)),
      false,
      'centripetal',
    )
    // arrêt de l'air au point de sortie (lettres « fortes ») : le point du trajet le plus proche
    let stopAt: number | null = null
    const spot = p.spots[0]
    if (p.stop && spot) {
      let best = Infinity
      for (let i = 0; i <= 200; i++) {
        const q = curve.getPointAt(i / 200)
        const d = (q.x - spot[0]) ** 2 + (q.y - spot[1]) ** 2
        if (d < best) {
          best = d
          stopAt = i / 200
        }
      }
    }
    let lateral: [number, number] | null = null
    if (p.lateral && spot) lateral = [Math.max(0, (stopAt ?? 0.55) - 0.12), 0.85]
    return { curve, stopAt, lateral }
  }

  /** fait avancer les bulles d'air de dt secondes */
  private stepAir(dt: number, time: number) {
    const flow = this.flow
    if (!flow) return
    const speed = this.options.reducedMotion ? 0.12 : 0.28
    // lettres « fortes » : l'air s'accumule au point de sortie, puis part d'un coup
    const holding = flow.stopAt !== null && time % 2.4 < 1.5
    this.air.forEach((a, i) => {
      const next = a.u + speed * dt
      if (holding && a.u <= flow.stopAt! && next > flow.stopAt! - 0.004) a.u = flow.stopAt! - 0.004 * ((i * 7) % 5)
      else a.u = next >= 1 ? next - 1 : next
    })
  }

  /** place les bulles ; k (0 → 1) les fait apparaître ou disparaître */
  private drawAir(k: number) {
    const flow = this.flow
    if (!flow || k <= 0.01) {
      this.particles.count = 0
      return
    }
    this.particles.count = this.air.length
    const m = new THREE.Matrix4()
    const q = new THREE.Vector3()
    this.air.forEach((a, i) => {
      flow.curve.getPointAt(a.u, q)
      if (flow.lateral && a.u > flow.lateral[0] && a.u < flow.lateral[1]) q.z = -1.25 * Math.sin(((a.u - flow.lateral[0]) / (flow.lateral[1] - flow.lateral[0])) * Math.PI)
      const fade = Math.min(1, a.u * 12, (1 - a.u) * 8) * k
      m.makeScale(fade, fade, fade).setPosition(q)
      this.particles.setMatrixAt(i, m)
    })
    this.particles.instanceMatrix.needsUpdate = true
  }
}
