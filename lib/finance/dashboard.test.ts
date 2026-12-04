import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { createHmac } from 'node:crypto'
import { describe, expect, test, beforeAll, afterAll, vi } from 'vitest'

vi.mock('server-only', () => ({}))

// `current` = cliente cuyo JWT usan los servicios (AAL2 o AAL1). requireAAL2 se neutraliza:
// la prueba de AAL1 demuestra que la BASE rechaza aunque la guarda de la app se omita.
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
  test('Panel: el stack local de Supabase debe estar disponible', () => {
    throw new Error('Stack Supabase inalcanzable y CI/REQUIRE_RLS_TESTS está activo: las pruebas del panel NO pueden omitirse.')
  })
} else if (!reachable) {
  console.warn('\n[DASHBOARD] ADVERTENCIA: stack Supabase local no disponible; pruebas del panel OMITIDAS.\n')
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

suite('Panel con datos reales (en vivo)', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let admin: SupabaseClient<any>, aal2: SupabaseClient<any>
  let ownerId = '', emptyId = '', emptyClient: SupabaseClient<any> | null = null // eslint-disable-line @typescript-eslint/no-explicit-any
  const idem = () => `key-${crypto.randomUUID()}`

  async function mkUser(password: string) {
    const email = `dash-${crypto.randomUUID()}@test.local`
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    expect(error).toBeNull()
    const c = createClient(url!, anonKey!, opts)
    expect((await c.auth.signInWithPassword({ email, password })).error).toBeNull()
    const enroll = await c.auth.mfa.enroll({ factorType: 'totp' })
    const ch = await c.auth.mfa.challenge({ factorId: enroll.data!.id })
    const ver = await c.auth.mfa.verify({ factorId: enroll.data!.id, challengeId: ch.data!.id, code: totpNow(enroll.data!.totp.secret) })
    expect(ver.error).toBeNull()
    return { id: data.user!.id, client: c }
  }

  beforeAll(async () => {
    admin = createClient(url!, serviceKey!, opts)
    const password = `pw-${crypto.randomUUID()}`
    const u = await mkUser(password)
    ownerId = u.id
    aal2 = u.client
    const e = await mkUser(password)
    emptyId = e.id
    emptyClient = e.client
  })

  afterAll(async () => {
    for (const id of [ownerId, emptyId]) if (id) await admin.auth.admin.deleteUser(id)
  })

  test('dueño nuevo: sin cuentas ni movimientos, nada ficticio', async () => {
    holder.client = emptyClient
    const { loadDashboard } = await import('./dashboard')
    const m = await loadDashboard(new Date('2026-12-04T15:00:00Z'))
    expect(m.hasAccounts).toBe(false)
    expect(m.hasMovements).toBe(false)
    expect(m.netWorthClp).toBe(0)
    expect(m.recent).toEqual([])
  })

  test('patrimonio, ingresos/gastos del mes (sin transferencias) y movimientos recientes', async () => {
    holder.client = aal2
    const acc = async (name: string, opening: number) => {
      const { data, error } = await admin.from('accounts').insert({ owner_id: ownerId, name, type: 'checking', opening_balance_clp: opening }).select('id').single()
      expect(error).toBeNull()
      return data!.id as string
    }
    const A = await acc('Cuenta A', 100_000)
    const B = await acc('Cuenta B', 50_000)
    const { recordIncome, recordExpense, recordTransfer } = await import('./index')
    await recordIncome({ amountClp: 500_000, accountId: A, occurredAt: '2026-12-02', description: 'Sueldo', idempotencyKey: idem() })
    await recordExpense({ amountClp: 20_000, accountId: A, occurredAt: '2026-12-03', description: 'Super', idempotencyKey: idem() })
    await recordExpense({ amountClp: 10_000, accountId: B, occurredAt: '2026-11-10', description: 'Previo', idempotencyKey: idem() })
    await recordTransfer({ amountClp: 70_000, fromAccountId: A, toAccountId: B, occurredAt: '2026-12-03', description: 'Mover', idempotencyKey: idem() })

    const { loadDashboard } = await import('./dashboard')
    const m = await loadDashboard(new Date('2026-12-04T15:00:00Z'))
    expect(m.hasAccounts).toBe(true)
    expect(m.netWorthClp).toBe(150_000 + 500_000 - 20_000 - 10_000)
    expect(m.accounts).toEqual({ count: 2, totalClp: 620_000 })
    expect(m.income.amountClp).toBe(500_000) // la transferencia no es ingreso
    expect(m.expense.amountClp).toBe(20_000) // ni gasto
    expect(m.expense.deltaPct).toBe(100) // 20.000 vs 10.000 de noviembre
    expect(m.chart).toHaveLength(6)
    expect(m.recent).toHaveLength(4)
    expect(m.recent.map((r) => r.kind).sort()).toEqual(['expense', 'expense', 'income', 'transfer'])
    expect(m.recent.find((r) => r.description === 'Super')!.signedClp).toBe(-20_000)
  })

  test('cuenta archivada con saldo: patrimonio == total de Cuentas y excluye el archivado', async () => {
    holder.client = aal2
    const { data, error } = await admin.from('accounts').insert({ owner_id: ownerId, name: 'Archivada', type: 'savings', opening_balance_clp: 777_000 }).select('id').single()
    expect(error).toBeNull()
    const { loadDashboard } = await import('./dashboard')
    const before = await loadDashboard(new Date('2026-12-04T15:00:00Z'))
    const { archiveAccount } = await import('./accounts')
    await archiveAccount(data!.id as string)
    const after = await loadDashboard(new Date('2026-12-04T15:00:00Z'))
    expect(after.netWorthClp).toBe(after.accounts.totalClp)
    expect(after.netWorthClp).toBe(before.netWorthClp - 777_000)
  })
})
