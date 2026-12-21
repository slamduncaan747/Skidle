import { fileStore } from './file.mjs'
import { supabaseStore } from './supabase.mjs'

// Thrown when a deployment has no database configured; the API answers 503.
export class StoreMissing extends Error {}

// SUPABASE_URL + SUPABASE_SECRET_KEY (or the legacy SUPABASE_SERVICE_ROLE_KEY)
// select Supabase; otherwise a local folder (SKIDDLE_DATA_DIR, default .data).
export function storeFromEnv(env = process.env) {
  const key = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY
  if (env.SUPABASE_URL && key) return supabaseStore({ url: env.SUPABASE_URL, key })
  if (env.VERCEL) throw new StoreMissing('The database is not connected yet: set SUPABASE_SECRET_KEY on Vercel')
  return fileStore(env.SKIDDLE_DATA_DIR || '.data')
}
