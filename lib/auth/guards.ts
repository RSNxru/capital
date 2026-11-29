import 'server-only'
import { redirect } from 'next/navigation'
import type { Session } from '@supabase/supabase-js'
import { createServerClient } from '@/lib/db/client'
import { assertIsOwner } from '@/lib/auth/owner'

/** Destinos de redirección que el layout protegido (Task 7) debe honrar. */
export const LOGIN_PATH = '/login'
export const VERIFY_PATH = '/verify'

export type GuardFailure = 'unauthenticated' | 'not_owner' | 'needs_aal2'

export class GuardError extends Error {
  constructor(readonly code: GuardFailure) {
    super(code === 'needs_aal2' ? 'Se requiere AAL2' : 'No autorizado')
  }
}

/** Puro: lanza GuardError si no hay sesión o el email no es el del dueño. */
export function assertOwner(session: Pick<Session, 'user'> | null | undefined): void {
  const email = session?.user?.email
  if (!session?.user) throw new GuardError('unauthenticated')
  try {
    assertIsOwner(email ?? '')
  } catch {
    throw new GuardError('not_owner')
  }
}

/**
 * Puro: exige dueño Y nivel AAL2 (MFA TOTP). Los backup codes NO otorgan AAL2.
 * Devuelve la sesión si cumple.
 */
export function assertAAL2(input: { aal: string | null | undefined; session: Session | null }): Session {
  assertOwner(input.session)
  if (input.aal !== 'aal2') throw new GuardError('needs_aal2')
  return input.session as Session
}

async function loadSession(): Promise<{ session: Session | null; aal: string | null }> {
  const supabase = await createServerClient()
  // getUser() valida el JWT contra Auth (getSession() solo lee la cookie).
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return { session: null, aal: null }
  const { data: sessionData } = await supabase.auth.getSession()
  const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  return { session: sessionData.session, aal: aalData?.currentLevel ?? null }
}

/** Exige sesión autenticada del dueño. Redirige a /login si no. */
export async function requireOwner(): Promise<Session> {
  const { session } = await loadSession()
  try {
    assertOwner(session)
  } catch {
    redirect(LOGIN_PATH)
  }
  return session as Session
}

/** Exige dueño + AAL2. Dueño en aal1 -> /verify; cualquier otro caso -> /login. */
export async function requireAAL2(): Promise<Session> {
  const loaded = await loadSession()
  let failure: GuardFailure | null = null
  try {
    return assertAAL2(loaded)
  } catch (e) {
    failure = e instanceof GuardError ? e.code : 'unauthenticated'
  }
  redirect(failure === 'needs_aal2' ? VERIFY_PATH : LOGIN_PATH)
}
