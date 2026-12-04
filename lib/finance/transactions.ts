import 'server-only'
import { z } from 'zod'
import { requireAAL2 } from '@/lib/auth/guards'
import { createServerClient } from '@/lib/db/client'
import {
  amountSchema,
  dateSchema,
  descriptionSchema,
  idempotencyKeySchema,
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
