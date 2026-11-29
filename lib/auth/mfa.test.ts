import { vi, test, expect, describe, beforeAll, afterAll } from 'vitest'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

vi.mock('server-only', () => ({}))

const url = process.env.SUPABASE_URL
const anonKey = process.env.SUPABASE_ANON_KEY
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const required = Boolean(process.env.CI || process.env.REQUIRE_RLS_TESTS)

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let current: any = null
vi.mock('@/lib/db/client', () => ({ createServerClient: async () => current }))

// verifyTotp: manejo de errores con cliente MFA simulado (el e2e real enroll -> verify -> aal2 es de la Task 7).
describe('verifyTotp (cliente MFA simulado)', () => {
  const factor = { id: 'f1', factor_type: 'totp', status: 'verified', created_at: '2026-01-01' }
  test('codigo TOTP invalido no eleva AAL: rechaza', async () => {
    const challengeAndVerify = vi.fn().mockResolvedValue({ data: null, error: { message: 'Invalid TOTP code' } })
    current = { auth: { mfa: { listFactors: async () => ({ data: { all: [factor] }, error: null }), challengeAndVerify } } }
    const { verifyTotp } = await import('./mfa')
    await expect(verifyTotp('000000')).rejects.toThrow()
    expect(challengeAndVerify).toHaveBeenCalledWith({ factorId: 'f1', code: '000000' })
  })
  test('rechaza si no hay factor enrolado', async () => {
    current = { auth: { mfa: { listFactors: async () => ({ data: { all: [] }, error: null }) } } }
    const { verifyTotp } = await import('./mfa')
    await expect(verifyTotp('123456')).rejects.toThrow('No hay factor TOTP')
  })
  test('codigo valido resuelve', async () => {
    current = { auth: { mfa: { listFactors: async () => ({ data: { all: [factor] }, error: null }), challengeAndVerify: async () => ({ data: {}, error: null }) } } }
    const { verifyTotp } = await import('./mfa')
    await expect(verifyTotp('123456')).resolves.toBeUndefined()
  })
})

// Codigos de respaldo contra el stack local real.
async function stackReachable(): Promise<boolean> {
  if (!url || !anonKey || !serviceKey) return false
  try {
    const res = await fetch(`${url}/auth/v1/health`, { headers: { apikey: anonKey }, signal: AbortSignal.timeout(2000) })
    return res.ok
  } catch {
    return false
  }
}
const reachable = await stackReachable()
if (!reachable && required) {
  test('MFA: el stack local de Supabase debe estar disponible', () => {
    throw new Error('Stack Supabase inalcanzable y CI/REQUIRE_RLS_TESTS activo: las pruebas de codigos de respaldo NO pueden omitirse.')
  })
} else if (!reachable) {
  console.warn('\n[MFA] ADVERTENCIA: stack Supabase local no disponible; pruebas de codigos de respaldo OMITIDAS.\n')
}

const suite = reachable ? describe : describe.skip
suite('codigos de respaldo (Supabase local)', () => {
  const opts = { auth: { persistSession: false, autoRefreshToken: false } }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let admin: SupabaseClient<any>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let userA: SupabaseClient<any>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let userB: SupabaseClient<any>
  const ids: string[] = []

  async function mkUser() {
    const email = `mfa-${crypto.randomUUID()}@test.local`
    const password = `pw-${crypto.randomUUID()}`
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    expect(error).toBeNull()
    ids.push(data.user!.id)
    const c = createClient(url!, anonKey!, opts)
    const { error: e2 } = await c.auth.signInWithPassword({ email, password })
    expect(e2).toBeNull()
    return { client: c, id: data.user!.id }
  }
  let aId = ''

  beforeAll(async () => {
    admin = createClient(url!, serviceKey!, opts)
    const a = await mkUser()
    userA = a.client
    aId = a.id
    userB = (await mkUser()).client
  })
  afterAll(async () => {
    for (const id of ids) await admin.auth.admin.deleteUser(id)
  })

  test('codigo de respaldo se canjea una sola vez; solo se guardan hashes', async () => {
    current = userA
    const { generateBackupCodes, redeemBackupCode } = await import('./mfa')
    const codes = await generateBackupCodes()
    expect(codes).toHaveLength(10)
    const { data: rows } = await admin.from('mfa_backup_codes').select('code_hash').eq('owner_id', aId)
    expect(rows).toHaveLength(10)
    for (const r of rows!) for (const c of codes) expect(r.code_hash).not.toContain(c.replace(/-/g, ''))
    expect(await redeemBackupCode(codes[0])).toBe(true)
    expect(await redeemBackupCode(codes[0])).toBe(false)
    expect(await redeemBackupCode('ZZZZ-ZZZZ-ZZZZ')).toBe(false)
  })

  test('canjes concurrentes: exactamente uno gana', async () => {
    current = userA
    const { generateBackupCodes, redeemBackupCode } = await import('./mfa')
    const [c] = await generateBackupCodes()
    const results = await Promise.all(Array.from({ length: 8 }, () => redeemBackupCode(c)))
    expect(results.filter(Boolean)).toHaveLength(1)
  })

  test('un usuario no puede canjear codigos de otro (RLS)', async () => {
    current = userA
    const { generateBackupCodes, redeemBackupCode } = await import('./mfa')
    const [c] = await generateBackupCodes()
    current = userB
    expect(await redeemBackupCode(c)).toBe(false)
    current = userA
    expect(await redeemBackupCode(c)).toBe(true)
  })

  test('regenerar invalida los codigos anteriores', async () => {
    current = userA
    const { generateBackupCodes, redeemBackupCode } = await import('./mfa')
    const old = await generateBackupCodes()
    await generateBackupCodes()
    expect(await redeemBackupCode(old[1])).toBe(false)
  })
})
