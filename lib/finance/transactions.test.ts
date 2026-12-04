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
  test('Movimientos: el stack local de Supabase debe estar disponible', () => {
    throw new Error('Stack Supabase inalcanzable y CI/REQUIRE_RLS_TESTS está activo: las pruebas de movimientos NO pueden omitirse.')
  })
} else if (!reachable) {
  console.warn('\n[TRANSACTIONS] ADVERTENCIA: stack Supabase local no disponible; pruebas de movimientos OMITIDAS.\n')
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

suite('Movimientos: editar/eliminar (en vivo)', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let admin: SupabaseClient<any>, aal2: SupabaseClient<any>, aal1: SupabaseClient<any>
  let ownerId = '', otherId = '', A = '', B = '', otherAcc = '', cat = '', incCat = ''
  const idem = () => `key-${crypto.randomUUID()}`

  const bal = async (id: string) => {
    const { data } = await admin.from('accounts').select('balance_clp').eq('id', id).single()
    return Number(data!.balance_clp)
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
    const ic = await admin.from('categories').insert({ owner_id: ownerId, name: 'Sueldo', kind: 'income' }).select('id').single()
    incCat = ic.data!.id
  })

  afterAll(async () => {
    for (const id of [ownerId, otherId]) if (id) await admin.auth.admin.deleteUser(id)
  })

  test('registrar ingreso y gasto: aparecen en la lista y el saldo se actualiza; filtros', async () => {
    holder.client = aal2
    const { recordIncome, recordExpense } = await import('./index')
    const { listMovements } = await import('./ledger')
    const a0 = await bal(A)
    const inc = await recordIncome({ amountClp: 500_000, accountId: A, categoryId: incCat, occurredAt: '2026-09-05', description: 'Sueldo', idempotencyKey: idem() })
    const exp = await recordExpense({ amountClp: 20_000, accountId: A, categoryId: cat, occurredAt: '2026-09-06', description: 'Super', idempotencyKey: idem() })
    expect(await bal(A)).toBe(a0 + 480_000)
    // Robusto: se filtra por id de transacción, sin asumir que no hay otras filas en el mes.
    const ours = new Set([inc.id, exp.id])
    const only = (rows: Awaited<ReturnType<typeof listMovements>>) => rows.filter((m) => ours.has(m.id))
    const sep = only(await listMovements({ month: '2026-09' }))
    expect(sep.map((m) => m.description)).toEqual(['Super', 'Sueldo'])
    expect(sep.map((m) => m.entries[0].amountClp)).toEqual([-20_000, 500_000])
    expect(only(await listMovements({ month: '2026-09', categoryId: incCat })).map((m) => m.id)).toEqual([inc.id])
    expect(only(await listMovements({ month: '2026-09', accountId: B }))).toHaveLength(0)
  })

  test('editMovement cambia monto y cuenta; los saldos siguen; la clave idempotente se conserva', async () => {
    holder.client = aal2
    const { recordExpense, editMovement } = await import('./index')
    const k = idem()
    const [a0, b0] = [await bal(A), await bal(B)]
    const m = await recordExpense({ amountClp: 10_000, accountId: A, categoryId: cat, occurredAt: '2026-08-01', description: 'x', idempotencyKey: k })
    expect(await bal(A)).toBe(a0 - 10_000)
    const e = await editMovement(m.id, { kind: 'expense', amountClp: 25_000, accountId: B, categoryId: cat, occurredAt: '2026-08-02', description: 'y' })
    expect(e.amountClp).toBe(25_000)
    expect(e.occurredAt).toBe('2026-08-02')
    expect(e.idempotencyKey).toBe(k)
    expect(await bal(A)).toBe(a0)
    expect(await bal(B)).toBe(b0 - 25_000)
    const { data } = await admin.from('transactions').select('id').eq('idempotency_key', k)
    expect(data).toHaveLength(1)
    // editar a ingreso (cambio de tipo con categoría acorde)
    const e2 = await editMovement(e.id, { kind: 'income', amountClp: 7_000, accountId: B, categoryId: incCat, occurredAt: '2026-08-02' })
    expect(e2.kind).toBe('income')
    expect(await bal(B)).toBe(b0 + 7_000)
  })

  test('editMovement: categoría de otro tipo / cuenta ajena / transferencia / AAL1 rechazados y NADA cambia', async () => {
    holder.client = aal2
    const { recordExpense, recordTransfer, editMovement } = await import('./index')
    const m = await recordExpense({ amountClp: 3_000, accountId: A, categoryId: cat, occurredAt: '2026-08-10', idempotencyKey: idem() })
    const a0 = await bal(A)
    await expect(editMovement(m.id, { kind: 'expense', amountClp: 9_000, accountId: A, categoryId: incCat, occurredAt: '2026-08-10' })).rejects.toThrow(/category kind/)
    await expect(editMovement(m.id, { kind: 'expense', amountClp: 9_000, accountId: otherAcc, categoryId: cat, occurredAt: '2026-08-10' })).rejects.toThrow(/account not found/)
    await expect(editMovement(m.id, { kind: 'expense', amountClp: 0, accountId: A, occurredAt: '2026-08-10' })).rejects.toThrow()
    const t = await recordTransfer({ amountClp: 100, fromAccountId: A, toAccountId: B, occurredAt: '2026-08-10', idempotencyKey: idem() })
    await expect(editMovement(t.id, { kind: 'expense', amountClp: 100, accountId: A, occurredAt: '2026-08-10' })).rejects.toThrow(/only income\/expense/)
    const { data } = await admin.from('transactions').select('amount_clp').eq('id', m.id).single()
    expect(Number(data!.amount_clp)).toBe(3_000) // el original sigue intacto (rollback)
    expect(await bal(A)).toBe(a0 - 0 - 100) // solo la transferencia de prueba movió el saldo
    holder.client = aal1
    await expect(editMovement(m.id, { kind: 'expense', amountClp: 1, accountId: A, occurredAt: '2026-08-10' })).rejects.toThrow(/AAL2/)
  })

  test('deleteMovement elimina y ajusta el saldo; AAL1 lo rechaza la base', async () => {
    holder.client = aal2
    const { recordIncome, deleteMovement } = await import('./index')
    const m = await recordIncome({ amountClp: 40_000, accountId: B, occurredAt: '2026-08-20', idempotencyKey: idem() })
    const b1 = await bal(B)
    holder.client = aal1
    await expect(deleteMovement(m.id)).rejects.toThrow()
    expect(await bal(B)).toBe(b1)
    holder.client = aal2
    await deleteMovement(m.id)
    expect(await bal(B)).toBe(b1 - 40_000)
    await expect(deleteMovement(m.id)).rejects.toThrow(/no existe/)
  })

  test('transferencia: marcada interna con dirección origen→destino, fuera de ingresos/gastos; eliminarla revierte ambos saldos', async () => {
    holder.client = aal2
    const { recordTransfer, deleteMovement } = await import('./index')
    const { listMovements, monthlyFlow, netWorth } = await import('./ledger')
    const { transferLabel, transferDirection } = await import('./transfer-direction')
    const flow0 = await monthlyFlow({ from: '2026-07', to: '2026-07' })
    const nw0 = await netWorth()
    const [a0, b0] = [await bal(A), await bal(B)]
    const t = await recordTransfer({ amountClp: 15_000, fromAccountId: A, toAccountId: B, occurredAt: '2026-07-10', description: 'ahorro', idempotencyKey: idem() })
    expect(await bal(A)).toBe(a0 - 15_000)
    expect(await bal(B)).toBe(b0 + 15_000)
    expect(await netWorth()).toBe(nw0)
    expect(await monthlyFlow({ from: '2026-07', to: '2026-07' })).toEqual(flow0)

    const mine = (rows: Awaited<ReturnType<typeof listMovements>>) => rows.filter((m) => m.id === t.id)
    const [row] = mine(await listMovements({ month: '2026-07' }))
    expect(row.kind).toBe('transfer')
    expect(row.categoryName).toBeNull()
    expect(transferDirection(row.entries)).toEqual({ from: 'Cuenta A', to: 'Cuenta B' })
    expect(transferLabel(row.entries)).toBe('Cuenta A → Cuenta B')
    // Lista filtrada por una cuenta: solo se ve una pata; la otra se marca como "otra cuenta".
    expect(transferLabel(mine(await listMovements({ month: '2026-07', accountId: B }))[0].entries)).toBe('otra cuenta → Cuenta B')
    expect(transferLabel(mine(await listMovements({ month: '2026-07', accountId: A }))[0].entries)).toBe('Cuenta A → otra cuenta')

    // origen = destino: rechazado (servicio y RPC), nada cambia
    await expect(recordTransfer({ amountClp: 1, fromAccountId: A, toAccountId: A, occurredAt: '2026-07-10' })).rejects.toThrow()
    expect(await bal(A)).toBe(a0 - 15_000)

    await deleteMovement(t.id)
    expect(await bal(A)).toBe(a0)
    expect(await bal(B)).toBe(b0)
    expect(mine(await listMovements({ month: '2026-07' }))).toHaveLength(0)
  })
})
