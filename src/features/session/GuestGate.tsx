import { KeyRound, RotateCcw, WifiOff } from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { SunMark } from '../../components/Artwork'
import { describeError, type BoardApi } from '../../data/api'
import { createMemoryApi } from '../../data/memoryApi'
import { createSupabaseApi } from '../../data/supabaseApi'
import { ensureGuestSession, isSupabaseConfigured, startFreshGuest, supabase } from '../../lib/supabase'
import type { GuestInfo } from '../board/TopBar'
import './GuestGate.css'

const previewMode = import.meta.env.VITE_DATA_SOURCE === 'memory'

let sharedApi: BoardApi | null = null
function getApi(): BoardApi | null {
  if (!sharedApi) {
    if (previewMode) sharedApi = createMemoryApi()
    else if (supabase) sharedApi = createSupabaseApi(supabase)
  }
  return sharedApi
}

type GateState =
  | { phase: 'connecting' }
  | { phase: 'ready'; userId: string }
  | { phase: 'error'; message: string }
  | { phase: 'unconfigured' }

/**
 * Restores (or creates, on first visit) the anonymous guest session before
 * anything else renders, so no request is ever made without one.
 */
export function GuestGate({ children }: { children: (api: BoardApi, guest: GuestInfo) => ReactNode }) {
  const [state, setState] = useState<GateState>(() =>
    previewMode
      ? { phase: 'ready', userId: 'local-preview' }
      : isSupabaseConfigured
        ? { phase: 'connecting' }
        : { phase: 'unconfigured' },
  )
  const [attempt, setAttempt] = useState(0)
  const [memoryEpoch, setMemoryEpoch] = useState(0)
  const api = getApi()

  useEffect(() => {
    if (previewMode || !supabase) return
    let cancelled = false
    ensureGuestSession(supabase).then(
      (session) => {
        if (!cancelled) setState({ phase: 'ready', userId: session.user.id })
      },
      (error: unknown) => {
        if (!cancelled) {
          setState({
            phase: 'error',
            message: describeError(error, 'Supabase didn’t accept the guest sign-in. Anonymous sign-ins may be disabled.'),
          })
        }
      },
    )
    return () => {
      cancelled = true
    }
  }, [attempt])

  // Follow sign-outs or a new guest started in another tab.
  useEffect(() => {
    if (previewMode || !supabase) return
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        // Starting a fresh board signs out first; that is not an error.
        setState((current) =>
          current.phase === 'connecting'
            ? current
            : { phase: 'error', message: 'Your guest session ended in another tab. Reconnect to continue.' },
        )
      } else if (session) {
        setState((current) =>
          current.phase === 'ready' && current.userId === session.user.id
            ? current
            : current.phase === 'connecting'
              ? current
              : { phase: 'ready', userId: session.user.id },
        )
      }
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const retry = useCallback(() => {
    setState({ phase: 'connecting' })
    setAttempt((a) => a + 1)
  }, [])

  const startFresh = useCallback(() => {
    if (previewMode) {
      ;(window as unknown as { pinboardPreview?: { reset: () => void } }).pinboardPreview?.reset()
      setMemoryEpoch((e) => e + 1)
      return
    }
    if (!supabase) return
    setState({ phase: 'connecting' })
    startFreshGuest(supabase).then(
      (session) => setState({ phase: 'ready', userId: session.user.id }),
      (error: unknown) => setState({ phase: 'error', message: describeError(error, 'Couldn’t start a new guest board.') }),
    )
  }, [])

  if (state.phase === 'ready' && api) {
    return (
      <>
        {children(api, {
          mode: previewMode ? 'memory' : 'supabase',
          userId: previewMode ? `${state.userId}-${memoryEpoch}` : state.userId,
          startFresh,
        })}
      </>
    )
  }

  if (state.phase === 'unconfigured') {
    return (
      <GateCard icon={<KeyRound size={22} />} title="Connect Supabase to start">
        <p className="gate__text">
          This build has no Supabase settings. Copy <code>.env.example</code> to <code>.env.local</code>, add your project URL and
          publishable (anon) key, then restart the dev server.
        </p>
        <pre className="gate__code">
          VITE_SUPABASE_URL=https://xyz.supabase.co{'\n'}VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_…
        </pre>
        <p className="gate__hint">
          Just exploring the UI? Run <code>npm run dev:preview</code> for a local-only preview.
        </p>
      </GateCard>
    )
  }

  if (state.phase === 'error') {
    return (
      <GateCard icon={<WifiOff size={22} />} title="We couldn’t open your guest board" tone="error">
        <p className="gate__text" role="alert">
          {state.message}
        </p>
        <div className="gate__actions">
          <button type="button" className="btn btn--primary" onClick={retry}>
            <RotateCcw size={16} aria-hidden="true" />
            Try again
          </button>
        </div>
        <p className="gate__hint">
          Still stuck?{' '}
          <button type="button" className="btn btn--link" onClick={startFresh}>
            Start a new empty board
          </button>{' '}
          — your current guest board can’t be recovered after that.
        </p>
      </GateCard>
    )
  }

  return (
    <div className="gate" role="status" aria-live="polite">
      <div className="gate__loading">
        <span className="gate__sun">
          <SunMark size={40} />
        </span>
        <p className="gate__loading-text">Setting up your private board…</p>
      </div>
    </div>
  )
}

function GateCard({
  icon,
  title,
  tone,
  children,
}: {
  icon: ReactNode
  title: string
  tone?: 'error'
  children: ReactNode
}) {
  return (
    <div className="gate">
      <div className="gate__card">
        <div className="gate__brand">
          <SunMark size={22} />
          Pinboard
        </div>
        <span className={`gate__icon${tone ? ` gate__icon--${tone}` : ''}`} aria-hidden="true">
          {icon}
        </span>
        <h1 className="gate__title">{title}</h1>
        {children}
      </div>
    </div>
  )
}
