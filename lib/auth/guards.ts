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
export function assertOwner(session: Session | null | undefined): asserts session is Session {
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
 * Estrecha el tipo de `input` si cumple.
 */
export function assertAAL2(input: {
  aal: string | null | undefined
  session: Session | null
}): asserts input is { aal: 'aal2'; session: Session } {
  assertOwner(input.session)
  if (input.aal !== 'aal2') throw new GuardError('needs_aal2')
}

async function loadSession(): Promise<{ session: Session | null; aal: string | null }> {
  const supabase = await createServerClient()
  // getUser() valida el JWT contra Auth (getSession() solo lee la cookie).
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return { session: null, aal: null }
  const { data: sessionData } = await supabase.auth.getSession()
  // El `user` de la cookie NO está cubierto por la firma del JWT: la identidad
  // (email) se decide SOLO con el usuario validado por getUser().
  if (!sessionData.session || sessionData.session.user.id !== userData.user.id) {
    return { session: null, aal: null }
  }
  const validated: Session = { ...sessionData.session, user: userData.user }
  const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  return { session: validated, aal: aalData?.currentLevel ?? null }
}

/**
 * Un no-dueño con sesión válida se cierra (revoca el token en Auth). En un Server Component las
 * cookies son de solo lectura, pero revocar el token las invalida; el proxy también las limpia.
 */
async function signOutQuietly(): Promise<void> {
  try {
    const supabase = await createServerClient()
    await supabase.auth.signOut()
  } catch {
    // best-effort: la redirección a /login ocurre igual
  }
}

/** Exige sesión autenticada del dueño. Redirige a /login si no. */
export async function requireOwner(): Promise<Session> {
  const { session } = await loadSession()
  try {
    assertOwner(session)
  } catch (e) {
    if (e instanceof GuardError && e.code === 'not_owner') await signOutQuietly()
    redirect(LOGIN_PATH)
  }
  return session
}

/** Exige dueño + AAL2. Dueño en aal1 -> /verify; cualquier otro caso -> /login. */
export async function requireAAL2(): Promise<Session> {
  const loaded = await loadSession()
  try {
    assertAAL2(loaded)
  } catch (e) {
    if (e instanceof GuardError && e.code === 'not_owner') await signOutQuietly()
    redirect(e instanceof GuardError && e.code === 'needs_aal2' ? VERIFY_PATH : LOGIN_PATH)
  }
  return loaded.session
}
