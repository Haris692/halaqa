import { create } from 'zustand'
import { useAuth } from '@/features/auth/store'
import { fetchState, joinSession, subscribeSession, updateMe, type LiveParticipant, type LiveState } from '@/services/live'

/**
 * Séance en cours côté navigateur : état diffusé par Supabase Realtime, indépendant
 * des pages. La visio (LiveKit) est gérée par le panneau de séance, chargé à la demande.
 * Ce module ne dépend pas de LiveKit : le lecteur peut l'importer sans s'alourdir.
 */

export type CallView = 'call' | 'quran'
export type TeacherPanel = 'all' | 'students' | 'rooms' | 'announce' | 'present'
/** micro (ou caméra) indisponible : refusé par le navigateur, absent, ou pris par une autre appli */
export type DeviceIssue = 'blocked' | 'missing' | 'busy'

/** Erreur d'accès au micro/caméra → raison affichable ; null si ce n'est pas un problème d'appareil. */
export function deviceIssueOf(e: unknown): DeviceIssue | null {
  const name = (e as { name?: string } | null)?.name ?? ''
  const msg = (e as { message?: string } | null)?.message ?? ''
  if (name === 'NotAllowedError' || name === 'SecurityError' || /permission|not allowed|dismissed/i.test(msg)) return 'blocked'
  if (name === 'NotFoundError' || name === 'OverconstrainedError' || /requested device not found|no device/i.test(msg)) return 'missing'
  if (name === 'NotReadableError' || name === 'AbortError' || /could not start|in use|not readable/i.test(msg)) return 'busy'
  return null
}

interface LiveStore {
  sessionId: string | null
  state: LiveState | null
  error: string | null
  /** choix d'entrée : micro, caméra, audio seul (connexions faibles) */
  prefs: { mic: boolean; camera: boolean; audioOnly: boolean }
  /** micro indisponible : on reste dans l'appel, en écoute */
  device: DeviceIssue | null
  /** compteur d'échecs (une bande masquée réapparaît au prochain échec) */
  deviceSeq: number
  /** appel en plein écran, ou Coran à l'écran avec les vidéos sur le côté */
  view: CallView
  /** panneau du prof ouvert (élèves, salles, annonce ; « all » = tableau de bord complet, Alt+D) */
  panel: TeacherPanel | null
  /** outils du prof (crayon, corriger…) affichés au-dessus du texte */
  toolsOpen: boolean
  /** appels entrants refusés (« Plus tard ») */
  dismissed: string[]
  /** séance qui vient de se terminer : on propose le récapitulatif */
  ended: { id: string; title: string } | null
  dismissEnded: () => void
  join: (sessionId: string) => Promise<void>
  leave: () => void
  refresh: () => Promise<void>
  setPrefs: (p: Partial<LiveStore['prefs']>) => void
  setDevice: (device: DeviceIssue | null) => void
  setView: (view: CallView) => void
  setPanel: (panel: TeacherPanel | null) => void
  setToolsOpen: (open: boolean) => void
  setDashboardOpen: (open: boolean) => void
  dismiss: (sessionId: string) => void
}

const STORAGE_KEY = 'halaqa.live'
const DISMISSED_KEY = 'halaqa.live.dismissed'
function readDismissed(): string[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(DISMISSED_KEY) ?? '[]') as unknown
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}
let unsubscribe: (() => void) | null = null
let heartbeat: ReturnType<typeof setInterval> | null = null
let fallback: ReturnType<typeof setInterval> | null = null
const FALLBACK_MS = 15_000
const onVisible = () => {
  if (document.visibilityState === 'visible') void useLive.getState().refresh()
}

