import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { ACTIVITY_COOKIE, activitySecret, isInactive, signActivity } from '@/lib/security/inactivity'
import { env } from '@/lib/env'
import { createRateLimiter } from '@/lib/security/rate-limit'

// Next 16: la convención `middleware` fue renombrada a `proxy`; cumple el rol de middleware.
const LOGIN = '/login'
const AUTH_PATHS = ['/login', '/verify']

// Rate limit básico en memoria sobre las rutas de auth (10 POST/min por IP+ruta).
// Cloudflare es el WAF real en producción; esto es solo una defensa de respaldo por instancia.
const authLimiter = createRateLimiter(10, 60_000)

function clientIp(req: NextRequest): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown'
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (AUTH_PATHS.includes(pathname) && request.method === 'POST') {
    const r = authLimiter(`${clientIp(request)}:${pathname}`)
    if (!r.ok) {
      return new NextResponse('Demasiados intentos. Intenta más tarde.', {
        status: 429,
        headers: { 'Retry-After': String(r.retryAfterSec) },
      })
    }
  }

  const secret = activitySecret(env.ACTIVITY_COOKIE_SECRET) // lanza si falta (falla cerrado)
  let response = NextResponse.next({ request })
  const pending: { name: string; value: string; options: Parameters<typeof response.cookies.set>[2] }[] = []

  const supabase = createServerClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value, options }) => {
          request.cookies.set(name, value)
          pending.push({ name, value, options })
        })
        response = NextResponse.next({ request })
        pending.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
      },
    },
  })

  const redirectTo = (path: string) => {
    const res = NextResponse.redirect(new URL(path, request.url))
    pending.forEach(({ name, value, options }) => res.cookies.set(name, value, options))
    res.cookies.delete(ACTIVITY_COOKIE)
    return res
  }

  // getUser() valida el JWT contra Auth (y refresca tokens vía setAll).
  const { data } = await supabase.auth.getUser()
  const user = data.user
  const isOwner = !!user?.email && user.email.trim().toLowerCase() === env.OWNER_EMAIL.trim().toLowerCase()

  if (user && !isOwner) {
    // Sesión de un no-dueño: se cierra y se envía a /login.
    await supabase.auth.signOut()
    return redirectTo(LOGIN)
  }

  // Falla cerrado: usuario autenticado SIN marca de actividad válida (ausente/alterada/vencida) => expirada.
  if (user && isInactive(request.cookies.get(ACTIVITY_COOKIE)?.value, secret)) {
    await supabase.auth.signOut()
    return redirectTo(`${LOGIN}?expired=1`)
  }

  if (!user && pathname !== LOGIN) return redirectTo(LOGIN)

  if (user) {
    response.cookies.set(ACTIVITY_COOKIE, signActivity(Date.now(), secret), {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
    })
  }
  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'],
}
