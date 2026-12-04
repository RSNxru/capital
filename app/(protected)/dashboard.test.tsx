// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

// Recharts necesita ResizeObserver en jsdom.
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })

import { DashboardView } from '@/components/dashboard/DashboardView'
import { buildDashboardModel, lastMonths, currentMonthSantiago } from '@/lib/finance/dashboard-model'
import DashboardLoading from './loading'

afterEach(cleanup)

const empty = buildDashboardModel({
  netWorthClp: 0,
  accountCount: 0,
  accountsBalanceClp: 0,
  flows: lastMonths('2026-12', 6).map((month) => ({ month, incomeClp: 0, expenseClp: 0 })),
  recent: [],
})

describe('buildDashboardModel', () => {
  it('lastMonths / mes en curso', () => {
    expect(lastMonths('2026-02', 3)).toEqual(['2025-12', '2026-01', '2026-02'])
    expect(currentMonthSantiago(new Date('2026-12-01T02:00:00Z'))).toBe('2026-11') // aún 30-nov en Santiago
  })
  it('empty: sin cuentas ni movimientos', () => {
    expect(empty.hasAccounts).toBe(false)
    expect(empty.hasMovements).toBe(false)
  })
  it('cifras y variación del mes en curso', () => {
    const m = buildDashboardModel({
      netWorthClp: 1_000_000,
      accountCount: 2,
      accountsBalanceClp: 1_000_000,
      flows: [
        { month: '2026-11', incomeClp: 400_000, expenseClp: 100_000 },
        { month: '2026-12', incomeClp: 500_000, expenseClp: 50_000 },
      ],
      recent: [],
    })
    expect(m.income).toEqual({ amountClp: 500_000, deltaPct: 25 })
    expect(m.expense).toEqual({ amountClp: 50_000, deltaPct: -50 })
    expect(m.hasMovements).toBe(true)
  })
  it('sin base previa: delta null', () => {
    const m = buildDashboardModel({
      netWorthClp: 0, accountCount: 1, accountsBalanceClp: 0,
      flows: [{ month: '2026-11', incomeClp: 0, expenseClp: 0 }, { month: '2026-12', incomeClp: 10, expenseClp: 0 }],
      recent: [],
    })
    expect(m.income.deltaPct).toBeNull()
  })
})

describe('Dashboard', () => {
  it('vacío: estados vacíos, testid y sin cifras ficticias', () => {
    const { container } = render(<DashboardView model={empty} />)
    expect(screen.getByTestId('dashboard')).toBeTruthy()
    expect(screen.getByText('Patrimonio neto')).toBeTruthy()
    for (const l of ['Cuentas', 'Ingresos del mes', 'Gastos del mes']) expect(screen.getByText(l)).toBeTruthy()
    expect(screen.getByText('Aún no hay movimientos para graficar')).toBeTruthy()
    expect(screen.getByText('Aún no hay movimientos')).toBeTruthy()
    expect(screen.getAllByText('Sin datos aún').length).toBe(3)
    expect(container.querySelectorAll('button, a').length).toBe(0)
    expect(container.textContent).not.toMatch(/\$\s?\d/)
  })
  it('con datos: patrimonio, ingresos/gastos del mes y movimientos recientes', () => {
    const model = buildDashboardModel({
      netWorthClp: 1_234_567,
      accountCount: 2,
      accountsBalanceClp: 1_234_567,
      flows: [
        { month: '2026-11', incomeClp: 400_000, expenseClp: 100_000 },
        { month: '2026-12', incomeClp: 500_000, expenseClp: 50_000 },
      ],
      recent: [
        { id: '1', kind: 'income', occurredAt: '2026-12-03', description: 'Sueldo', categoryName: 'Sueldo', amountClp: 500_000 },
        { id: '2', kind: 'expense', occurredAt: '2026-12-02', description: 'Super', categoryName: 'Comida', amountClp: 50_000 },
        { id: '3', kind: 'transfer', occurredAt: '2026-12-01', description: null, categoryName: null, amountClp: 70_000 },
      ],
    })
    render(<DashboardView model={model} />)
    expect(screen.getByTestId('net-worth').textContent).toContain('1.234.567')
    expect(screen.getByTestId('stat-ingresos').textContent).toContain('500.000')
    expect(screen.getByTestId('stat-gastos').textContent).toContain('50.000')
    expect(screen.getByTestId('stat-cuentas').textContent).toContain('2 cuentas activas')
    expect(screen.queryByText('Aún no hay movimientos')).toBeNull()
    const rows = screen.getAllByTestId('recent-movement')
    expect(rows).toHaveLength(3)
    expect(rows[2].textContent).toContain('Interna')
    expect(rows[1].textContent).toContain('menos')
  })
  it('solo una transferencia: sin flujo real, estados vacíos en gráfico y tarjetas', () => {
    const m = buildDashboardModel({
      netWorthClp: 100, accountCount: 2, accountsBalanceClp: 100,
      flows: [{ month: '2026-12', incomeClp: 0, expenseClp: 0 }],
      recent: [{ id: 't', kind: 'transfer', occurredAt: '2026-12-01', description: null, categoryName: null, amountClp: 50 }],
    })
    expect(m.hasMovements).toBe(false)
    render(<DashboardView model={m} />)
    expect(screen.getByText('Aún no hay movimientos para graficar')).toBeTruthy()
    expect(screen.getAllByTestId('recent-movement')).toHaveLength(1)
  })
  it('gastos: una baja del gasto no se pinta en ember', () => {
    const m = buildDashboardModel({
      netWorthClp: 1, accountCount: 1, accountsBalanceClp: 1,
      flows: [{ month: '2026-11', incomeClp: 100, expenseClp: 100 }, { month: '2026-12', incomeClp: 100, expenseClp: 50 }],
      recent: [],
    })
    render(<DashboardView model={m} />)
    expect(screen.getByTestId('stat-gastos').querySelector('.text-ember')).toBeNull()
  })
  it('loading renders skeletons', () => {
    const { container } = render(<DashboardLoading />)
    expect(screen.getAllByRole('status').length).toBe(4)
    expect(container.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(5)
  })
})
