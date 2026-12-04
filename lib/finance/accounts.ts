import 'server-only'
import { z } from 'zod'
import '@/lib/forms/zod-es'
import { requireAAL2 } from '@/lib/auth/guards'
import { createServerClient } from '@/lib/db/client'
import { ACCOUNT_TYPES, type AccountType } from './account-types'

// Cuentas del dueño. CLP entero (BIGINT). `balance_clp` lo deriva SIEMPRE el trigger de la base
// (opening_balance_clp + Σ entries): este servicio jamás lo escribe.

export { ACCOUNT_TYPES, ACCOUNT_TYPE_LABELS, type AccountType } from './account-types'

export interface Account {
  id: string
  name: string
  type: AccountType
  institution: string | null
  openingBalanceClp: number
  balanceClp: number
  archivedAt: string | null
  createdAt: string
}

export class AccountError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message)
    this.name = 'AccountError'
  }
}

const nameSchema = z.string().trim().min(1, 'Escribe un nombre para la cuenta').max(80, 'El nombre admite hasta 80 caracteres')
const institutionSchema = z
  .string()
  .trim()
  .max(80, 'La institución admite hasta 80 caracteres')
  .nullish()
  .transform((v) => (v ? v : null))
const typeSchema = z.enum(ACCOUNT_TYPES, { message: 'Elige un tipo de cuenta válido' })
const openingSchema = z
  .number()
  .int('El saldo inicial debe ser un entero en pesos')
  .refine(Number.isSafeInteger, 'El saldo inicial está fuera de rango')

const createSchema = z.object({
  name: nameSchema,
  type: typeSchema,
  openingBalanceClp: openingSchema.default(0),
  institution: institutionSchema,
})
export type CreateAccountInput = z.input<typeof createSchema>

const patchSchema = z
  .object({ name: nameSchema, type: typeSchema, institution: institutionSchema })
  .partial()
  .strict()
export type UpdateAccountPatch = z.input<typeof patchSchema>

const idSchema = z.string().uuid()

type Row = {
  id: string
  name: string
  type: AccountType
  institution: string | null
  opening_balance_clp: number | string
  balance_clp: number | string
  archived_at: string | null
  created_at: string
}
const COLUMNS = 'id, name, type, institution, opening_balance_clp, balance_clp, archived_at, created_at'

function toAccount(r: Row): Account {
  return {
    id: r.id,
    name: r.name,
    type: r.type,
    institution: r.institution,
    openingBalanceClp: Number(r.opening_balance_clp),
    balanceClp: Number(r.balance_clp),
    archivedAt: r.archived_at,
    createdAt: r.created_at,
  }
}

const PG_MESSAGES: Record<string, string> = {
  '23505': 'Ya existe una cuenta con esos datos.',
  '23503': 'No se puede completar: la cuenta tiene movimientos asociados.',
  '23514': 'Alguno de los datos no es válido.',
  '22001': 'Alguno de los textos es demasiado largo.',
  '42501': 'No tienes permiso para realizar esta operación.',
}

/** Nunca expone mensajes crudos de la base (en inglés / nombres de constraints) a la UI. */
function fail(error: { message: string; code?: string }): never {
  throw new AccountError(PG_MESSAGES[error.code ?? ''] ?? 'No se pudo completar la operación.', error.code)
}

/** Cuentas del dueño (RLS), por nombre. Excluye archivadas salvo `includeArchived`. */
export async function listAccounts(opts: { includeArchived?: boolean } = {}): Promise<Account[]> {
  await requireAAL2()
  const supabase = await createServerClient()
  let q = supabase.from('accounts').select(COLUMNS).order('name', { ascending: true }).order('created_at', { ascending: true })
  if (!opts.includeArchived) q = q.is('archived_at', null)
  const { data, error } = await q
  if (error) fail(error)
  return ((data ?? []) as Row[]).map(toAccount)
}

/** Crea una cuenta con saldo inicial; el saldo vigente lo calcula la base. */
export async function createAccount(input: CreateAccountInput): Promise<Account> {
  await requireAAL2()
  const v = createSchema.parse(input)
  const supabase = await createServerClient()
  const { data, error } = await supabase
    .from('accounts')
    .insert({ name: v.name, type: v.type, opening_balance_clp: v.openingBalanceClp, institution: v.institution })
    .select(COLUMNS)
    .single()
  if (error) fail(error)
  return toAccount(data as Row)
}

/** Edita nombre/tipo/institución. NO el saldo. */
export async function updateAccount(id: string, patch: UpdateAccountPatch): Promise<Account> {
  await requireAAL2()
  const accountId = idSchema.parse(id)
  const v = patchSchema.parse(patch)
  const update: Record<string, unknown> = {}
  if (v.name !== undefined) update.name = v.name
  if (v.type !== undefined) update.type = v.type
  if ('institution' in patch) update.institution = v.institution ?? null
  if (Object.keys(update).length === 0) throw new AccountError('No hay cambios que guardar')
  const supabase = await createServerClient()
  const { data, error } = await supabase.from('accounts').update(update).eq('id', accountId).select(COLUMNS).maybeSingle()
  if (error) fail(error)
  if (!data) throw new AccountError('La cuenta no existe')
  return toAccount(data as Row)
}

async function setArchived(id: string, archived: boolean): Promise<Account> {
  await requireAAL2()
  const accountId = idSchema.parse(id)
  const supabase = await createServerClient()
  const { data, error } = await supabase
    .from('accounts')
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq('id', accountId)
    .select(COLUMNS)
    .maybeSingle()
  if (error) fail(error)
  if (!data) throw new AccountError('La cuenta no existe')
  return toAccount(data as Row)
}

export const archiveAccount = (id: string) => setArchived(id, true)
export const unarchiveAccount = (id: string) => setArchived(id, false)

/** Borrado definitivo SOLO si la cuenta no tiene movimientos; si no, hay que archivarla. */
export async function deleteAccount(id: string): Promise<void> {
  await requireAAL2()
  const accountId = idSchema.parse(id)
  const supabase = await createServerClient()
  const blocked = new AccountError('No se puede eliminar una cuenta con movimientos. Archívala para ocultarla.', 'HAS_ENTRIES')
  const { count, error: cErr } = await supabase.from('entries').select('id', { count: 'exact', head: true }).eq('account_id', accountId)
  if (cErr) fail(cErr)
  if ((count ?? 0) > 0) throw blocked
  const { data, error } = await supabase.from('accounts').delete().eq('id', accountId).select('id')
  if (error) {
    // Carrera: un movimiento llegó entre el conteo y el borrado (FK sin cascade).
    if (error.code === '23503') throw blocked
    fail(error)
  }
  if (!data || data.length === 0) throw new AccountError('La cuenta no existe')
}
