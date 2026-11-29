/**
 * Limitador de ventana fija en memoria, por clave (IP + ruta).
 * NOTA: es una defensa básica por instancia. En producción el WAF real es Cloudflare
 * (reglas de rate limiting en el borde); esto solo frena abuso trivial si el borde falla.
 */
export type RateLimiter = (key: string, now?: number) => { ok: boolean; retryAfterSec: number }

export function createRateLimiter(limit: number, windowMs: number): RateLimiter {
  const hits = new Map<string, { count: number; resetAt: number }>()
  return (key, now = Date.now()) => {
    // Evita crecimiento sin cota: purga ventanas vencidas cuando el mapa crece.
    if (hits.size > 5000) for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k)
    const entry = hits.get(key)
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs })
      return { ok: true, retryAfterSec: 0 }
    }
    entry.count += 1
    if (entry.count > limit) return { ok: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) }
    return { ok: true, retryAfterSec: 0 }
  }
}
