import { Phone, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { useAuth } from '@/features/auth/store'
import { useQuery } from '@/lib/query'
import { liveNow, type LiveNowRow } from '@/services/live'
import { useLive } from './store'

/**
 * Appel entrant : dès que le prof lance le cours, chaque élève connecté le voit, quelle que
 * soit la page, et rejoint d'un geste (comme un appel Teams). « Plus tard » le masque ;
 * le bandeau « Séance en cours » de l'accueil permet toujours de rejoindre.
 */
export function IncomingCall() {
  const { t } = useTranslation('live')
  const navigate = useNavigate()
  const profile = useAuth((s) => s.profile)
  const dismissed = useLive((s) => s.dismissed)
  const joinedId = useLive((s) => s.sessionId)
  const sessions = useQuery(profile?.approved ? 'sessions:live' : null, liveNow)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const call: LiveNowRow | undefined =
    sessions.status === 'ready'
      ? sessions.value.find((s) => s.id !== joinedId && !dismissed.includes(s.id) && s.classes?.teacher_id !== profile?.id)
      : undefined
  useRing(!!call && !busy)

  if (!call || joinedId) return null
  const teacher = call.classes?.teacher?.display_name ?? ''
  const join = async () => {
    setBusy(true)
    setError(null)
    await useLive.getState().join(call.id)
    setBusy(false)
    const err = useLive.getState().error
    if (err) return setError(err)
    const passage = call.passage as { surah: number; from: number } | null
    navigate(passage ? `/lire/${passage.surah}?v=${passage.from}` : '/')
  }

  return (
    <div
      role="alertdialog"
      aria-label={t('call.incoming', { name: teacher })}
      className="fixed inset-x-2 top-3 z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-2xl"
    >
      <span className="relative flex size-12 shrink-0 items-center justify-center rounded-full bg-green-deep text-lg font-semibold text-white">
        <span className="absolute inset-0 animate-ping rounded-full bg-green-deep/40" aria-hidden />
        {teacher.slice(0, 1).toUpperCase() || '·'}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{t('call.incoming', { name: teacher })}</p>
        <p className="truncate text-sm text-muted-foreground">{t('call.incomingClass', { name: call.classes?.name ?? call.title })}</p>
        {error && <p className="text-xs text-destructive">{error}</p>}
      </div>
      <button
        type="button"
        onClick={() => void join()}
        disabled={busy}
        aria-label={t('call.joinLabel')}
        title={t('call.join')}
        className="flex size-12 shrink-0 items-center justify-center rounded-full bg-green-600 text-white hover:bg-green-500 disabled:opacity-60"
      >
        <Phone className="size-5" />
      </button>
      <button
        type="button"
        onClick={() => useLive.getState().dismiss(call.id)}
        aria-label={t('call.later')}
        title={t('call.later')}
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground hover:bg-muted/70"
      >
        <X className="size-5" />
      </button>
    </div>
  )
}

/**
 * Petite sonnerie (deux notes) toutes les 3 s pendant 30 s au plus, et vibration sur téléphone.
 * Si le navigateur bloque le son (aucun geste encore sur la page), l'appel reste visible.
 */
function useRing(active: boolean) {
  useEffect(() => {
    if (!active) return
    let ctx: AudioContext | null = null
    try {
      ctx = new AudioContext()
    } catch {
      ctx = null
    }
    const ring = () => {
      navigator.vibrate?.([250, 120, 250])
      if (!ctx) return
      void ctx.resume().catch(() => undefined)
      const now = ctx.currentTime
      for (const [i, freq] of [660, 880].entries()) {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.frequency.value = freq
        gain.gain.setValueAtTime(0, now + i * 0.35)
        gain.gain.linearRampToValueAtTime(0.08, now + i * 0.35 + 0.03)
        gain.gain.linearRampToValueAtTime(0, now + i * 0.35 + 0.3)
        osc.connect(gain).connect(ctx.destination)
        osc.start(now + i * 0.35)
        osc.stop(now + i * 0.35 + 0.32)
      }
    }
    ring()
    const id = setInterval(ring, 3000)
    const stop = setTimeout(() => clearInterval(id), 30_000)
    return () => {
      clearInterval(id)
      clearTimeout(stop)
      void ctx?.close().catch(() => undefined)
    }
  }, [active])
}
