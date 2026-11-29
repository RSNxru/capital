import { vi, test, expect } from 'vitest'

vi.mock('server-only', () => ({}))

const valid = {
  SUPABASE_URL: 'https://abc.supabase.co',
  SUPABASE_ANON_KEY: 'anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
  ACTIVITY_COOKIE_SECRET: 'activity-secret',
  OWNER_EMAIL: 'owner@example.com',
}

// el módulo valida process.env al importarse
for (const [k, v] of Object.entries(valid)) vi.stubEnv(k, v)

test('rechaza entorno sin OWNER_EMAIL', async () => {
  const { parseEnv } = await import('./env')
  expect(() => parseEnv({ SUPABASE_URL: 'https://x', SUPABASE_ANON_KEY: 'k' })).toThrow()
})

test('acepta entorno completo y válido', async () => {
  const { parseEnv } = await import('./env')
  expect(parseEnv(valid).OWNER_EMAIL).toBe('owner@example.com')
})

test('rechaza variables vacías, URL inválida y email inválido', async () => {
  const { parseEnv } = await import('./env')
  expect(() => parseEnv({ ...valid, SUPABASE_SERVICE_ROLE_KEY: '' })).toThrow()
  expect(() => parseEnv({ ...valid, ACTIVITY_COOKIE_SECRET: '' })).toThrow()
  expect(() => parseEnv({ ...valid, SUPABASE_URL: 'not-a-url' })).toThrow()
  expect(() => parseEnv({ ...valid, OWNER_EMAIL: 'nope' })).toThrow()
})
