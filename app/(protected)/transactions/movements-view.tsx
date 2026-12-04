'use client'

import * as React from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { z } from 'zod'
import { MoneyAmount } from '@/components/finance/MoneyAmount'
import { EmptyState } from '@/components/states/EmptyState'
import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DataTable } from '@/components/ui/data-table'
import { Field, Form, SubmitButton } from '@/components/ui/form'
import { Select } from '@/components/ui/select'
import { parseCLP } from '@/lib/money'
import { cn } from '@/lib/utils'
import { deleteMovementAction, editMovementAction, recordMovementAction, recordTransferAction, type MovementActionState } from './actions'

export type MovementItem = {
  id: string
  kind: 'income' | 'expense' | 'transfer'
  occurredAt: string
  description: string | null
  categoryId: string | null
  categoryName: string | null
  accountId: string | null
  accountName: string | null
  signedClp: number
}
type AccountOpt = { id: string; name: string; archived: boolean }
type CategoryOpt = { id: string; name: string; kind: 'income' | 'expense' }
type Filters = { month?: string; categoryId?: string; accountId?: string }
type Kind = 'income' | 'expense' | 'transfer'

const KIND_LABEL: Record<Kind, string> = { income: 'Ingreso', expense: 'Gasto', transfer: 'Transferencia' }

function formatDate(iso: string) {
  const [y, m, d] = iso.split('-')
  return `${d}-${m}-${y}`
}

