import 'server-only'
import { cookies } from 'next/headers'
import { env } from '@/lib/env'
import { ACTIVITY_COOKIE, activitySecret, signActivity } from '@/lib/security/inactivity'

export const activityCookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
}

/** Marca actividad recién autenticada (login / verify) para que la sesión nueva nunca quede sin cookie. */
export async function touchActivityCookie(): Promise<void> {
  const store = await cookies()
  store.set(ACTIVITY_COOKIE, signActivity(Date.now(), activitySecret(env.SUPABASE_SERVICE_ROLE_KEY)), activityCookieOptions)
}
