import { notFound } from 'next/navigation'
import { ThemeScope } from './theme-scope'
import { DataDemo } from './data-demo'
import { StatesDemo } from './states-demo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card, CardHeader, CardFooter } from '@/components/ui/card'
import { MoneyAmount } from '@/components/finance/MoneyAmount'
import { StatBlock } from '@/components/finance/StatBlock'
import { DeltaIndicator } from '@/components/finance/DeltaIndicator'
import { AccountCard } from '@/components/finance/AccountCard'
import { CategoryTag } from '@/components/finance/CategoryTag'
import { ProgressMeter } from '@/components/finance/ProgressMeter'

const surfaces = [
  ['canvas', 'bg-canvas', 'Nivel 0 · fondo de página (marfil)'],
  ['surface-alt', 'bg-surface-alt', 'Nivel 1 · sidebar (arena)'],
  ['paper', 'bg-paper', 'Nivel 2 · tarjetas (crema)'],
] as const

const inks = [
  ['ink', 'bg-ink', 'Texto principal (espresso)'],
  ['ink-soft', 'bg-ink-soft', 'Relleno primario (café)'],
  ['mid', 'bg-mid', 'Texto atenuado AA'],
  ['cafe-soft', 'bg-cafe-soft', 'Solo texto grande / íconos (3.5–4.0:1)'],
  ['hairline', 'bg-hairline', 'Bordes'],
  ['ember', 'bg-ember', 'Destructivo / error'],
] as const

const type = [
  ['display', 'text-display font-semibold', '48 / 1.1 / -2.4px'],
  ['heading-lg', 'text-heading-lg font-semibold', '36 / 1.11 / -0.9px'],
  ['heading', 'text-heading font-semibold', '30 / 1.2 / -0.75px'],
  ['heading-sm', 'text-heading-sm font-semibold', '24 / 1.33 / -0.6px'],
  ['subheading', 'text-subheading', '18 / 1.56'],
  ['body-lg', 'text-body-lg', '16 / 1.5'],
  ['body', 'text-body', '14 / 1.43'],
  ['caption', 'text-caption uppercase', '12 / 1.33 / 0.6px'],
] as const

const radii = [
  ['interactive', 'rounded-interactive', '18px · botones, inputs, badges'],
  ['container', 'rounded-container', '24px · tarjetas'],
  ['nested', 'rounded-nested', '10px · anidados'],
  ['small', 'rounded-small', '6px · pequeños'],
] as const

