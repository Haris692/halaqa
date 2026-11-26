import { invalidate } from '@/lib/query'
import { requireSupabase } from './supabase'

/**
 * Mises à jour en direct hors séance : quand une ligne change dans une table suivie, les pages
 * qui l'affichent se rechargent (séance qui commence ou se termine, élève qui rejoint la classe,
 * devoir rendu ou corrigé, plan modifié). Le temps réel n'envoie que les lignes que l'on a le
 * droit de voir (mêmes politiques RLS que les requêtes).
 */

/** table → préfixes des requêtes à recharger (voir les clés de useQuery). */
const WATCHED: Record<string, readonly string[]> = {
  live_sessions: ['sessions'],
  class_members: ['classes', 'overview', 'progress'],
  homework: ['homework:', 'history', 'overview'],
  homework_submissions: ['homework:', 'inbox', 'history', 'overview'],
  study_plans: ['plan:'],
  plan_checks: ['checks:'],
  class_documents: ['documents:'],
}

export function subscribeAppChanges(): () => void {
  const db = requireSupabase()
  const pending = new Set<string>()
  let timer: ReturnType<typeof setTimeout> | null = null
  const flush = () => {
    timer = null
    for (const p of pending) invalidate(p)
    pending.clear()
  }
  const touch = (prefixes: readonly string[]) => {
    for (const p of prefixes) pending.add(p)
    if (!timer) timer = setTimeout(flush, 300)
  }

  let channel = db.channel('app-changes')
  for (const [table, prefixes] of Object.entries(WATCHED)) {
    channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => touch(prefixes))
  }
  // à chaque (ré)abonnement, on rattrape ce qui a pu changer pendant la coupure
  channel.subscribe((status) => {
    if (status === 'SUBSCRIBED') touch(Object.values(WATCHED).flat())
  })
  return () => {
    if (timer) clearTimeout(timer)
    void db.removeChannel(channel)
  }
}
