import { vi, test, expect } from 'vitest'
import type { Session } from '@supabase/supabase-js'

vi.mock('server-only', () => ({}))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))
vi.mock('@/lib/db/client', () => ({ createServerClient: vi.fn() }))

vi.stubEnv('SUPABASE_URL', 'https://abc.supabase.co')
vi.stubEnv('SUPABASE_ANON_KEY', 'anon-key')
vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key')
vi.stubEnv('ACTIVITY_COOKIE_SECRET', 'activity-secret')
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
  expect(() => assertAAL2(f)).not.toThrow()
})

test('assertOwner rechaza sin sesión y no-dueño; acepta dueño', async () => {
  const { assertOwner } = await import('./guards')
  expect(() => assertOwner(null)).toThrow()
  expect(() => assertOwner(fakeSession('aal2').session)).toThrow()
  expect(() => assertOwner(fakeSession('aal1', OWNER_EMAIL).session)).not.toThrow()
})

type Level = string | null
async function setup(validated: Session['user'] | null, cookie: Session | null, level: Level) {
  const { redirect } = await import('next/navigation')
  const { createServerClient } = await import('@/lib/db/client')
  const redirectMock = vi.mocked(redirect)
  redirectMock.mockImplementation((() => { throw new Error('NEXT_REDIRECT') }) as never)
  vi.mocked(createServerClient).mockResolvedValue({
    auth: {
      getUser: async () => ({ data: { user: validated }, error: null }),
      getSession: async () => ({ data: { session: cookie }, error: null }),
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: level }, error: null }) },
    },
  } as never)
  return redirectMock
}
const sess = (email: string, id = 'u1') => ({ user: { id, email } }) as unknown as Session

test('requireAAL2: aal1 dueño -> /verify; sin sesión -> /login; aal2 dueño pasa', async () => {
  const { requireAAL2 } = await import('./guards')
  const o = sess(OWNER_EMAIL)
  let r = await setup(o.user, o, 'aal1')
  await expect(requireAAL2()).rejects.toThrow('NEXT_REDIRECT')
  expect(r).toHaveBeenLastCalledWith('/verify')
  r = await setup(null, null, null)
  await expect(requireAAL2()).rejects.toThrow('NEXT_REDIRECT')
  expect(r).toHaveBeenLastCalledWith('/login')
  await setup(o.user, o, 'aal2')
  await expect(requireAAL2()).resolves.toMatchObject({ user: { email: OWNER_EMAIL } })
})

test('requireAAL2: aal2 de no-dueño -> /login', async () => {
  const { requireAAL2 } = await import('./guards')
  const x = sess('intruso@example.com')
  const r = await setup(x.user, x, 'aal2')
  await expect(requireAAL2()).rejects.toThrow('NEXT_REDIRECT')
  expect(r).toHaveBeenLastCalledWith('/login')
})

test('requireOwner: dueño pasa; no-dueño y anónimo -> /login', async () => {
  const { requireOwner } = await import('./guards')
  const o = sess(OWNER_EMAIL)
  await setup(o.user, o, 'aal1')
  await expect(requireOwner()).resolves.toMatchObject({ user: { email: OWNER_EMAIL } })
  const x = sess('intruso@example.com')
  let r = await setup(x.user, x, 'aal2')
  await expect(requireOwner()).rejects.toThrow('NEXT_REDIRECT')
  expect(r).toHaveBeenLastCalledWith('/login')
  r = await setup(null, null, null)
  await expect(requireOwner()).rejects.toThrow('NEXT_REDIRECT')
  expect(r).toHaveBeenLastCalledWith('/login')
})

test('cookie forjada: getUser() devuelve no-dueño, cookie dice email del dueño -> /login', async () => {
  const { requireOwner, requireAAL2 } = await import('./guards')
  const real = sess('intruso@example.com')
  const forged = sess(OWNER_EMAIL) // mismo id, email falsificado en la cookie
  for (const fn of [requireOwner, requireAAL2]) {
    const r = await setup(real.user, forged, 'aal2')
    await expect(fn()).rejects.toThrow('NEXT_REDIRECT')
    expect(r).toHaveBeenLastCalledWith('/login')
  }
})

test('id de getUser() distinto al de la cookie -> /login', async () => {
  const { requireAAL2 } = await import('./guards')
  const r = await setup(sess(OWNER_EMAIL, 'a').user, sess(OWNER_EMAIL, 'b'), 'aal2')
  await expect(requireAAL2()).rejects.toThrow('NEXT_REDIRECT')
  expect(r).toHaveBeenLastCalledWith('/login')
})