export default function StyleguidePage() {
  if (process.env.NODE_ENV === 'production') notFound()

  return (
    <ThemeScope>
      <p className="mb-2 text-caption font-medium uppercase text-mid">Referencia de desarrollo · no es una pantalla de producto</p>
      <h1 className="mb-10 text-heading font-semibold">Guía de estilo CAPITAL</h1>

      <section className="mb-12">
        <h2 className="mb-4 text-heading-sm font-semibold">Superficies</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {surfaces.map(([name, cls, note]) => (
            <div key={name} className={`${cls} rounded-container border border-hairline p-5 shadow-subtle`}>
              <p className="text-body font-medium">{name}</p>
              <p className="text-caption text-mid">{note}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mb-12">
        <h2 className="mb-4 text-heading-sm font-semibold">Tinta, bordes y ember</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {inks.map(([name, cls, note]) => (
            <div key={name} className="rounded-container border border-hairline bg-paper p-4">
              <div className={`${cls} mb-3 h-12 rounded-nested`} />
              <p className="text-body font-medium">{name}</p>
              <p className="text-caption text-mid">{note}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mb-12">
        <h2 className="mb-4 text-heading-sm font-semibold">Escala tipográfica (Geist)</h2>
        <div className="rounded-container border border-hairline bg-paper p-5 shadow-subtle">
          {type.map(([name, cls, spec]) => (
            <div key={name} className="flex flex-wrap items-baseline justify-between gap-2 border-b border-hairline py-3 last:border-b-0">
              <span className={cls}>{name}</span>
              <span className="text-caption text-mid">{spec}</span>
            </div>
          ))}
          <p className="money mt-4 text-heading font-semibold">$ 1.234.567</p>
          <p className="text-caption text-mid">Cifras tabulares (.money) para montos en CLP</p>
        </div>
      </section>

      <section className="mb-12">
        <h2 className="mb-4 text-heading-sm font-semibold">Radios</h2>
        <div className="grid gap-4 sm:grid-cols-4">
          {radii.map(([name, cls, note]) => (
            <div key={name} className={`${cls} border border-hairline bg-surface-alt p-4`}>
              <p className="text-body font-medium">{name}</p>
              <p className="text-caption text-mid">{note}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-heading-sm font-semibold">Componentes base</h2>
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-3">
            <Button>Primario</Button>
            <Button variant="ghost">Secundario</Button>
            <Button variant="outline">Contorno</Button>
            <Button variant="destructive">Eliminar</Button>
            <Button size="compact">Compacto</Button>
            <Button disabled>Deshabilitado</Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Badge variant="solid">Sólido</Badge>
            <Badge variant="soft">Suave</Badge>
            <Badge variant="outline">Contorno</Badge>
          </div>
          <div className="max-w-sm">
            <Input aria-label="Monto" placeholder="Monto en CLP" />
          </div>
          <Card className="max-w-md p-0">
            <CardHeader>
              <h3 className="text-subheading font-semibold">Tarjeta</h3>
              <p className="text-body text-mid">Superficie crema, radio 24, borde hairline.</p>
            </CardHeader>
            <div className="px-5 pb-2">
              <Input aria-label="Nombre" placeholder="Nombre de la cuenta" />
            </div>
            <CardFooter className="flex gap-3">
              <Button variant="ghost">Cancelar</Button>
              <Button>Guardar</Button>
            </CardFooter>
          </Card>
        </div>
      </section>
      <section className="mt-12">
        <h2 className="mb-1 text-heading-sm font-semibold">Componentes financieros</h2>
        <p className="mb-4 text-caption text-mid">Valores de ejemplo, no son datos reales.</p>
        <div className="space-y-6">
          <div className="flex flex-wrap gap-10">
            <StatBlock size="lg" label="Saldo total (ejemplo)" value={<MoneyAmount pesos={1234567} />} delta={<DeltaIndicator value={4} suffix="%" />} />
            <StatBlock label="Gasto del mes (ejemplo)" value={<MoneyAmount pesos={-320000} />} delta={<DeltaIndicator value={-12} suffix="%" />} />
          </div>
          <div className="flex flex-wrap gap-6 text-body-lg">
            <MoneyAmount pesos={45000} sign="always" />
            <MoneyAmount pesos={-45000} />
            <MoneyAmount pesos={45000} muted />
          </div>
          <div className="flex flex-wrap gap-3">
            <CategoryTag dot>Alimentación</CategoryTag>
            <CategoryTag>Transporte</CategoryTag>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <AccountCard name="Cuenta ejemplo" type="Corriente" institution="Banco de ejemplo" balancePesos={850000} />
            <AccountCard name="Tarjeta ejemplo" type="Crédito" balancePesos={-210000} />
          </div>
          <ProgressMeter className="max-w-md" label="Presupuesto de ejemplo" valuePesos={180000} targetPesos={300000} />
        </div>
      </section>
      <section className="mt-12">
        <h2 className="mb-1 text-heading-sm font-semibold">Tablas, gráficos y formularios</h2>
        <p className="mb-4 text-caption text-mid">Datos de ejemplo, no son datos reales.</p>
        <DataDemo />
      </section>
      <section className="mt-12">
        <h2 className="mb-4 text-heading-sm font-semibold">Estados: carga, error y vacío</h2>
        <StatesDemo />
      </section>
    </ThemeScope>
  )
}
