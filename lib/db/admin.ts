import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { env } from '@/lib/env'

/**
 * Cliente con service role. SOLO servidor. SALTA RLS.
 * Únicamente para migraciones/seeding/tareas de sistema; NUNCA para acceso a datos de usuario.
 */
export function createAdminClient() {
  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
