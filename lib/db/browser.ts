import { createBrowserClient as createSsrBrowserClient } from '@supabase/ssr'

/** Cliente de navegador: solo claves públicas (NEXT_PUBLIC_*), nunca service role. */
export function createBrowserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) {
    throw new Error('Faltan NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY')
  }
  return createSsrBrowserClient(url, key)
}
