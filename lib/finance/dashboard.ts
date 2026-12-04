import 'server-only'
import { listAccounts } from './accounts'
import { listMovements, monthlyFlow, netWorth } from './ledger'
import { buildDashboardModel, currentMonthSantiago, lastMonths, type DashboardModel } from './dashboard-model'

/** Datos reales del panel (RLS del usuario). `now` solo para pruebas. */
export async function loadDashboard(now: Date = new Date()): Promise<DashboardModel> {
  const months = lastMonths(currentMonthSantiago(now), 6)
  const [worth, accounts, flows, movements] = await Promise.all([
    netWorth(),
    listAccounts(),
    monthlyFlow({ from: months[0], to: months[months.length - 1] }),
    listMovements({ limit: 5 }),
  ])
  return buildDashboardModel({
    netWorthClp: worth,
    accountCount: accounts.length,
    accountsBalanceClp: accounts.reduce((s, a) => s + a.balanceClp, 0),
    flows,
    recent: movements.map((m) => ({
      id: m.id,
      kind: m.kind,
      occurredAt: m.occurredAt,
      description: m.description,
      categoryName: m.categoryName,
      amountClp: m.amountClp,
    })),
  })
}
