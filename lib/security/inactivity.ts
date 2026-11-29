import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'

/** Cierre de sesión por inactividad: 15 minutos sin requests. */
export const INACTIVITY_MS = 15 * 60 * 1000
export const ACTIVITY_COOKIE = 'capital_last_activity'

/**
 * Clave HMAC de la cookie de actividad, derivada de ACTIVITY_COOKIE_SECRET (secreto dedicado) con
 * separación de dominio. FALLA CERRADO: sin secreto lanza; nunca hay clave de respaldo.
 */
export function activitySecret(secret: string | undefined): string {
  if (!secret || !secret.trim()) throw new Error('ACTIVITY_COOKIE_SECRET ausente o vacío: no se puede firmar la cookie de actividad')
  return `capital-activity-v1:${secret}`
}

function mac(ts: string, secret: string): string {
  return createHmac('sha256', secret).update(ts).digest('base64url')
}

/** Valor de cookie firmado: `<timestamp>.<hmac>`. */
export function signActivity(now: number, secret: string): string {
  const ts = String(now)
  return `${ts}.${mac(ts, secret)}`
}

/**
 * Falla CERRADO: true (expirada) si falta la cookie, está mal formada, la firma no verifica
 * o pasaron más de INACTIVITY_MS. Solo una marca firmada y reciente permite continuar.
 */
export function isInactive(value: string | undefined, secret: string, now: number = Date.now()): boolean {
  if (!value) return true
  const [ts, sig, ...rest] = value.split('.')
  if (!ts || !sig || rest.length) return true
  const expected = Buffer.from(mac(ts, secret))
  const given = Buffer.from(sig)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return true
  const t = Number(ts)
  if (!Number.isFinite(t)) return true
  return now - t > INACTIVITY_MS
}
