import { Card } from '@/components/ui/card'
import { StatBlock } from '@/components/finance/StatBlock'
import { FadeIn } from '@/components/motion/fade-in'
import { EmptyState } from '@/components/states/EmptyState'

/** Neutral "no data yet" value: never a fabricated figure. */
function NoValue() {
  return (
    <span className="text-mid">
      <span aria-hidden="true">—</span>
      <span className="sr-only">Sin datos</span>
    </span>
  )
}

const STATS = [
  { id: 'cuentas', label: 'Cuentas' },
  { id: 'ingresos', label: 'Ingresos del mes' },
  { id: 'gastos', label: 'Gastos del mes' },
] as const

// No financial data source exists yet (the financial core is a later plan), so every
// panel renders its real structure in an empty state.
export default function DashboardPage() {
  return (
    <FadeIn testId="dashboard" className="space-y-6">
      <h1 className="sr-only">Panel</h1>

      <section aria-labelledby="hero-label" className="py-2">
        <StatBlock
          size="lg"
          label={<span id="hero-label">Patrimonio neto</span>}
          value={<NoValue />}
          delta={
            <span className="text-mid">
              Aún sin datos: registra cuentas y movimientos para ver tu patrimonio.
            </span>
          }
        />
      </section>

      <section aria-label="Resumen" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {STATS.map((s) => (
          <Card key={s.id} data-testid={`stat-${s.id}`}>
            <StatBlock label={s.label} value={<NoValue />} delta={<span className="text-mid">Sin datos aún</span>} />
          </Card>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section aria-labelledby="flujo-title" data-testid="panel-flujo" className="space-y-3">
          <h2 id="flujo-title" className="text-heading-sm font-semibold text-ink">
            Flujo
          </h2>
          <EmptyState
            title="Aún no hay movimientos para graficar"
            message="Cuando registres ingresos y gastos, verás aquí cómo fluye tu dinero mes a mes."
          />
        </section>

        <section aria-labelledby="movs-title" data-testid="panel-movimientos" className="space-y-3">
          <h2 id="movs-title" className="text-heading-sm font-semibold text-ink">
            Últimos movimientos
          </h2>
          <EmptyState
            title="Aún no hay movimientos"
            message="Tus ingresos y gastos más recientes aparecerán aquí."
          />
        </section>
      </div>
    </FadeIn>
  )
}
