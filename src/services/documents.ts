import { invalidate } from '@/lib/query'
import { docProblem, EXT, titleFromFile, type Shared } from '@/core/documents/documents'
import { requireSupabase } from './supabase'

export * from '@/core/documents/documents'

/**
 * Documents de classe (PDF, images) : déposés par le prof dans le stockage privé de la classe,
 * lisibles par ses élèves, et montrables à tous pendant la séance (partage).
 */

const BUCKET = 'documents'

function check<T>(res: { data: T; error: unknown }): T {
  if (res.error) throw res.error
  return res.data
}

export interface ClassDocument {
  id: string
  class_id: string
  owner_id: string | null
  title: string
  mime: string
  size_bytes: number
  path: string
  created_at: string
}

export async function listDocuments(classId: string): Promise<ClassDocument[]> {
  return (check(await requireSupabase().from('class_documents').select('*').eq('class_id', classId).order('created_at', { ascending: false })) ?? []) as ClassDocument[]
}

export async function getDocument(id: string): Promise<ClassDocument | null> {
  return check(await requireSupabase().from('class_documents').select('*').eq('id', id).maybeSingle())
}

/** Dépose le fichier puis l'enregistre (la base vérifie qu'il est bien dans le stockage). */
export async function uploadDocument(classId: string, file: File, title: string) {
  const problem = docProblem(file)
  if (problem) throw new Error(problem)
  const db = requireSupabase()
  const id = crypto.randomUUID()
  const path = `${classId}/${id}.${EXT[file.type]}`
  check(await db.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false }))
  // le chemin est calculé par la base (colonne non modifiable)
  const res = await db.from('class_documents').insert({ id, class_id: classId, title: title.trim() || titleFromFile(file.name), mime: file.type, size_bytes: file.size } as never)
  if (res.error) {
    await db.storage.from(BUCKET).remove([path])
    throw res.error
  }
  invalidate(`documents:${classId}`)
  return id
}

export async function renameDocument(doc: ClassDocument, title: string) {
  check(await requireSupabase().from('class_documents').update({ title: title.trim() }).eq('id', doc.id))
  invalidate(`documents:${doc.class_id}`)
}

export async function deleteDocument(doc: ClassDocument) {
  const db = requireSupabase()
  check(await db.from('class_documents').delete().eq('id', doc.id))
  await db.storage.from(BUCKET).remove([doc.path])
  invalidate(`documents:${doc.class_id}`)
}

/** Adresse temporaire (1 h) d'un document privé. */
export async function documentUrl(path: string): Promise<string> {
  const data = check(await requireSupabase().storage.from(BUCKET).createSignedUrl(path, 3600)) as { signedUrl: string }
  return data.signedUrl
}

/** Le prof montre (ou arrête de montrer) un document ou une lettre à toute la séance. */
export async function setShared(sessionId: string, shared: Shared | null) {
  check(await requireSupabase().from('live_sessions').update({ shared }).eq('id', sessionId))
}
