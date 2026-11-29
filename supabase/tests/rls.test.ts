import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, test, beforeAll, afterAll } from 'vitest'

// Integración contra Supabase local (`npx supabase start`). Usa SUPABASE_URL,
// SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY (ver `npx supabase status`).
const url = process.env.SUPABASE_URL
const anonKey = process.env.SUPABASE_ANON_KEY
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

async function stackReachable(): Promise<boolean> {
  if (!url || !anonKey || !serviceKey) return false
  try {
    const res = await fetch(`${url}/auth/v1/health`, {
      headers: { apikey: anonKey },
      signal: AbortSignal.timeout(2000),
    })
    return res.ok
  } catch {
    return false
  }
}

const reachable = await stackReachable()
// TODO: se omite si no hay stack local (Docker apagado). Ejecutar tras `npx supabase start`.
const suite = reachable ? describe : describe.skip

suite('RLS deny-by-default / owner-only', () => {
  const opts = { auth: { persistSession: false, autoRefreshToken: false } }
  // Se crean en beforeAll: con describe.skip el cuerpo igual se evalúa sin claves.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let admin: SupabaseClient<any>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let anon: SupabaseClient<any>
  const users: { id: string; email: string }[] = []
  const password = `pw-${crypto.randomUUID()}`

  async function signedIn(email: string) {
    const c = createClient(url!, anonKey!, opts)
    const { error } = await c.auth.signInWithPassword({ email, password })
    expect(error).toBeNull()
    return c
  }

  beforeAll(async () => {
    admin = createClient(url!, serviceKey!, opts)
    anon = createClient(url!, anonKey!, opts)
    for (const tag of ['a', 'b']) {
      const email = `rls-${tag}-${crypto.randomUUID()}@test.local`
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
      expect(error).toBeNull()
      users.push({ id: data.user!.id, email })
      const ins = await admin
        .from('accounts')
        .insert({ owner_id: data.user!.id, name: `acc-${tag}`, type: 'checking', balance_clp: 1000 })
      expect(ins.error).toBeNull()
    }
  })

  afterAll(async () => {
    for (const u of users) await admin.auth.admin.deleteUser(u.id)
  })

  test('un cliente anónimo no lee accounts (RLS deny)', async () => {
    const { data } = await anon.from('accounts').select('*')
    expect(data ?? []).toHaveLength(0)
  })

  test('un cliente anónimo no puede insertar', async () => {
    const { error } = await anon
      .from('accounts')
      .insert({ owner_id: users[0].id, name: 'x', type: 'cash' })
    expect(error).not.toBeNull()
  })

  test('el dueño solo ve sus propias filas', async () => {
    const a = await signedIn(users[0].email)
    const { data } = await a.from('accounts').select('*')
    expect(data).toHaveLength(1)
    expect(data![0].owner_id).toBe(users[0].id)
  })

  test('el dueño no puede insertar filas de otro owner_id', async () => {
    const a = await signedIn(users[0].email)
    const { error } = await a
      .from('accounts')
      .insert({ owner_id: users[1].id, name: 'forged', type: 'cash' })
    expect(error).not.toBeNull()
  })

  test('el dueño no puede modificar filas ajenas', async () => {
    const a = await signedIn(users[0].email)
    const { data } = await a
      .from('accounts')
      .update({ name: 'hacked' })
      .eq('owner_id', users[1].id)
      .select()
    expect(data ?? []).toHaveLength(0)
  })
})
