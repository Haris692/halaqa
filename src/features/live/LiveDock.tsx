import {
  LiveKitRoom,
  RoomAudioRenderer,
  useConnectionQualityIndicator,
  useConnectionState,
  useIsMuted,
  useIsSpeaking,
  useLocalParticipant,
  useLocalParticipantPermissions,
  useRoomContext,
  useTracks,
  VideoTrack,
  isTrackReference,
  type TrackReferenceOrPlaceholder,
} from '@livekit/components-react'
import { ConnectionQuality, ConnectionState, MediaDeviceFailure, RoomEvent, Track, type RemoteTrackPublication } from 'livekit-client'
import {
  BookOpen,
  DoorOpen,
  Hand,
  LayoutGrid,
  Megaphone,
  Mic,
  MicOff,
  PenLine,
  PhoneOff,
  Presentation,
  ScreenShare,
  Signal,
  SignalLow,
  Users,
  Video,
  VideoOff,
  Volume2,
  X,
} from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { formatTimer, stepRemaining } from '@/core/live/live'
import { parseVerseKey } from '@/core/quran/types'
import { useAuth } from '@/features/auth/store'
import { errorMessage } from '@/features/auth/errors'
import { cn } from '@/lib/utils'
import { chooseRoom, endSession, liveToken, updateMe, type LiveParticipant, type LiveState } from '@/services/live'
import { setShared } from '@/services/documents'
import { setRoomLeader } from '@/services/tools'
import { useBoard } from './board'
import { announceJoin, attachRoom, BUS_TOPIC, deliver, onMessage, publish } from './bus'
import { ErrorSummaryCard } from './ErrorSummary'
import { LeaderLock, useLeaderLock } from './LeaderLock'
import { PresentPanel, SharedStage, useFollowShared, useShared } from './Present'
import { useRoomInfo } from './room'
import { deviceIssueOf, myParticipant, useLive } from './store'

const Dashboard = lazy(() => import('./Dashboard').then((m) => ({ default: m.Dashboard })))

/**
 * Séance « comme un appel » : grille des participants en plein écran avec une barre d'icônes,
 * ou Coran à l'écran avec les vidéos sur le côté. La connexion reste montée pendant que l'on
 * navigue dans le lecteur : changer de page, de vue ou de salle ne coupe pas l'appel.
 */
