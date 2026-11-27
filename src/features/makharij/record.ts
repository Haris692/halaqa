import { BEAT_TITLES } from '@/core/makharij/beats'
import { backOut, smoother, stepAt, type Film } from './film'
import { MouthScene } from './MouthScene'

/**
 * Le film d'une lettre en fichier vidéo, rendu image par image (60 images par seconde,
 * 1920 × 1080) puis encodé en MP4 (H.264) avec WebCodecs et mediabunny. Comme chaque image
 * est calculée pour son instant exact, la vidéo est parfaitement fluide, quel que soit
 * l'appareil (un appareil lent met seulement plus longtemps à la fabriquer).
 */

const FPS = 60

/** le navigateur sait-il encoder de la vidéo (WebCodecs) ? */
export function canRecordVideo() {
  return typeof window !== 'undefined' && typeof window.VideoEncoder === 'function' && typeof window.VideoFrame === 'function'
}

const GREEN = '#1f4d3a'
const GREEN_SOFT = '#2f6b52'
const GOLD = '#b8893b'
const INK = '#2a2118'
const MUTED = '#8a7b66'
const UI = "'Geist Variable', system-ui, sans-serif"
const AR = "'QPC Hafs', 'Amiri Quran', serif"

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const lerp = (a: number, b: number, k: number) => a + (b - a) * k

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

