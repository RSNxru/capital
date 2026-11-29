import { vi, test, expect, describe, beforeAll, afterAll } from 'vitest'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { createHmac } from 'node:crypto'
import { hashBackupCode } from './backup-codes'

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

// RFC 6238 (SHA-1, 30 s, 6 digitos) para obtener sesiones AAL2 reales contra el stack local.
function totpNow(secretB32: string): string {
  const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  let bits = ''
  for (const ch of secretB32.replace(/=+$/, '').toUpperCase()) bits += alpha.indexOf(ch).toString(2).padStart(5, '0')
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)))
  const buf = Buffer.alloc(8)
  buf.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)))
  const h = createHmac('sha1', key).update(buf).digest()
  const o = h[h.length - 1] & 0xf
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]
  return String(n % 1_000_000).padStart(6, '0')
}
function aalOf(token: string): string {
  return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).aal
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
    const login = async () => {
      const c = createClient(url!, anonKey!, opts)
      const { error: e2 } = await c.auth.signInWithPassword({ email, password })
      expect(e2).toBeNull()
      return c
    }
    // Sesion AAL1 (solo contrasena) y sesion AAL2 (tras TOTP real).
    const aal1 = await login()
    const aal2 = await login()
    const enr = await aal2.auth.mfa.enroll({ factorType: 'totp' })
    expect(enr.error).toBeNull()
    const v = await aal2.auth.mfa.challengeAndVerify({ factorId: enr.data!.id, code: totpNow(enr.data!.totp.secret) })
    expect(v.error).toBeNull()
    const s2 = (await aal2.auth.getSession()).data.session!
    expect(aalOf(s2.access_token)).toBe('aal2')
    expect(aalOf((await aal1.auth.getSession()).data.session!.access_token)).toBe('aal1')
    return { aal1, aal2, id: data.user!.id }
  }
  let aId = ''
  let aAal1: SupabaseClient<any> // eslint-disable-line @typescript-eslint/no-explicit-any

  beforeAll(async () => {
    admin = createClient(url!, serviceKey!, opts)
    const a = await mkUser()
    userA = a.aal2
    aAal1 = a.aal1
    aId = a.id
    userB = (await mkUser()).aal2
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
    expect(rows!.map((r) => r.code_hash).sort()).toEqual(codes.map((c) => hashBackupCode(c)).sort())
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

  test('AAL1 (solo contrasena): INSERT directo denegado', async () => {
    const { error } = await aAal1.from('mfa_backup_codes').insert({ code_hash: 'x'.repeat(64) })
    expect(error).not.toBeNull()
    const { data } = await admin.from('mfa_backup_codes').select('id').eq('code_hash', 'x'.repeat(64))
    expect(data).toHaveLength(0)
  })

  test('AAL1: no puede regenerar (RPC falla) ni invalidar codigos del dueno', async () => {
    current = userA
    const { generateBackupCodes } = await import('./mfa')
    const codes = await generateBackupCodes()
    current = aAal1
    await expect(generateBackupCodes()).rejects.toThrow()
    const { redeemBackupCode } = await import('./mfa')
    expect(await redeemBackupCode(codes[0])).toBe(false)
    const { data } = await admin.from('mfa_backup_codes').select('used_at').eq('owner_id', aId).is('used_at', null)
    expect(data).toHaveLength(10)
  })

  test('regeneracion fallida hace rollback: no deja al dueno sin codigos', async () => {
    current = userA
    const { generateBackupCodes } = await import('./mfa')
    await generateBackupCodes()
    // hashes duplicados violan unique(owner_id, code_hash) en el INSERT, tras el UPDATE: debe revertirse todo.
    const dup = 'd'.repeat(64)
    const { error } = await userA.rpc('regenerate_mfa_backup_codes', { p_hashes: [dup, dup] })
    expect(error).not.toBeNull()
    const { data } = await admin.from('mfa_backup_codes').select('id').eq('owner_id', aId).is('used_at', null)
    expect(data).toHaveLength(10)
  })

  test('regeneraciones concurrentes: queda un solo conjunto activo', async () => {
    current = userA
    const { generateBackupCodes } = await import('./mfa')
    await Promise.all([generateBackupCodes(), generateBackupCodes(), generateBackupCodes()])
    const { data } = await admin.from('mfa_backup_codes').select('id').eq('owner_id', aId).is('used_at', null)
    expect(data).toHaveLength(10)
  })

  test('un codigo gastado no se puede revivir y code_hash es inmutable', async () => {
    current = userA
    const { generateBackupCodes, redeemBackupCode } = await import('./mfa')
    const [c] = await generateBackupCodes()
    expect(await redeemBackupCode(c)).toBe(true)
    const revive = await userA.from('mfa_backup_codes').update({ used_at: null }).eq('code_hash', hashBackupCode(c)).select('id')
    expect(revive.error !== null || revive.data!.length === 0).toBe(true)
    const rewrite = await userA.from('mfa_backup_codes').update({ code_hash: 'y'.repeat(64) }).eq('code_hash', hashBackupCode(c)).select('id')
    expect(rewrite.error).not.toBeNull()
    // incluso con service role (sin grants de columna) el trigger bloquea revivir
    const adm = await admin.from('mfa_backup_codes').update({ used_at: null }).eq('code_hash', hashBackupCode(c))
    expect(adm.error).not.toBeNull()
    expect(await redeemBackupCode(c)).toBe(false)
  })
})

describe('redeemBackupCode: errores', () => {
  test('RLS/permiso denegado -> false; otro error de BD -> lanza', async () => {
    const mk = (code: string) => ({
      from: () => ({ update: () => ({ eq: () => ({ is: () => ({ select: async () => ({ data: null, error: { code, message: 'secret-detail' } }) }) }) }) }),
    })
    const { redeemBackupCode } = await import('./mfa')
    current = mk('42501')
    expect(await redeemBackupCode('AAAA-BBBB-CCCC')).toBe(false)
    current = mk('08006')
    await expect(redeemBackupCode('AAAA-BBBB-CCCC')).rejects.toThrow(/base de datos/)
  })
})
