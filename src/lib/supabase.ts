import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'

/**
 * The single Supabase client for the app. Only the browser-safe publishable
 * (anon) key is ever used here; every request is constrained by RLS.
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined

export const isSupabaseConfigured = Boolean(url && key)

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url!, key!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: 'pinboard-guest-session',
      },
    })
  : null

let pending: Promise<Session> | null = null

/**
 * Restore this browser's guest session, or create one with anonymous sign-in
 * only when none exists. The in-flight promise is shared so React's
 * development double-mount can never create two guests. Errors are surfaced
 * (never answered by silently creating a new guest), and clear the cache so
 * Retry starts over.
 */
export function ensureGuestSession(client: SupabaseClient): Promise<Session> {
  pending ??= (async () => {
    const { data, error } = await client.auth.getSession()
    if (error) throw error
    if (data.session) return data.session

    const created = await client.auth.signInAnonymously()
    if (created.error) throw created.error
    if (!created.data.session) throw new Error('Supabase did not return a guest session.')
    return created.data.session
  })().finally(() => {
    // Only de-duplicate concurrent calls; later calls re-read the stored session.
    pending = null
  })
  return pending
}

/**
 * Explicitly abandon the current guest and start a fresh, empty board.
 * Only ever called from a user action that warns about losing access.
 */
export async function startFreshGuest(client: SupabaseClient): Promise<Session> {
  pending = null
  await client.auth.signOut({ scope: 'local' }).catch(() => undefined)
  return ensureGuestSession(client)
}
