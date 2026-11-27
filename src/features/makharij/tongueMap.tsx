import { TONGUE_PART, TONGUE_PART_LABEL, type TonguePart } from '@/core/makharij/examples'
import { cn } from '@/lib/utils'

/**
 * La langue vue de dessus (pointe en bas, racine en haut), avec en vert la partie qui
 * travaille. Les mêmes tracés servent à la page (SVG) et à la vidéo (canvas, Path2D).
 * Boîte de 100 × 140.
 */

export const TONGUE_OUTLINE = 'M50 4 C78 4 94 18 94 46 C94 82 84 112 66 130 C58 138 42 138 34 130 C16 112 6 82 6 46 C6 18 22 4 50 4 Z'
export const TONGUE_GROOVE = 'M50 18 C49 50 51 86 50 116'

const ellipse = (cx: number, cy: number, rx: number, ry: number) => `M${cx - rx} ${cy} a${rx} ${ry} 0 1 0 ${2 * rx} 0 a${rx} ${ry} 0 1 0 ${-2 * rx} 0 Z`

const REGIONS = {
  tip: ellipse(50, 124, 20, 15),
  middle: ellipse(50, 70, 24, 21),
  back: ellipse(50, 24, 32, 17),
  sideL: 'M6 48 C6 82 16 110 32 128 L41 119 C27 101 19 78 19 50 Z',
  sideR: 'M94 48 C94 82 84 110 68 128 L59 119 C73 101 81 78 81 50 Z',
  frontL: 'M12 88 C17 106 24 118 33 128 L42 119 C34 110 28 99 25 88 Z',
  frontR: 'M88 88 C83 106 76 118 67 128 L58 119 C66 110 72 99 75 88 Z',
} as const

/** zones allumées (intensité 0 à 1) pour chaque partie */
export const PART_REGIONS: Readonly<Record<TonguePart, readonly [keyof typeof REGIONS, number][]>> = {
  tip: [['tip', 1]],
  edges: [
    ['tip', 1],
    ['frontL', 1],
    ['frontR', 1],
  ],
  side: [
    ['sideL', 1],
    ['sideR', 0.4],
  ],
  middle: [['middle', 1]],
  back: [['back', 1]],
}

export const tonguePartOf = (id: string): TonguePart | null => TONGUE_PART[id] ?? null

export const TONGUE_GREEN = '#22c55e'
const TONGUE_BASE = '#e7b9bc'
const TONGUE_LINE = '#b97b80'

/** dessin sur un canvas, dans le rectangle (x, y, w) — hauteur = w × 1,4 ; k fait apparaître le vert */
export function drawTongueMap(ctx: CanvasRenderingContext2D, part: TonguePart, x: number, y: number, w: number, k: number) {
  const s = w / 100
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  const outline = new Path2D(TONGUE_OUTLINE)
  ctx.fillStyle = TONGUE_BASE
  ctx.fill(outline)
  ctx.save()
  ctx.clip(outline)
  ctx.shadowColor = TONGUE_GREEN
  ctx.shadowBlur = 14 * s
  for (const [r, a] of PART_REGIONS[part]) {
    ctx.globalAlpha = a * k * 0.92
    ctx.fillStyle = TONGUE_GREEN
    ctx.fill(new Path2D(REGIONS[r]))
  }
  ctx.restore()
  ctx.strokeStyle = TONGUE_LINE
  ctx.lineWidth = 1.6
  ctx.globalAlpha = 0.6
  ctx.stroke(new Path2D(TONGUE_GROOVE))
  ctx.globalAlpha = 1
  ctx.lineWidth = 2
  ctx.stroke(outline)
  ctx.restore()
}

/** la même chose en SVG, pour la page */
export function TongueMap({ part, className }: { part: TonguePart; className?: string }) {
  return (
    <figure className={cn('flex items-center gap-3', className)}>
      <svg viewBox="0 0 100 140" className="h-20 w-auto shrink-0" role="img" aria-label={TONGUE_PART_LABEL[part]}>
        <defs>
          <clipPath id={`tongue-${part}`}>
            <path d={TONGUE_OUTLINE} />
          </clipPath>
        </defs>
        <path d={TONGUE_OUTLINE} fill={TONGUE_BASE} />
        <g clipPath={`url(#tongue-${part})`}>
          {PART_REGIONS[part].map(([r, a]) => (
            <path key={r} d={REGIONS[r]} fill={TONGUE_GREEN} opacity={a * 0.92} />
          ))}
        </g>
        <path d={TONGUE_GROOVE} fill="none" stroke={TONGUE_LINE} strokeWidth="1.6" opacity="0.6" />
        <path d={TONGUE_OUTLINE} fill="none" stroke={TONGUE_LINE} strokeWidth="2" />
      </svg>
      <figcaption className="text-sm">
        <span className="block text-xs text-muted-foreground">Vue de dessus</span>
        <span className="font-medium">{TONGUE_PART_LABEL[part]}</span>
      </figcaption>
    </figure>
  )
}
