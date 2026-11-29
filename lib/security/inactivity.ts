/** Cierre de sesión por inactividad: 15 minutos sin requests. */
export const INACTIVITY_MS = 15 * 60 * 1000
export const ACTIVITY_COOKIE = 'capital_last_activity'

/** true si hay marca previa y han pasado más de INACTIVITY_MS. Sin marca válida => no expirada (se inicia una). */
export function isInactive(lastActivity: string | undefined, now: number = Date.now()): boolean {
  if (!lastActivity) return false
  const t = Number(lastActivity)
  if (!Number.isFinite(t)) return true // marca corrupta: tratar como vencida (falla cerrado)
  return now - t > INACTIVITY_MS
}
