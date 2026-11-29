// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MoneyAmount } from './MoneyAmount'
import { DeltaIndicator } from './DeltaIndicator'
import { ProgressMeter } from './ProgressMeter'
import { StatBlock } from './StatBlock'
import { AccountCard } from './AccountCard'
import { CategoryTag } from './CategoryTag'

afterEach(cleanup)

describe('MoneyAmount', () => {
  it('formats CLP with tabular numerals', () => {
    render(<MoneyAmount pesos={1234567} />)
    const el = screen.getByText('$1.234.567')
    expect(el.className).toContain('tabular-nums')
    expect(el.className).not.toContain('text-ember')
  })
  it('marks negatives with ember and a textual minus', () => {
    render(<MoneyAmount pesos={-5000} />)
    const el = screen.getByText('$5.000')
    expect(el.className).toContain('text-ember')
    expect(el.textContent).toContain('−')
    expect(el.textContent).toContain('menos')
    expect(el.textContent).not.toContain('$-')
  })
  it('sign=always adds + to positives; none drops the sign', () => {
    render(<MoneyAmount pesos={2500} sign="always" />)
    expect(screen.getByText('+$2.500')).toBeTruthy()
    cleanup()
    render(<MoneyAmount pesos={-2500} sign="none" />)
    const el = screen.getByText('$2.500')
    expect(el.className).not.toContain('text-ember')
  })
})

describe('DeltaIndicator', () => {
  it('conveys direction by arrow + text, no green', () => {
    const { container } = render(
      <>
        <DeltaIndicator value={12} suffix="%" />
        <DeltaIndicator value={-3} suffix="%" />
      </>,
    )
    expect(container.textContent).toContain('▲')
    expect(container.textContent).toContain('+12%')
    expect(container.textContent).toContain('▼')
    expect(container.textContent).toContain('-3%')
    expect(container.innerHTML).not.toMatch(/green|emerald|lime|bronze/i)
    expect(screen.getByText('-3%').parentElement!.className).toContain('text-ember')
    expect(screen.getByText('+12%').parentElement!.className).not.toContain('text-ember')
  })
})

describe('ProgressMeter', () => {
  it('exposes aria progress values', () => {
    render(<ProgressMeter label="Presupuesto" valuePesos={25000} targetPesos={100000} />)
    const bar = screen.getByRole('progressbar', { name: 'Presupuesto' })
    expect(bar.getAttribute('aria-valuenow')).toBe('25')
    expect(bar.getAttribute('aria-valuemin')).toBe('0')
    expect(bar.getAttribute('aria-valuemax')).toBe('100')
    expect(screen.getByText('$75.000')).toBeTruthy()
  })
  it('clamps over-target to 100 and handles zero target', () => {
    render(<ProgressMeter valuePesos={200} targetPesos={100} />)
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('100')
    cleanup()
    render(<ProgressMeter valuePesos={5} targetPesos={0} />)
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('0')
  })
})

describe('StatBlock / AccountCard / CategoryTag', () => {
  it('StatBlock has no card chrome', () => {
    const { container } = render(<StatBlock label="Saldo" value={<MoneyAmount pesos={1000} />} />)
    const cls = (container.firstChild as HTMLElement).className
    expect(cls).not.toMatch(/border|bg-|shadow/)
    expect(screen.getByText('Saldo')).toBeTruthy()
  })
  it('AccountCard shows name, type and balance', () => {
    render(<AccountCard name="Cuenta" type="Corriente" institution="Banco" balancePesos={-1500} />)
    expect(screen.getByText('Cuenta')).toBeTruthy()
    expect(screen.getByText('Corriente · Banco')).toBeTruthy()
    expect(screen.getByText('$1.500').textContent).toContain('−')
  })
  it('CategoryTag is a soft badge with optional dot', () => {
    const { container } = render(<CategoryTag dot>Comida</CategoryTag>)
    expect(screen.getByText('Comida').className).toContain('bg-surface-alt')
    expect(container.querySelector('[data-slot="dot"]')).toBeTruthy()
  })
})
