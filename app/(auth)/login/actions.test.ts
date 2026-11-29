import { vi, test, expect, beforeEach } from 'vitest'

vi.mock('server-only', () => ({}))
vi.stubEnv('SUPABASE_URL', 'https://abc.supabase.co')
vi.stubEnv('SUPABASE_ANON_KEY', 'anon-key')
vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key')
vi.stubEnv('ACTIVITY_COOKIE_SECRET', 'activity-secret')
vi.stubEnv('OWNER_EMAIL', 'owner@example.com')

const signInWithPassword = vi.fn()
vi.mock('@/lib/db/client', () => ({
  createServerClient: vi.fn(async () => ({ auth: { signInWithPassword } })),
}))
vi.mock('@/lib/security/activity-cookie', () => ({ touchActivityCookie: vi.fn() }))
vi.mock('next/navigation', () => ({
  redirect: vi.fn(() => {
    throw new Error('NEXT_REDIRECT')
  }),
}))

function form(email: string, password = 'pw') {
  const fd = new FormData()
  fd.set('email', email)
  fd.set('password', password)
  return fd
}

beforeEach(() => signInWithPassword.mockReset())

test('un email que no es el dueño NO llega a signInWithPassword', async () => {
  const { loginAction } = await import('./actions')
  const res = await loginAction(null, form('intruso@example.com'))
  expect(res).toEqual({ error: 'Credenciales inválidas' })
  expect(signInWithPassword).not.toHaveBeenCalled()
})

test('el dueño se autentica con el email en minúsculas', async () => {
  signInWithPassword.mockResolvedValue({ error: null })
  const { loginAction } = await import('./actions')
  await expect(loginAction(null, form('OWNER@Example.com'))).rejects.toThrow('NEXT_REDIRECT')
  expect(signInWithPassword).toHaveBeenCalledWith({ email: 'owner@example.com', password: 'pw' })
})
