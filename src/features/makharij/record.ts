import { BEAT_TITLES } from '@/core/makharij/beats'
import { splitWord, TONGUE_PART_LABEL, WORDS } from '@/core/makharij/examples'
import { makhrajOf } from '@/core/makharij/letters'
import { backOut, smoother, stepAt, type Film } from './film'
import { MouthScene } from './MouthScene'
import { drawTongueMap, tonguePartOf } from './tongueMap'

/**
 * Le film d'une lettre en fichier vidéo, rendu image par image (60 images par seconde) puis
 * encodé en MP4 (H.264) avec WebCodecs et mediabunny : chaque image est calculée pour son
 * instant exact, la vidéo est donc parfaitement fluide quel que soit l'appareil.
 *
 * Deux formats : vertical 1080 × 1920 (téléphone, statuts, réseaux) et horizontal
 * 1920 × 1080 (écran, vidéoprojecteur). Habillage inspiré des vidéos de tajwīd qui marchent :
 * anatomie sobre, une lueur sur le point de sortie avec son nom en arabe, la langue vue de
 * dessus, des mots du Coran avec la lettre en couleur.
 */

const FPS = 60

export type Layout = 'portrait' | 'landscape'
export const VIDEO_SIZE: Record<Layout, [number, number]> = { portrait: [1080, 1920], landscape: [1920, 1080] }

/** le navigateur sait-il encoder de la vidéo (WebCodecs) ? */
export function canRecordVideo() {
  return typeof window !== 'undefined' && typeof window.VideoEncoder === 'function' && typeof window.VideoFrame === 'function'
}

const GREEN = '#1f4d3a'
const GREEN_SOFT = '#2f6b52'
const LEAF = '#16a34a'
const CYAN = '#0891b2'
const GOLD = '#b8893b'
const INK = '#2a2118'
const MUTED = '#8a7b66'
const UI = "'Geist Variable', system-ui, sans-serif"
const AR = "'QPC Hafs', 'Amiri Quran', serif"
const ZWJ = '‍'

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const lerp = (a: number, b: number, k: number) => a + (b - a) * k
/** apparition adoucie entre t0 et t0 + d */
const fade = (t: number, t0: number, d = 0.5) => smoother((t - t0) / d)

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** où va chaque élément, en unités de dessin (720 ou 1280 de large) */
function layoutOf(layout: Layout, W: number, H: number) {
  if (layout === 'portrait') {
    const u = W / 720
    return { u, scene: { x: 0, y: 0, w: W, h: H }, header: true, captionBottom: H - 40 * u, stepperY: 196 * u, mapAt: { x: W - 166 * u, y: 266 * u } }
  }
  const u = W / 1280
  return { u, scene: { x: 0, y: 0, w: W, h: H }, header: false, captionBottom: H - 44 * u, stepperY: 30 * u, mapAt: { x: W - 196 * u, y: 96 * u } }
}

export function sceneSize(layout: Layout): [number, number] {
  const [W, H] = VIDEO_SIZE[layout]
  const r = layoutOf(layout, W, H).scene
  return [Math.round(r.w), Math.round(r.h)]
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width > max && line) {
      lines.push(line)
      line = word
    } else line = next
  }
  if (line) lines.push(line)
  return lines
}

/** un mot arabe centré en (cx, cy), la lettre travaillée en couleur (liaisons gardées par ZWJ) */
function drawWord(ctx: CanvasRenderingContext2D, word: string, cx: number, cy: number, size: number) {
  const { before, letter, after } = splitWord(word)
  const parts = [
    { text: before ? before + (letter ? ZWJ : '') : '', color: INK },
    { text: letter ? (before ? ZWJ : '') + letter + (after ? ZWJ : '') : '', color: LEAF },
    { text: after ? (letter ? ZWJ : '') + after : '', color: INK },
  ].filter((p) => p.text)
  ctx.save()
  ctx.font = `${size}px ${AR}`
  ctx.direction = 'rtl'
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  const widths = parts.map((p) => ctx.measureText(p.text).width)
  const total = widths.reduce((a, b) => a + b, 0)
  let x = cx + total / 2
  parts.forEach((p, i) => {
    ctx.fillStyle = p.color
    ctx.fillText(p.text, x, cy)
    x -= widths[i]!
  })
  ctx.restore()
  return total
}

function card(ctx: CanvasRenderingContext2D, r: Rect, radius: number, u: number, fill = 'rgba(255,255,255,0.95)') {
  ctx.save()
  ctx.shadowColor = 'rgba(42,33,24,0.16)'
  ctx.shadowBlur = 26 * u
  ctx.shadowOffsetY = 8 * u
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.roundRect(r.x, r.y, r.w, r.h, radius)
  ctx.fill()
  ctx.restore()
}

