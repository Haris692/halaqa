import type { ErrorType } from '@/core/live/tools'
import { baseMime, replyPath, submissionPath } from '@/core/study/homework'
import type { Portion, ProgressRowWithDate } from '@/core/study/plan'
import type { WordId } from '@/core/quran/types'
import { invalidate } from '@/lib/query'
import { requireSupabase } from './supabase'

/**
 * Entre les séances (phase 5) : prochains cours, plan de la semaine et cases « fait »,
 * devoirs audio (stockage privé « homework »), correction différée, historique, vue de groupe.
 * Les droits sont vérifiés par la base (RLS, politiques du stockage, fonctions SQL).
 */

const BUCKET = 'homework'

function check<T>(res: { data: T; error: unknown }): T {
  if (res.error) throw res.error
  return res.data
}

const rpc = async (fn: string, args: Record<string, unknown> = {}) => {
  const db = requireSupabase()
  const call = db.rpc.bind(db) as unknown as (f: string, a: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>
  return check(await call(fn, args))
}

// table pas encore dans les types générés pour toutes les jointures : accès non typé ciblé
const from = (table: string) => {
  const db = requireSupabase()
  return (db.from.bind(db) as unknown as (t: string) => ReturnType<typeof db.from>)(table)
}

// ---------------------------------------------------------------- prochains cours

export interface UpcomingSession {
  id: string
  title: string
  status: 'planned' | 'live' | 'ended'
  scheduled_at: string | null
  passage: Portion | null
  tajweed_focus: string | null
  class_id: string
  classes: { name: string; teacher: { display_name: string } | null } | null
}

/** Séances prévues (avec une date) ou en cours dans mes classes. */
export async function upcomingSessions(): Promise<UpcomingSession[]> {
  const since = new Date(Date.now() - 3 * 3600_000).toISOString()
  const data = check(
    await requireSupabase()
      .from('live_sessions')
      .select('id, title, status, scheduled_at, passage, tajweed_focus, class_id, classes(name, teacher:profiles!classes_teacher_id_fkey(display_name))')
      .neq('status', 'ended')
      .or(`status.eq.live,scheduled_at.gte.${since}`)
      .order('scheduled_at', { ascending: true, nullsFirst: true })
      .limit(10),
  )
  return (data ?? []) as unknown as UpcomingSession[]
}

// ---------------------------------------------------------------- progression avec dates (répétition espacée)

export async function progressWithDates(studentId: string): Promise<ProgressRowWithDate[]> {
  const data = check(
    await requireSupabase()
      .from('verse_progress')
      .select('surah, ayah, status, last_reviewed_at')
      .eq('student_id', studentId)
      .order('surah')
      .order('ayah')
      .range(0, 6999),
  )
  return (data ?? []) as ProgressRowWithDate[]
}

// ---------------------------------------------------------------- plan de la semaine

export interface StudyPlan {
  id: string
  student_id: string
  teacher_id: string | null
  week_start: string
  days: number
  sabaq: Portion[]
  sabqi: Portion[]
  manzil: Portion[]
  note: string | null
  updated_at: string
}

export async function getPlan(studentId: string, week: string): Promise<StudyPlan | null> {
  return check(
    await requireSupabase().from('study_plans').select('*').eq('student_id', studentId).eq('week_start', week).maybeSingle(),
  ) as unknown as StudyPlan | null
}

/** Plans les plus récents d'un élève (pour reprendre le précédent). */
export async function recentPlans(studentId: string, limit = 4): Promise<StudyPlan[]> {
  return (check(
    await requireSupabase().from('study_plans').select('*').eq('student_id', studentId).order('week_start', { ascending: false }).limit(limit),
  ) ?? []) as unknown as StudyPlan[]
}

export async function savePlan(input: Pick<StudyPlan, 'student_id' | 'week_start' | 'days' | 'sabaq' | 'sabqi' | 'manzil' | 'note'>) {
  const db = requireSupabase()
  const existing = await getPlan(input.student_id, input.week_start)
  const content = { days: input.days, sabaq: input.sabaq, sabqi: input.sabqi, manzil: input.manzil, note: input.note } as never
  if (existing) check(await db.from('study_plans').update(content).eq('id', existing.id))
  else check(await db.from('study_plans').insert({ ...(content as object), student_id: input.student_id, week_start: input.week_start } as never))
  invalidate(`plan:${input.student_id}`)
}

export async function deletePlan(id: string, studentId: string) {
  check(await requireSupabase().from('study_plans').delete().eq('id', id))
  invalidate(`plan:${studentId}`)
}

export async function planChecks(planId: string): Promise<Set<string>> {
  const data = check(await requireSupabase().from('plan_checks').select('task').eq('plan_id', planId))
  return new Set((data ?? []).map((r) => r.task))
}

export async function setCheck(planId: string, task: string, done: boolean) {
  const db = requireSupabase()
  if (done) {
    const res = await db.from('plan_checks').insert({ plan_id: planId, task })
    // déjà cochée : rien à faire
    if (res.error && (res.error as { code?: string }).code !== '23505') throw res.error
  } else {
    check(await db.from('plan_checks').delete().eq('plan_id', planId).eq('task', task))
  }
  invalidate(`checks:${planId}`)
}

// ---------------------------------------------------------------- devoirs

export interface Submission {
  id: string
  homework_id: string
  student_id: string
  audio_path: string
  mime: string
  duration_ms: number
  created_at: string
  reviewed_at: string | null
  reply_path: string | null
  reply_mime: string | null
  reply_duration_ms: number | null
  reply_text: string | null
}

export interface Homework {
  id: string
  student_id: string
  teacher_id: string | null
  surah: number
  from_ayah: number
  to_ayah: number
  show_text: boolean
  instructions: string | null
  due_on: string | null
  created_at: string
  submissions: Submission[]
}

const HOMEWORK_SELECT = '*, submissions:homework_submissions(*)'

export async function listHomework(studentId: string): Promise<Homework[]> {
  return (check(
    await from('homework').select(HOMEWORK_SELECT).eq('student_id', studentId).order('created_at', { ascending: false }).limit(30),
  ) ?? []) as unknown as Homework[]
}

export async function getHomework(id: string): Promise<Homework | null> {
  return check(await from('homework').select(HOMEWORK_SELECT).eq('id', id).maybeSingle()) as unknown as Homework | null
}

export async function assignHomework(input: {
  student_id: string
  surah: number
  from_ayah: number
  to_ayah: number
  show_text: boolean
  instructions: string | null
  due_on: string | null
}) {
  const data = check(await requireSupabase().from('homework').insert(input as never).select('id').single()) as { id: string }
  invalidate(`homework:${input.student_id}`)
  return data.id
}

export async function deleteHomework(id: string, studentId: string) {
  check(await requireSupabase().from('homework').delete().eq('id', id))
  invalidate(`homework:${studentId}`)
}

/** L'élève dépose son enregistrement puis l'envoie (la base vérifie que le fichier existe). */
export async function submitRecording(homework: Pick<Homework, 'id' | 'student_id'>, blob: Blob, durationMs: number) {
  const db = requireSupabase()
  const id = crypto.randomUUID()
  const mime = baseMime(blob.type || 'audio/webm')
  const path = submissionPath(homework.student_id, id, mime)
  check(await db.storage.from(BUCKET).upload(path, blob, { contentType: mime, upsert: false }))
  const res = await db.from('homework_submissions').insert({ id, homework_id: homework.id, mime, duration_ms: Math.max(1, Math.round(durationMs)) } as never)
  if (res.error) {
    await db.storage.from(BUCKET).remove([path])
    throw res.error
  }
  invalidate(`homework:`)
  invalidate('inbox')
  return id
}

export async function withdrawSubmission(s: Submission) {
  const db = requireSupabase()
  check(await db.from('homework_submissions').delete().eq('id', s.id))
  await db.storage.from(BUCKET).remove([s.audio_path])
  invalidate('homework:')
}

/** Adresse temporaire (1 h) d'un enregistrement privé. */
export async function audioUrl(path: string): Promise<string> {
  const data = check(await requireSupabase().storage.from(BUCKET).createSignedUrl(path, 3600)) as { signedUrl: string }
  return data.signedUrl
}

// ---------------------------------------------------------------- correction différée (prof)

export interface HomeworkCorrection {
  id: string
  submission_id: string
  student_id: string
  word: WordId
  verse: string
  error_type: ErrorType
  tajweed_rule: string | null
  comment: string | null
  at_ms: number
  created_at: string
}

export async function listHomeworkCorrections(submissionId: string): Promise<HomeworkCorrection[]> {
  return (check(
    await requireSupabase().from('homework_corrections').select('*').eq('submission_id', submissionId).order('at_ms'),
  ) ?? []) as unknown as HomeworkCorrection[]
}

export async function addHomeworkCorrection(c: Pick<HomeworkCorrection, 'submission_id' | 'word' | 'error_type' | 'tajweed_rule' | 'comment' | 'at_ms'>) {
  check(await requireSupabase().from('homework_corrections').insert({ ...c, at_ms: Math.max(0, Math.round(c.at_ms)) } as never))
  invalidate(`hwcorr:${c.submission_id}`)
}

export async function deleteHomeworkCorrection(id: string, submissionId: string) {
  check(await requireSupabase().from('homework_corrections').delete().eq('id', id))
  invalidate(`hwcorr:${submissionId}`)
}

/** Le prof termine la correction, avec éventuellement une réponse vocale et un mot. */
export async function completeReview(s: Pick<Submission, 'id' | 'student_id'>, reply: { blob: Blob; durationMs: number } | null, text: string) {
  const db = requireSupabase()
  let mime: string | null = null
  if (reply) {
    mime = baseMime(reply.blob.type || 'audio/webm')
    check(await db.storage.from(BUCKET).upload(replyPath(s.student_id, s.id, mime), reply.blob, { contentType: mime, upsert: false }))
  }
  await rpc('complete_review', {
    submission_id: s.id,
    reply_mime: mime,
    reply_duration_ms: reply ? Math.max(1, Math.round(reply.durationMs)) : null,
    reply_text: text.trim() || null,
  })
  invalidate('homework:')
  invalidate('inbox')
}

export async function reopenReview(submissionId: string) {
  await rpc('reopen_review', { submission_id: submissionId })
  invalidate('homework:')
  invalidate('inbox')
}

export interface InboxItem {
  submission_id: string
  homework_id: string
  student_id: string
  student_name: string
  surah: number
  from_ayah: number
  to_ayah: number
  submitted_at: string
  duration_ms: number
}

export const homeworkInbox = () => rpc('homework_inbox') as Promise<InboxItem[]>

// ---------------------------------------------------------------- historique et vue de groupe

export interface ErrorCount {
  error_type: ErrorType
  tajweed_rule: string | null
  count: number
}

export interface StudentHistory {
  sessions: number
  homework_assigned: number
  homework_submitted: number
  homework_reviewed: number
  by_type: ErrorCount[]
  recent: { word: WordId; error_type: ErrorType; tajweed_rule: string | null; comment: string | null; created_at: string; source: 'session' | 'homework'; ref: string }[]
}

export const studentHistory = (studentId: string) => rpc('student_history', { student: studentId }) as Promise<StudentHistory>

export interface ClassOverview {
  days: number
  total: number
  students: { student_id: string; display_name: string; acquired: number; learning: number; review: number; homework_pending: number; errors: number }[]
  by_type: ErrorCount[]
  by_word: { word: WordId; count: number; students: number }[]
}

export const classOverview = (classId: string, days: number) => rpc('class_overview', { class_id: classId, days }) as Promise<ClassOverview>
