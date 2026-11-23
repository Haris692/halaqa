/**
 * Devoirs audio (logique pure, section 5.8) : format d'enregistrement, état d'un devoir,
 * erreurs à surligner au bon moment pendant la réécoute.
 */

/** Formats essayés pour MediaRecorder, du meilleur au plus répandu (Safari : audio/mp4). */
export const RECORDER_MIMES = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm'] as const

export function pickRecorderMime(isSupported: (mime: string) => boolean): string | null {
  return RECORDER_MIMES.find((m) => isSupported(m)) ?? null
}

/** « audio/webm;codecs=opus » → « audio/webm » (type enregistré en base et dans le stockage). */
export const baseMime = (mime: string) => mime.split(';')[0]!.trim().toLowerCase()

/** Même règle que la fonction SQL audio_ext. */
export function audioExt(mime: string): string {
  const m = baseMime(mime)
  if (m === 'audio/webm') return 'webm'
  if (m === 'audio/ogg') return 'ogg'
  if (m === 'audio/mp4' || m === 'audio/x-m4a' || m === 'audio/aac') return 'm4a'
  if (m === 'audio/mpeg') return 'mp3'
  return 'audio'
}

export const submissionPath = (studentId: string, submissionId: string, mime: string) => `${studentId}/${submissionId}.${audioExt(mime)}`
export const replyPath = (studentId: string, submissionId: string, mime: string) => `${studentId}/reply-${submissionId}.${audioExt(mime)}`

/** 75 000 ms → « 1:15 ». */
export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export type HomeworkState = 'todo' | 'submitted' | 'reviewed'

/** État d'un devoir d'après son dernier envoi. */
export function homeworkState(submissions: readonly { created_at: string; reviewed_at: string | null }[]): HomeworkState {
  if (submissions.length === 0) return 'todo'
  const last = [...submissions].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0]!
  return last.reviewed_at ? 'reviewed' : 'submitted'
}

export interface TimedError {
  id: string
  word: string
  at_ms: number
}

/** Durée pendant laquelle une erreur reste surlignée « en direct » pendant la réécoute. */
export const ACTIVE_WINDOW_MS = 2500

/**
 * Pendant la réécoute à l'instant `t` (ms) : erreurs en cours (surlignées fort) et erreurs déjà
 * passées (restent marquées), pour que l'élève voie l'erreur au moment où il l'a faite.
 */
export function errorsAt<T extends TimedError>(list: readonly T[], t: number, windowMs = ACTIVE_WINDOW_MS) {
  const active: T[] = []
  const past: T[] = []
  for (const e of list) {
    if (t >= e.at_ms && t < e.at_ms + windowMs) active.push(e)
    else if (t >= e.at_ms + windowMs) past.push(e)
  }
  return { active, past }
}

/** Classe CSS par mot pendant la réécoute (ou toutes les erreurs quand l'audio est à l'arrêt au début). */
export function timedWordClasses(list: readonly TimedError[], t: number | null): Map<string, string> {
  const map = new Map<string, string>()
  if (t === null) {
    for (const e of list) map.set(e.word, 'corr-error')
    return map
  }
  const { active, past } = errorsAt(list, t)
  for (const e of past) map.set(e.word, 'corr-past')
  for (const e of active) map.set(e.word, 'corr-error corr-now')
  return map
}