export const useLive = create<LiveStore>()((set, get) => ({
  sessionId: null,
  state: null,
  error: null,
  prefs: { mic: true, camera: false, audioOnly: false },
  device: null,
  deviceSeq: 0,
  view: 'call',
  panel: null,
  toolsOpen: true,
  dismissed: readDismissed(),
  ended: null,
  dismissEnded: () => set({ ended: null }),

  join: async (sessionId) => {
    if (get().sessionId === sessionId && get().state) return
    get().leave()
    // comme un appel : on arrive sur la grille des participants
    set({ sessionId, error: null, view: 'call', panel: null, device: null })
    try {
      await joinSession(sessionId)
      sessionStorage.setItem(STORAGE_KEY, sessionId)
      unsubscribe = subscribeSession(sessionId, () => {
        void get().refresh()
      })
      await get().refresh()
      // signe de vie : le tableau de bord du prof repère les élèves déconnectés
      heartbeat = setInterval(() => {
        const me = useAuth.getState().profile?.id
        if (me && get().sessionId) void updateMe(sessionId, me, { last_seen_at: new Date().toISOString() }).catch(() => undefined)
      }, 30_000)
      // filet de sécurité si un événement du temps réel se perd (coupure, mise en veille) :
      // rechargement régulier tant que l'onglet est visible, et dès qu'on y revient
      fallback = setInterval(() => {
        if (document.visibilityState === 'visible') void get().refresh()
      }, FALLBACK_MS)
      document.addEventListener('visibilitychange', onVisible)
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e) })
    }
  },

  leave: () => {
    unsubscribe?.()
    unsubscribe = null
    if (heartbeat) clearInterval(heartbeat)
    heartbeat = null
    if (fallback) clearInterval(fallback)
    fallback = null
    document.removeEventListener('visibilitychange', onVisible)
    sessionStorage.removeItem(STORAGE_KEY)
    set({ sessionId: null, state: null, error: null, panel: null })
  },

  refresh: async () => {
    const id = get().sessionId
    if (!id) return
    try {
      const state = await fetchState(id)
      if (get().sessionId !== id) return
      set({ state, error: null })
      if (state.session.status === 'ended') {
        set({ ended: { id, title: state.session.title || state.session.class_name } })
        get().leave()
      }
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e) })
    }
  },

  setPrefs: (p) => {
    set({ prefs: { ...get().prefs, ...p } })
  },
  setDevice: (device) => {
    set({ device, deviceSeq: get().deviceSeq + 1 })
  },
  setView: (view) => {
    set({ view })
  },
  setPanel: (panel) => {
    set({ panel })
  },
  setToolsOpen: (toolsOpen) => {
    set({ toolsOpen })
  },
  setDashboardOpen: (open) => {
    set({ panel: open ? 'all' : null })
  },
  dismiss: (id) => {
    const dismissed = [...get().dismissed.filter((x) => x !== id), id].slice(-20)
    try {
      sessionStorage.setItem(DISMISSED_KEY, JSON.stringify(dismissed))
    } catch {
      // stockage indisponible : le refus vaut pour cette page seulement
    }
    set({ dismissed })
  },
}))

/** Après un rechargement de page, on revient dans la séance où l'on était. */
export function resumeLiveSession() {
  const id = sessionStorage.getItem(STORAGE_KEY)
  if (id) void useLive.getState().join(id)
}

export function myParticipant(state: LiveState | null, userId: string | undefined): LiveParticipant | undefined {
  return state?.participants.find((p) => p.user_id === userId)
}

/** Verset surligné par le prof chez tout le monde (talqîn), ou null. */
export function useFocusVerse(): string | null {
  return useLive((s) => s.state?.session.focus_verse ?? null)
}

/** Le lecteur signale le verset où se trouve l'élève (vu par le prof sur le tableau de bord). */
let lastReported: string | null = null
export function reportVerse(verse: string) {
  const { sessionId } = useLive.getState()
  const me = useAuth.getState().profile?.id
  if (!sessionId || !me || verse === lastReported) return
  lastReported = verse
  void updateMe(sessionId, me, { current_verse: verse }).catch(() => undefined)
}
