import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { createHmac } from 'node:crypto'
import { describe, expect, test, beforeAll, afterAll } from 'vitest'

// Integración contra Supabase local. Mismo patrón fail-loud que rls.test.ts.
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
  test('Ledger: el stack local de Supabase debe estar disponible', () => {
    throw new Error('Stack Supabase inalcanzable y CI/REQUIRE_RLS_TESTS está activo: las pruebas del ledger NO pueden omitirse.')
  })
} else if (!reachable) {
  console.warn('\n[LEDGER] ADVERTENCIA: stack Supabase local no disponible; pruebas del ledger OMITIDAS.\n')
}

// RFC 6238 (SHA-1, 30 s, 6 dígitos).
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

suite('Ledger: saldos por trigger + RLS AAL2', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let admin: SupabaseClient<any>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let user: SupabaseClient<any> // sesión AAL2
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let aal1: SupabaseClient<any> // sesión solo contraseña
  let ownerId = ''
  let otherId = ''
  let A = ''
  let B = ''
  let otherAcc = ''
  let catId = ''

  const bal = async (id: string) => {
    const { data, error } = await admin.from('accounts').select('balance_clp').eq('id', id).single()
    expect(error).toBeNull()
    return Number(data!.balance_clp)
  }

  // Escritura legítima: RPC atómica (transaction + entries en un solo commit).
  async function post(kind: 'income' | 'expense' | 'transfer', amount: number, lines: [string, number][]) {
    const r =
      kind === 'transfer'
        ? await user.rpc('record_transfer', {
            p_amount_clp: amount, p_from_account_id: lines[0][0], p_to_account_id: lines[1][0],
            p_occurred_at: '2026-12-01', p_description: `t-${kind}`, p_idempotency_key: null,
          })
        : await user.rpc('record_movement', {
            p_kind: kind, p_amount_clp: amount, p_account_id: lines[0][0], p_category_id: kind === 'expense' ? catId : null,
            p_occurred_at: '2026-12-01', p_description: `t-${kind}`, p_idempotency_key: null,
          })
    expect(r.error).toBeNull()
    return r.data.id as string
  }

  beforeAll(async () => {
    admin = createClient(url!, serviceKey!, opts)
    const password = `pw-${crypto.randomUUID()}`
    const mk = async () => {
      const email = `ledger-${crypto.randomUUID()}@test.local`
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
      expect(error).toBeNull()
      return { id: data.user!.id, email }
    }
    const [u, o] = [await mk(), await mk()]
    ownerId = u.id
    otherId = o.id

    user = createClient(url!, anonKey!, opts)
    expect((await user.auth.signInWithPassword({ email: u.email, password })).error).toBeNull()
    aal1 = createClient(url!, anonKey!, opts)
    expect((await aal1.auth.signInWithPassword({ email: u.email, password })).error).toBeNull()

    // Sube `user` a AAL2 con un TOTP real (aal1 queda sin verificar).
    const enroll = await user.auth.mfa.enroll({ factorType: 'totp' })
    expect(enroll.error).toBeNull()
    const ch = await user.auth.mfa.challenge({ factorId: enroll.data!.id })
    expect(ch.error).toBeNull()
    const ver = await user.auth.mfa.verify({ factorId: enroll.data!.id, challengeId: ch.data!.id, code: totpNow(enroll.data!.totp.secret) })
    expect(ver.error).toBeNull()

    const acc = async (owner: string, name: string, opening: number) => {
      const { data, error } = await admin.from('accounts').insert({ owner_id: owner, name, type: 'checking', opening_balance_clp: opening }).select('id').single()
      expect(error).toBeNull()
      return data!.id as string
    }
    A = await acc(ownerId, 'A', 100_000)
    B = await acc(ownerId, 'B', 50_000)
    otherAcc = await acc(otherId, 'X', 0)
    const cat = await admin.from('categories').insert({ owner_id: ownerId, name: 'c', kind: 'expense' }).select('id').single()
    expect(cat.error).toBeNull()
    catId = cat.data!.id
  })

  afterAll(async () => {
    for (const id of [ownerId, otherId]) if (id) await admin.auth.admin.deleteUser(id)
  })

  const invariant = async () => {
    for (const id of [A, B]) {
      const { data: acc } = await admin.from('accounts').select('balance_clp, opening_balance_clp').eq('id', id).single()
      const { data: ents } = await admin.from('entries').select('amount_clp').eq('account_id', id)
      const sum = (ents ?? []).reduce((s, e) => s + Number(e.amount_clp), 0)
      expect(Number(acc!.balance_clp)).toBe(Number(acc!.opening_balance_clp) + sum)
    }
  }

  test('saldo inicial: balance == opening sin movimientos', async () => {
    expect(await bal(A)).toBe(100_000)
    expect(await bal(B)).toBe(50_000)
  })

  test('income (+entry) sube el saldo', async () => {
    await post('income', 25_000, [[A, 25_000]])
    expect(await bal(A)).toBe(125_000)
    await invariant()
  })

  test('expense (-entry) baja el saldo', async () => {
    await post('expense', 10_000, [[A, -10_000]])
    expect(await bal(A)).toBe(115_000)
    await invariant()
  })

  test('transfer: mueve A→B, entries suman 0, patrimonio intacto', async () => {
    const before = (await bal(A)) + (await bal(B))
    const txId = await post('transfer', 40_000, [[A, -40_000], [B, 40_000]])
    expect(await bal(A)).toBe(75_000)
    expect(await bal(B)).toBe(90_000)
    const { data } = await admin.from('entries').select('amount_clp').eq('transaction_id', txId)
    expect(data).toHaveLength(2)
    expect(data!.reduce((s, e) => s + Number(e.amount_clp), 0)).toBe(0)
    expect((await bal(A)) + (await bal(B))).toBe(before)
    await invariant()
  })

  test('UPDATE de entry (cuenta) y DELETE mantienen el invariante', async () => {
    const txId = await post('expense', 5_000, [[A, -5_000]])
    const a0 = await bal(A)
    const b0 = await bal(B)
    const { data: e } = await user.from('entries').select('id').eq('transaction_id', txId).single()
    const mv = await user.from('entries').update({ account_id: B }).eq('id', e!.id).select()
    expect(mv.error).toBeNull()
    expect(await bal(A)).toBe(a0 + 5_000)
    expect(await bal(B)).toBe(b0 - 5_000)
    await invariant()
    const del = await user.from('transactions').delete().eq('id', txId).select()
    expect(del.error).toBeNull() // cascada a entries
    expect(await bal(B)).toBe(b0)
    expect(await bal(A)).toBe(a0 + 5_000)
    await invariant()
  })

  test('balance_clp no puede fijarse desde el cliente ni desincronizarse', async () => {
    const before = await bal(A)
    await user.from('accounts').update({ balance_clp: 999_999_999 }).eq('id', A)
    expect(await bal(A)).toBe(before)
    await admin.from('accounts').update({ opening_balance_clp: 100_001 }).eq('id', A)
    await invariant()
    await admin.from('accounts').update({ opening_balance_clp: 100_000 }).eq('id', A)
    await invariant()
  })

  test('IDOR: entry hacia cuenta de otro dueño rechazada por la FK compuesta (no por la forma)', async () => {
    const txId = await post('income', 1, [[A, 1]])
    const ent = await user.from('entries').insert({ transaction_id: txId, account_id: otherAcc, amount_clp: 1 })
    expect(ent.error?.code).toBe('23503') // violación de FK (id, owner_id), inmediata; el trigger de forma es diferido
    expect(ent.error?.message).not.toMatch(/ledger:/)
  })

  test('importe de transacción <= 0 rechazado', async () => {
    for (const amount_clp of [0, -5]) {
      const r = await user.from('transactions').insert({ kind: 'income', occurred_at: '2026-12-01', amount_clp })
      expect(r.error).not.toBeNull()
    }
  })

  test('AAL1: INSERT en transactions y entries denegado por RLS', async () => {
    const tx = await aal1.from('transactions').insert({ kind: 'income', occurred_at: '2026-12-01', amount_clp: 100 })
    expect(tx.error?.code).toBe('42501')
    expect(tx.error?.message).toMatch(/row-level security/)
    const txId = await post('income', 100, [[A, 100]])
    const before = await bal(A)
    const ent = await aal1.from('entries').insert({ transaction_id: txId, account_id: A, amount_clp: 100 })
    expect(ent.error?.code).toBe('42501')
    expect(ent.error?.message).toMatch(/row-level security/)
    expect(await bal(A)).toBe(before)
  })

  test('AAL1: DELETE de transactions/entries denegado (reauth-for-delete)', async () => {
    const txId = await post('expense', 300, [[A, -300]])
    const before = await bal(A)
    const d1 = await aal1.from('transactions').delete().eq('id', txId).select()
    expect(d1.data ?? []).toHaveLength(0)
    const d2 = await aal1.from('entries').delete().eq('transaction_id', txId).select()
    expect(d2.data ?? []).toHaveLength(0)
    expect(await bal(A)).toBe(before)
    const { data } = await admin.from('transactions').select('id').eq('id', txId)
    expect(data).toHaveLength(1)
  })

  test('AAL1: DELETE de una TRANSFER rechazado y ambos saldos intactos', async () => {
    const txId = await post('transfer', 700, [[A, -700], [B, 700]])
    const [a0, b0] = [await bal(A), await bal(B)]
    const d1 = await aal1.from('transactions').delete().eq('id', txId).select()
    expect(d1.data ?? []).toHaveLength(0)
    const d2 = await aal1.from('entries').delete().eq('transaction_id', txId).select()
    expect(d2.data ?? []).toHaveLength(0)
    expect(await bal(A)).toBe(a0)
    expect(await bal(B)).toBe(b0)
    const { data } = await admin.from('entries').select('id').eq('transaction_id', txId)
    expect(data).toHaveLength(2)
    await invariant()
  })

  test('AAL1: UPDATE de transactions/entries denegado y nada cambia', async () => {
    const txId = await post('income', 900, [[A, 900]])
    const before = await bal(A)
    const u1 = await aal1.from('transactions').update({ description: 'hack' }).eq('id', txId).select()
    expect(u1.error !== null || (u1.data ?? []).length === 0).toBe(true)
    const u2 = await aal1.from('entries').update({ amount_clp: 1 }).eq('transaction_id', txId).select()
    expect(u2.error !== null || (u2.data ?? []).length === 0).toBe(true)
    const { data: tx } = await admin.from('transactions').select('description, amount_clp').eq('id', txId).single()
    expect(tx!.description).toBe('t-income')
    expect(Number(tx!.amount_clp)).toBe(900)
    expect(await bal(A)).toBe(before)
    await invariant()
  })

  test('cross-owner: otro dueño (AAL2) no ve, edita ni borra transactions/entries ajenas', async () => {
    const txId = await post('income', 1_100, [[A, 1_100]])
    const before = await bal(A)
    // Sesión de OTRO dueño elevada a AAL2 de verdad: solo RLS por owner_id puede frenarla.
    const email = `ledger-x-${crypto.randomUUID()}@test.local`
    const password = `pw-${crypto.randomUUID()}`
    const { error: ce } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    expect(ce).toBeNull()
    const x = createClient(url!, anonKey!, opts)
    expect((await x.auth.signInWithPassword({ email, password })).error).toBeNull()
    const enroll = await x.auth.mfa.enroll({ factorType: 'totp' })
    const ch = await x.auth.mfa.challenge({ factorId: enroll.data!.id })
    expect((await x.auth.mfa.verify({ factorId: enroll.data!.id, challengeId: ch.data!.id, code: totpNow(enroll.data!.totp.secret) })).error).toBeNull()
    try {
      for (const t of ['transactions', 'entries']) {
        const col = t === 'transactions' ? 'id' : 'transaction_id'
        const sel = await x.from(t).select('*').eq(col, txId)
        expect(sel.data ?? []).toHaveLength(0)
      }
      const up = await x.from('transactions').update({ description: 'hack' }).eq('id', txId).select()
      expect(up.data ?? []).toHaveLength(0)
      const upe = await x.from('entries').update({ amount_clp: 5 }).eq('transaction_id', txId).select()
      expect(upe.data ?? []).toHaveLength(0)
      const de = await x.from('transactions').delete().eq('id', txId).select()
      expect(de.data ?? []).toHaveLength(0)
      const ins = await x.from('entries').insert({ transaction_id: txId, account_id: A, amount_clp: 1 })
      expect(ins.error).not.toBeNull()
      const rpc = await x.rpc('record_movement', {
        p_kind: 'income', p_amount_clp: 1, p_account_id: A, p_category_id: null,
        p_occurred_at: '2026-12-01', p_description: null, p_idempotency_key: null,
      })
      expect(rpc.error).not.toBeNull()
    } finally {
      const { data: list } = await admin.auth.admin.listUsers()
      const me = list?.users.find((u) => u.email === email)
      if (me) await admin.auth.admin.deleteUser(me.id)
    }
    const { data } = await admin.from('transactions').select('description').eq('id', txId).single()
    expect(data!.description).toBe('t-income')
    expect(await bal(A)).toBe(before)
    await invariant()
  })

  test('escritura directa malformada: transaction sin entries rechazada al commit', async () => {
    for (const kind of ['income', 'expense', 'transfer']) {
      const r = await user.from('transactions').insert({ kind, occurred_at: '2026-12-01', amount_clp: 500 })
      expect(r.error).not.toBeNull()
      expect(r.error!.message).toMatch(/ledger:/)
    }
  })

  test('escritura directa malformada: transfer con 3ª entry / suma != 0 rechazada', async () => {
    const txId = await post('transfer', 1_000, [[A, -1_000], [B, 1_000]])
    const before = await bal(A)
    const extra = await user.from('entries').insert({ transaction_id: txId, account_id: A, amount_clp: 7 })
    expect(extra.error?.message).toMatch(/ledger:/)
    const { data: ents } = await user.from('entries').select('id, amount_clp').eq('transaction_id', txId)
    const plus = ents!.find((e) => Number(e.amount_clp) > 0)!
    const upd = await user.from('entries').update({ amount_clp: 999 }).eq('id', plus.id)
    expect(upd.error?.message).toMatch(/ledger:/)
    const del = await user.from('entries').delete().eq('id', plus.id) // deja 1 sola entry
    expect(del.error?.message).toMatch(/ledger:/)
    expect(await bal(A)).toBe(before)
    await invariant()
  })

  test('escritura directa malformada: income con signo/monto erróneo o entry 0 rechazada', async () => {
    const txId = await post('income', 2_000, [[A, 2_000]])
    const { data: e } = await user.from('entries').select('id').eq('transaction_id', txId).single()
    for (const amount_clp of [-2_000, 1_999, 0]) {
      const r = await user.from('entries').update({ amount_clp }).eq('id', e!.id)
      expect(r.error?.message).toMatch(/ledger:/)
    }
    await invariant()
  })

  test('transfer con category_id y descripción >200 rechazados por CHECK', async () => {
    const r = await user.from('transactions').insert({ kind: 'transfer', occurred_at: '2026-12-01', amount_clp: 5, category_id: catId })
    expect(r.error?.code).toBe('23514')
    expect(r.error?.message).toMatch(/transfer_no_category/)
    const d = await user.from('transactions').insert({ kind: 'income', occurred_at: '2026-12-01', amount_clp: 5, description: 'x'.repeat(201) })
    expect(d.error?.message).toMatch(/description_len/)
    const big = await user.rpc('record_movement', { p_kind: 'income', p_amount_clp: 9007199254740992, p_account_id: A, p_category_id: null, p_occurred_at: '2026-12-01', p_description: null, p_idempotency_key: null })
    expect(big.error).not.toBeNull()
  })

  test('anon: sin acceso a transactions/entries', async () => {
    const anon = createClient(url!, anonKey!, opts)
    for (const t of ['transactions', 'entries']) {
      const { error } = await anon.from(t).select('*')
      expect(error?.code).toBe('42501')
    }
  })
})
