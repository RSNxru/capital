'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { deleteMovement, editMovement, recordExpense, recordIncome } from '@/lib/finance/transactions'
import { recordTransfer } from '@/lib/finance/transfers'
import { LedgerError } from '@/lib/finance/ledger'

export type MovementActionState = { ok: true } | { ok: false; error: string; fieldErrors?: Record<string, string> }

export type MovementPayload = {
  kind: 'income' | 'expense'
  accountId: string
  categoryId: string | null
  amountClp: number
  occurredAt: string
  description: string | null
  idempotencyKey?: string
}

// Mensajes de la base/RPC (en inglés) -> es-CL. Nunca se expone el texto crudo.
function ledgerMessage(e: LedgerError): string {
  const m = e.message
  if (m.includes('category kind')) return 'La categoría no corresponde al tipo de movimiento (ingreso o gasto).'
  if (m.includes('category not found')) return 'La categoría no existe.'
  if (m.includes('account not found')) return 'La cuenta no existe.'
  if (m.includes('transaction not found') || m.includes('El movimiento no existe')) return 'El movimiento no existe.'
  if (m.includes('only income/expense')) return 'Solo se pueden editar ingresos y gastos.'
  if (m.includes('transfer needs two different')) return 'La cuenta de origen y la de destino deben ser distintas.'
  if (m.includes('description too long')) return 'La descripción admite hasta 200 caracteres.'
  if (m.includes('amount')) return 'El importe debe ser un entero mayor que cero.'
  if (m.includes('idempotency')) return 'Este movimiento ya se registró con otros datos. Recarga la página.'
  if (e.code === '42501') return 'No tienes permiso para realizar esta operación (se requiere verificación en dos pasos).'
  return 'No se pudo completar la operación.'
}

function fail(e: unknown): MovementActionState {
  if (e instanceof z.ZodError) {
    const fieldErrors: Record<string, string> = {}
    for (const i of e.issues) {
      const k = String(i.path[0] ?? '')
      if (k && !(k in fieldErrors)) fieldErrors[k] = i.message
    }
    return { ok: false, error: e.issues[0]?.message ?? 'Datos inválidos', fieldErrors }
  }
  if (e instanceof LedgerError) return { ok: false, error: ledgerMessage(e) }
  // requireAAL2 redirige (lanza NEXT_REDIRECT): se propaga tal cual.
  throw e
}

async function run(fn: () => Promise<unknown>): Promise<MovementActionState> {
  try {
    await fn()
  } catch (e) {
    return fail(e)
  }
  revalidatePath('/transactions')
  revalidatePath('/accounts')
  return { ok: true }
}

export async function recordMovementAction(p: MovementPayload): Promise<MovementActionState> {
  const fn = p.kind === 'income' ? recordIncome : recordExpense
  return run(() =>
    fn({
      amountClp: p.amountClp,
      accountId: p.accountId,
      categoryId: p.categoryId,
      occurredAt: p.occurredAt,
      description: p.description,
      idempotencyKey: p.idempotencyKey,
    }),
  )
}

export type TransferPayload = {
  fromAccountId: string
  toAccountId: string
  amountClp: number
  occurredAt: string
  description: string | null
  idempotencyKey?: string
}

export async function recordTransferAction(p: TransferPayload): Promise<MovementActionState> {
  // Defensa en el servidor además de la validación del formulario y del RPC.
  if (p.fromAccountId === p.toAccountId) return { ok: false, error: 'La cuenta de origen y la de destino deben ser distintas.' }
  return run(() => recordTransfer(p))
}

export async function editMovementAction(id: string, p: MovementPayload): Promise<MovementActionState> {
  return run(() =>
    editMovement(id, {
      kind: p.kind,
      amountClp: p.amountClp,
      accountId: p.accountId,
      categoryId: p.categoryId,
      occurredAt: p.occurredAt,
      description: p.description,
    }),
  )
}

export const deleteMovementAction = async (id: string) => run(() => deleteMovement(id))
