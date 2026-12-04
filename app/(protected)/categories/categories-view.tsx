'use client'

import * as React from 'react'
import { z } from 'zod'
import { CategoryTag } from '@/components/finance/CategoryTag'
import { MoneyAmount } from '@/components/finance/MoneyAmount'
import { EmptyState } from '@/components/states/EmptyState'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, Form, SubmitButton } from '@/components/ui/form'
import { Select } from '@/components/ui/select'
import { CATEGORY_KIND_LABELS, CATEGORY_KINDS, type CategoryKind } from '@/lib/finance/category-defaults'
import { parseCLP } from '@/lib/money'
import {
  createCategoryAction,
  deleteCategoryAction,
  seedDefaultCategoriesAction,
  updateCategoryAction,
  type CategoryActionState,
} from './actions'

// Subconjunto serializable de `Category` (el módulo del servicio es server-only).
export type CategoryView = { id: string; name: string; kind: CategoryKind; monthlyBudgetClp: number | null }

const budget = z.string().transform((s, ctx) => {
  if (s.trim() === '') return null
  try {
    const n = parseCLP(s)
    if (n < 0) throw new Error('neg')
    return n
  } catch {
    ctx.addIssue({ code: 'custom', message: 'Presupuesto inválido: usa pesos enteros, por ejemplo 150000 o 150.000' })
    return z.NEVER
  }
})
const name = z.string().trim().min(1, 'Escribe un nombre para la categoría').max(60, 'El nombre admite hasta 60 caracteres')
const createSchema = z.object({ name, kind: z.enum(CATEGORY_KINDS, { message: 'Elige si es ingreso o gasto' }), budget })
const editSchema = z.object({ name, budget })

const KIND_PLURAL: Record<CategoryKind, string> = { income: 'Ingresos', expense: 'Gastos' }

function CategoryForm({ category, onDone, onCancel }: { category?: CategoryView; onDone: () => void; onCancel: () => void }) {
  const [serverError, setServerError] = React.useState<string | null>(null)
  const settle = (r: CategoryActionState) => {
    if (r.ok) onDone()
    else setServerError(r.error)
  }
  const nameField = <Field name="name" label="Nombre" required inputProps={{ maxLength: 60, autoComplete: 'off' }} />
  const budgetField = (
    <Field
      name="budget"
      label="Presupuesto mensual (CLP)"
      hint="Opcional. Déjalo vacío si no quieres fijar un tope."
      inputProps={{ inputMode: 'text', autoComplete: 'off', placeholder: 'Sin presupuesto' }}
    />
  )
  const tail = (
    <>
      {serverError && (
        <p role="alert" className="text-body text-ember">
          {serverError}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <SubmitButton>{category ? 'Guardar cambios' : 'Crear categoría'}</SubmitButton>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </>
  )

  if (category) {
    return (
      <Form
        schema={editSchema}
        aria-label={`Editar ${category.name}`}
        initialValues={{ name: category.name, budget: category.monthlyBudgetClp === null ? '' : String(category.monthlyBudgetClp) }}
        onSubmit={async (d) => {
          setServerError(null)
          settle(await updateCategoryAction(category.id, { name: d.name, monthlyBudgetClp: d.budget }))
        }}
      >
        {nameField}
        {budgetField}
        <p className="text-body text-mid">El tipo ({CATEGORY_KIND_LABELS[category.kind]}) no se puede cambiar después de crear la categoría.</p>
        {tail}
      </Form>
    )
  }
  return (
    <Form
      schema={createSchema}
      aria-label="Nueva categoría"
      initialValues={{ name: '', kind: '', budget: '' }}
      onSubmit={async (d) => {
        setServerError(null)
        settle(await createCategoryAction({ name: d.name, kind: d.kind, monthlyBudgetClp: d.budget }))
      }}
    >
      {nameField}
      <Field name="kind" label="Tipo" required>
        {(control) => (
          <Select {...(control as React.ComponentProps<'select'>)}>
            <option value="" disabled>
              Elige un tipo
            </option>
            {CATEGORY_KINDS.map((k) => (
              <option key={k} value={k}>
                {CATEGORY_KIND_LABELS[k]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {budgetField}
      {tail}
    </Form>
  )
}

export function CategoriesView({ categories }: { categories: CategoryView[] }) {
  const [mode, setMode] = React.useState<'idle' | 'new' | string>('idle')
  const [message, setMessage] = React.useState<string | null>(null)
  const [pendingId, setPendingId] = React.useState<string | null>(null)
  const [seeding, setSeeding] = React.useState(false)
  const close = () => setMode('idle')

  async function act(id: string, fn: (id: string) => Promise<CategoryActionState>) {
    setPendingId(id)
    setMessage(null)
    const r = await fn(id)
    setPendingId(null)
    if (!r.ok) setMessage(r.error)
  }

  async function seed() {
    setSeeding(true)
    setMessage(null)
    const r = await seedDefaultCategoriesAction()
    setSeeding(false)
    if (!r.ok) setMessage(r.error)
  }

  function renderRow(c: CategoryView) {
    if (mode === c.id) {
      return (
        <li key={c.id}>
          <Card className="p-4">
            <CategoryForm category={c} onDone={close} onCancel={close} />
          </Card>
        </li>
      )
    }
    const busy = pendingId === c.id
    return (
      <li key={c.id}>
        <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <CategoryTag dot>{c.name}</CategoryTag>
            {c.monthlyBudgetClp !== null && (
              <span className="text-body text-mid">
                Presupuesto mensual: <MoneyAmount pesos={c.monthlyBudgetClp} muted />
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="compact" variant="outline" disabled={busy} onClick={() => setMode(c.id)}>
              Editar<span className="sr-only"> {c.name}</span>
            </Button>
            <Button
              size="compact"
              variant="outline"
              disabled={busy}
              onClick={() => {
                if (window.confirm(`¿Eliminar "${c.name}" definitivamente? Esta acción no se puede deshacer.`)) act(c.id, deleteCategoryAction)
              }}
            >
              Eliminar<span className="sr-only"> {c.name}</span>
            </Button>
          </div>
        </Card>
      </li>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-heading-sm font-semibold text-ink">Categorías</h1>
        {mode !== 'new' && <Button onClick={() => setMode('new')}>Nueva categoría</Button>}
      </div>

      {message && (
        <p role="alert" className="text-body text-ember">
          {message}
        </p>
      )}
      {mode === 'new' && (
        <Card className="max-w-xl p-4">
          <CategoryForm onDone={close} onCancel={close} />
        </Card>
      )}

      {categories.length === 0 && mode !== 'new' ? (
        <EmptyState
          title="Aún no hay categorías"
          message="Las categorías ordenan tus ingresos y gastos. Puedes partir con un set sugerido para Chile y ajustarlo después."
          action={
            <div className="flex flex-wrap gap-2">
              <Button disabled={seeding} onClick={seed}>
                Usar categorías sugeridas
              </Button>
              <Button variant="outline" onClick={() => setMode('new')}>
                Nueva categoría
              </Button>
            </div>
          }
        />
      ) : (
        CATEGORY_KINDS.map((kind) => {
          const items = categories.filter((c) => c.kind === kind)
          if (items.length === 0) return null
          return (
            <section key={kind} aria-labelledby={`cat-${kind}`} className="space-y-3">
              <h2 id={`cat-${kind}`} className="text-subheading font-semibold text-ink">
                {KIND_PLURAL[kind]} ({items.length})
              </h2>
              <ul className="grid gap-3">{items.map(renderRow)}</ul>
            </section>
          )
        })
      )}
    </div>
  )
}
