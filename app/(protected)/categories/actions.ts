'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import {
  CategoryError,
  createCategory,
  deleteCategory,
  seedDefaultCategories,
  updateCategory,
} from '@/lib/finance/categories'

export type CategoryActionState = { ok: true } | { ok: false; error: string; fieldErrors?: Record<string, string> }

function fail(e: unknown): CategoryActionState {
  if (e instanceof z.ZodError) {
    const fieldErrors: Record<string, string> = {}
    for (const i of e.issues) {
      const k = String(i.path[0] ?? '')
      if (k && !(k in fieldErrors)) fieldErrors[k] = i.message
    }
    return { ok: false, error: e.issues[0]?.message ?? 'Datos inválidos', fieldErrors }
  }
  if (e instanceof CategoryError) return { ok: false, error: e.message }
  // requireAAL2 redirige (lanza NEXT_REDIRECT): se propaga tal cual.
  throw e
}

async function run(fn: () => Promise<unknown>): Promise<CategoryActionState> {
  try {
    await fn()
  } catch (e) {
    return fail(e)
  }
  revalidatePath('/categories')
  return { ok: true }
}

export async function createCategoryAction(input: {
  name: string
  kind: string
  monthlyBudgetClp: number | null
}): Promise<CategoryActionState> {
  return run(() => createCategory(input as Parameters<typeof createCategory>[0]))
}

export async function updateCategoryAction(
  id: string,
  patch: { name: string; monthlyBudgetClp: number | null },
): Promise<CategoryActionState> {
  return run(() => updateCategory(id, patch))
}

export const deleteCategoryAction = async (id: string) => run(() => deleteCategory(id))
export const seedDefaultCategoriesAction = async () => run(() => seedDefaultCategories())
