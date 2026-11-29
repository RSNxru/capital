import { vi, test, expect } from 'vitest'

vi.mock('server-only', () => ({}))

vi.stubEnv('SUPABASE_URL', 'https://abc.supabase.co')
vi.stubEnv('SUPABASE_ANON_KEY', 'anon-key')
vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key')
vi.stubEnv('ACTIVITY_COOKIE_SECRET', 'activity-secret')
vi.stubEnv('OWNER_EMAIL', 'owner@example.com')

test('rechaza email que no es el dueño', async () => {
  const { assertIsOwner } = await import('./owner')
  expect(() => assertIsOwner('intruso@example.com')).toThrow('No autorizado')
})

test('acepta el email del dueño', async () => {
  const { assertIsOwner } = await import('./owner')
  const { env } = await import('@/lib/env')
  expect(() => assertIsOwner(env.OWNER_EMAIL)).not.toThrow()
})

test('ignora mayúsculas y espacios', async () => {
  const { assertIsOwner } = await import('./owner')
  expect(() => assertIsOwner('  OWNER@Example.com ')).not.toThrow()
})

test('rechaza vacío', async () => {
  const { assertIsOwner } = await import('./owner')
  expect(() => assertIsOwner('')).toThrow('No autorizado')
})

test('rechaza emails parecidos (sufijo/prefijo/subcadena)', async () => {
  const { assertIsOwner } = await import('./owner')
  for (const e of ['owner@example.com.evil', 'xowner@example.com', 'owner@example.comx', 'owner@example.com,evil@x.com']) {
    expect(() => assertIsOwner(e)).toThrow('No autorizado')
  }
})