function MovementForm({
  movement,
  accounts,
  categories,
  today,
  onDone,
  onCancel,
}: {
  movement?: MovementItem
  accounts: AccountOpt[]
  categories: CategoryOpt[]
  today: string
  onDone: () => void
  onCancel: () => void
}) {
  const [kind, setKind] = React.useState<Kind>(movement && movement.kind !== 'transfer' ? movement.kind : 'expense')
  const [serverError, setServerError] = React.useState<string | null>(null)
  // Clave de idempotencia por formulario: un doble envío no duplica el movimiento.
  const [idem] = React.useState(() => `ui-${crypto.randomUUID()}`)
  const isTransfer = kind === 'transfer'
  // Espejo de origen/destino para deshabilitar en cada lista la cuenta elegida en la otra.
  const [fromValue, setFromValue] = React.useState('')
  const [toValue, setToValue] = React.useState('')
  const kindCats = React.useMemo(() => categories.filter((c) => c.kind === kind), [categories, kind])
  const usable = accounts.filter((a) => !a.archived || a.id === movement?.accountId)

  const schema = React.useMemo(
    () =>
      z
        .object({
          account: z.string(),
          from: z.string(),
          to: z.string(),
          // La categoría es opcional; si quedó una del otro tipo (al cambiar Ingreso/Gasto) se descarta.
          category: z.string().transform((v) => (kindCats.some((c) => c.id === v) ? v : null)),
          amount: z.string().transform((s, ctx) => {
            try {
              const n = parseCLP(s)
              if (n <= 0) throw new Error('nonpositive')
              return n
            } catch {
              ctx.addIssue({ code: 'custom', message: 'Importe inválido: usa pesos enteros mayores que cero, por ejemplo 15000 o 15.000' })
              return z.NEVER
            }
          }),
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Elige una fecha válida'),
          description: z.string().trim().max(200, 'La descripción admite hasta 200 caracteres'),
        })
        .superRefine((v, ctx) => {
          if (!isTransfer) {
            if (!v.account) ctx.addIssue({ code: 'custom', path: ['account'], message: 'Elige una cuenta' })
            return
          }
          if (!v.from) ctx.addIssue({ code: 'custom', path: ['from'], message: 'Elige la cuenta de origen' })
          if (!v.to) ctx.addIssue({ code: 'custom', path: ['to'], message: 'Elige la cuenta de destino' })
          else if (v.from && v.from === v.to) ctx.addIssue({ code: 'custom', path: ['to'], message: 'La cuenta de destino debe ser distinta de la de origen' })
        }),
    [kindCats, isTransfer],
  )

  return (
    <Form
      schema={schema}
      aria-label={movement ? 'Editar movimiento' : 'Nuevo movimiento'}
      initialValues={{
        account: movement?.accountId ?? '',
        from: '',
        to: '',
        category: movement?.categoryId ?? '',
        amount: movement ? String(Math.abs(movement.signedClp)) : '',
        date: movement?.occurredAt ?? today,
        description: movement?.description ?? '',
      }}
      onSubmit={async (d) => {
        setServerError(null)
        if (kind === 'transfer') {
          const t = await recordTransferAction({
            fromAccountId: d.from,
            toAccountId: d.to,
            amountClp: d.amount,
            occurredAt: d.date,
            description: d.description === '' ? null : d.description,
            idempotencyKey: idem,
          })
          if (t.ok) onDone()
          else setServerError(t.error)
          return
        }
        const payload = {
          kind,
          accountId: d.account,
          categoryId: d.category,
          amountClp: d.amount,
          occurredAt: d.date,
          description: d.description === '' ? null : d.description,
        }
        const r: MovementActionState = movement
          ? await editMovementAction(movement.id, payload)
          : await recordMovementAction({ ...payload, idempotencyKey: idem })
        if (r.ok) onDone()
        else setServerError(r.error)
      }}
    >
      <div role="group" aria-label="Tipo de movimiento" className="inline-flex gap-1 rounded-interactive bg-surface-alt p-1">
        {(movement ? (['expense', 'income'] as const) : (['expense', 'income', 'transfer'] as const)).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
            className={cn(
              'h-8 rounded-interactive px-4 text-body font-medium transition-colors',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
              kind === k ? 'bg-primary text-primary-foreground' : 'text-ink hover:bg-hairline',
            )}
          >
            {KIND_LABEL[k]}
          </button>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {isTransfer ? (
          <>
            <Field name="from" label="Cuenta origen" required>
              {(control) => (
                <Select
                  {...(control as React.ComponentProps<'select'>)}
                  onChange={(e) => {
                    control.onChange(e)
                    setFromValue(e.target.value)
                  }}
                >
                  <option value="" disabled>
                    Elige la cuenta de origen
                  </option>
                  {usable.map((a) => (
                    <option key={a.id} value={a.id} disabled={a.id === toValue}>
                      {a.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field name="to" label="Cuenta destino" required>
              {(control) => (
                <Select
                  {...(control as React.ComponentProps<'select'>)}
                  onChange={(e) => {
                    control.onChange(e)
                    setToValue(e.target.value)
                  }}
                >
                  <option value="" disabled>
                    Elige la cuenta de destino
                  </option>
                  {usable.map((a) => (
                    <option key={a.id} value={a.id} disabled={a.id === fromValue}>
                      {a.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </>
        ) : (
          <>
            <Field name="account" label="Cuenta" required>
              {(control) => (
                <Select {...(control as React.ComponentProps<'select'>)}>
                  <option value="" disabled>
                    Elige una cuenta
                  </option>
                  {usable.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                      {a.archived ? ' (archivada)' : ''}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field name="category" label={`Categoría de ${kind === 'income' ? 'ingreso' : 'gasto'}`}>
              {(control) => (
                <Select {...(control as React.ComponentProps<'select'>)} value={kindCats.some((c) => c.id === control.value) ? control.value : ''}>
                  <option value="">Sin categoría</option>
                  {kindCats.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </>
        )}
        <Field name="amount" label="Importe (CLP)" required inputProps={{ inputMode: 'text', autoComplete: 'off', placeholder: 'Ej.: 15.000' }} />
        <Field name="date" label="Fecha" required inputProps={{ type: 'date' }} />
      </div>
      <Field name="description" label="Descripción" inputProps={{ maxLength: 200, autoComplete: 'off' }} />
      {serverError && (
        <p role="alert" className="text-body text-ember">
          {serverError}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <SubmitButton>{movement ? 'Guardar cambios' : `Registrar ${KIND_LABEL[kind].toLowerCase()}`}</SubmitButton>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </Form>
  )
}

function monthOptions(today: string, selected?: string) {
  const out: string[] = []
  let [y, m] = today.split('-').map(Number)
  for (let i = 0; i < 24; i++) {
    out.push(`${y}-${String(m).padStart(2, '0')}`)
    if (m === 1) [y, m] = [y - 1, 12]
    else m -= 1
  }
  if (selected && !out.includes(selected)) out.push(selected)
  return out
}
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const monthLabel = (ym: string) => `${MONTHS[Number(ym.slice(5)) - 1]} ${ym.slice(0, 4)}`

export function MovementsView({
  items,
  accounts,
  categories,
  filters,
  today,
}: {
  items: MovementItem[]
  accounts: AccountOpt[]
  categories: CategoryOpt[]
  filters: Filters
  today: string
}) {
  const [mode, setMode] = React.useState<'idle' | 'new' | string>('idle')
  const [message, setMessage] = React.useState<string | null>(null)
  const [pendingId, setPendingId] = React.useState<string | null>(null)
  const close = () => setMode('idle')
  const filtered = Boolean(filters.month || filters.categoryId || filters.accountId)

  async function remove(m: MovementItem) {
    const ask =
      m.kind === 'transfer'
        ? '¿Eliminar esta transferencia definitivamente? El saldo de ambas cuentas se ajustará y no se puede deshacer.'
        : '¿Eliminar este movimiento definitivamente? El saldo de la cuenta se ajustará y no se puede deshacer.'
    if (!window.confirm(ask)) return
    setPendingId(m.id)
    setMessage(null)
    const r = await deleteMovementAction(m.id)
    setPendingId(null)
    if (!r.ok) setMessage(r.error)
  }

  const columns = React.useMemo<ColumnDef<MovementItem>[]>(
    () => [
      { accessorKey: 'occurredAt', header: 'Fecha', cell: ({ getValue }) => formatDate(getValue<string>()) },
      { accessorKey: 'description', header: 'Descripción', cell: ({ row }) => row.original.description || (row.original.kind === 'transfer' ? 'Transferencia' : '—') },
      {
        accessorKey: 'categoryName',
        header: 'Categoría',
        cell: ({ row, getValue }) =>
          row.original.kind === 'transfer' ? <Badge variant="outline">Interna</Badge> : (getValue<string | null>() ?? '—'),
      },
      { accessorKey: 'accountName', header: 'Cuenta', cell: ({ getValue }) => getValue<string | null>() ?? '—' },
      {
        accessorKey: 'signedClp',
        header: 'Importe',
        meta: { numeric: true },
        cell: ({ row }) => <MoneyAmount pesos={row.original.signedClp} sign={row.original.kind === 'transfer' ? 'none' : 'auto'} muted={row.original.kind === 'transfer'} />,
      },
      {
        id: 'actions',
        header: () => <span className="sr-only">Acciones</span>,
        enableSorting: false,
        cell: ({ row }) => {
          const m = row.original
          const label = m.description || `${KIND_LABEL[m.kind]} del ${formatDate(m.occurredAt)}`
          return (
            <div className="flex justify-end gap-2">
              {/* Las transferencias no se editan: se eliminan y se vuelven a registrar. */}
              {m.kind !== 'transfer' && (
                <Button size="compact" variant="outline" disabled={pendingId === m.id} onClick={() => setMode(m.id)}>
                  Editar<span className="sr-only"> {label}</span>
                </Button>
              )}
              <Button size="compact" variant="outline" disabled={pendingId === m.id} onClick={() => remove(m)}>
                Eliminar<span className="sr-only"> {label}</span>
              </Button>
            </div>
          )
        },
      },
    ],
    [pendingId],
  )

  const editing = items.find((m) => m.id === mode)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-heading-sm font-semibold text-ink">Movimientos</h1>
        {mode === 'idle' && <Button onClick={() => setMode('new')}>Nuevo movimiento</Button>}
      </div>

      {message && (
        <p role="alert" className="text-body text-ember">
          {message}
        </p>
      )}
      {(mode === 'new' || editing) && (
        <Card className="max-w-2xl p-4">
          <MovementForm
            key={editing?.id ?? 'new'}
            movement={editing}
            accounts={accounts}
            categories={categories}
            today={today}
            onDone={close}
            onCancel={close}
          />
        </Card>
      )}

      <form method="get" aria-label="Filtros" className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <label htmlFor="f-month" className="block text-body font-medium text-ink">
            Mes
          </label>
          <Select id="f-month" name="month" defaultValue={filters.month ?? ''}>
            <option value="">Todos</option>
            {monthOptions(today, filters.month).map((ym) => (
              <option key={ym} value={ym}>
                {monthLabel(ym)}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="f-cat" className="block text-body font-medium text-ink">
            Categoría
          </label>
          <Select id="f-cat" name="categoryId" defaultValue={filters.categoryId ?? ''}>
            <option value="">Todas</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({KIND_LABEL[c.kind].toLowerCase()})
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="f-acc" className="block text-body font-medium text-ink">
            Cuenta
          </label>
          <Select id="f-acc" name="accountId" defaultValue={filters.accountId ?? ''}>
            <option value="">Todas</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        </div>
        <Button type="submit" variant="outline">
          Filtrar
        </Button>
        {filtered && (
          <Link href="/transactions" className={buttonVariants({ variant: 'ghost' })}>
            Limpiar filtros
          </Link>
        )}
      </form>

      {items.length === 0 ? (
        filtered ? (
          <EmptyState headingAs="h2" title="Sin resultados" message="No hay movimientos que coincidan con estos filtros. Prueba con otro mes, categoría o cuenta." />
        ) : (
          <EmptyState
            headingAs="h2"
            title="Aún no hay movimientos"
            message="Registra tu primer ingreso, gasto o transferencia para empezar a ver cómo se mueve tu dinero."
            action={mode === 'idle' ? <Button onClick={() => setMode('new')}>Registrar el primero</Button> : undefined}
          />
        )
      ) : (
        <DataTable columns={columns} data={items} caption="Movimientos, del más reciente al más antiguo" pageSize={25} />
      )}
    </div>
  )
}
