'use client'

import * as React from 'react'
import { z } from 'zod'
import { AccountCard } from '@/components/finance/AccountCard'
import { EmptyState } from '@/components/states/EmptyState'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, Form, SubmitButton } from '@/components/ui/form'
import { Select } from '@/components/ui/select'
import { ACCOUNT_TYPES, ACCOUNT_TYPE_LABELS, type AccountType } from '@/lib/finance/account-types'
import { parseCLP } from '@/lib/money'
import {
  archiveAccountAction,
  createAccountAction,
  deleteAccountAction,
  unarchiveAccountAction,
  updateAccountAction,
  type AccountActionState,
} from './actions'

// Subconjunto serializable de `Account` (el módulo del servicio es server-only).
export type AccountView = {
  id: string
  name: string
  type: AccountType
  institution: string | null
  openingBalanceClp: number
  balanceClp: number
  archivedAt: string | null
}

const base = {
  name: z.string().trim().min(1, 'Escribe un nombre para la cuenta').max(80, 'El nombre admite hasta 80 caracteres'),
  type: z.enum(ACCOUNT_TYPES, { message: 'Elige un tipo de cuenta' }),
  institution: z.string().trim().max(80, 'La institución admite hasta 80 caracteres'),
}
const createSchema = z.object({
  ...base,
  opening: z.string().transform((s, ctx) => {
    if (s.trim() === '') return 0
    try {
      return parseCLP(s)
    } catch {
      ctx.addIssue({ code: 'custom', message: 'Saldo inválido: usa pesos enteros, por ejemplo 150000 o 150.000' })
      return z.NEVER
    }
  }),
})
const editSchema = z.object(base)

function TypeSelect({ control }: { control: React.ComponentProps<'select'> }) {
  return (
    <Select {...control}>
      <option value="" disabled>
        Elige un tipo
      </option>
      {ACCOUNT_TYPES.map((t) => (
        <option key={t} value={t}>
          {ACCOUNT_TYPE_LABELS[t]}
        </option>
      ))}
    </Select>
  )
}

function AccountForm({
  account,
  onDone,
  onCancel,
}: {
  account?: AccountView
  onDone: () => void
  onCancel: () => void
}) {
  const [serverError, setServerError] = React.useState<string | null>(null)
  const settle = (r: AccountActionState) => {
    if (r.ok) onDone()
    else setServerError(r.error)
  }
  const common = (
    <>
      <Field name="name" label="Nombre" required inputProps={{ maxLength: 80, autoComplete: 'off' }} />
      <Field name="type" label="Tipo" required>
        {(control) => <TypeSelect control={control as React.ComponentProps<'select'>} />}
      </Field>
      <Field name="institution" label="Institución" hint="Opcional, por ejemplo el banco." inputProps={{ maxLength: 80, autoComplete: 'off' }} />
    </>
  )
  const actions = (
    <div className="flex flex-wrap gap-2">
      <SubmitButton>{account ? 'Guardar cambios' : 'Crear cuenta'}</SubmitButton>
      <Button type="button" variant="ghost" onClick={onCancel}>
        Cancelar
      </Button>
    </div>
  )
  const err = serverError && (
    <p role="alert" className="text-body text-ember">
      {serverError}
    </p>
  )

  if (account) {
    return (
      <Form
        schema={editSchema}
        aria-label={`Editar ${account.name}`}
        initialValues={{ name: account.name, type: account.type, institution: account.institution ?? '' }}
        onSubmit={async (d) => {
          setServerError(null)
          settle(await updateAccountAction(account.id, { name: d.name, type: d.type, institution: d.institution || undefined }))
        }}
      >
        {common}
        {err}
        {actions}
      </Form>
    )
  }
  return (
    <Form
      schema={createSchema}
      aria-label="Nueva cuenta"
      initialValues={{ name: '', type: 'checking', institution: '', opening: '' }}
      onSubmit={async (d) => {
        setServerError(null)
        settle(
          await createAccountAction({ name: d.name, type: d.type, institution: d.institution || undefined, openingBalanceClp: d.opening }),
        )
      }}
    >
      {common}
      <Field
        name="opening"
        label="Saldo inicial (CLP)"
        hint="Lo que tiene la cuenta hoy. Puede ser negativo en una tarjeta de crédito."
        inputProps={{ inputMode: 'text', autoComplete: 'off', placeholder: '0' }}
      />
      {err}
      {actions}
    </Form>
  )
}

