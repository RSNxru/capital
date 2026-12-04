import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { createHmac } from 'node:crypto'
import { describe, expect, test, beforeAll, afterAll, vi } from 'vitest'

vi.mock('server-only', () => ({}))

// `holder.client` = cliente (JWT AAL2) que usan los servicios. requireAAL2 se neutraliza aquí:
// estas pruebas cubren el servicio y la base, no la guarda (que se prueba en lib/auth).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const holder: { client: SupabaseClient<any> | null } = { client: null }
vi.mock('@/lib/db/client', () => ({ createServerClient: async () => holder.client }))
vi.mock('@/lib/auth/guards', () => ({ requireAAL2: vi.fn(async () => ({})) }))

// Mismo patrón fail-loud que rls.test.ts / ledger.test.ts.
const url = process.env.SUPABASE_URL
const anonKey = process.env.SUPABASE_ANON_KEY
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const required = Boolean(process.env.CI || process.env.REQUIRE_RLS_TESTS)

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
  test('Cuentas: el stack local de Supabase debe estar disponible', () => {
    throw new Error('Stack Supabase inalcanzable y CI/REQUIRE_RLS_TESTS está activo: las pruebas de cuentas NO pueden omitirse.')
  })
} else if (!reachable) {
  console.warn('\n[ACCOUNTS] ADVERTENCIA: stack Supabase local no disponible; pruebas de cuentas OMITIDAS.\n')
}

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

const opts = { auth: { persistSession: false, autoRefreshToken: false } }
const suite = reachable ? describe : describe.skip

suite('Servicio de cuentas (en vivo)', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let admin: SupabaseClient<any>, aal2: SupabaseClient<any>
  let ownerId = '', otherId = ''

  beforeAll(async () => {
    admin = createClient(url!, serviceKey!, opts)
    const password = `pw-${crypto.randomUUID()}`
    const mk = async () => {
      const email = `acc-${crypto.randomUUID()}@test.local`
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
      expect(error).toBeNull()
      return { id: data.user!.id, email }
    }
    const [u, o] = [await mk(), await mk()]
    ownerId = u.id
    otherId = o.id
    aal2 = createClient(url!, anonKey!, opts)
    expect((await aal2.auth.signInWithPassword({ email: u.email, password })).error).toBeNull()
    const enroll = await aal2.auth.mfa.enroll({ factorType: 'totp' })
    const ch = await aal2.auth.mfa.challenge({ factorId: enroll.data!.id })
    const ver = await aal2.auth.mfa.verify({ factorId: enroll.data!.id, challengeId: ch.data!.id, code: totpNow(enroll.data!.totp.secret) })
    expect(ver.error).toBeNull()
    holder.client = aal2
  })

  afterAll(async () => {
    for (const id of [ownerId, otherId]) if (id) await admin.auth.admin.deleteUser(id)
  })

  test('createAccount: el saldo sale del trigger a partir del saldo inicial; balance no se escribe', async () => {
    const { createAccount, updateAccount } = await import('./accounts')
    const a = await createAccount({ name: '  Sueldo ', type: 'checking', openingBalanceClp: 250_000, institution: 'Banco X' })
    expect(a.name).toBe('Sueldo')
    expect(a.openingBalanceClp).toBe(250_000)
    expect(a.balanceClp).toBe(250_000)
    expect(a.institution).toBe('Banco X')
    const c = await createAccount({ name: 'Tarjeta', type: 'credit', openingBalanceClp: -40_000 })
    expect(c.balanceClp).toBe(-40_000)
    // balance_clp no es parte del patch
    await expect(updateAccount(a.id, { balance_clp: 1 } as never)).rejects.toThrow()
    await expect(createAccount({ name: '', type: 'cash' })).rejects.toThrow()
    await expect(createAccount({ name: 'x', type: 'bitcoin' as never })).rejects.toThrow()
    await expect(createAccount({ name: 'x', type: 'cash', openingBalanceClp: 1.5 })).rejects.toThrow()
  })

  test('updateAccount cambia nombre/tipo/institución sin tocar el saldo', async () => {
    const { createAccount, updateAccount } = await import('./accounts')
    const a = await createAccount({ name: 'Vieja', type: 'cash', openingBalanceClp: 5_000 })
    const u = await updateAccount(a.id, { name: 'Nueva', type: 'savings', institution: 'Banco Y' })
    expect([u.name, u.type, u.institution, u.balanceClp]).toEqual(['Nueva', 'savings', 'Banco Y', 5_000])
    const cleared = await updateAccount(a.id, { institution: null })
    expect(cleared.institution).toBeNull()
  })

  test('archivar oculta de la lista por defecto; includeArchived y unarchive la devuelven', async () => {
    const { createAccount, archiveAccount, unarchiveAccount, listAccounts } = await import('./accounts')
    const a = await createAccount({ name: 'Archivable', type: 'savings' })
    expect((await listAccounts()).map((x) => x.id)).toContain(a.id)
    const arch = await archiveAccount(a.id)
    expect(arch.archivedAt).not.toBeNull()
    expect((await listAccounts()).map((x) => x.id)).not.toContain(a.id)
    expect((await listAccounts({ includeArchived: true })).map((x) => x.id)).toContain(a.id)
    await unarchiveAccount(a.id)
    expect((await listAccounts()).map((x) => x.id)).toContain(a.id)
  })

  test('deleteAccount: bloqueado con movimientos, permitido en cuentas vacías', async () => {
    const { createAccount, deleteAccount, listAccounts, AccountError } = await import('./accounts')
    const { recordIncome } = await import('./index')
    const used = await createAccount({ name: 'Con movimientos', type: 'checking', openingBalanceClp: 1_000 })
    await recordIncome({ amountClp: 500, accountId: used.id, occurredAt: '2026-11-10', idempotencyKey: `key-${crypto.randomUUID()}` })
    await expect(deleteAccount(used.id)).rejects.toBeInstanceOf(AccountError)
    await expect(deleteAccount(used.id)).rejects.toThrow(/Archívala/)
    const still = (await listAccounts()).find((x) => x.id === used.id)
    expect(still?.balanceClp).toBe(1_500)

    const empty = await createAccount({ name: 'Vacía', type: 'cash' })
    await deleteAccount(empty.id)
    expect((await listAccounts({ includeArchived: true })).map((x) => x.id)).not.toContain(empty.id)
    await expect(deleteAccount(empty.id)).rejects.toThrow(/no existe/)
  })

  test('aislamiento: no se ven ni modifican cuentas ajenas', async () => {
    const { listAccounts, updateAccount, deleteAccount, archiveAccount } = await import('./accounts')
    const { data } = await admin.from('accounts').insert({ owner_id: otherId, name: 'Ajena', type: 'cash' }).select('id').single()
    const id = data!.id as string
    expect((await listAccounts({ includeArchived: true })).map((x) => x.id)).not.toContain(id)
    await expect(updateAccount(id, { name: 'hack' })).rejects.toThrow()
    await expect(archiveAccount(id)).rejects.toThrow()
    await expect(deleteAccount(id)).rejects.toThrow()
    const { data: still } = await admin.from('accounts').select('name, archived_at').eq('id', id).single()
    expect(still).toEqual({ name: 'Ajena', archived_at: null })
  })
})
