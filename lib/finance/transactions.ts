import 'server-only'
import { z } from 'zod'
import { requireAAL2 } from '@/lib/auth/guards'
import { createServerClient } from '@/lib/db/client'
import {
  amountSchema,
  dateSchema,
  descriptionSchema,
  idempotencyKeySchema,
  LedgerError,
  rpcFailure,
  toMovement,
  type Movement,
} from './ledger'

const movementSchema = z.object({
  amountClp: amountSchema,
  accountId: z.string().uuid(),
  categoryId: z.string().uuid().nullish(),
  occurredAt: dateSchema,
  description: descriptionSchema,
  idempotencyKey: idempotencyKeySchema,
})
export type MovementInput = z.input<typeof movementSchema>

async function record(kind: 'income' | 'expense', input: MovementInput): Promise<Movement> {
  const v = movementSchema.parse(input)
  await requireAAL2()
  const supabase = await createServerClient()
  const { data, error } = await supabase.rpc('record_movement', {
    p_kind: kind,
    p_amount_clp: v.amountClp,
    p_account_id: v.accountId,
    p_category_id: v.categoryId ?? null,
    p_occurred_at: v.occurredAt,
    p_description: v.description ?? null,
    p_idempotency_key: v.idempotencyKey ?? null,
  })
  if (error) rpcFailure(error)
  return toMovement(data)
}

/** Ingreso: una entry +amount. Idempotente por `idempotencyKey`. */
export const recordIncome = (input: MovementInput) => record('income', input)
/** Gasto: una entry -amount. Idempotente por `idempotencyKey`. */
export const recordExpense = (input: MovementInput) => record('expense', input)

const idSchema = z.string().uuid()
const editSchema = movementSchema.omit({ idempotencyKey: true })
export type EditMovementInput = z.input<typeof editSchema> & { kind: 'income' | 'expense' }

/**
 * Edita un ingreso/gasto (monto, cuenta, categoría, fecha, descripción, tipo) en UNA transacción SQL:
 * borra el original y lo recrea por record_movement. Devuelve el movimiento nuevo (id distinto).
 */
export async function editMovement(id: string, input: EditMovementInput): Promise<Movement> {
  const txId = idSchema.parse(id)
  const kind = z.enum(['income', 'expense']).parse(input.kind)
  const v = editSchema.parse(input)
  await requireAAL2()
  const supabase = await createServerClient()
  const { data, error } = await supabase.rpc('edit_movement', {
    p_transaction_id: txId,
    p_kind: kind,
    p_amount_clp: v.amountClp,
    p_account_id: v.accountId,
    p_category_id: v.categoryId ?? null,
    p_occurred_at: v.occurredAt,
    p_description: v.description ?? null,
  })
  if (error) rpcFailure(error)
  return toMovement(data)
}

/** Elimina un movimiento (sus entries caen en cascada y el saldo se ajusta). La política DELETE exige AAL2. */
export async function deleteMovement(id: string): Promise<void> {
  const txId = idSchema.parse(id)
  await requireAAL2()
  const supabase = await createServerClient()
  const { data, error } = await supabase.from('transactions').delete().eq('id', txId).select('id')
  if (error) rpcFailure(error)
  if (!data || data.length === 0) throw new LedgerError('El movimiento no existe')
}
