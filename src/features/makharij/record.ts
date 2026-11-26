import type { Film, FilmStep } from './film'
import { MouthScene } from './MouthScene'

/**
 * Enregistre le film d'une lettre en fichier vidéo (MP4 si le navigateur sait le faire,
 * sinon WebM) : une scène 3D cachée en 1280 × 720, avec les sous-titres et le nom des
 * parties dessinés par-dessus. L'enregistrement se fait en temps réel (17 s environ).
 */

const W = 1280
const H = 720

export function videoFormat(): { mime: string; ext: 'mp4' | 'webm' } | null {
  if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement.prototype.captureStream !== 'function') return null
  for (const [mime, ext] of [
    ['video/mp4;codecs=avc1.42E01E', 'mp4'],
    ['video/mp4', 'mp4'],
    ['video/webm;codecs=vp9', 'webm'],
    ['video/webm;codecs=vp8', 'webm'],
    ['video/webm', 'webm'],
  ] as const)
    if (MediaRecorder.isTypeSupported(mime)) return { mime, ext }
  return null
}

const GREEN = '#1f4d3a'
const GOLD = '#b8893b'
const INK = '#2a2118'
const UI = "'Geist Variable', system-ui, sans-serif"
const AR = "'QPC Hafs', 'Amiri Quran', serif"

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

/** coupe un texte en lignes qui tiennent dans `max` pixels */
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

/** l'image finale : fond, bouche, noms des parties, sous-titre, barre de progression */
function compose(ctx: CanvasRenderingContext2D, scene: MouthScene, film: Film, step: FilmStep, time: number) {
  const bg = ctx.createRadialGradient(W * 0.6, H * 0.4, 0, W * 0.6, H * 0.4, W * 0.75)
  bg.addColorStop(0, '#fdfaf4')
  bg.addColorStop(1, '#eee3d2')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  ctx.drawImage(scene.canvas, 0, 0, W, H)

  ctx.textBaseline = 'middle'
  ctx.font = `500 15px ${UI}`
  for (const l of scene.projectedLabels()) {
    const w = ctx.measureText(l.text).width + 14
    ctx.fillStyle = 'rgba(255,255,255,0.85)'
    roundRect(ctx, l.x - w / 2, l.y - 11, w, 22, 11)
    ctx.fill()
    ctx.fillStyle = INK
    ctx.textAlign = 'center'
    ctx.fillText(l.text, l.x, l.y + 1)
  }

  // marque discrète
  ctx.textAlign = 'right'
  ctx.font = `600 18px ${UI}`
  ctx.fillStyle = 'rgba(31,77,58,0.75)'
  ctx.fillText('Halaqa · prononciation des lettres', W - 32, 36)

  // le sous-titre glisse et apparaît
  const age = time - step.at
  const k = Math.min(1, Math.max(0, age / 0.45))
  const e = 1 - (1 - k) ** 3
  ctx.save()
  ctx.globalAlpha = e
  ctx.translate(0, (1 - e) * 24)

  if (step.ar) {
    // grande lettre, en haut à gauche
    const size = step.kind === 'title' ? 190 : 150
    ctx.fillStyle = GREEN
    roundRect(ctx, 40, 60, size, size, 28)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.font = `${Math.round(size * 0.58)}px ${AR}`
    ctx.fillText(step.ar, 40 + size / 2, 60 + size / 2 + size * 0.06)
  }

  const big = step.kind === 'title'
  ctx.font = `${big ? 700 : 600} ${big ? 44 : 32}px ${UI}`
  const lines = wrap(ctx, step.text, W - 200).slice(0, 3)
  const lineH = big ? 54 : 42
  ctx.font = `500 22px ${UI}`
  const subLines = step.sub ? wrap(ctx, step.sub, W - 200).slice(0, 2) : []
  const boxH = 44 + lines.length * lineH + subLines.length * 30
  const y = H - 40 - boxH
  ctx.fillStyle = 'rgba(255,255,255,0.92)'
  roundRect(ctx, 60, y, W - 120, boxH, 22)
  ctx.fill()
  ctx.fillStyle = GOLD
  roundRect(ctx, 60, y, 8, boxH, 4)
  ctx.fill()
  ctx.textAlign = 'left'
  ctx.fillStyle = INK
  ctx.font = `${big ? 700 : 600} ${big ? 44 : 32}px ${UI}`
  lines.forEach((l, i) => ctx.fillText(l, 96, y + 22 + lineH / 2 + i * lineH))
  ctx.fillStyle = GREEN
  ctx.font = `500 22px ${UI}`
  subLines.forEach((l, i) => ctx.fillText(l, 96, y + 22 + lines.length * lineH + 15 + i * 30))
  ctx.restore()

  // progression
  ctx.fillStyle = 'rgba(31,77,58,0.15)'
  ctx.fillRect(0, H - 6, W, 6)
  ctx.fillStyle = GOLD
  ctx.fillRect(0, H - 6, (W * Math.min(time, film.duration)) / film.duration, 6)
}

export interface RecordOptions {
  labels: Record<string, string>
  showLabels: boolean
  onProgress?: (fraction: number) => void
  signal?: AbortSignal
}

export async function recordFilm(id: string, { labels, showLabels, onProgress, signal }: RecordOptions): Promise<{ blob: Blob; ext: string }> {
  const format = videoFormat()
  if (!format) throw new Error('video_unsupported')

  const host = document.createElement('div')
  Object.assign(host.style, {
    position: 'fixed',
    left: '-20000px',
    top: '0',
    width: `${W}px`,
    height: `${H}px`,
    pointerEvents: 'none',
  })
  document.body.appendChild(host)
  const out = document.createElement('canvas')
  out.width = W
  out.height = H
  const ctx = out.getContext('2d')!
  let scene: MouthScene | null = null
  try {
    await Promise.all([document.fonts.load(`600 32px ${UI}`), document.fonts.load(`100px ${AR}`, 'بت')]).catch(() => undefined)
    scene = new MouthScene(host, { labels, pixelRatio: 1 })
    scene.setLabels(showLabels)

    const stream = out.captureStream(30)
    const recorder = new MediaRecorder(stream, {
      mimeType: format.mime,
      videoBitsPerSecond: 6_000_000,
    })
    const chunks: Blob[] = []
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data)
    const stopped = new Promise<void>((resolve) => (recorder.onstop = () => resolve()))

    const s = scene
    try {
      await new Promise<void>((resolve, reject) => {
        let film: Film | null = null
        let step: FilmStep | null = null
        let time = 0
        s.onRendered = () => {
          if (film && step) compose(ctx, s, film, step, time)
        }
        const abort = () => reject(new DOMException('aborted', 'AbortError'))
        signal?.addEventListener('abort', abort, { once: true })
        film = s.play(id, {
          onStep: (i, f) => (step = f.steps[i]!),
          onTime: (t, f) => {
            time = t
            onProgress?.(t / f.duration)
          },
          // une demi-seconde de plus sur la dernière image
          onEnd: () => setTimeout(resolve, 500),
        })
        if (!film) return reject(new Error('letter_unknown'))
        recorder.start(1000)
      })
    } finally {
      if (recorder.state !== 'inactive') recorder.stop()
      stream.getTracks().forEach((t) => t.stop())
    }
    await stopped
    return {
      blob: new Blob(chunks, { type: format.mime.split(';')[0]! }),
      ext: format.ext,
    }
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
