// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { z } from 'zod'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable, moneyColumn } from './data-table'
import { Form, Field, SubmitButton } from './form'
import { Select } from './select'
import { BarChartCard } from '@/components/charts/BarChartCard'
import { TrendChart } from '@/components/charts/TrendChart'
import { useChartTokens } from '@/components/charts/use-chart-tokens'
import { useRef } from 'react'
import { act } from '@testing-library/react'

afterEach(cleanup)

// jsdom has no ResizeObserver: Recharts then keeps ResponsiveContainer's initialDimension (set by the wrappers), so the SVG renders.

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
  it('BarChartCard renders an svg', async () => {
    render(<BarChartCard title="Gasto (ejemplo)" data={series} xKey="mes" yKey="total" />)
    await waitFor(() => expect(screen.getByRole('img', { name: /Gasto \(ejemplo\)/ }).querySelector('svg.recharts-surface')).toBeTruthy())
  })
  it('TrendChart renders an svg (line and area)', async () => {
    render(<TrendChart title="Tendencia (ejemplo)" data={series} xKey="mes" yKey="total" />)
    render(<TrendChart title="Área (ejemplo)" area data={series} xKey="mes" yKey="total" />)
    await waitFor(() => expect(screen.getByRole('img', { name: /Tendencia \(ejemplo\)/ }).querySelector('svg.recharts-surface')).toBeTruthy())
    await waitFor(() => expect(screen.getByRole('img', { name: /Área \(ejemplo\)/ }).querySelector('svg.recharts-surface')).toBeTruthy())
  })
})

function Probe() {
  const ref = useRef<HTMLDivElement>(null)
  const t = useChartTokens(ref)
  return <div ref={ref} data-testid="probe" data-mid={t.mid} data-ink={t.ink} />
}

describe('useChartTokens', () => {
  it('resolves --cap-* variables and updates when the theme scope changes', async () => {
    const { container } = render(
      <div id="scope" style={{ ['--cap-mid' as string]: '#111111' }}>
        <Probe />
      </div>,
    )
    const scope = container.querySelector('#scope') as HTMLElement
    const probe = screen.getByTestId('probe')
    expect(probe.dataset.mid).toBe('#111111')
    await act(async () => {
      scope.style.setProperty('--cap-mid', '#222222')
      scope.classList.add('dark')
      await Promise.resolve()
    })
    expect(probe.dataset.mid).toBe('#222222')
  })

  it('falls back to the dark token set under .dark when variables are absent', async () => {
    render(
      <div className="dark">
        <Probe />
      </div>,
    )
    expect(screen.getByTestId('probe').dataset.ink).toBe('#F2ECE2')
  })
})

describe('Form extras', () => {
  it('uses Spanish default Zod messages, marks required selects, focuses first invalid in DOM order', async () => {
    const user = userEvent.setup()
    const s = z.object({ b: z.string().min(1), a: z.string().min(1) })
    render(
      <Form schema={s} initialValues={{ a: '', b: '' }} onSubmit={() => {}}>
        <Field name="a" label="A" required>{(c) => <Select {...c}><option value="">-</option></Select>}</Field>
        <Field name="b" label="B" />
        <button type="submit">Ir</button>
      </Form>,
    )
    expect(screen.getByLabelText(/^A/).getAttribute('aria-required')).toBe('true')
    await user.click(screen.getByRole('button', { name: 'Ir' }))
    expect(screen.getAllByRole('alert')[0].textContent).toMatch(/Demasiado pequeño|inválida|Entrada/)
    await new Promise((r) => requestAnimationFrame(() => r(null)))
    expect(document.activeElement).toBe(screen.getByLabelText(/^A/))
  })

  it('ignores a second submit while async onSubmit is pending', async () => {
    const user = userEvent.setup()
    let release: () => void = () => {}
    const onSubmit = vi.fn(() => new Promise<void>((r) => { release = r }))
    render(
      <Form schema={z.object({ x: z.string() })} initialValues={{ x: 'ok' }} onSubmit={onSubmit}>
        <Field name="x" label="X" />
        <SubmitButton>Enviar</SubmitButton>
      </Form>,
    )
    await user.click(screen.getByRole('button', { name: 'Enviar' }))
    await user.click(screen.getByRole('button', { name: 'Enviar' }))
    expect(onSubmit).toHaveBeenCalledTimes(1)
    await act(async () => release())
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
    await new Promise((r) => requestAnimationFrame(() => r(null)))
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
