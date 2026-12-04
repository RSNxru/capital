import { Card } from '@/components/ui/card'
import { StatBlock } from '@/components/finance/StatBlock'
import { MoneyAmount } from '@/components/finance/MoneyAmount'
import { DeltaIndicator } from '@/components/finance/DeltaIndicator'
import { BarChartCard } from '@/components/charts/BarChartCard'
import { FadeIn } from '@/components/motion/fade-in'
import { EmptyState } from '@/components/states/EmptyState'
import type { DashboardModel, MonthStat } from '@/lib/finance/dashboard-model'

/** Neutral "no data yet" value: never a fabricated figure. */
function NoValue() {
  return (
    <span className="text-mid">
      <span aria-hidden="true">—</span>
      <span className="sr-only">Sin datos</span>
    </span>
  )
}

function formatDate(iso: string) {
  const [y, m, d] = iso.split('-')
  return `${d}-${m}-${y}`
}

function MonthDelta({ stat, spending = false }: { stat: MonthStat; spending?: boolean }) {
  if (stat.deltaPct === null) return <span className="text-mid">Sin mes anterior para comparar</span>
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <DeltaIndicator value={stat.deltaPct} suffix="%" className={spending ? 'text-ink' : undefined} />
      <span className="text-mid">vs mes anterior</span>
    </span>
  )
}

export function DashboardView({ model }: { model: DashboardModel }) {
  const { hasAccounts, hasMovements } = model
  return (
    <FadeIn testId="dashboard" className="space-y-6">
      <h1 className="sr-only">Panel</h1>

      <section aria-labelledby="hero-label" className="py-2">
        <StatBlock
          size="lg"
          label={<span id="hero-label">Patrimonio neto</span>}
          value={hasAccounts ? <MoneyAmount data-testid="net-worth" pesos={model.netWorthClp} /> : <NoValue />}
          delta={
            hasAccounts ? undefined : (
              <span className="text-mid">Aún sin datos: registra cuentas y movimientos para ver tu patrimonio.</span>
            )
          }
        />
      </section>

      <section aria-label="Resumen" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card data-testid="stat-cuentas">
          <StatBlock
            label="Cuentas"
            value={hasAccounts ? <MoneyAmount pesos={model.accounts.totalClp} /> : <NoValue />}
            delta={
              <span className="text-mid">
                {hasAccounts ? `${model.accounts.count} ${model.accounts.count === 1 ? 'cuenta activa' : 'cuentas activas'}` : 'Sin datos aún'}
              </span>
            }
          />
        </Card>
        <Card data-testid="stat-ingresos">
          <StatBlock
            label="Ingresos del mes"
            value={hasMovements ? <MoneyAmount pesos={model.income.amountClp} /> : <NoValue />}
            delta={hasMovements ? <MonthDelta stat={model.income} /> : <span className="text-mid">Sin datos aún</span>}
          />
        </Card>
        <Card data-testid="stat-gastos">
          <StatBlock
            label="Gastos del mes"
            value={hasMovements ? <MoneyAmount pesos={model.expense.amountClp} /> : <NoValue />}
            delta={hasMovements ? <MonthDelta stat={model.expense} spending /> : <span className="text-mid">Sin datos aún</span>}
          />
        </Card>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section aria-labelledby="flujo-title" data-testid="panel-flujo" className="space-y-3">
          <h2 id="flujo-title" className="text-heading-sm font-semibold text-ink">
            Flujo
          </h2>
          {hasMovements ? (
            <BarChartCard
              title="Ingresos y gastos"
              description="Últimos 6 meses, sin transferencias internas"
              data={model.chart.map((c) => ({ label: c.label, Ingresos: c.income, Gastos: c.expense }))}
              xKey="label"
              yKey="Ingresos"
              seriesLabel="Ingresos"
              extraSeries={[{ key: 'Gastos', label: 'Gastos', tone: 'ink' }]}
            />
          ) : (
            <EmptyState
              title="Aún no hay movimientos para graficar"
              message="Cuando registres ingresos y gastos, verás aquí cómo fluye tu dinero mes a mes."
            />
          )}
        </section>

        <section aria-labelledby="movs-title" data-testid="panel-movimientos" className="space-y-3">
          <h2 id="movs-title" className="text-heading-sm font-semibold text-ink">
            Últimos movimientos
          </h2>
          {model.recent.length > 0 ? (
            <Card className="p-0">
              <ul className="divide-y divide-hairline">
                {model.recent.map((m) => (
                  <li key={m.id} data-testid="recent-movement" className="flex items-center justify-between gap-4 px-5 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-body font-medium text-ink">{m.description || m.categoryName || (m.kind === 'transfer' ? 'Transferencia' : m.kind === 'income' ? 'Ingreso' : 'Gasto')}</p>
                      <p className="text-caption text-mid">
                        {formatDate(m.occurredAt)} · {m.kind === 'transfer' ? 'Interna' : (m.categoryName ?? 'Sin categoría')}
                      </p>
                    </div>
                    {m.kind === 'transfer' ? (
                      <MoneyAmount pesos={m.signedClp} sign="none" muted />
                    ) : (
                      <MoneyAmount pesos={m.signedClp} sign="always" />
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          ) : (
            <EmptyState title="Aún no hay movimientos" message="Tus ingresos y gastos más recientes aparecerán aquí." />
          )}
        </section>
      </div>
    </FadeIn>
  )
}
