// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import DashboardPage from './page'
import DashboardLoading from './loading'

afterEach(cleanup)

describe('Dashboard', () => {
  it('renders sections with empty states and keeps the testid', () => {
    const { container } = render(<DashboardPage />)
    expect(screen.getByTestId('dashboard')).toBeTruthy()
    expect(screen.getByText('Patrimonio neto')).toBeTruthy()
    for (const l of ['Cuentas', 'Ingresos del mes', 'Gastos del mes']) expect(screen.getByText(l)).toBeTruthy()
    expect(screen.getByText('Aún no hay movimientos para graficar')).toBeTruthy()
    expect(screen.getByText('Aún no hay movimientos')).toBeTruthy()
    expect(screen.getAllByText('Sin datos aún').length).toBe(3)
    expect(container.querySelectorAll('button, a').length).toBe(0)
  })
  it('shows no fabricated figures', () => {
    const { container } = render(<DashboardPage />)
    expect(container.textContent).not.toMatch(/\$\s?\d/)
  })
  it('loading renders skeletons', () => {
    const { container } = render(<DashboardLoading />)
    expect(screen.getAllByRole('status').length).toBe(4)
    expect(container.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(5)
  })
})
