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
  test('Finanzas: el stack local de Supabase debe estar disponible', () => {
    throw new Error('Stack Supabase inalcanzable y CI/REQUIRE_RLS_TESTS está activo: las pruebas de finanzas NO pueden omitirse.')
  })
} else if (!reachable) {
  console.warn('\n[FINANCE] ADVERTENCIA: stack Supabase local no disponible; pruebas de finanzas OMITIDAS.\n')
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

suite('Servicios de dinero (en vivo)', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let admin: SupabaseClient<any>, aal2: SupabaseClient<any>, aal1: SupabaseClient<any>
  let ownerId = '', otherId = '', A = '', B = '', otherAcc = '', cat = '', otherCat = ''
  const idem = () => `key-${crypto.randomUUID()}`

  const bal = async (id: string) => {
    const { data } = await admin.from('accounts').select('balance_clp').eq('id', id).single()
    return Number(data!.balance_clp)
  }
  const count = async (key: string) => {
    const { data } = await admin.from('transactions').select('id').eq('idempotency_key', key)
    return data!.length
  }

  beforeAll(async () => {
    admin = createClient(url!, serviceKey!, opts)
    const password = `pw-${crypto.randomUUID()}`
    const mk = async () => {
      const email = `fin-${crypto.randomUUID()}@test.local`
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
      expect(error).toBeNull()
      return { id: data.user!.id, email }
    }
    const [u, o] = [await mk(), await mk()]
    ownerId = u.id
    otherId = o.id
    aal2 = createClient(url!, anonKey!, opts)
    expect((await aal2.auth.signInWithPassword({ email: u.email, password })).error).toBeNull()
    aal1 = createClient(url!, anonKey!, opts)
    expect((await aal1.auth.signInWithPassword({ email: u.email, password })).error).toBeNull()
    const enroll = await aal2.auth.mfa.enroll({ factorType: 'totp' })
    const ch = await aal2.auth.mfa.challenge({ factorId: enroll.data!.id })
    const ver = await aal2.auth.mfa.verify({ factorId: enroll.data!.id, challengeId: ch.data!.id, code: totpNow(enroll.data!.totp.secret) })
    expect(ver.error).toBeNull()

    const acc = async (owner: string, name: string, opening: number) => {
      const { data, error } = await admin.from('accounts').insert({ owner_id: owner, name, type: 'checking', opening_balance_clp: opening }).select('id').single()
      expect(error).toBeNull()
      return data!.id as string
    }
    A = await acc(ownerId, 'Cuenta A', 100_000)
    B = await acc(ownerId, 'Cuenta B', 50_000)
    otherAcc = await acc(otherId, 'Ajena', 0)
    const c = await admin.from('categories').insert({ owner_id: ownerId, name: 'Comida', kind: 'expense' }).select('id').single()
    cat = c.data!.id
    const oc = await admin.from('categories').insert({ owner_id: otherId, name: 'Ajena', kind: 'expense' }).select('id').single()
    otherCat = oc.data!.id
  })

  afterAll(async () => {
    for (const id of [ownerId, otherId]) if (id) await admin.auth.admin.deleteUser(id)
  })

  test('transfer NO cuenta en monthlyFlow, mueve saldos y deja el patrimonio intacto', async () => {
    holder.client = aal2
    const { recordIncome, recordExpense, recordTransfer } = await import('./index')
    const { monthlyFlow, netWorth, listMovements } = await import('./ledger')
    await recordIncome({ amountClp: 30_000, accountId: A, categoryId: null, occurredAt: '2026-11-10', idempotencyKey: idem() })
    await recordExpense({ amountClp: 12_000, accountId: A, categoryId: cat, occurredAt: '2026-11-12', idempotencyKey: idem() })
    const flowBefore = await monthlyFlow({ from: '2026-10', to: '2026-12' })
    const nwBefore = await netWorth()
    const [a0, b0] = [await bal(A), await bal(B)]

    const t = await recordTransfer({ amountClp: 40_000, fromAccountId: A, toAccountId: B, occurredAt: '2026-11-15', description: 'ahorro', idempotencyKey: idem() })
    expect(t.kind).toBe('transfer')
    expect(await bal(A)).toBe(a0 - 40_000)
    expect(await bal(B)).toBe(b0 + 40_000)
    expect(await netWorth()).toBe(nwBefore)
    expect(await monthlyFlow({ from: '2026-10', to: '2026-12' })).toEqual(flowBefore)

    const nov = flowBefore.find((m) => m.month === '2026-11')!
    expect(nov).toEqual({ month: '2026-11', incomeClp: 30_000, expenseClp: 12_000, netClp: 18_000 })
    expect(flowBefore.find((m) => m.month === '2026-10')!.incomeClp).toBe(0)

    const list = await listMovements({ month: '2026-11' })
    expect(list.map((m) => m.kind)).toEqual(['transfer', 'expense', 'income'])
    const tr = list[0]
    expect(tr.entries.map((e) => e.amountClp).sort((x, y) => x - y)).toEqual([-40_000, 40_000])
    expect(tr.entries.map((e) => e.accountName).sort()).toEqual(['Cuenta A', 'Cuenta B'])
    expect(list[1].categoryName).toBe('Comida')
    expect(await listMovements({ accountId: B, month: '2026-11' })).toHaveLength(1)
    expect(await listMovements({ categoryId: cat })).toHaveLength(1)
  })

  test('AAL1: la base rechaza income/expense/transfer aunque la guarda de la app se omita', async () => {
    holder.client = aal1
    const { recordIncome, recordExpense, recordTransfer } = await import('./index')
    const before = await bal(A)
    const k = idem()
    await expect(recordIncome({ amountClp: 100, accountId: A, occurredAt: '2026-11-01', idempotencyKey: k })).rejects.toThrow(/AAL2/)
    await expect(recordExpense({ amountClp: 100, accountId: A, occurredAt: '2026-11-01', idempotencyKey: k })).rejects.toThrow(/AAL2/)
    await expect(recordTransfer({ amountClp: 100, fromAccountId: A, toAccountId: B, occurredAt: '2026-11-01', idempotencyKey: k })).rejects.toThrow(/AAL2/)
    expect(await count(k)).toBe(0)
    expect(await bal(A)).toBe(before)
  })

  test('importe <= 0, no entero, fecha inválida y misma cuenta rechazados', async () => {
    holder.client = aal2
    const { recordIncome, recordExpense, recordTransfer } = await import('./index')
    for (const amountClp of [0, -1, 1.5, Number.NaN]) {
      await expect(recordIncome({ amountClp, accountId: A, occurredAt: '2026-11-01' })).rejects.toThrow()
      await expect(recordExpense({ amountClp, accountId: A, occurredAt: '2026-11-01' })).rejects.toThrow()
    }
    await expect(recordIncome({ amountClp: 10, accountId: A, occurredAt: '2026-02-31' })).rejects.toThrow()
    await expect(recordTransfer({ amountClp: 10, fromAccountId: A, toAccountId: A, occurredAt: '2026-11-01' })).rejects.toThrow()
    // La base también rechaza (defensa en profundidad), saltándose Zod:
    const r = await aal2.rpc('record_movement', { p_kind: 'income', p_amount_clp: 0, p_account_id: A, p_category_id: null, p_occurred_at: '2026-11-01', p_description: null, p_idempotency_key: null })
    expect(r.error?.message).toMatch(/amount/)
    const r2 = await aal2.rpc('record_transfer', { p_amount_clp: 5, p_from_account_id: A, p_to_account_id: A, p_occurred_at: '2026-11-01', p_description: null, p_idempotency_key: null })
    expect(r2.error?.message).toMatch(/different/)
  })

  test('IDOR: cuenta o categoría de otro dueño rechazadas', async () => {
    holder.client = aal2
    const { recordIncome, recordExpense, recordTransfer } = await import('./index')
    const before = await bal(otherAcc)
    await expect(recordIncome({ amountClp: 10, accountId: otherAcc, occurredAt: '2026-11-01' })).rejects.toThrow(/account not found/)
    await expect(recordExpense({ amountClp: 10, accountId: A, categoryId: otherCat, occurredAt: '2026-11-01' })).rejects.toThrow(/category not found/)
    await expect(recordTransfer({ amountClp: 10, fromAccountId: A, toAccountId: otherAcc, occurredAt: '2026-11-01' })).rejects.toThrow(/account not found/)
    await expect(recordTransfer({ amountClp: 10, fromAccountId: otherAcc, toAccountId: B, occurredAt: '2026-11-01' })).rejects.toThrow(/account not found/)
    expect(await bal(otherAcc)).toBe(before)
  })

  test('doble envío con la misma clave crea UNA transacción (income, expense y transfer)', async () => {
    holder.client = aal2
    const { recordIncome, recordExpense, recordTransfer } = await import('./index')
    const k1 = idem(), k2 = idem(), k3 = idem()
    const a0 = await bal(A)
    const i1 = await recordIncome({ amountClp: 500, accountId: A, occurredAt: '2026-11-20', idempotencyKey: k1 })
    const i2 = await recordIncome({ amountClp: 500, accountId: A, occurredAt: '2026-11-20', idempotencyKey: k1 })
    expect(i2.id).toBe(i1.id)
    const e1 = await recordExpense({ amountClp: 200, accountId: A, occurredAt: '2026-11-20', idempotencyKey: k2 })
    expect((await recordExpense({ amountClp: 200, accountId: A, occurredAt: '2026-11-20', idempotencyKey: k2 })).id).toBe(e1.id)
    const t1 = await recordTransfer({ amountClp: 300, fromAccountId: A, toAccountId: B, occurredAt: '2026-11-20', idempotencyKey: k3 })
    expect((await recordTransfer({ amountClp: 300, fromAccountId: A, toAccountId: B, occurredAt: '2026-11-20', idempotencyKey: k3 })).id).toBe(t1.id)
    for (const k of [k1, k2, k3]) expect(await count(k)).toBe(1)
    expect(await bal(A)).toBe(a0 + 500 - 200 - 300)
  })

  test('concurrencia: 5 envíos simultáneos con la misma clave -> una transacción', async () => {
    holder.client = aal2
    const { recordIncome } = await import('./index')
    const k = idem()
    const a0 = await bal(A)
    const rs = await Promise.all(Array.from({ length: 5 }, () => recordIncome({ amountClp: 70, accountId: A, occurredAt: '2026-11-21', idempotencyKey: k })))
    expect(new Set(rs.map((r) => r.id)).size).toBe(1)
    expect(await count(k)).toBe(1)
    expect(await bal(A)).toBe(a0 + 70)
  })

  test('escritura directa malformada (PostgREST) rechazada al commit por el trigger de forma', async () => {
    const lone = await aal2.from('transactions').insert({ kind: 'transfer', occurred_at: '2026-11-01', amount_clp: 900 })
    expect(lone.error?.message).toMatch(/ledger: transfer/)
    const { data } = await admin.from('transactions').select('id').eq('amount_clp', 900).eq('owner_id', ownerId)
    expect(data).toHaveLength(0)
  })

  test('idempotencia: misma clave con payload distinto o de otro tipo -> 23505', async () => {
    holder.client = aal2
    const { recordIncome, recordExpense, recordTransfer } = await import('./index')
    const k = idem()
    await recordExpense({ amountClp: 100, accountId: A, categoryId: cat, occurredAt: '2026-11-22', idempotencyKey: k })
    const bad = (p: Promise<unknown>) => expect(p).rejects.toMatchObject({ code: '23505', message: expect.stringMatching(/different payload/) })
    await bad(recordExpense({ amountClp: 101, accountId: A, categoryId: cat, occurredAt: '2026-11-22', idempotencyKey: k }))
    await bad(recordExpense({ amountClp: 100, accountId: B, categoryId: cat, occurredAt: '2026-11-22', idempotencyKey: k }))
    await bad(recordExpense({ amountClp: 100, accountId: A, categoryId: cat, occurredAt: '2026-11-23', idempotencyKey: k }))
    await bad(recordExpense({ amountClp: 100, accountId: A, categoryId: null, occurredAt: '2026-11-22', idempotencyKey: k }))
    await bad(recordIncome({ amountClp: 100, accountId: A, occurredAt: '2026-11-22', idempotencyKey: k }))
    await bad(recordTransfer({ amountClp: 100, fromAccountId: A, toAccountId: B, occurredAt: '2026-11-22', idempotencyKey: k }))
    const kt = idem()
    await recordTransfer({ amountClp: 100, fromAccountId: A, toAccountId: B, occurredAt: '2026-11-22', idempotencyKey: kt })
    await bad(recordExpense({ amountClp: 100, accountId: A, occurredAt: '2026-11-22', idempotencyKey: kt }))
    await bad(recordTransfer({ amountClp: 100, fromAccountId: B, toAccountId: A, occurredAt: '2026-11-22', idempotencyKey: kt }))
    expect(await count(k)).toBe(1)
    expect(await count(kt)).toBe(1)
  })

  test('la categoría debe coincidir con el tipo del movimiento', async () => {
    holder.client = aal2
    const { recordIncome, recordExpense } = await import('./index')
    await expect(recordIncome({ amountClp: 10, accountId: A, categoryId: cat, occurredAt: '2026-11-01' })).rejects.toThrow(/does not match/)
    const ic = await admin.from('categories').insert({ owner_id: ownerId, name: 'Sueldo', kind: 'income' }).select('id').single()
    await expect(recordExpense({ amountClp: 10, accountId: A, categoryId: ic.data!.id, occurredAt: '2026-11-01' })).rejects.toThrow(/does not match/)
    await expect(recordIncome({ amountClp: 10, accountId: A, categoryId: ic.data!.id, occurredAt: '2026-11-01' })).resolves.toBeTruthy()
  })

  test('monthlyFlow agrega en SQL: >1000 movimientos no se truncan', async () => {
    holder.client = aal2
    const { monthlyFlow } = await import('./ledger')
    const N = 1_100
    for (let i = 0; i < N; i += 55) {
      const rs = await Promise.all(
        Array.from({ length: Math.min(55, N - i) }, () =>
          aal2.rpc('record_movement', { p_kind: 'income', p_amount_clp: 3, p_account_id: B, p_category_id: null, p_occurred_at: '2025-03-15', p_description: null, p_idempotency_key: null }),
        ),
      )
      for (const r of rs) expect(r.error).toBeNull()
    }
    const f = await monthlyFlow({ from: '2025-03', to: '2025-03' })
    expect(f).toEqual([{ month: '2025-03', incomeClp: N * 3, expenseClp: 0, netClp: N * 3 }])
  }, 60_000)

  test('listMovements({accountId}) devuelve solo la pata de esa cuenta en una transferencia', async () => {
    holder.client = aal2
    const { listMovements } = await import('./ledger')
    const rows = await listMovements({ accountId: B, month: '2026-11' })
    const tr = rows.find((m) => m.kind === 'transfer')!
    expect(tr.entries).toHaveLength(1)
    expect(tr.entries[0].accountId).toBe(B)
  })
})
