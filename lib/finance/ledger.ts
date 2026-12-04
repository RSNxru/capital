import 'server-only'
import { z } from 'zod'
import '@/lib/forms/zod-es'
import { createServerClient } from '@/lib/db/client'

// Servicio de dinero: CLP entero (BIGINT), nunca float. Escrituras SOLO vía RPC atómica
// (record_movement / record_transfer); lecturas por RLS con el JWT del usuario.

export type MovementKind = 'income' | 'expense' | 'transfer'

export interface Movement {
  id: string
  kind: MovementKind
  occurredAt: string // YYYY-MM-DD
  description: string | null
  categoryId: string | null
  amountClp: number // siempre > 0; el signo vive en las entries
  idempotencyKey: string | null
}

export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (AAAA-MM-DD)')
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`)
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
  }, 'Fecha inválida')

export const amountSchema = z
  .number()
  .int('El importe debe ser un entero en pesos')
  .positive('El importe debe ser mayor que cero')
  .max(Number.MAX_SAFE_INTEGER)

export const idempotencyKeySchema = z.string().min(8).max(128).optional()

export const descriptionSchema = z.string().trim().max(200).nullish()

type TxRow = {
  id: string
  kind: MovementKind
  occurred_at: string
  description: string | null
  category_id: string | null
  amount_clp: number | string
  idempotency_key: string | null
}

export function toMovement(r: TxRow): Movement {
  return {
    id: r.id,
    kind: r.kind,
    occurredAt: r.occurred_at,
    description: r.description,
    categoryId: r.category_id,
    amountClp: Number(r.amount_clp),
    idempotencyKey: r.idempotency_key,
  }
}

export class LedgerError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message)
    this.name = 'LedgerError'
  }
}

export function rpcFailure(error: { message: string; code?: string }): never {
  throw new LedgerError(error.message, error.code)
}

// ---- Lecturas -------------------------------------------------------------------------------

const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mes inválido (AAAA-MM)')

function monthBounds(from: string, to: string) {
  const [ty, tm] = to.split('-').map(Number)
  const end = tm === 12 ? `${ty + 1}-01-01` : `${ty}-${String(tm + 1).padStart(2, '0')}-01`
  return { start: `${from}-01`, endExclusive: end }
}

const filterSchema = z.object({
  month: monthSchema.optional(),
  categoryId: z.string().uuid().optional(),
  accountId: z.string().uuid().optional(),
  limit: z.number().int().min(1).max(500).default(100),
})
export type MovementFilter = z.input<typeof filterSchema>

export interface MovementEntry {
  accountId: string
  accountName: string | null
  amountClp: number // con signo
}
export interface MovementRow extends Movement {
  categoryName: string | null
  entries: MovementEntry[]
}

/** Nota: con `accountId` cada movimiento trae SOLO la pata de esa cuenta (en una transferencia, su propia entry).
 *  Movimientos del dueño (RLS), más recientes primero, con nombres de categoría y cuenta. */
export async function listMovements(filter: MovementFilter = {}): Promise<MovementRow[]> {
  const f = filterSchema.parse(filter)
  const supabase = await createServerClient()
  let q = supabase
    .from('transactions')
    .select(
      `id, kind, occurred_at, description, category_id, amount_clp, idempotency_key,
       category:categories(name),
       entries${f.accountId ? '!inner' : ''}(account_id, amount_clp, account:accounts(name))`,
    )
    .order('occurred_at', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(f.limit)
  if (f.month) {
    const { start, endExclusive } = monthBounds(f.month, f.month)
    q = q.gte('occurred_at', start).lt('occurred_at', endExclusive)
  }
  if (f.categoryId) q = q.eq('category_id', f.categoryId)
  if (f.accountId) q = q.eq('entries.account_id', f.accountId)
  const { data, error } = await q
  if (error) rpcFailure(error)
  type Raw = TxRow & {
    category: { name: string } | null
    entries: { account_id: string; amount_clp: number | string; account: { name: string } | null }[]
  }
  return ((data ?? []) as unknown as Raw[]).map((r) => ({
    ...toMovement(r),
    categoryName: r.category?.name ?? null,
    entries: r.entries.map((e) => ({
      accountId: e.account_id,
      accountName: e.account?.name ?? null,
      amountClp: Number(e.amount_clp),
    })),
  }))
}

export interface MonthFlow {
  month: string // YYYY-MM
  incomeClp: number
  expenseClp: number // positivo
  netClp: number
}

const rangeSchema = z
  .object({ from: monthSchema, to: monthSchema })
  .refine((r) => r.from <= r.to, 'Rango inválido')

/** Ingresos vs gastos por mes (inclusive), EXCLUYENDO transferencias. Meses sin datos en 0. */
export async function monthlyFlow(range: { from: string; to: string }): Promise<MonthFlow[]> {
  const r = rangeSchema.parse(range)
  const { start, endExclusive } = monthBounds(r.from, r.to)
  const supabase = await createServerClient()
  const { data, error } = await supabase.rpc('monthly_flow', { p_from: start, p_to: endExclusive })
  if (error) rpcFailure(error)

  const byMonth = new Map<string, MonthFlow>()
  let [y, m] = r.from.split('-').map(Number)
  const [ty, tm] = r.to.split('-').map(Number)
  while (y < ty || (y === ty && m <= tm)) {
    const key = `${y}-${String(m).padStart(2, '0')}`
    byMonth.set(key, { month: key, incomeClp: 0, expenseClp: 0, netClp: 0 })
    if (m === 12) [y, m] = [y + 1, 1]
    else m += 1
  }
  for (const row of data ?? []) {
    const flow = byMonth.get(String(row.month).slice(0, 7))
    if (!flow) continue
    flow.incomeClp = Number(row.income_clp)
    flow.expenseClp = Number(row.expense_clp)
    flow.netClp = flow.incomeClp - flow.expenseClp
  }
  return [...byMonth.values()]
}

/** Patrimonio neto: Σ accounts.balance_clp de las cuentas ACTIVAS del dueño (coincide con el panel de Cuentas). Las transferencias no lo alteran. */
export async function netWorth(): Promise<number> {
  const supabase = await createServerClient()
  const { data, error } = await supabase.from('accounts').select('balance_clp').is('archived_at', null)
  if (error) rpcFailure(error)
  return (data ?? []).reduce((s, a) => s + Number(a.balance_clp), 0)
}
