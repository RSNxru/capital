import 'server-only'
import { env } from '@/lib/env'

const normalize = (email: string) => email.trim().toLowerCase()

/** Allowlist de un solo dueño, evaluada en el servidor. Lanza si el email no es el del dueño. */
export function assertIsOwner(email: string): void {
  if (!email || normalize(email) !== normalize(env.OWNER_EMAIL)) {
    throw new Error('No autorizado')
  }
}
