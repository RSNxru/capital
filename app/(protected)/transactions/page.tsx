import { listAccounts } from '@/lib/finance/accounts'
import { listCategories } from '@/lib/finance/categories'
import { listMovements } from '@/lib/finance/ledger'
import { MovementsView, type MovementItem } from './movements-view'

type SP = Record<string, string | string[] | undefined>
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const month = one(sp.month)
  const categoryId = one(sp.categoryId)
  const accountId = one(sp.accountId)
  const filters = {
    month: month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : undefined,
    categoryId: categoryId && UUID.test(categoryId) ? categoryId : undefined,
    accountId: accountId && UUID.test(accountId) ? accountId : undefined,
  }
  const [rows, accounts, categories] = await Promise.all([
    listMovements(filters),
    listAccounts({ includeArchived: true }),
    listCategories(),
  ])
  // Fecha de hoy en America/Santiago (el servidor decide, para evitar desajustes de hidratación).
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' })

  // Solo ingresos/gastos son editables aquí; las transferencias se listan pero no se editan.
  const items: MovementItem[] = rows.map((r) => {
    const entry = r.entries[0]
    return {
      id: r.id,
      kind: r.kind,
      occurredAt: r.occurredAt,
      description: r.description,
      categoryId: r.categoryId,
      categoryName: r.categoryName,
      accountId: entry?.accountId ?? null,
      accountName: r.kind === 'transfer' ? [...r.entries].sort((a, b) => a.amountClp - b.amountClp).map((e) => e.accountName ?? '—').join(' → ') : (entry?.accountName ?? null),
      signedClp: r.kind === 'transfer' ? r.amountClp : (entry?.amountClp ?? 0),
    }
  })

  return (
    <MovementsView
      items={items}
      accounts={accounts.map((a) => ({ id: a.id, name: a.name, archived: a.archivedAt !== null }))}
      categories={categories.map((c) => ({ id: c.id, name: c.name, kind: c.kind }))}
      filters={filters}
      today={today}
    />
  )
}
