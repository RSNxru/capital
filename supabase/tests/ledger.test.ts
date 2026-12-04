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

  async function post(kind: 'income' | 'expense' | 'transfer', amount: number, lines: [string, number][]) {
    const tx = await user
      .from('transactions')
      .insert({ kind, occurred_at: '2026-12-01', amount_clp: amount, description: `t-${kind}`, category_id: kind === 'transfer' ? null : catId })
      .select('id')
      .single()
    expect(tx.error).toBeNull()
    const ent = await user.from('entries').insert(lines.map(([account_id, amount_clp]) => ({ transaction_id: tx.data!.id, account_id, amount_clp })))
    expect(ent.error).toBeNull()
    return tx.data!.id as string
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

  test('UPDATE de entry (monto y cuenta) y DELETE mantienen el invariante', async () => {
    const txId = await post('expense', 5_000, [[A, -5_000]])
    const a0 = await bal(A)
    const b0 = await bal(B)
    const { data: e } = await user.from('entries').select('id').eq('transaction_id', txId).single()
    const mv = await user.from('entries').update({ account_id: B, amount_clp: -7_000 }).eq('id', e!.id).select()
    expect(mv.error).toBeNull()
    expect(await bal(A)).toBe(a0 + 5_000)
    expect(await bal(B)).toBe(b0 - 7_000)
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

  test('IDOR: entry hacia cuenta de otro dueño es rechazada', async () => {
    const tx = await user.from('transactions').insert({ kind: 'income', occurred_at: '2026-12-01', amount_clp: 1 }).select('id').single()
    expect(tx.error).toBeNull()
    const ent = await user.from('entries').insert({ transaction_id: tx.data!.id, account_id: otherAcc, amount_clp: 1 })
    expect(ent.error).not.toBeNull()
  })

  test('importe de transacción <= 0 rechazado', async () => {
    for (const amount_clp of [0, -5]) {
      const r = await user.from('transactions').insert({ kind: 'income', occurred_at: '2026-12-01', amount_clp })
      expect(r.error).not.toBeNull()
    }
  })

  test('AAL1: INSERT en transactions y entries denegado por RLS', async () => {
    const tx = await aal1.from('transactions').insert({ kind: 'income', occurred_at: '2026-12-01', amount_clp: 100 })
    expect(tx.error).not.toBeNull()
    // Una transacción AAL2 válida para probar que entries también se niega en AAL1.
    const ok = await user.from('transactions').insert({ kind: 'income', occurred_at: '2026-12-01', amount_clp: 100 }).select('id').single()
    expect(ok.error).toBeNull()
    const before = await bal(A)
    const ent = await aal1.from('entries').insert({ transaction_id: ok.data!.id, account_id: A, amount_clp: 100 })
    expect(ent.error).not.toBeNull()
    expect(await bal(A)).toBe(before)
  })

  test('anon: sin acceso a transactions/entries', async () => {
    const anon = createClient(url!, anonKey!, opts)
    for (const t of ['transactions', 'entries']) {
      const { error } = await anon.from(t).select('*')
      expect(error?.code).toBe('42501')
    }
  })
})
