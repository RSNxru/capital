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

const transferSchema = z
  .object({
    amountClp: amountSchema,
    fromAccountId: z.string().uuid(),
    toAccountId: z.string().uuid(),
    occurredAt: dateSchema,
    description: descriptionSchema,
    idempotencyKey: idempotencyKeySchema,
  })
  .refine((v) => v.fromAccountId !== v.toAccountId, {
    message: 'Las cuentas de origen y destino deben ser distintas',
    path: ['toAccountId'],
  })
export type TransferInput = z.input<typeof transferSchema>

/** Transferencia: dos entries (-origen, +destino) que suman 0, kind='transfer'. */
export async function recordTransfer(input: TransferInput): Promise<Movement> {
  const v = transferSchema.parse(input)
  await requireAAL2()
  const supabase = await createServerClient()
  const { data, error } = await supabase.rpc('record_transfer', {
    p_amount_clp: v.amountClp,
    p_from_account_id: v.fromAccountId,
    p_to_account_id: v.toAccountId,
    p_occurred_at: v.occurredAt,
    p_description: v.description ?? null,
    p_idempotency_key: v.idempotencyKey ?? null,
  })
  if (error) rpcFailure(error)
  return toMovement(data)
}
