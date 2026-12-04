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
  test('Categorías: el stack local de Supabase debe estar disponible', () => {
    throw new Error('Stack Supabase inalcanzable y CI/REQUIRE_RLS_TESTS está activo: las pruebas de categorías NO pueden omitirse.')
  })
} else if (!reachable) {
  console.warn('\n[CATEGORIES] ADVERTENCIA: stack Supabase local no disponible; pruebas de categorías OMITIDAS.\n')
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


suite('Servicio de categorías (en vivo)', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let admin: SupabaseClient<any>, aal2: SupabaseClient<any>
  let ownerId = '', otherId = ''

  beforeAll(async () => {
    admin = createClient(url!, serviceKey!, opts)
    const password = `pw-${crypto.randomUUID()}`
    const mk = async () => {
      const email = `cat-${crypto.randomUUID()}@test.local`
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

  // Las pruebas corren en orden: la siembra exige un dueño SIN categorías, así que va primero.
  test('seedDefaultCategories: inserta el set es-CL una vez y es no-op si ya hay categorías', async () => {
    const { seedDefaultCategories, listCategories, DEFAULT_CATEGORIES } = await import('./categories')
    expect(await seedDefaultCategories()).toEqual({ inserted: DEFAULT_CATEGORIES.length })
    const all = await listCategories()
    expect(all).toHaveLength(13)
    expect(all.filter((c) => c.kind === 'income').map((c) => c.name)).toEqual(['Honorarios', 'Inversiones', 'Otros ingresos', 'Sueldo'])
    expect(all.filter((c) => c.kind === 'expense').map((c) => c.name)).toContain('Alimentación')
    expect(await seedDefaultCategories()).toEqual({ inserted: 0 })
    expect(await listCategories()).toHaveLength(13)
  })

  test('createCategory valida y guarda; listCategories filtra por tipo y ordena', async () => {
    const { createCategory, listCategories } = await import('./categories')
    const c = await createCategory({ name: '  Mascotas ', kind: 'expense', monthlyBudgetClp: 40_000 })
    expect([c.name, c.kind, c.monthlyBudgetClp]).toEqual(['Mascotas', 'expense', 40_000])
    const n = await createCategory({ name: 'Rifa', kind: 'income' })
    expect(n.monthlyBudgetClp).toBeNull()
    const inc = await listCategories({ kind: 'income' })
    expect(inc.every((x) => x.kind === 'income')).toBe(true)
    expect(inc.map((x) => x.id)).toContain(n.id)
    const all = await listCategories()
    const firstExpense = all.findIndex((x) => x.kind === 'expense')
    expect(all.slice(0, firstExpense).every((x) => x.kind === 'income')).toBe(true)
    await expect(createCategory({ name: '', kind: 'expense' })).rejects.toThrow()
    await expect(createCategory({ name: 'x', kind: 'otro' as never })).rejects.toThrow()
    await expect(createCategory({ name: 'x', kind: 'expense', monthlyBudgetClp: -1 })).rejects.toThrow()
    await expect(createCategory({ name: 'x', kind: 'expense', monthlyBudgetClp: 1.5 })).rejects.toThrow()
  })

  test('updateCategory cambia nombre/presupuesto; no el tipo', async () => {
    const { createCategory, updateCategory } = await import('./categories')
    const c = await createCategory({ name: 'Vieja', kind: 'expense', monthlyBudgetClp: 10_000 })
    const u = await updateCategory(c.id, { name: 'Nueva', monthlyBudgetClp: 25_000 })
    expect([u.name, u.kind, u.monthlyBudgetClp]).toEqual(['Nueva', 'expense', 25_000])
    const renamed = await updateCategory(c.id, { name: 'Solo nombre' })
    expect([renamed.name, renamed.monthlyBudgetClp]).toEqual(['Solo nombre', 25_000])
    const undef = await updateCategory(c.id, { name: 'Otra vez', monthlyBudgetClp: undefined })
    expect(undef.monthlyBudgetClp).toBe(25_000)
    expect((await updateCategory(c.id, { monthlyBudgetClp: null })).monthlyBudgetClp).toBeNull()
    await expect(updateCategory(c.id, { kind: 'income' } as never)).rejects.toThrow()
    await expect(updateCategory(c.id, {})).rejects.toThrow(/cambios/)
  })

  test('deleteCategory: bloqueada con movimientos, permitida si no se usa', async () => {
    const { createCategory, deleteCategory, listCategories, CategoryError } = await import('./categories')
    const { createAccount } = await import('./accounts')
    const { recordExpense } = await import('./index')
    const acc = await createAccount({ name: 'Cta', type: 'checking', openingBalanceClp: 10_000 })
    const used = await createCategory({ name: 'En uso', kind: 'expense' })
    await recordExpense({ amountClp: 500, accountId: acc.id, categoryId: used.id, occurredAt: '2026-11-10', idempotencyKey: `key-${crypto.randomUUID()}` })
    await expect(deleteCategory(used.id)).rejects.toBeInstanceOf(CategoryError)
    await expect(deleteCategory(used.id)).rejects.toThrow(/movimientos asociados/)
    expect((await listCategories()).map((x) => x.id)).toContain(used.id)

    const free = await createCategory({ name: 'Libre', kind: 'income' })
    await deleteCategory(free.id)
    expect((await listCategories()).map((x) => x.id)).not.toContain(free.id)
    await expect(deleteCategory(free.id)).rejects.toThrow(/no existe/)
  })

  test('aislamiento: no se ven ni modifican categorías ajenas', async () => {
    const { listCategories, updateCategory, deleteCategory } = await import('./categories')
    const { data } = await admin.from('categories').insert({ owner_id: otherId, name: 'Ajena', kind: 'expense' }).select('id').single()
    const id = data!.id as string
    expect((await listCategories()).map((x) => x.id)).not.toContain(id)
    await expect(updateCategory(id, { name: 'hack' })).rejects.toThrow()
    await expect(deleteCategory(id)).rejects.toThrow()
    const { data: still } = await admin.from('categories').select('name').eq('id', id).single()
    expect(still).toEqual({ name: 'Ajena' })
  })
})
