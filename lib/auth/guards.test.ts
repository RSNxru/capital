import { vi, test, expect } from 'vitest'
import type { Session } from '@supabase/supabase-js'

vi.mock('server-only', () => ({}))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))
vi.mock('@/lib/db/client', () => ({ createServerClient: vi.fn() }))

vi.stubEnv('SUPABASE_URL', 'https://abc.supabase.co')
vi.stubEnv('SUPABASE_ANON_KEY', 'anon-key')
vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key')
vi.stubEnv('OWNER_EMAIL', 'owner@example.com')

const OWNER_EMAIL = 'owner@example.com'

function fakeSession(aal: 'aal1' | 'aal2', email = 'intruso@example.com') {
  return { aal, session: { user: { id: 'u1', email } } as unknown as Session }
}

test('assertAAL2 rechaza aal1', async () => {
  const { assertAAL2 } = await import('./guards')
  expect(() => assertAAL2(fakeSession('aal1', OWNER_EMAIL))).toThrow()
})

test('assertAAL2 rechaza nivel nulo/desconocido', async () => {
  const { assertAAL2 } = await import('./guards')
  expect(() => assertAAL2({ aal: null, session: fakeSession('aal2', OWNER_EMAIL).session })).toThrow()
})

test('assertAAL2 rechaza aal2 de un no-dueño', async () => {
  const { assertAAL2 } = await import('./guards')
  expect(() => assertAAL2(fakeSession('aal2'))).toThrow()
})

test('assertAAL2 pasa con aal2 del dueño y devuelve la sesión', async () => {
  const { assertAAL2 } = await import('./guards')
  const f = fakeSession('aal2', OWNER_EMAIL)
  expect(assertAAL2(f)).toBe(f.session)
})

test('assertOwner rechaza sin sesión y no-dueño; acepta dueño', async () => {
  const { assertOwner } = await import('./guards')
  expect(() => assertOwner(null)).toThrow()
  expect(() => assertOwner(fakeSession('aal2').session)).toThrow()
  expect(() => assertOwner(fakeSession('aal1', OWNER_EMAIL).session)).not.toThrow()
})

test('requireAAL2 redirige a /verify si dueño en aal1, a /login si no autenticado', async () => {
  const { redirect } = await import('next/navigation')
  const { createServerClient } = await import('@/lib/db/client')
  const { requireAAL2 } = await import('./guards')
  const mk = (session: Session | null, level: string | null) =>
    ({
      auth: {
        getUser: async () => ({ data: { user: session?.user ?? null }, error: null }),
        getSession: async () => ({ data: { session }, error: null }),
        mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: level }, error: null }) },
      },
    }) as never
  const redirectMock = vi.mocked(redirect)
  redirectMock.mockImplementation((() => { throw new Error('NEXT_REDIRECT') }) as never)

  vi.mocked(createServerClient).mockResolvedValue(mk(fakeSession('aal1', OWNER_EMAIL).session, 'aal1'))
  await expect(requireAAL2()).rejects.toThrow('NEXT_REDIRECT')
  expect(redirectMock).toHaveBeenLastCalledWith('/verify')

  vi.mocked(createServerClient).mockResolvedValue(mk(null, null))
  await expect(requireAAL2()).rejects.toThrow('NEXT_REDIRECT')
  expect(redirectMock).toHaveBeenLastCalledWith('/login')

  const ok = fakeSession('aal2', OWNER_EMAIL).session
  vi.mocked(createServerClient).mockResolvedValue(mk(ok, 'aal2'))
  await expect(requireAAL2()).resolves.toBe(ok)
})