export function AccountsView({ accounts }: { accounts: AccountView[] }) {
  const [mode, setMode] = React.useState<'idle' | 'new' | string>('idle')
  const [showArchived, setShowArchived] = React.useState(false)
  const [message, setMessage] = React.useState<string | null>(null)
  const [pendingId, setPendingId] = React.useState<string | null>(null)

  const active = accounts.filter((a) => !a.archivedAt)
  const archived = accounts.filter((a) => a.archivedAt)
  const close = () => setMode('idle')

  async function act(id: string, fn: (id: string) => Promise<AccountActionState>) {
    setPendingId(id)
    setMessage(null)
    const r = await fn(id)
    setPendingId(null)
    if (!r.ok) setMessage(r.error)
  }

  function renderCard(a: AccountView) {
    if (mode === a.id) {
      return (
        <Card key={a.id} className="p-4">
          <AccountForm account={a} onDone={close} onCancel={close} />
        </Card>
      )
    }
    const busy = pendingId === a.id
    return (
      <div key={a.id} className="flex flex-col gap-2">
        <AccountCard
          name={a.name}
          type={ACCOUNT_TYPE_LABELS[a.type]}
          balancePesos={a.balanceClp}
          institution={a.institution ?? undefined}
          className={a.archivedAt ? 'opacity-80' : undefined}
        />
        <div className="flex flex-wrap gap-2">
          {a.archivedAt ? (
            <>
              <Button size="compact" variant="outline" disabled={busy} onClick={() => act(a.id, unarchiveAccountAction)}>
                Restaurar<span className="sr-only"> {a.name}</span>
              </Button>
              <Button
                size="compact"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  if (window.confirm(`¿Eliminar "${a.name}" definitivamente? Esta acción no se puede deshacer.`)) act(a.id, deleteAccountAction)
                }}
              >
                Eliminar<span className="sr-only"> {a.name}</span>
              </Button>
            </>
          ) : (
            <>
              <Button size="compact" variant="outline" disabled={busy} onClick={() => setMode(a.id)}>
                Editar<span className="sr-only"> {a.name}</span>
              </Button>
              <Button size="compact" variant="outline" disabled={busy} onClick={() => act(a.id, archiveAccountAction)}>
                Archivar<span className="sr-only"> {a.name}</span>
              </Button>
            </>
          )}
        </div>
      </div>
    )
  }

  const newForm = mode === 'new' && (
    <Card className="max-w-xl p-4">
      <AccountForm onDone={close} onCancel={close} />
    </Card>
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-heading-sm font-semibold text-ink">Cuentas</h1>
        {mode !== 'new' && <Button onClick={() => setMode('new')}>Nueva cuenta</Button>}
      </div>

      {message && (
        <p role="alert" className="text-body text-ember">
          {message}
        </p>
      )}
      {newForm}

      {active.length === 0 && archived.length === 0 && mode !== 'new' ? (
        <EmptyState
          title="Aún no hay cuentas"
          message="Agrega tu primera cuenta para ver tus saldos en un solo lugar."
          action={<Button onClick={() => setMode('new')}>Nueva cuenta</Button>}
        />
      ) : (
        <>
          {active.length === 0 && mode !== 'new' && <p className="text-body text-mid">No tienes cuentas activas.</p>}
          {active.length > 0 && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{active.map(renderCard)}</div>}
        </>
      )}

      {archived.length > 0 && (
        <section aria-labelledby="archived-heading" className="space-y-3">
          <h2 id="archived-heading" className="text-subheading font-semibold text-ink">
            Archivadas ({archived.length})
          </h2>
          <Button size="compact" variant="ghost" aria-expanded={showArchived} onClick={() => setShowArchived((v) => !v)}>
            {showArchived ? 'Ocultar archivadas' : 'Mostrar archivadas'}
          </Button>
          {showArchived && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{archived.map(renderCard)}</div>}
        </section>
      )}
    </div>
  )
}