/** Dessine une image complète de la vidéo. */
export function compose(ctx: CanvasRenderingContext2D, scene: MouthScene, film: Film, t: number, layout: Layout = 'landscape') {
  const { width: W, height: H } = ctx.canvas
  const L = layoutOf(layout, W, H)
  const { u } = L
  const letter = film.letter
  const m = makhrajOf(letter)

  const bg = ctx.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#f2eee9')
  bg.addColorStop(1, '#f2eee9')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  ctx.drawImage(scene.canvas, L.scene.x, L.scene.y, L.scene.w, L.scene.h)
  // fondu doux sur les bords : on ne voit plus les coupes droites du modèle
  {
    const [cx, cy, rx, ry] = layout === 'portrait' ? [W * 0.5, H * 0.47, W * 0.66, H * 0.36] : [W * 0.56, H * 0.46, W * 0.5, H * 0.66]
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(rx, ry)
    const v = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    v.addColorStop(0.62, 'rgba(242,238,233,0)')
    v.addColorStop(0.9, 'rgba(242,238,233,0.85)')
    v.addColorStop(1, 'rgba(242,238,233,1)')
    ctx.fillStyle = v
    ctx.fillRect(-cx / rx, -cy / ry, W / rx, H / ry)
    ctx.restore()
  }

  const i = stepAt(film, t)
  const step = film.steps[i]!
  const next = film.steps[i + 1]
  const at = (kind: string) => film.steps.find((s) => s.kind === kind)!.at
  const again = at('again')

  // ---- étiquette fléchée vers le point de sortie : la lettre et le nom du point en arabe
  const spot = film.pose.spots[0]
  const callK = fade(t, 4.0, 0.6) * (L.header ? 1 : 1 - fade(t, again - 0.4, 0.4))
  if (spot && callK > 0.01) {
    const p = scene.project(spot[0], spot[1], spot[2] + 0.3)
    const sx = L.scene.x + (p.x * L.scene.w) / (scene.canvas.clientWidth || L.scene.w)
    const sy = L.scene.y + (p.y * L.scene.h) / (scene.canvas.clientHeight || L.scene.h)
    ctx.save()
    ctx.globalAlpha = callK
    ctx.font = `${30 * u}px ${AR}`
    // nom du point en arabe, sur deux lignes s'il est long
    const arLines = wrap(ctx, m.ar, 290 * u).slice(0, 2)
    const textW = Math.min(Math.max(...arLines.map((l) => ctx.measureText(l).width)), 300 * u)
    const boxW = textW + 80 * u
    const boxH = (arLines.length > 1 ? 96 : 56) * u
    // côté où il y a de la place, un peu au-dessus
    const left = sx > L.scene.x + L.scene.w * 0.55
    const gap = 70 * u
    const bx = Math.max(L.scene.x + 16 * u, Math.min(L.scene.x + L.scene.w - boxW - 16 * u, left ? sx - gap - boxW : sx + gap))
    const by = Math.max(L.scene.y + 70 * u, Math.min(L.scene.y + L.scene.h - boxH - 16 * u, sy - boxH - 36 * u))
    // trait + pointe vers le point
    const ex = left ? bx + boxW : bx
    const ey = by + boxH / 2
    const ang = Math.atan2(sy - ey, sx - ex)
    const len = Math.max(0, Math.hypot(sx - ex, sy - ey) - 22 * u) * smoother((t - 4.0) / 0.6)
    const tx = ex + Math.cos(ang) * len
    const ty = ey + Math.sin(ang) * len
    ctx.strokeStyle = CYAN
    ctx.lineWidth = 3 * u
    ctx.beginPath()
    ctx.moveTo(ex, ey)
    ctx.lineTo(tx, ty)
    ctx.stroke()
    ctx.fillStyle = CYAN
    ctx.beginPath()
    ctx.moveTo(tx + Math.cos(ang) * 10 * u, ty + Math.sin(ang) * 10 * u)
    ctx.lineTo(tx + Math.cos(ang + 2.5) * 12 * u, ty + Math.sin(ang + 2.5) * 12 * u)
    ctx.lineTo(tx + Math.cos(ang - 2.5) * 12 * u, ty + Math.sin(ang - 2.5) * 12 * u)
    ctx.fill()
    card(ctx, { x: bx, y: by, w: boxW, h: boxH }, 18 * u, u)
    ctx.strokeStyle = CYAN
    ctx.lineWidth = 2 * u
    ctx.beginPath()
    ctx.roundRect(bx, by, boxW, boxH, 18 * u)
    ctx.stroke()
    ctx.direction = 'rtl'
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = CYAN
    ctx.font = `${34 * u}px ${AR}`
    ctx.fillText(letter.char, bx + boxW - 16 * u, by + boxH / 2 + 3 * u)
    ctx.fillStyle = INK
    ctx.font = `${30 * u}px ${AR}`
    arLines.forEach((l, k) => ctx.fillText(l, bx + boxW - 58 * u, by + boxH / 2 + 3 * u + (k - (arLines.length - 1) / 2) * 40 * u, textW))
    ctx.restore()
  }

  // ---- la langue vue de dessus (lettres de la langue)
  const part = tonguePartOf(letter.id)
  if (part) {
    const k = fade(t, at('touch') - 0.6, 0.6)
    if (k > 0.01) {
      const w = layout === 'portrait' ? 130 * u : 160 * u
      const r = { x: L.mapAt.x, y: L.mapAt.y, w, h: w * 1.18 + 66 * u }
      ctx.save()
      ctx.globalAlpha = k
      ctx.translate(0, (1 - k) * 16 * u)
      card(ctx, r, 18 * u, u)
      ctx.fillStyle = MUTED
      ctx.font = `500 ${13 * u}px ${UI}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('Vue de dessus', r.x + w / 2, r.y + 16 * u)
      const mw = w * 0.6
      drawTongueMap(ctx, part, r.x + (w - mw) / 2, r.y + 28 * u, mw, fade(t, at('touch') - 0.2, 0.8))
      ctx.fillStyle = LEAF
      ctx.font = `600 ${14 * u}px ${UI}`
      const lines = wrap(ctx, TONGUE_PART_LABEL[part], w - 16 * u).slice(0, 3)
      lines.forEach((l, k2) => ctx.fillText(l, r.x + w / 2, r.y + 34 * u + mw * 1.4 + 6 * u + k2 * 17 * u))
      ctx.restore()
    }
  }

  // ---- marque
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  ctx.direction = 'ltr'
  ctx.font = `600 ${15 * u}px ${UI}`
  ctx.fillStyle = 'rgba(31,77,58,0.7)'
  ctx.fillText('Halaqa · prononciation des lettres', W - 28 * u, 30 * u)

  // ---- la lettre
  const intro = backOut(clamp01(t / 0.7))
  if (L.header) {
    // en tête (format vertical) : la lettre, son nom, son point de sortie
    const size = 118 * u * lerp(0.6, 1, intro)
    const cx = 36 * u + 59 * u
    const cy = 62 * u + 59 * u
    ctx.save()
    ctx.globalAlpha = clamp01(t / 0.4)
    card(ctx, { x: cx - size / 2, y: cy - size / 2, w: size, h: size }, size * 0.2, u, GREEN)
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.font = `${Math.round(size * 0.58)}px ${AR}`
    ctx.fillText(letter.char, cx, cy + size * 0.07)
    const tx = 36 * u + 118 * u + 22 * u
    const k = fade(t, 0.3, 0.6)
    ctx.globalAlpha = k
    ctx.translate((1 - k) * 20 * u, 0)
    ctx.textAlign = 'left'
    ctx.fillStyle = INK
    ctx.font = `700 ${36 * u}px ${UI}`
    ctx.fillText(letter.name, tx, 88 * u)
    ctx.fillStyle = CYAN
    ctx.direction = 'rtl'
    ctx.textAlign = 'right'
    ctx.font = `${26 * u}px ${AR}`
    const arW = Math.min(ctx.measureText(m.ar).width, W - tx - 28 * u)
    ctx.fillText(m.ar, tx + arW, 130 * u, W - tx - 28 * u)
    ctx.direction = 'ltr'
    ctx.textAlign = 'left'
    ctx.fillStyle = MUTED
    ctx.font = `500 ${17 * u}px ${UI}`
    wrap(ctx, m.title, W - tx - 28 * u)
      .slice(0, 2)
      .forEach((l, k2) => ctx.fillText(l, tx, 166 * u + k2 * 21 * u))
    ctx.restore()
  } else {
    // grande au début et à la fin, petite dans le coin entre les deux
    const small = smoother((t - 2.6) / 0.9) * (1 - smoother((t - again) / 0.9))
    const size = lerp(220, 104, small) * u * lerp(0.6, 1, intro)
    const cx = lerp(W * 0.2, 40 * u + 52 * u, small)
    const cy = lerp(H * 0.4, 40 * u + 52 * u, small)
    ctx.save()
    ctx.globalAlpha = clamp01(t / 0.4)
    card(ctx, { x: cx - size / 2, y: cy - size / 2, w: size, h: size }, size * 0.18, u, GREEN)
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.font = `${Math.round(size * 0.56)}px ${AR}`
    ctx.fillText(letter.char, cx, cy + size * 0.07)
    ctx.restore()
  }

  // ---- les trois temps (1 le geste, 2 le point, 3 l'air)
  const beat = step.beat ?? 0
  const firstBeat = film.steps.find((s) => s.beat === 1)!.at
  const stepper = fade(t, firstBeat - 0.3) * (1 - fade(t, again))
  if (stepper > 0.01) {
    ctx.save()
    ctx.globalAlpha = stepper
    ctx.font = `600 ${17 * u}px ${UI}`
    const chips = BEAT_TITLES.map((title, k) => ({ title, n: k + 1, w: ctx.measureText(title).width + 58 * u }))
    const gap = 10 * u
    const total = chips.reduce((s, c) => s + c.w, 0) + gap * (chips.length - 1)
    let x = (W - total) / 2
    const y = L.stepperY - (1 - stepper) * 16 * u
    for (const c of chips) {
      const on = c.n === beat
      const done = c.n < beat || (beat === 0 && t > firstBeat)
      ctx.fillStyle = on ? GREEN : 'rgba(255,255,255,0.94)'
      ctx.beginPath()
      ctx.roundRect(x, y, c.w, 40 * u, 20 * u)
      ctx.fill()
      if (!on) {
        ctx.strokeStyle = done ? GREEN_SOFT : 'rgba(42,33,24,0.15)'
        ctx.lineWidth = 1.5 * u
        ctx.stroke()
      }
      ctx.fillStyle = on ? '#ffffff' : done ? GREEN_SOFT : 'rgba(42,33,24,0.25)'
      ctx.beginPath()
      ctx.arc(x + 22 * u, y + 20 * u, 12 * u, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = on ? GREEN : '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = `700 ${14 * u}px ${UI}`
      ctx.fillText(done ? '✓' : String(c.n), x + 22 * u, y + 21 * u)
      ctx.textAlign = 'left'
      ctx.font = `600 ${17 * u}px ${UI}`
      ctx.fillStyle = on ? '#ffffff' : done ? GREEN : MUTED
      ctx.fillText(c.title, x + 42 * u, y + 21 * u)
      x += c.w + gap
    }
    ctx.restore()
  }

  // ---- le sous-titre : il glisse en entrant, s'efface avant le suivant
  const enter = fade(t, step.at)
  const leave = next ? 1 - smoother((t - (next.at - 0.35)) / 0.35) : 1
  const alpha = enter * leave
  if (alpha > 0.01) {
    const big = step.kind === 'title'
    const fontMain = `${big ? 700 : 600} ${(big ? 44 : 32) * u}px ${UI}`
    const fontSub = `500 ${21 * u}px ${UI}`
    const pad = 26 * u
    const left = (layout === 'portrait' ? 28 : 64) * u
    const width = W - 2 * left
    const badge = step.beat ? 48 * u : 0
    ctx.font = fontMain
    const lines = wrap(ctx, step.text, width - 2 * pad - badge).slice(0, 3)
    const lineH = (big ? 54 : 42) * u
    ctx.font = fontSub
    const subLines = step.sub ? wrap(ctx, step.sub, width - 2 * pad - badge).slice(0, 2) : []
    const words = step.kind === 'again' ? (WORDS[letter.id] ?? []) : []
    const wordsH = words.length ? 86 * u : 0
    const boxH = 2 * pad + lines.length * lineH + subLines.length * 30 * u + wordsH
    const y = L.captionBottom - boxH + (1 - enter) * 30 * u
    ctx.save()
    ctx.globalAlpha = alpha
    card(ctx, { x: left, y, w: width, h: boxH }, 24 * u, u)
    ctx.fillStyle = GOLD
    ctx.beginPath()
    ctx.roundRect(left, y + boxH * (1 - enter) * 0.5, 8 * u, Math.max(1, boxH * enter), 4 * u)
    ctx.fill()
    let tx = left + pad
    ctx.textBaseline = 'middle'
    if (step.beat) {
      ctx.fillStyle = GREEN
      ctx.beginPath()
      ctx.arc(tx + 18 * u, y + pad + lineH / 2, 18 * u, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.font = `700 ${20 * u}px ${UI}`
      ctx.fillText(String(step.beat), tx + 18 * u, y + pad + lineH / 2 + u)
      tx += badge
    }
    ctx.textAlign = 'left'
    ctx.fillStyle = INK
    ctx.font = fontMain
    lines.forEach((l, k) => ctx.fillText(l, tx, y + pad + lineH / 2 + k * lineH))
    ctx.fillStyle = GREEN
    ctx.font = fontSub
    subLines.forEach((l, k) => ctx.fillText(l, tx, y + pad + lines.length * lineH + 15 * u + k * 30 * u))
    // mots du Coran, la lettre en vert, qui arrivent l'un après l'autre
    if (words.length) {
      const wy = y + pad + lines.length * lineH + 44 * u
      const slot = (width - 2 * pad) / words.length
      words.forEach((w, k) => {
        const kk = fade(t, step.at + 0.5 + k * 0.5, 0.5)
        ctx.save()
        ctx.globalAlpha = alpha * kk
        // de droite à gauche, comme on lit
        const cx = left + width - pad - slot * (k + 0.5)
        drawWord(ctx, w, cx, wy + (1 - kk) * 14 * u, 48 * u)
        ctx.restore()
      })
    }
    ctx.restore()
  }

  // progression
  ctx.fillStyle = 'rgba(31,77,58,0.12)'
  ctx.fillRect(0, H - 6 * u, W, 6 * u)
  ctx.fillStyle = GOLD
  ctx.fillRect(0, H - 6 * u, W * clamp01(t / film.duration), 6 * u)
  // fondu d'ouverture
  if (t < 0.35) {
    ctx.fillStyle = `rgba(247,244,240,${1 - t / 0.35})`
    ctx.fillRect(0, 0, W, H)
  }
}

export interface RecordOptions {
  labels: Record<string, string>
  showLabels: boolean
  layout?: Layout
  onProgress?: (fraction: number) => void
  signal?: AbortSignal
}

export async function recordFilm(id: string, { labels, showLabels, layout = 'portrait', onProgress, signal }: RecordOptions): Promise<{ blob: Blob; ext: string }> {
  if (!canRecordVideo()) throw new Error('video_unsupported')
  const [width, height] = VIDEO_SIZE[layout]
  const mb = await import('mediabunny')
  const quality = mb.QUALITY_HIGH
  const codec = (await mb.canEncodeVideo('avc', { width, height, quality })) ? 'avc' : (await mb.canEncodeVideo('vp9', { width, height, quality })) ? 'vp9' : null
  if (!codec) throw new Error('video_unsupported')

  // la scène 3D, cachée, à la taille de sa place dans la vidéo
  const [sw, sh] = sceneSize(layout)
  const host = document.createElement('div')
  Object.assign(host.style, { position: 'fixed', left: '-30000px', top: '0', width: `${sw}px`, height: `${sh}px`, pointerEvents: 'none' })
  document.body.appendChild(host)
  const out = document.createElement('canvas')
  out.width = width
  out.height = height
  const ctx = out.getContext('2d')!
  let scene: MouthScene | null = null
  try {
    await Promise.all([document.fonts.load(`600 32px ${UI}`), document.fonts.load(`100px ${AR}`, 'بت')]).catch(() => undefined)
    scene = new MouthScene(host, { labels, pixelRatio: 1, manual: true })
    scene.setLabels(showLabels)
    const film = scene.prepare(id)
    if (!film) throw new Error('letter_unknown')

    const output = new mb.Output({
      format: codec === 'avc' ? new mb.Mp4OutputFormat({ fastStart: 'in-memory' }) : new mb.WebMOutputFormat(),
      target: new mb.BufferTarget(),
    })
    const source = new mb.CanvasSource(out, { codec, quality, keyFrameInterval: 2 })
    output.addVideoTrack(source, { frameRate: FPS })
    await output.start()

    // une demi-seconde de plus sur la dernière image
    const frames = Math.round((film.duration + 0.5) * FPS)
    for (let n = 0; n < frames; n++) {
      if (signal?.aborted) {
        await output.cancel()
        throw new DOMException('aborted', 'AbortError')
      }
      const t = Math.min(n / FPS, film.duration)
      scene.renderAt(t)
      compose(ctx, scene, film, t, layout)
      await source.add(n / FPS, 1 / FPS)
      if (n % 12 === 0) {
        onProgress?.(n / frames)
        // laisse la page respirer (barre de progression, bouton Annuler)
        await new Promise((r) => setTimeout(r, 0))
      }
    }
    await output.finalize()
    const buffer = (output.target as InstanceType<typeof mb.BufferTarget>).buffer!
    onProgress?.(1)
    return { blob: new Blob([buffer], { type: codec === 'avc' ? 'video/mp4' : 'video/webm' }), ext: codec === 'avc' ? 'mp4' : 'webm' }
  } finally {
    scene?.dispose()
    host.remove()
  }
}

/** propose le fichier au téléchargement */
export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
