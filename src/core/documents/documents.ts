/**
 * Documents de classe et partage en séance : règles pures (sans réseau), testées à part.
 */

/** Ce que le prof montre à tous pendant la séance. */
export type Shared = { kind: 'doc'; id: string; page: number } | { kind: 'letter'; id: string; /** film en cours : moment où le prof l'a lancé */ play?: number }

export const DOC_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'] as const
export const MAX_DOC_BYTES = 25 * 1024 * 1024
export const EXT: Record<string, string> = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }

/** Lecture prudente du partage stocké en base (null si absent ou invalide). */
export function parseShared(v: unknown): Shared | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  if (o.kind === 'doc' && typeof o.id === 'string') return { kind: 'doc', id: o.id, page: typeof o.page === 'number' && o.page >= 1 ? Math.floor(o.page) : 1 }
  if (o.kind === 'letter' && typeof o.id === 'string') return { kind: 'letter', id: o.id, ...(typeof o.play === 'number' ? { play: o.play } : {}) }
  return null
}

/** Un fichier peut-il être déposé ? Renvoie le code d'erreur, ou null. */
export function docProblem(file: { type: string; size: number }): 'doc_type' | 'doc_size' | null {
  if (!(DOC_TYPES as readonly string[]).includes(file.type)) return 'doc_type'
  if (file.size <= 0 || file.size > MAX_DOC_BYTES) return 'doc_size'
  return null
}

/** Titre proposé à partir du nom du fichier (« Leçon 3.pdf » → « Leçon 3 »). */
export function titleFromFile(name: string) {
  return (name.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_]+/g, ' ').trim() || 'Document').slice(0, 120)
}

export const formatSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} Ko` : `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`)
