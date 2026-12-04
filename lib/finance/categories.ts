import 'server-only'
import { z } from 'zod'
import '@/lib/forms/zod-es'
import { requireAAL2 } from '@/lib/auth/guards'
import { createServerClient } from '@/lib/db/client'
import { CATEGORY_KINDS, DEFAULT_CATEGORIES, type CategoryKind } from './category-defaults'

export { CATEGORY_KINDS, CATEGORY_KIND_LABELS, DEFAULT_CATEGORIES, type CategoryKind } from './category-defaults'

// Categorías del dueño (RLS). El `kind` es inmutable tras crear: los movimientos ya registrados
// dependen de él (la RPC de dinero exige que coincida), así que cambiarlo corrompería el historial.

export interface Category {
  id: string
  name: string
  kind: CategoryKind
  monthlyBudgetClp: number | null
  createdAt: string
}

export class CategoryError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message)
    this.name = 'CategoryError'
  }
}

const nameSchema = z.string().trim().min(1, 'Escribe un nombre para la categoría').max(60, 'El nombre admite hasta 60 caracteres')
const kindSchema = z.enum(CATEGORY_KINDS, { message: 'Elige si es ingreso o gasto' })
const budgetSchema = z
  .number()
  .int('El presupuesto debe ser un entero en pesos')
  .min(0, 'El presupuesto no puede ser negativo')
  .refine(Number.isSafeInteger, 'El presupuesto está fuera de rango')
  .nullish()
  .transform((v) => v ?? null)

const createSchema = z.object({ name: nameSchema, kind: kindSchema, monthlyBudgetClp: budgetSchema })
export type CreateCategoryInput = z.input<typeof createSchema>

const patchSchema = z.object({ name: nameSchema, monthlyBudgetClp: budgetSchema }).partial().strict()
export type UpdateCategoryPatch = z.input<typeof patchSchema>

const idSchema = z.string().uuid()

type Row = { id: string; name: string; kind: CategoryKind; monthly_budget_clp: number | string | null; created_at: string }
const COLUMNS = 'id, name, kind, monthly_budget_clp, created_at'

function toCategory(r: Row): Category {
  return {
    id: r.id,
    name: r.name,
    kind: r.kind,
    monthlyBudgetClp: r.monthly_budget_clp === null ? null : Number(r.monthly_budget_clp),
    createdAt: r.created_at,
  }
}

// 23505 es un respaldo: no hay índice único de nombre y la siembra es check-then-insert, así que una
// siembra concurrente es un riesgo aceptado (un solo dueño). Se mantiene el mapeo por si se agrega el índice.
const PG_MESSAGES: Record<string, string> = {
  '23505': 'Ya existe una categoría con esos datos.',
  '23503': 'No se puede completar: la categoría tiene movimientos asociados.',
  '23514': 'Alguno de los datos no es válido.',
  '22001': 'Alguno de los textos es demasiado largo.',
  '42501': 'No tienes permiso para realizar esta operación.',
}

/** Nunca expone mensajes crudos de la base (en inglés / nombres de constraints) a la UI. */
function fail(error: { message: string; code?: string }): never {
  throw new CategoryError(PG_MESSAGES[error.code ?? ''] ?? 'No se pudo completar la operación.', error.code)
}

/** Categorías del dueño ordenadas por tipo (ingresos primero) y nombre. */
export async function listCategories(opts: { kind?: CategoryKind } = {}): Promise<Category[]> {
  await requireAAL2()
  const kind = opts.kind === undefined ? undefined : kindSchema.parse(opts.kind)
  const supabase = await createServerClient()
  let q = supabase.from('categories').select(COLUMNS)
  if (kind) q = q.eq('kind', kind)
  const { data, error } = await q
  if (error) fail(error)
  return ((data ?? []) as Row[])
    .map(toCategory)
    .sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name, 'es-CL') : a.kind === 'income' ? -1 : 1))
}

export async function createCategory(input: CreateCategoryInput): Promise<Category> {
  await requireAAL2()
  const v = createSchema.parse(input)
  const supabase = await createServerClient()
  const { data, error } = await supabase
    .from('categories')
    .insert({ name: v.name, kind: v.kind, monthly_budget_clp: v.monthlyBudgetClp })
    .select(COLUMNS)
    .single()
  if (error) fail(error)
  return toCategory(data as Row)
}

/** Edita nombre y/o presupuesto mensual (`null` lo quita). NO el tipo. */
export async function updateCategory(id: string, patch: UpdateCategoryPatch): Promise<Category> {
  await requireAAL2()
  const categoryId = idSchema.parse(id)
  const v = patchSchema.parse(patch)
  const update: Record<string, unknown> = {}
  if (v.name !== undefined) update.name = v.name
  if (patch.monthlyBudgetClp !== undefined) update.monthly_budget_clp = v.monthlyBudgetClp ?? null
  if (Object.keys(update).length === 0) throw new CategoryError('No hay cambios que guardar')
  const supabase = await createServerClient()
  const { data, error } = await supabase.from('categories').update(update).eq('id', categoryId).select(COLUMNS).maybeSingle()
  if (error) fail(error)
  if (!data) throw new CategoryError('La categoría no existe')
  return toCategory(data as Row)
}

/** Borrado definitivo SOLO si ningún movimiento la usa. */
export async function deleteCategory(id: string): Promise<void> {
  await requireAAL2()
  const categoryId = idSchema.parse(id)
  const supabase = await createServerClient()
  const blocked = new CategoryError('No se puede eliminar una categoría con movimientos asociados.', 'IN_USE')
  const { count, error: cErr } = await supabase
    .from('transactions')
    .select('id', { count: 'exact', head: true })
    .eq('category_id', categoryId)
  if (cErr) fail(cErr)
  if ((count ?? 0) > 0) throw blocked
  const { data, error } = await supabase.from('categories').delete().eq('id', categoryId).select('id')
  if (error) {
    // Carrera: un movimiento llegó entre el conteo y el borrado (FK sin cascade).
    if (error.code === '23503') throw blocked
    fail(error)
  }
  if (!data || data.length === 0) throw new CategoryError('La categoría no existe')
}

/**
 * Siembra las categorías sugeridas es-CL. Idempotente: si el dueño ya tiene CUALQUIER categoría,
 * no hace nada. Devuelve cuántas insertó (0 si ya había).
 */
export async function seedDefaultCategories(): Promise<{ inserted: number }> {
  await requireAAL2()
  const supabase = await createServerClient()
  const { count, error: cErr } = await supabase.from('categories').select('id', { count: 'exact', head: true })
  if (cErr) fail(cErr)
  if ((count ?? 0) > 0) return { inserted: 0 }
  const { data, error } = await supabase
    .from('categories')
    .insert(DEFAULT_CATEGORIES.map((c) => ({ name: c.name, kind: c.kind })))
    .select('id')
  if (error) fail(error)
  return { inserted: data?.length ?? 0 }
}
