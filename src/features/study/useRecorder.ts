import { useCallback, useEffect, useRef, useState } from 'react'
import { pickRecorderMime } from '@/core/study/homework'

export type RecorderState =
  | { status: 'idle' }
  | { status: 'recording'; startedAt: number }
  | { status: 'ready'; blob: Blob; url: string; durationMs: number }
  | { status: 'error'; reason: 'denied' | 'unsupported' }

/**
 * Enregistrement au micro (MediaRecorder) : opus à ~32 kb/s, soit ~250 Ko par minute.
 * Réglages de la voix (écho, bruit) laissés au navigateur ; pas d'envoi tant que l'élève n'a pas validé.
 */
export function useRecorder(maxMs = 15 * 60_000) {
  const [state, setState] = useState<RecorderState>({ status: 'idle' })
  const [elapsed, setElapsed] = useState(0)
  const recorder = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const chunks = useRef<Blob[]>([])
  const urlRef = useRef<string | null>(null)

  const releaseStream = () => {
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
  }
  const releaseUrl = () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    urlRef.current = null
  }

  useEffect(
    () => () => {
      recorder.current?.state === 'recording' && recorder.current.stop()
      releaseStream()
      releaseUrl()
    },
    [],
  )

  const start = useCallback(async () => {
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) return setState({ status: 'error', reason: 'unsupported' })
    const mime = pickRecorderMime((m) => MediaRecorder.isTypeSupported(m))
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    } catch {
      return setState({ status: 'error', reason: 'denied' })
    }
    releaseUrl()
    chunks.current = []
    const rec = new MediaRecorder(stream.current, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 32_000 })
    const startedAt = performance.now()
    rec.ondataavailable = (e) => e.data.size > 0 && chunks.current.push(e.data)
    rec.onstop = () => {
      releaseStream()
      const blob = new Blob(chunks.current, { type: rec.mimeType || mime || 'audio/webm' })
      const url = URL.createObjectURL(blob)
      urlRef.current = url
      setState({ status: 'ready', blob, url, durationMs: performance.now() - startedAt })
    }
    recorder.current = rec
    rec.start(1000)
    setElapsed(0)
    setState({ status: 'recording', startedAt })
  }, [])

  const stop = useCallback(() => {
    if (recorder.current?.state === 'recording') recorder.current.stop()
  }, [])

  const reset = useCallback(() => {
    releaseUrl()
    setState({ status: 'idle' })
    setElapsed(0)
  }, [])

  // chronomètre, et arrêt automatique à la durée maximale
  useEffect(() => {
    if (state.status !== 'recording') return
    const id = setInterval(() => {
      const ms = performance.now() - state.startedAt
      setElapsed(ms)
      if (ms >= maxMs) stop()
    }, 250)
    return () => clearInterval(id)
  }, [state, maxMs, stop])

  return { state, elapsed, start, stop, reset }
}
