import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, test, beforeAll, afterAll } from 'vitest'

// Integración contra Supabase local (`npx supabase start`). Usa SUPABASE_URL,
// SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY (ver `npx supabase status`).
const url = process.env.SUPABASE_URL
const anonKey = process.env.SUPABASE_ANON_KEY
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const required = Boolean(process.env.CI || process.env.REQUIRE_RLS_TESTS)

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

if (!reachable && required) {
  // En CI / REQUIRE_RLS_TESTS nunca se permite un verde sin probar la frontera RLS.
  test('RLS: el stack local de Supabase debe estar disponible', () => {
    throw new Error(
      'Stack Supabase inalcanzable (o faltan SUPABASE_URL/ANON_KEY/SERVICE_ROLE_KEY) y CI/REQUIRE_RLS_TESTS está activo: las pruebas RLS NO pueden omitirse.',
    )
  })
} else if (!reachable) {
  console.warn(
    '\n[RLS] ADVERTENCIA: stack Supabase local no disponible; pruebas RLS OMITIDAS. Ejecuta `npx supabase start` y exporta las claves.\n',
  )
}

type Row = Record<string, unknown>
interface TableSpec {
  table: string
  key: string // columna que identifica la fila
  make: (owner: string, tag: string) => Row
  change: Row // actualización de prueba
  changedCol: string
  appendOnly?: boolean
}

const specs: TableSpec[] = [
  { table: 'owner_profile', key: 'owner_id', make: (o, t) => ({ owner_id: o, display_name: `n-${t}` }), change: { display_name: 'hacked' }, changedCol: 'display_name' },
  { table: 'accounts', key: 'id', make: (o, t) => ({ owner_id: o, name: `a-${t}`, type: 'checking', balance_clp: 1000 }), change: { name: 'hacked' }, changedCol: 'name' },
  { table: 'categories', key: 'id', make: (o, t) => ({ owner_id: o, name: `c-${t}`, kind: 'expense' }), change: { name: 'hacked' }, changedCol: 'name' },
  { table: 'audit_log', key: 'id', make: (o, t) => ({ owner_id: o, action: `act-${t}` }), change: { action: 'hacked' }, changedCol: 'action', appendOnly: true },
]

const opts = { auth: { persistSession: false, autoRefreshToken: false } }
const suite = reachable ? describe : describe.skip

suite.each(specs)('RLS $table', (spec) => {
  const { table, key, make, change, changedCol } = spec
  // Se crean en beforeAll: con describe.skip el cuerpo igual se evalúa sin claves.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let admin: SupabaseClient<any>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let anon: SupabaseClient<any>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const clients: SupabaseClient<any>[] = []
  const users: { id: string; email: string }[] = []
  const rows: Row[] = []
  const password = `pw-${crypto.randomUUID()}`

  beforeAll(async () => {
    admin = createClient(url!, serviceKey!, opts)
    anon = createClient(url!, anonKey!, opts)
    for (const tag of ['a', 'b']) {
      const email = `rls-${table}-${tag}-${crypto.randomUUID()}@test.local`
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
      expect(error).toBeNull()
      users.push({ id: data.user!.id, email })
      const ins = await admin.from(table).insert(make(data.user!.id, tag)).select().single()
      expect(ins.error).toBeNull()
      rows.push(ins.data as Row)
      const c = createClient(url!, anonKey!, opts)
      const { error: se } = await c.auth.signInWithPassword({ email, password })
      expect(se).toBeNull()
      clients.push(c)
    }
  })

  afterAll(async () => {
    for (const u of users) await admin.auth.admin.deleteUser(u.id)
  })

  const victimUnchanged = async () => {
    const { data, error } = await admin.from(table).select('*').eq(key, rows[1][key] as string).single()
    expect(error).toBeNull()
    expect(data![changedCol]).toBe(rows[1][changedCol])
  }

  test('anon: lectura denegada con error real de permisos', async () => {
    const { data, error } = await anon.from(table).select('*')
    expect(error).not.toBeNull()
    expect(error!.code).toBe('42501') // permission denied
    expect(data ?? []).toHaveLength(0)
  })

  test('anon: insert denegado', async () => {
    const { error } = await anon.from(table).insert(make(users[0].id, 'anon'))
    expect(error).not.toBeNull()
  })

  test('dueño solo ve sus propias filas', async () => {
    const { data, error } = await clients[0].from(table).select('*')
    expect(error).toBeNull()
    expect(data).toHaveLength(1)
    expect(data![0].owner_id).toBe(users[0].id)
  })

  test('SELECT por id de fila ajena no devuelve nada', async () => {
    const { data, error } = await clients[0].from(table).select('*').eq(key, rows[1][key] as string)
    expect(error).toBeNull()
    expect(data).toHaveLength(0)
  })

  test('INSERT con owner_id ajeno denegado', async () => {
    const { error } = await clients[0].from(table).insert(make(users[1].id, 'forged'))
    expect(error).not.toBeNull()
  })

  test('UPDATE ajeno afecta 0 filas y la víctima queda intacta', async () => {
    const { data } = await clients[0].from(table).update(change).eq(key, rows[1][key] as string).select()
    expect(data ?? []).toHaveLength(0)
    await victimUnchanged()
  })

  test('DELETE ajeno afecta 0 filas y la víctima sigue existiendo', async () => {
    const { data } = await clients[0].from(table).delete().eq(key, rows[1][key] as string).select()
    expect(data ?? []).toHaveLength(0)
    await victimUnchanged()
  })

  if (spec.appendOnly) {
    test('append-only: UPDATE y DELETE propios denegados', async () => {
      const upd = await clients[0].from(table).update(change).eq(key, rows[0][key] as string).select()
      expect(upd.error).not.toBeNull()
      const del = await clients[0].from(table).delete().eq(key, rows[0][key] as string).select()
      expect(del.error).not.toBeNull()
      const { data } = await admin.from(table).select('*').eq(key, rows[0][key] as string).single()
      expect(data![changedCol]).toBe(rows[0][changedCol])
    })
  }
})
