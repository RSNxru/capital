// Modelo del panel: función PURA (sin servidor ni base) que convierte los datos de los servicios
// en lo que se muestra. Nada se inventa: sin datos reales, los campos quedan en null/vacío.

export interface FlowInput {
  month: string // YYYY-MM
  incomeClp: number
  expenseClp: number
}
export interface MovementInput {
  id: string
  kind: 'income' | 'expense' | 'transfer'
  occurredAt: string
  description: string | null
  categoryName: string | null
  amountClp: number // > 0
}
export interface DashboardInput {
  netWorthClp: number
  accountCount: number
  /** Saldo de las cuentas listadas (activas). */
  accountsBalanceClp: number
  /** Meses consecutivos ascendentes; el último es el mes en curso. */
  flows: FlowInput[]
  recent: MovementInput[]
}

export interface MonthStat {
  amountClp: number
  /** Variación % vs mes anterior (entera); null si el mes anterior no tiene base. */
  deltaPct: number | null
}
export interface DashboardModel {
  hasAccounts: boolean
  /** Hay ingresos/gastos reales (una transferencia sola no cuenta como flujo). */
  hasMovements: boolean
  netWorthClp: number
  accounts: { count: number; totalClp: number }
  income: MonthStat
  expense: MonthStat
  chart: { month: string; label: string; income: number; expense: number }[]
  recent: (MovementInput & { signedClp: number })[]
}

/** Mes en curso (YYYY-MM) en America/Santiago. */
export function currentMonthSantiago(now: Date = new Date()): string {
  return now.toLocaleDateString('en-CA', { timeZone: 'America/Santiago' }).slice(0, 7)
}

/** `count` meses terminando en `end` (inclusive), ascendentes. */
export function lastMonths(end: string, count: number): string[] {
  let [y, m] = end.split('-').map(Number)
  const out: string[] = []
  for (let i = 0; i < count; i++) {
    out.unshift(`${y}-${String(m).padStart(2, '0')}`)
    if (m === 1) [y, m] = [y - 1, 12]
    else m -= 1
  }
  return out
}

const MONTH_LABELS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
export function monthLabel(month: string): string {
  return MONTH_LABELS[Number(month.slice(5, 7)) - 1]
}

function pct(cur: number, prev: number | undefined): number | null {
  if (prev === undefined || prev <= 0) return null
  return Math.round(((cur - prev) / prev) * 100)
}

export function buildDashboardModel(i: DashboardInput): DashboardModel {
  const cur = i.flows[i.flows.length - 1]
  const prev = i.flows.length > 1 ? i.flows[i.flows.length - 2] : undefined
  const hasMovements = i.recent.some((r) => r.kind !== 'transfer') || i.flows.some((f) => f.incomeClp > 0 || f.expenseClp > 0)
  return {
    hasAccounts: i.accountCount > 0 || i.netWorthClp !== 0,
    hasMovements,
    netWorthClp: i.netWorthClp,
    accounts: { count: i.accountCount, totalClp: i.accountsBalanceClp },
    income: { amountClp: cur?.incomeClp ?? 0, deltaPct: cur ? pct(cur.incomeClp, prev?.incomeClp) : null },
    expense: { amountClp: cur?.expenseClp ?? 0, deltaPct: cur ? pct(cur.expenseClp, prev?.expenseClp) : null },
    chart: i.flows.map((f) => ({ month: f.month, label: monthLabel(f.month), income: f.incomeClp, expense: f.expenseClp })),
    recent: i.recent.map((r) => ({
      ...r,
      signedClp: r.kind === 'income' ? r.amountClp : r.kind === 'expense' ? -r.amountClp : r.amountClp,
    })),
  }
}
