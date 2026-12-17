/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Supabase project URL, e.g. https://xyz.supabase.co */
  readonly VITE_SUPABASE_URL?: string
  /** Browser-safe publishable key (the public "anon" key). Never a secret/service-role key. */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
  /** Older name for the same public key; accepted as a fallback. */
  readonly VITE_SUPABASE_ANON_KEY?: string
  /** Set to "memory" for the offline UI preview (see `npm run dev:preview`). */
  readonly VITE_DATA_SOURCE?: 'memory'
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