/** Dessine une image complète de la vidéo : fond, bouche, noms des parties, habillage. */
export function compose(ctx: CanvasRenderingContext2D, scene: MouthScene, film: Film, t: number) {
  const { width: W, height: H } = ctx.canvas
  const u = W / 1280 // unité : tout est pensé pour 1280 de large
  const bg = ctx.createRadialGradient(W * 0.6, H * 0.4, 0, W * 0.6, H * 0.4, W * 0.75)
  bg.addColorStop(0, '#fdfaf4')
  bg.addColorStop(1, '#eee3d2')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  ctx.drawImage(scene.canvas, 0, 0, W, H)

  // noms des parties
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.font = `500 ${14 * u}px ${UI}`
  const cw = scene.canvas.clientWidth || W
  const ch = scene.canvas.clientHeight || H
  for (const l of scene.projectedLabels()) {
    const x = (l.x * W) / cw
    const y = (l.y * H) / ch
    // pas sous les étapes du haut
    if (y < 84 * u) continue
    const w = ctx.measureText(l.text).width + 14 * u
    ctx.fillStyle = 'rgba(255,255,255,0.88)'
    ctx.beginPath()
    ctx.roundRect(x - w / 2, y - 11 * u, w, 22 * u, 11 * u)
    ctx.fill()
    ctx.fillStyle = INK
    ctx.fillText(l.text, x, y + u)
  }

  // marque
  ctx.textAlign = 'right'
  ctx.font = `600 ${16 * u}px ${UI}`
  ctx.fillStyle = 'rgba(31,77,58,0.7)'
  ctx.fillText('Halaqa · prononciation des lettres', W - 32 * u, 34 * u)

  const i = stepAt(film, t)
  const step = film.steps[i]!
  const next = film.steps[i + 1]

  // ---- la carte de la lettre : grande au début et à la fin, petite dans le coin entre les deux
  const again = film.steps.find((s) => s.kind === 'again')!.at
  const small = smoother((t - 2.6) / 0.9) * (1 - smoother((t - again) / 0.9))
  const intro = backOut(clamp01(t / 0.7))
  const size = lerp(220, 104, small) * u * lerp(0.6, 1, intro)
  const cx = lerp(W * 0.2, 40 * u + (104 * u) / 2, small)
  const cy = lerp(H * 0.4, 40 * u + (104 * u) / 2, small)
  ctx.save()
  ctx.globalAlpha = clamp01(t / 0.4)
  ctx.shadowColor = 'rgba(31,77,58,0.35)'
  ctx.shadowBlur = 24 * u
  ctx.shadowOffsetY = 8 * u
  ctx.fillStyle = GREEN
  ctx.beginPath()
  ctx.roundRect(cx - size / 2, cy - size / 2, size, size, size * 0.18)
  ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.font = `${Math.round(size * 0.56)}px ${AR}`
  ctx.fillText(film.letter.char, cx, cy + size * 0.07)
  ctx.restore()

  // ---- les trois temps (1 le geste, 2 le point, 3 l'air)
  const beat = step.beat ?? 0
  const firstBeat = film.steps.find((s) => s.beat === 1)!.at
  const stepper = smoother((t - (firstBeat - 0.3)) / 0.5) * (1 - smoother((t - again) / 0.5))
  if (stepper > 0.01) {
    ctx.save()
    ctx.globalAlpha = stepper
    ctx.font = `600 ${17 * u}px ${UI}`
    const chips = BEAT_TITLES.map((title, k) => ({ title, n: k + 1, w: ctx.measureText(title).width + 58 * u }))
    const gap = 10 * u
    const total = chips.reduce((s, c) => s + c.w, 0) + gap * (chips.length - 1)
    let x = (W - total) / 2
    const y = 30 * u - (1 - stepper) * 16 * u
    for (const c of chips) {
      const on = c.n === beat
      const done = c.n < beat || (beat === 0 && t > firstBeat)
      ctx.fillStyle = on ? GREEN : 'rgba(255,255,255,0.92)'
      ctx.beginPath()
      ctx.roundRect(x, y, c.w, 40 * u, 20 * u)
      ctx.fill()
      if (!on) {
        ctx.strokeStyle = done ? GREEN_SOFT : 'rgba(42,33,24,0.15)'
        ctx.lineWidth = 1.5 * u
        ctx.stroke()
      }
      // pastille numérotée
      ctx.fillStyle = on ? '#ffffff' : done ? GREEN_SOFT : 'rgba(42,33,24,0.25)'
      ctx.beginPath()
      ctx.arc(x + 22 * u, y + 20 * u, 12 * u, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = on ? GREEN : '#ffffff'
      ctx.textAlign = 'center'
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
  const enter = smoother((t - step.at) / 0.5)
  const leave = next ? 1 - smoother((t - (next.at - 0.35)) / 0.35) : 1
  const alpha = enter * leave
  if (alpha > 0.01) {
    const big = step.kind === 'title'
    const fontMain = `${big ? 700 : 600} ${(big ? 46 : 34) * u}px ${UI}`
    const fontSub = `500 ${22 * u}px ${UI}`
    const pad = 28 * u
    const left = 64 * u
    const width = W - 2 * left
    const badge = step.beat ? 48 * u : 0
    ctx.font = fontMain
    const lines = wrap(ctx, step.text, width - 2 * pad - badge).slice(0, 3)
    const lineH = (big ? 56 : 44) * u
    ctx.font = fontSub
    const subLines = step.sub ? wrap(ctx, step.sub, width - 2 * pad - badge).slice(0, 2) : []
    const boxH = 2 * pad + lines.length * lineH + subLines.length * 32 * u
    const y = H - 44 * u - boxH + (1 - enter) * 30 * u
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.shadowColor = 'rgba(42,33,24,0.18)'
    ctx.shadowBlur = 30 * u
    ctx.shadowOffsetY = 10 * u
    ctx.fillStyle = 'rgba(255,255,255,0.95)'
    ctx.beginPath()
    ctx.roundRect(left, y, width, boxH, 24 * u)
    ctx.fill()
    ctx.shadowColor = 'transparent'
    // barre dorée qui se déroule
    ctx.fillStyle = GOLD
    ctx.beginPath()
    ctx.roundRect(left, y + boxH * (1 - enter) * 0.5, 8 * u, Math.max(1, boxH * enter), 4 * u)
    ctx.fill()
    let tx = left + pad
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
    subLines.forEach((l, k) => ctx.fillText(l, tx, y + pad + lines.length * lineH + 16 * u + k * 32 * u))
    ctx.restore()
  }

  // progression
  ctx.fillStyle = 'rgba(31,77,58,0.12)'
  ctx.fillRect(0, H - 6 * u, W, 6 * u)
  ctx.fillStyle = GOLD
  ctx.fillRect(0, H - 6 * u, W * clamp01(t / film.duration), 6 * u)
  // fondu d'ouverture
  if (t < 0.35) {
    ctx.fillStyle = `rgba(253,250,244,${1 - t / 0.35})`
    ctx.fillRect(0, 0, W, H)
  }
}

export interface RecordOptions {
  labels: Record<string, string>
  showLabels: boolean
  width?: number
  height?: number
  onProgress?: (fraction: number) => void
  signal?: AbortSignal
}

export async function recordFilm(id: string, { labels, showLabels, width = 1920, height = 1080, onProgress, signal }: RecordOptions): Promise<{ blob: Blob; ext: string }> {
  if (!canRecordVideo()) throw new Error('video_unsupported')
  const mb = await import('mediabunny')
  const quality = mb.QUALITY_HIGH
  const codec = (await mb.canEncodeVideo('avc', { width, height, quality })) ? 'avc' : (await mb.canEncodeVideo('vp9', { width, height, quality })) ? 'vp9' : null
  if (!codec) throw new Error('video_unsupported')

  // la scène, cachée, à la taille de la vidéo
  const host = document.createElement('div')
  Object.assign(host.style, { position: 'fixed', left: '-30000px', top: '0', width: `${width}px`, height: `${height}px`, pointerEvents: 'none' })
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
      compose(ctx, scene, film, t)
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
