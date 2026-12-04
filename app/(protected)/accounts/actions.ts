'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import {
  AccountError,
  archiveAccount,
  createAccount,
  deleteAccount,
  unarchiveAccount,
  updateAccount,
} from '@/lib/finance/accounts'

export type AccountActionState = { ok: true } | { ok: false; error: string; fieldErrors?: Record<string, string> }

function fail(e: unknown): AccountActionState {
  if (e instanceof z.ZodError) {
    const fieldErrors: Record<string, string> = {}
    for (const i of e.issues) {
      const k = String(i.path[0] ?? '')
      if (k && !(k in fieldErrors)) fieldErrors[k] = i.message
    }
    return { ok: false, error: e.issues[0]?.message ?? 'Datos inválidos', fieldErrors }
  }
  if (e instanceof AccountError) return { ok: false, error: e.message }
  // requireAAL2 redirige (lanza NEXT_REDIRECT): se propaga tal cual.
  throw e
}

async function run(fn: () => Promise<unknown>): Promise<AccountActionState> {
  try {
    await fn()
  } catch (e) {
    return fail(e)
  }
  revalidatePath('/accounts')
  return { ok: true }
}

export async function createAccountAction(input: {
  name: string
  type: string
  openingBalanceClp: number
  institution?: string
}): Promise<AccountActionState> {
  // El tipo se valida en el servicio (enum Zod); aquí solo se pasa tal cual.
  return run(() => createAccount(input as Parameters<typeof createAccount>[0]))
}

export async function updateAccountAction(
  id: string,
  patch: { name: string; type: string; institution?: string },
): Promise<AccountActionState> {
  return run(() => updateAccount(id, { ...(patch as Parameters<typeof updateAccount>[1]), institution: patch.institution ?? null }))
}

export const archiveAccountAction = async (id: string) => run(() => archiveAccount(id))
export const unarchiveAccountAction = async (id: string) => run(() => unarchiveAccount(id))
export const deleteAccountAction = async (id: string) => run(() => deleteAccount(id))
