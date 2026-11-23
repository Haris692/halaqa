import { Hand } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { useBoard } from './board'
import { displayName, useRoomInfo } from './room'
import { useLive } from './store'
import { viewRoute } from './useViewSync'

/** Touches qui feraient défiler ou changer la page : bloquées pendant la prise de main. */
const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', ' ', 'Tab', 'Enter'])

/** L'élève est mené par quelqu'un d'autre dans sa salle (le prof a « pris la main »). */
export function useLeaderLock(): { locked: boolean; leaderName: string } {
  const info = useRoomInfo()
  const locked = !!info && !info.isTeacher && !!info.leaderId && info.leaderId !== info.me
  return { locked, leaderName: locked ? displayName(info, info.leaderId) : '' }
}

/**
 * Prise de main, comme un partage d'écran : l'élève passe en vue Coran, sur la page du prof,
 * et ne peut plus rien toucher dans le lecteur (ni défiler, ni lire, ni surligner) jusqu'à ce
 * que le prof rende la main. La barre de l'appel reste utilisable (micro, main, quitter).
 */
export function LeaderLock() {
  const { t } = useTranslation('live')
  const { locked, leaderName } = useLeaderLock()
  const info = useRoomInfo()
  const leaderView = useBoard((s) => (locked && info?.leaderId ? s.views[info.leaderId] : undefined))
  const navigate = useNavigate()
  const location = useLocation()
  const inReader = /^\/(lire|page)\//.test(location.pathname)

  // bascule en vue Coran ; on repose ses outils
  useEffect(() => {
    if (!locked) return
    useLive.getState().setView('quran')
    useBoard.getState().set({ tool: 'none', menu: null })
  }, [locked])

  // hors du lecteur : on ouvre la page du prof (le lecteur la suit ensuite tout seul)
  useEffect(() => {
    if (!locked || inReader) return
    const passage = useLive.getState().state?.session.passage as { surah: number; from: number } | null | undefined
    navigate(leaderView ? viewRoute(leaderView) : passage ? `/lire/${passage.surah}?v=${passage.from}` : '/lire/1')
  }, [locked, inReader, leaderView, navigate])

  // page figée (seul le défilement commandé par le prof passe) et clavier bloqué hors de l'appel
  useEffect(() => {
    if (!locked) return
    const root = document.documentElement
    root.dataset.locked = 'true'
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('[data-live-dock]')) return
      if (SCROLL_KEYS.has(e.key)) e.preventDefault()
    }
    window.addEventListener('keydown', onKey, true)
    if (document.activeElement instanceof HTMLElement && !document.activeElement.closest('[data-live-dock]')) document.activeElement.blur()
    return () => {
      delete root.dataset.locked
      window.removeEventListener('keydown', onKey, true)
    }
  }, [locked])

  if (!locked) return null
  return (
    <div
      data-testid="leader-lock"
      className="fixed inset-0 z-[35] touch-none select-none"
      onPointerDown={(e) => e.preventDefault()}
      onWheel={(e) => e.preventDefault()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <p role="status" className="mx-auto mt-2 flex w-fit max-w-[calc(100%-1rem)] items-center gap-2 rounded-full bg-[#15201a]/90 px-3 py-1.5 text-sm font-medium text-white shadow-lg">
        <Hand className="size-4 shrink-0 text-gold-soft" aria-hidden />
        {t('call.lockedBy', { name: leaderName })}
      </p>
    </div>
  )
}