export function LiveDock() {
  const { t } = useTranslation('live')
  const state = useLive((s) => s.state)
  const sessionId = useLive((s) => s.sessionId)
  const error = useLive((s) => s.error)
  const prefs = useLive((s) => s.prefs)
  const view = useLive((s) => s.view)
  const panel = useLive((s) => s.panel)
  const profile = useAuth((s) => s.profile)
  const me = myParticipant(state, profile?.id)
  const teacher = !!state && state.session.teacher_id === profile?.id
  const [conn, setConn] = useState<{ token: string; url: string; roomId: string } | null>(null)
  const [connError, setConnError] = useState<string | null>(null)

  // nouveau jeton à chaque changement de salle (décidé par la base) : LiveKit se reconnecte seul
  const roomId = me?.room_id ?? null
  useEffect(() => {
    if (!sessionId || !roomId) {
      setConn(null)
      return
    }
    let alive = true
    liveToken(sessionId).then(
      (r) => {
        if (alive) {
          setConn({ token: r.token, url: r.url, roomId: r.room_id })
          setConnError(null)
        }
      },
      (e: unknown) => {
        if (alive) setConnError(errorMessage(t, e))
      },
    )
    return () => {
      alive = false
    }
  }, [sessionId, roomId, t])

  // tableau de la salle (traits, marquages, corrections) : rechargé à chaque changement de salle
  useEffect(() => {
    if (roomId) void useBoard.getState().enter(roomId)
    else useBoard.getState().reset()
  }, [roomId])
  useEffect(() => {
    const off = onMessage((m, from) => useBoard.getState().receive(m, from))
    return () => {
      off()
      useBoard.getState().reset()
    }
  }, [])
  useBoardDefaults(state, roomId, teacher)
  useFollowShared()
  const shared = useShared()

  // raccourci clavier du tableau de bord (prof) : Alt+D
  useEffect(() => {
    if (!teacher) return
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        useLive.getState().setDashboardOpen(useLive.getState().panel === null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [teacher])

  // vue Coran : la page réserve la place des vidéos (voir index.css) ; vue appel : page figée dessous
  useEffect(() => {
    const root = document.documentElement
    root.dataset.live = view === 'call' ? 'call' : 'rail'
    return () => {
      delete root.dataset.live
    }
  }, [view])

  if (!sessionId) return null
  const room = state?.rooms.find((r) => r.id === roomId)

  return (
    <>
      <Announcement state={state} />
      <LeaderLock />
      <section
        aria-label={t('dock.label')}
        data-live-dock
        data-view={view}
        className={cn(
          'call-surface fixed z-40 flex flex-col overflow-hidden text-white',
          view === 'call'
            ? 'inset-0'
            : // vue Coran : bandeau au-dessus de la barre du lecteur (téléphone), colonne à droite (grand écran)
              'inset-x-2 bottom-20 max-h-[42dvh] rounded-2xl shadow-xl lg:inset-x-auto lg:top-0 lg:right-0 lg:bottom-0 lg:max-h-none lg:w-56 lg:rounded-none',
        )}
      >
        <header className="flex items-center gap-2 px-3 py-2">
          <span className="relative flex size-2.5 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-destructive/60" />
            <span className="relative inline-flex size-2.5 rounded-full bg-destructive" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{room?.name ?? t('dock.connecting')}</p>
            <p className="truncate text-xs text-white/60">{state?.session.class_name}</p>
          </div>
          {state && <StepTimer state={state} />}
        </header>

        {(error || connError) && <p className="px-3 py-2 text-xs text-red-300">{error ?? connError}</p>}

        {conn ? (
          <LiveKitRoom
            // changer de salle = autre salle LiveKit : un nouveau jeton ne suffit pas (« already connected »),
            // on se déconnecte de l'ancienne et on se connecte à la nouvelle
            key={conn.roomId}
            token={conn.token}
            serverUrl={conn.url}
            connect
            audio={prefs.mic}
            video={prefs.camera && !prefs.audioOnly}
            options={{ adaptiveStream: true, dynacast: true }}
            onError={(e) => {
              // les soucis de micro/caméra sont traités par onMediaDeviceFailure : on reste dans l'appel
              if (!deviceIssueOf(e)) setConnError(errorMessage(t, e))
            }}
            onMediaDeviceFailure={(failure, kind) => {
              // signalé quel que soit l'appel qui a demandé l'appareil (entrée, bouton Micro…)
              if (kind === 'videoinput') return useLive.getState().setPrefs({ camera: false })
              useLive.getState().setPrefs({ mic: false })
              useLive.getState().setDevice(failure === MediaDeviceFailure.NotFound ? 'missing' : failure === MediaDeviceFailure.DeviceInUse ? 'busy' : 'blocked')
            }}
            className="flex min-h-0 flex-1 flex-col"
          >
            <RoomAudioRenderer />
            <RoomBridge />
            <PermissionWatcher />
            {state &&
              (shared && view === 'call' ? (
                // comme un partage d'écran : ce que montre le prof en grand, les vidéos sur le côté
                <div className="flex min-h-0 flex-1 flex-col gap-2 lg:flex-row">
                  <SharedStage state={state} shared={shared} teacher={teacher} className="min-h-0 flex-1" />
                  <div className="flex shrink-0 flex-col lg:w-56">
                    <Tiles state={state} layout="rail" />
                  </div>
                </div>
              ) : (
                <Tiles state={state} layout={view === 'call' ? 'grid' : 'rail'} />
              ))}
            {view === 'call' && state && me && <RoomChooser state={state} me={me} />}
            {state && <FocusVerse state={state} />}
            {state?.session.show_summary && !teacher && (
              <div className="mx-2 mb-2 max-h-64 overflow-y-auto rounded-xl bg-card p-2 text-foreground lg:mx-auto lg:w-full lg:max-w-xl">
                <ErrorSummaryCard sessionId={state.session.id} compact />
              </div>
            )}
            <DeviceNotice />
            <CallBar state={state} me={me} teacher={teacher} />
          </LiveKitRoom>
        ) : (
          <p className="flex-1 px-3 py-3 text-sm text-white/70">{t('dock.connecting')}</p>
        )}
      </section>
      {teacher && panel === 'present' && <PresentPanel />}
      {teacher && panel && panel !== 'present' && (
        <Suspense fallback={null}>
          <Dashboard />
        </Suspense>
      )}
    </>
  )
}

/**
 * Relie la salle LiveKit au relais de messages du lecteur (traits, vue partagée, corrections).
 * À chaque connexion (et changement de salle), on redemande la vue de chacun.
 */
function RoomBridge() {
  const room = useRoomContext()
  useEffect(() => {
    attachRoom({
      identity: room.localParticipant.identity,
      send: (data) => room.localParticipant.publishData(data, { reliable: true, topic: BUS_TOPIC }),
    })
    const onData = (payload: Uint8Array, participant?: { identity: string }, _kind?: unknown, topic?: string) =>
      deliver(payload, participant?.identity, topic)
    const onConnected = () => {
      publish({ t: 'view-request' })
      announceJoin()
    }
    room.on(RoomEvent.DataReceived, onData)
    room.on(RoomEvent.ParticipantConnected, announceJoin)
    room.on(RoomEvent.Connected, onConnected)
    if (room.state === ConnectionState.Connected) onConnected()
    return () => {
      room.off(RoomEvent.DataReceived, onData)
      room.off(RoomEvent.ParticipantConnected, announceJoin)
      room.off(RoomEvent.Connected, onConnected)
      attachRoom(null)
    }
  }, [room])
  return null
}

/**
 * Prof : en entrant dans une salle secondaire, il voit la vue du premier élève et corrige
 * celui-ci ; en salle principale, il corrige l'élève qui a la parole (talqîn).
 */
function useBoardDefaults(state: LiveState | null, roomId: string | null, teacher: boolean) {
  const applied = useRef<string | null>(null)
  const room = state?.rooms.find((r) => r.id === roomId)
  const first = state?.participants.find((p) => p.room_id === roomId && !p.is_teacher)?.user_id ?? null
  const floor = state?.session.floor_user ?? null
  useEffect(() => {
    if (!teacher || !room) return
    if (room.kind === 'breakout' && first && applied.current !== room.id) {
      applied.current = room.id
      useBoard.getState().set({ followChoice: first, focusStudent: first })
    }
  }, [teacher, room, first])
  useEffect(() => {
    if (teacher && room?.kind === 'main' && floor) useBoard.getState().set({ focusStudent: floor })
  }, [teacher, room?.kind, floor])
}

function StepTimer({ state }: { state: LiveState }) {
  const { t } = useTranslation('live')
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const step = state.plan[state.session.current_step]
  const left = stepRemaining(step, state.session.step_started_at, now)
  if (!step || left === null) return null
  return (
    <span
      className={cn('rounded-md px-1.5 py-0.5 text-xs tabular-nums', left < 0 ? 'bg-destructive/15 text-destructive' : 'bg-muted text-muted-foreground')}
      title={step.title ?? t(`steps.${step.key}`)}
    >
      {formatTimer(left)}
    </span>
  )
}

/** Le serveur retire puis rend le droit de publier (talqîn) : on rallume le micro si l'élève l'avait. */
function PermissionWatcher() {
  const permissions = useLocalParticipantPermissions()
  const { localParticipant } = useLocalParticipant()
  const wantMic = useLive((s) => s.prefs.mic)
  const canPublish = permissions?.canPublish ?? true
  useEffect(() => {
    if (canPublish && wantMic && !localParticipant.isMicrophoneEnabled) void localParticipant.setMicrophoneEnabled(true).catch(() => undefined)
  }, [canPublish, wantMic, localParticipant])
  return null
}

function Tiles({ state, layout }: { state: LiveState; layout: 'grid' | 'rail' }) {
  const { t } = useTranslation('live')
  const audioOnly = useLive((s) => s.prefs.audioOnly)
  const tracks = useTracks([{ source: Track.Source.Camera, withPlaceholder: true }], { onlySubscribed: false })
  const roomCtx = useRoomContext()

  // audio seul : ne recevoir aucune vidéo (connexions faibles)
  useEffect(() => {
    const apply = () => {
      for (const p of roomCtx.remoteParticipants.values())
        for (const pub of p.videoTrackPublications.values()) (pub as RemoteTrackPublication).setSubscribed(!audioOnly)
    }
    apply()
    roomCtx.on(RoomEvent.TrackPublished, apply)
    return () => {
      roomCtx.off(RoomEvent.TrackPublished, apply)
    }
  }, [audioOnly, roomCtx])

  const floor = state.session.floor_user
  // celui qui a la parole d'abord, puis le prof, puis les autres
  const sorted = useMemo(
    () =>
      [...tracks].sort((a, b) => {
        const score = (x: TrackReferenceOrPlaceholder) =>
          x.participant.identity === floor ? 0 : x.participant.identity === state.session.teacher_id ? 1 : 2
        return score(a) - score(b)
      }),
    [tracks, floor, state.session.teacher_id],
  )
  const n = sorted.length
  const tiles = sorted.map((ref) => (
    <Tile
      key={ref.participant.identity}
      trackRef={ref}
      spotlight={ref.participant.identity === floor}
      info={state.participants.find((p) => p.user_id === ref.participant.identity)}
      audioOnly={audioOnly}
      size={layout === 'grid' ? 'lg' : 'sm'}
    />
  ))
  if (layout === 'rail') {
    return (
      <div className="flex shrink-0 gap-1.5 overflow-x-auto px-2 pb-2 lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-x-visible lg:overflow-y-auto">
        {tiles}
      </div>
    )
  }
  const cols = n <= 1 ? 'grid-cols-1' : n <= 4 ? 'grid-cols-1 sm:grid-cols-2' : n <= 9 ? 'grid-cols-2 md:grid-cols-3' : 'grid-cols-2 md:grid-cols-4'
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3">
      <div className={cn('m-auto grid w-full gap-2 py-2', cols, n <= 1 ? 'max-w-3xl' : n <= 4 ? 'max-w-5xl' : 'max-w-6xl')}>{tiles}</div>
      {n <= 1 && <p className="pb-2 text-center text-sm text-white/60">{t('call.alone')}</p>}
    </div>
  )
}

function Tile({
  trackRef,
  spotlight,
  info,
  audioOnly,
  size,
}: {
  trackRef: TrackReferenceOrPlaceholder
  spotlight: boolean
  info: LiveParticipant | undefined
  audioOnly: boolean
  size: 'lg' | 'sm'
}) {
  const { t } = useTranslation('live')
  const p = trackRef.participant
  const speaking = useIsSpeaking(p)
  const micMuted = useIsMuted({ participant: p, source: Track.Source.Microphone })
  const { quality } = useConnectionQualityIndicator({ participant: p })
  const showVideo = !audioOnly && isTrackReference(trackRef) && !trackRef.publication.isMuted
  const name = info?.display_name ?? p.name ?? '—'

  return (
    <div
      className={cn(
        'call-tile relative aspect-video shrink-0 overflow-hidden rounded-xl ring-2 ring-transparent transition-shadow',
        size === 'sm' && 'w-28 lg:w-full',
        speaking && 'ring-green-soft',
        spotlight && 'ring-gold',
        spotlight && size === 'lg' && 'col-span-full',
      )}
    >
      {showVideo ? (
        <VideoTrack trackRef={trackRef} className="size-full object-cover" />
      ) : (
        <div className="flex size-full items-center justify-center">
          <span
            className={cn(
              'flex items-center justify-center rounded-full bg-green-deep font-semibold text-white',
              size === 'lg' ? 'size-16 text-2xl' : 'size-8 text-sm',
            )}
          >
            {name.slice(0, 1).toUpperCase()}
          </span>
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-gradient-to-t from-black/70 to-transparent px-2 py-1 text-[11px] text-white">
        {micMuted ? <MicOff className="size-3 shrink-0" aria-label={t('tile.muted')} /> : <Volume2 className="size-3 shrink-0" />}
        <span className="min-w-0 flex-1 truncate">
          {name}
          {p.isLocal ? ` (${t('tile.you')})` : ''}
        </span>
        {info?.hand_raised_at && <Hand className="size-3.5 shrink-0 text-gold-soft" aria-label={t('tile.hand')} />}
        {quality === ConnectionQuality.Poor || quality === ConnectionQuality.Lost ? (
          <SignalLow className="size-3 shrink-0 text-red-300" aria-label={t('tile.poor')} />
        ) : (
          <Signal className="size-3 shrink-0 opacity-70" aria-label={t('tile.good')} />
        )}
      </div>
      {spotlight && <span className="absolute top-1.5 left-1.5 rounded bg-gold px-1.5 text-[10px] font-semibold text-white">{t('tile.floor')}</span>}
    </div>
  )
}

/** Mode « libre choix » : l'élève voit les salles et leur occupation. */
function RoomChooser({ state, me }: { state: LiveState; me: LiveParticipant }) {
  const { t } = useTranslation('live')
  const [error, setError] = useState<string | null>(null)
  if (state.session.room_mode !== 'free' || me.is_teacher) return null
  const breakouts = state.rooms.filter((r) => r.kind === 'breakout')
  if (breakouts.length === 0) return null
  const count = (roomId: string) => state.participants.filter((p) => p.room_id === roomId && !p.is_teacher).length
  return (
    <div className="mx-auto mb-2 flex w-full max-w-xl flex-col gap-1 rounded-xl bg-card px-3 py-2 text-foreground">
      <p className="text-xs text-muted-foreground">{t('dock.chooseRoom')}</p>
      <div className="flex flex-wrap gap-1">
        {breakouts.map((r) => (
          <Button
            key={r.id}
            size="sm"
            variant={me.room_id === r.id ? 'default' : 'outline'}
            disabled={me.room_id === r.id || count(r.id) >= r.capacity}
            onClick={() => chooseRoom(state.session.id, r.id).catch((e: unknown) => setError(errorMessage(t, e)))}
          >
            {r.name} ({count(r.id)}/{r.capacity})
          </Button>
        ))}
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  )
}

/** Verset surligné par le prof : un bouton pour y aller. */
function FocusVerse({ state }: { state: LiveState }) {
  const { t } = useTranslation('live')
  const navigate = useNavigate()
  const focus = state.session.focus_verse
  if (!focus) return null
  const { surah, verse } = parseVerseKey(focus as `${number}:${number}`)
  return (
    <button
      type="button"
      onClick={() => navigate(`/lire/${surah}?v=${verse}`)}
      className="mx-2 mb-1 rounded-lg bg-hl-verse px-3 py-1.5 text-start text-sm text-ink hover:bg-hl-word"
    >
      {t('dock.focus', { verse: focus })}
    </button>
  )
}

/** Une icône de la barre d'appel : rond, avec un mot court dessous. */
function BarButton({
  icon,
  label,
  aria,
  onClick,
  active = false,
  danger = false,
  disabled = false,
  pressed,
  badge,
  alert = false,
  title,
}: {
  icon: React.ReactNode
  label: string
  aria: string
  onClick: () => void
  active?: boolean
  danger?: boolean
  disabled?: boolean
  pressed?: boolean
  badge?: number
  /** pastille ambre : l'appareil est indisponible (micro bloqué…) */
  alert?: boolean
  title?: string | undefined
}) {
  return (
    <div className="flex w-14 flex-col items-center gap-0.5">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={aria}
        aria-pressed={pressed}
        title={title ?? aria}
        className={cn(
          'relative flex size-12 items-center justify-center rounded-full transition-colors disabled:opacity-40 [&_svg]:size-5',
          danger ? 'bg-red-600 text-white hover:bg-red-500' : active ? 'bg-white text-[#15201a] hover:bg-white/90' : 'bg-white/15 text-white hover:bg-white/25',
        )}
      >
        {icon}
        {badge ? (
          <span className="absolute -top-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full bg-gold text-[11px] font-bold text-white">
            {badge}
          </span>
        ) : null}
        {alert && (
          <span aria-hidden className="absolute -top-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full bg-amber-500 text-[12px] font-bold text-[#15201a]">
            !
          </span>
        )}
      </button>
      <span className="max-w-full truncate text-[11px] text-white/75">{label}</span>
    </div>
  )
}

function CallBar({ state, me, teacher }: { state: LiveState | null; me: LiveParticipant | undefined; teacher: boolean }) {
  const { t } = useTranslation('live')
  const navigate = useNavigate()
  const location = useLocation()
  const { localParticipant } = useLocalParticipant()
  const permissions = useLocalParticipantPermissions()
  const connection = useConnectionState()
  const prefs = useLive((s) => s.prefs)
  const device = useLive((s) => s.device)
  const view = useLive((s) => s.view)
  const toolsOpen = useLive((s) => s.toolsOpen)
  const canPublish = permissions?.canPublish ?? true
  const handUp = !!me?.hand_raised_at
  const hands = state?.participants.filter((p) => !p.is_teacher && p.hand_raised_at).length ?? 0
  const live = useLive.getState

  // micro ou caméra indisponibles : on reste en écoute, la bande « Micro bloqué » explique quoi faire
  const toggle = async (kind: 'mic' | 'camera') => {
    const next = kind === 'mic' ? !localParticipant.isMicrophoneEnabled : !localParticipant.isCameraEnabled
    live().setPrefs({ [kind]: next })
    try {
      if (kind === 'mic') await localParticipant.setMicrophoneEnabled(next)
      else await localParticipant.setCameraEnabled(next)
      if (next && kind === 'mic') live().setDevice(null)
    } catch {
      // la raison (bloqué, absent, occupé) arrive par onMediaDeviceFailure
      live().setPrefs({ [kind]: false })
    }
  }
  const toggleMic = () => toggle('mic')
  const toggleCam = () => toggle('camera')
  const toggleHand = () => {
    if (!state || !me) return
    void updateMe(state.session.id, me.user_id, { hand_raised_at: handUp ? null : new Date().toISOString() })
  }
  // Coran : le texte prend l'écran (au passage du jour si l'on n'est pas déjà dans le lecteur)
  const openQuran = () => {
    live().setView('quran')
    const inReader = /^\/(lire|page)\//.test(location.pathname)
    const passage = state?.session.passage as { surah: number; from: number } | null | undefined
    if (!inReader) navigate(passage ? `/lire/${passage.surah}?v=${passage.from}` : '/lire/1')
  }
  // prise de main (comme un partage d'écran) : le prof passe sur son Coran, les élèves de la salle le suivent
  const { locked } = useLeaderLock()
  const room = useRoomInfo()?.room
  const leading = !!room && !!me && room.leader_id === me.user_id
  const presenting = useShared()
  const toggleShare = () => {
    if (!room) return
    if (!leading) {
      openQuran()
      if (state && presenting)
        void setShared(state.session.id, null).catch(() => undefined)
    }
    void setRoomLeader(room.id, !leading).then(
      () => live().refresh(),
      () => undefined,
    )
  }
  const end = () => {
    if (!state || !confirm(t('dashboard.endConfirm'))) return
    void endSession(state.session.id).then(
      () => {
        live().leave()
        navigate('/prof')
      },
      () => undefined,
    )
  }

  return (
    <div role="toolbar" aria-label={t('dock.label')} className="flex shrink-0 flex-wrap items-start justify-center gap-x-1 gap-y-2 px-2 pt-2 pb-3 lg:gap-x-2">
      <BarButton
        icon={localParticipant.isMicrophoneEnabled ? <Mic /> : <MicOff />}
        label={t('call.mic')}
        aria={localParticipant.isMicrophoneEnabled ? t('controls.micOff') : t('controls.micOn')}
        onClick={() => void toggleMic()}
        active={localParticipant.isMicrophoneEnabled}
        alert={!!device && !localParticipant.isMicrophoneEnabled}
        disabled={!canPublish}
        title={canPublish ? undefined : t('controls.floorTaken')}
      />
      <BarButton
        icon={localParticipant.isCameraEnabled ? <Video /> : <VideoOff />}
        label={t('call.camera')}
        aria={localParticipant.isCameraEnabled ? t('controls.camOff') : t('controls.camOn')}
        onClick={() => void toggleCam()}
        active={localParticipant.isCameraEnabled}
        disabled={!canPublish || prefs.audioOnly}
      />
      {!teacher && (
        <BarButton
          icon={<Hand />}
          label={t('call.hand')}
          aria={handUp ? t('controls.handDown') : t('controls.handUp')}
          onClick={toggleHand}
          active={handUp}
          pressed={handUp}
        />
      )}
      {locked ? null : view === 'call' ? (
        <BarButton icon={<BookOpen />} label={t('call.quran')} aria={t('call.quranLabel')} onClick={openQuran} />
      ) : (
        <BarButton icon={<LayoutGrid />} label={t('call.grid')} aria={t('call.gridLabel')} onClick={() => live().setView('call')} />
      )}
      {teacher && room && (
        <BarButton
          icon={<ScreenShare />}
          label={leading ? t('call.unshare') : t('call.share')}
          aria={leading ? t('call.unshare') : t('call.shareLabel')}
          active={leading}
          pressed={leading}
          onClick={toggleShare}
        />
      )}
      {teacher && (
        <BarButton
          icon={<Presentation />}
          label={t('call.present')}
          aria={t('call.presentLabel')}
          active={!!presenting}
          pressed={!!presenting}
          onClick={() => live().setPanel('present')}
        />
      )}
      {teacher && (
        <>
          <BarButton icon={<Users />} label={t('call.students')} aria={t('call.studentsLabel')} onClick={() => live().setPanel('students')} badge={hands} />
          <BarButton icon={<DoorOpen />} label={t('call.rooms')} aria={t('call.roomsLabel')} onClick={() => live().setPanel('rooms')} />
          <BarButton
            icon={<PenLine />}
            label={t('call.tools')}
            aria={t('call.toolsLabel')}
            active={view === 'quran' && toolsOpen}
            pressed={view === 'quran' && toolsOpen}
            onClick={() => {
              if (view === 'quran') live().setToolsOpen(!toolsOpen)
              else {
                live().setToolsOpen(true)
                openQuran()
              }
            }}
          />
          <BarButton icon={<Megaphone />} label={t('call.announce')} aria={t('call.announceLabel')} onClick={() => live().setPanel('announce')} />
        </>
      )}
      {teacher ? (
        <BarButton icon={<PhoneOff />} label={t('call.end')} aria={t('dashboard.end')} onClick={end} danger />
      ) : (
        <BarButton
          icon={<PhoneOff />}
          label={t('call.leave')}
          aria={t('controls.leave')}
          danger
          onClick={() => {
            live().leave()
            navigate('/')
          }}
        />
      )}
      {connection !== ConnectionState.Connected && (
        <p className="w-full text-center text-[11px] text-white/60">{t(`connection.${connection}`, { defaultValue: connection })}</p>
      )}
    </div>
  )
}

/**
 * Micro refusé, absent ou occupé : on est bien dans l'appel, en écoute. Une ligne calme le dit,
 * « Comment parler ? » explique quoi faire ; elle disparaît dès que le micro marche.
 */
function DeviceNotice() {
  const { t } = useTranslation('live')
  const device = useLive((s) => s.device)
  const seq = useLive((s) => s.deviceSeq)
  const [open, setOpen] = useState(false)
  // masquée jusqu'au prochain échec (nouvel essai du bouton Micro)
  const [hidden, setHidden] = useState<number | null>(null)
  if (!device || hidden === seq) return null
  return (
    <div role="status" className="mx-auto mt-1 flex max-w-[calc(100%-1rem)] flex-col items-center gap-1 rounded-xl bg-amber-500/15 px-3 py-1.5 text-center text-xs text-amber-100">
      <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
        <MicOff className="size-3.5 shrink-0" aria-hidden />
        <span>{t(`call.device.${device}`)}</span>
        <button type="button" className="underline underline-offset-2 hover:text-white" onClick={() => setOpen(!open)} aria-expanded={open}>
          {t('call.deviceHow')}
        </button>
        <button type="button" className="rounded-full p-0.5 hover:bg-white/10" onClick={() => setHidden(seq)} aria-label={t('call.deviceClose')} title={t('call.deviceClose')}>
          <X className="size-3.5" />
        </button>
      </p>
      {open && <p className="text-amber-50/90">{t(`call.deviceHelp.${device}`)}</p>}
    </div>
  )
}

/** Dernière annonce du prof : affichée en haut de l'écran pendant quelques secondes. */
function Announcement({ state }: { state: LiveState | null }) {
  const { t } = useTranslation('live')
  const latest = state?.announcements[0]
  const [shown, setShown] = useState<string | null>(null)
  const [seen, setSeen] = useState<string | null>(latest?.id ?? null)
  useEffect(() => {
    if (!latest || latest.id === seen) return
    setSeen(latest.id)
    // une annonce plus vieille qu'une minute (arrivée en cours de séance) n'est pas rejouée
    if (Date.now() - Date.parse(latest.created_at) > 60_000) return
    setShown(latest.body)
  }, [latest, seen])
  useEffect(() => {
    if (!shown) return
    const id = setTimeout(() => setShown(null), 12_000)
    return () => clearTimeout(id)
  }, [shown])
  if (!shown) return null
  return (
    <div role="alert" className="fixed inset-x-0 top-3 z-50 mx-auto w-[min(32rem,calc(100vw-1rem))] rounded-xl border border-gold bg-card px-4 py-3 shadow-lg">
      <p className="text-xs font-semibold text-gold">{t('dock.announcement')}</p>
      <p className="text-base">{shown}</p>
    </div>
  )
}
