'use client'

import { useState } from 'react'
import { z } from 'zod'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable, moneyColumn } from '@/components/ui/data-table'
import { Form, Field } from '@/components/ui/form'
import { Select } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { BarChartCard } from '@/components/charts/BarChartCard'
import { TrendChart } from '@/components/charts/TrendChart'

type Row = { fecha: string; detalle: string; monto: number }
const rows: Row[] = [
  { fecha: '2026-11-02', detalle: 'Supermercado (ejemplo)', monto: -45000 },
  { fecha: '2026-11-05', detalle: 'Sueldo (ejemplo)', monto: 900000 },
  { fecha: '2026-11-08', detalle: 'Transporte (ejemplo)', monto: -12000 },
  { fecha: '2026-11-11', detalle: 'Café (ejemplo)', monto: -3500 },
  { fecha: '2026-11-14', detalle: 'Arriendo (ejemplo)', monto: -350000 },
  { fecha: '2026-11-19', detalle: 'Reembolso (ejemplo)', monto: 20000 },
]
const columns: ColumnDef<Row>[] = [
  { accessorKey: 'fecha', header: 'Fecha' },
  { accessorKey: 'detalle', header: 'Detalle' },
  moneyColumn<Row>('monto', 'Monto'),
]

const gasto = [
  { mes: 'Jun', total: 420000 },
  { mes: 'Jul', total: 380000 },
  { mes: 'Ago', total: 510000 },
  { mes: 'Sep', total: 450000 },
  { mes: 'Oct', total: 395000 },
  { mes: 'Nov', total: 470000 },
]

const schema = z.object({
  nombre: z.string().trim().min(1, 'Escribe el nombre de la cuenta.'),
  tipo: z.enum(['corriente', 'vista', 'credito'], { message: 'Elige el tipo de cuenta.' }),
  saldo: z
    .string()
    .trim()
    .regex(/^\d+$/, 'Ingresa el monto en pesos, solo números (por ejemplo 150000).')
    .transform(Number),
})

export function DataDemo() {
  const [sent, setSent] = useState<string | null>(null)
  return (
    <div className="space-y-8">
      <div>
        <h3 className="mb-3 text-subheading font-semibold">Tabla</h3>
        <DataTable caption="Movimientos de ejemplo" columns={columns} data={rows} pageSize={4} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <BarChartCard title="Gasto mensual (ejemplo)" description="Valores de ejemplo, no son datos reales." data={gasto} xKey="mes" yKey="total" seriesLabel="Gasto" />
        <TrendChart area title="Tendencia (ejemplo)" description="Valores de ejemplo, no son datos reales." data={gasto} xKey="mes" yKey="total" seriesLabel="Saldo" />
      </div>
      <div>
        <h3 className="mb-3 text-subheading font-semibold">Formulario</h3>
        <Form
          className="max-w-sm"
          schema={schema}
          initialValues={{ nombre: '', tipo: '', saldo: '' }}
          onSubmit={(d) => setSent(`Cuenta "${d.nombre}" lista (ejemplo, no se guardó).`)}
        >
          <Field name="nombre" label="Nombre" hint="Como la reconoces en tu banco." required />
          <Field name="tipo" label="Tipo de cuenta" required>
            {(c) => (
              <Select {...c}>
                <option value="">Selecciona un tipo</option>
                <option value="corriente">Corriente</option>
                <option value="vista">Vista</option>
                <option value="credito">Crédito</option>
              </Select>
            )}
          </Field>
          <Field name="saldo" label="Saldo inicial (CLP)" inputProps={{ inputMode: 'numeric', placeholder: '150000' }} required />
          <Button type="submit">Guardar cuenta</Button>
          {sent && <p role="status" className="text-body text-mid">{sent}</p>}
        </Form>
      </div>
    </div>
  )
}
