import 'server-only'
import { cookies } from 'next/headers'
import { createServerClient as createSsrServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { env } from '@/lib/env'

/**
 * Cliente SSR ligado a las cookies de la request, con la clave ANON.
 * RLS + auth.uid() aplican en cada consulta. Úsalo para TODO acceso a datos de usuario.
 */
export async function createServerClient() {
  const cookieStore = await cookies()
  return createSsrServerClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        } catch {
          // Llamado desde un Server Component (cookies de solo lectura): se ignora;
          // el refresco de sesión lo hace el proxy/middleware.
        }
      },
    },
  })
}

/**
 * Cliente con service role. SOLO servidor. SALTA RLS.
 * Únicamente para migraciones/seeding/tareas de sistema; NUNCA para acceso a datos de usuario.
 */
export function createAdminClient() {
  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
