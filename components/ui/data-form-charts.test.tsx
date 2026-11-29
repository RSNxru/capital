// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { z } from 'zod'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable, moneyColumn } from './data-table'
import { Form, Field } from './form'
import { Select } from './select'
import { BarChartCard } from '@/components/charts/BarChartCard'
import { TrendChart } from '@/components/charts/TrendChart'

afterEach(cleanup)

class RO {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', RO)

type Row = { name: string; amount: number }
const columns: ColumnDef<Row>[] = [{ accessorKey: 'name', header: 'Nombre' }, moneyColumn<Row>('amount', 'Monto')]
const data: Row[] = [
  { name: 'Bravo', amount: 3000 },
  { name: 'Alfa', amount: 1000 },
  { name: 'Charlie', amount: 2000 },
]

describe('DataTable', () => {
  it('renders rows with scoped headers and money cells', () => {
    render(<DataTable caption="Ejemplo" columns={columns} data={data} />)
    expect(screen.getAllByRole('columnheader')[0].getAttribute('scope')).toBe('col')
    expect(screen.getAllByRole('row')).toHaveLength(4)
    expect(screen.getByText('$3.000')).toBeTruthy()
  })

  it('sorts on header activation and announces aria-sort', async () => {
    const user = userEvent.setup()
    render(<DataTable caption="Ejemplo" columns={columns} data={data} />)
    const th = screen.getByRole('columnheader', { name: /nombre/i })
    expect(th.getAttribute('aria-sort')).toBe('none')
    await user.click(within(th).getByRole('button'))
    expect(th.getAttribute('aria-sort')).toBe('ascending')
    expect(within(screen.getAllByRole('row')[1]).getByText('Alfa')).toBeTruthy()
    await user.click(within(th).getByRole('button'))
    expect(th.getAttribute('aria-sort')).toBe('descending')
    expect(within(screen.getAllByRole('row')[1]).getByText('Charlie')).toBeTruthy()
  })

  it('paginates', async () => {
    const user = userEvent.setup()
    render(<DataTable caption="Ejemplo" columns={columns} data={data} pageSize={2} />)
    expect(screen.getAllByRole('row')).toHaveLength(3)
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(screen.getAllByRole('row')).toHaveLength(2)
    expect(screen.getByText('Página 2 de 2')).toBeTruthy()
  })
})

describe('charts', () => {
  const series = [
    { mes: 'Ene', total: 1000 },
    { mes: 'Feb', total: 2000 },
  ]
  it('BarChartCard renders without crashing', () => {
    render(<BarChartCard title="Gasto (ejemplo)" data={series} xKey="mes" yKey="total" />)
    expect(screen.getByRole('img', { name: 'Gasto (ejemplo)' })).toBeTruthy()
  })
  it('TrendChart renders (line and area) without crashing', () => {
    render(<TrendChart title="Tendencia (ejemplo)" data={series} xKey="mes" yKey="total" />)
    render(<TrendChart title="Área (ejemplo)" area data={series} xKey="mes" yKey="total" />)
    expect(screen.getByRole('img', { name: 'Tendencia (ejemplo)' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Área (ejemplo)' })).toBeTruthy()
  })
})

describe('Form', () => {
  const schema = z.object({
    nombre: z.string().min(1, 'Escribe el nombre de la cuenta.'),
    tipo: z.enum(['corriente', 'vista'], { message: 'Elige un tipo de cuenta.' }),
  })

  it('shows an accessible field error for invalid input and does not submit', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(
      <Form schema={schema} initialValues={{ nombre: '', tipo: '' }} onSubmit={onSubmit}>
        <Field name="nombre" label="Nombre" hint="Como aparece en tu banco." />
        <Field name="tipo" label="Tipo">
          {(c) => (
            <Select {...c}>
              <option value="">Selecciona</option>
              <option value="corriente">Corriente</option>
            </Select>
          )}
        </Field>
        <button type="submit">Guardar</button>
      </Form>,
    )
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    const input = screen.getByLabelText('Nombre')
    const alert = screen.getAllByRole('alert')[0]
    expect(alert.textContent).toBe('Escribe el nombre de la cuenta.')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(input.getAttribute('aria-describedby')).toContain(alert.id)
    expect(document.activeElement).toBe(input)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('submits parsed data when valid and clears the error live', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(
      <Form schema={schema} initialValues={{ nombre: '', tipo: 'corriente' }} onSubmit={onSubmit}>
        <Field name="nombre" label="Nombre" />
        <button type="submit">Guardar</button>
      </Form>,
    )
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByRole('alert')).toBeTruthy()
    await user.type(screen.getByLabelText('Nombre'), 'Cuenta')
    expect(screen.queryByRole('alert')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(onSubmit).toHaveBeenCalledWith({ nombre: 'Cuenta', tipo: 'corriente' })
  })
})
