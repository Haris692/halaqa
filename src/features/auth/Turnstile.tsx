import { useEffect, useRef } from 'react'

/**
 * Case anti-robot Cloudflare Turnstile. La clé publique du site vient de VITE_TURNSTILE_SITE_KEY ;
 * le jeton obtenu est vérifié par le service d'authentification (clé secrète côté serveur).
 * Sans clé, rien n'est affiché et les formulaires fonctionnent sans (développement local).
 */

const SITE_KEY = (import.meta.env as { VITE_TURNSTILE_SITE_KEY?: string }).VITE_TURNSTILE_SITE_KEY
export const captchaEnabled = !!SITE_KEY

interface TurnstileApi {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string
  reset: (id: string) => void
  remove: (id: string) => void
}
declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

let loading: Promise<TurnstileApi> | null = null
function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    s.async = true
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile')))
    s.onerror = () => {
      loading = null
      reject(new Error('turnstile'))
    }
    document.head.appendChild(s)
  })
  return loading
}

/**
 * `resetKey` : à incrémenter après un envoi (un jeton ne sert qu'une fois) pour en obtenir un nouveau.
 */
export function Turnstile({ onToken, resetKey = 0 }: { onToken: (token: string | null) => void; resetKey?: number }) {
  const box = useRef<HTMLDivElement>(null)
  const widget = useRef<string | null>(null)
  const callback = useRef(onToken)
  callback.current = onToken

  useEffect(() => {
    if (!SITE_KEY || !box.current) return
    let alive = true
    loadTurnstile().then(
      (api) => {
        if (!alive || !box.current) return
        widget.current = api.render(box.current, {
          sitekey: SITE_KEY,
          language: 'fr',
          theme: 'light',
          callback: (t: string) => callback.current(t),
          'expired-callback': () => callback.current(null),
          'error-callback': () => callback.current(null),
        })
      },
      () => callback.current(null),
    )
    return () => {
      alive = false
      if (widget.current) window.turnstile?.remove(widget.current)
      widget.current = null
    }
  }, [])

  useEffect(() => {
    if (resetKey && widget.current) {
      callback.current(null)
      window.turnstile?.reset(widget.current)
    }
  }, [resetKey])

  if (!SITE_KEY) return null
  return <div ref={box} className="min-h-[65px]" data-testid="turnstile" />
}
