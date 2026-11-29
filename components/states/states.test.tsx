// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const reduced = vi.hoisted(() => ({ value: false }))
vi.mock('@/components/charts/use-reduced-motion', () => ({ usePrefersReducedMotion: () => reduced.value }))

import { Skeleton, StatCardSkeleton, TableRowSkeleton } from './Skeleton'
import { ErrorState } from './ErrorState'
import { EmptyState } from './EmptyState'

afterEach(() => {
  cleanup()
  reduced.value = false
})

describe('Skeleton', () => {
  it('shimmers by default and is hidden from AT', () => {
    const { container } = render(<Skeleton width={120} />)
    const el = container.querySelector('[data-slot="skeleton"]') as HTMLElement
    expect(el.className).toContain('cap-shimmer')
    expect(el.getAttribute('aria-hidden')).toBe('true')
    expect(el.style.width).toBe('120px')
  })
  it('is static under reduced motion', () => {
    reduced.value = true
    const { container } = render(<Skeleton shape="circle" />)
    const el = container.querySelector('[data-slot="skeleton"]') as HTMLElement
    expect(el.className).not.toContain('cap-shimmer')
    expect(el.className).toContain('rounded-full')
  })
  it('composed skeletons render', () => {
    render(<StatCardSkeleton />)
    expect(screen.getByRole('status').textContent).toContain('Cargando')
    const { container } = render(<TableRowSkeleton columns={3} />)
    expect(container.querySelectorAll('[data-slot="skeleton"]').length).toBe(3)
  })
})

describe('ErrorState', () => {
  it('renders default title, message, alert role', () => {
    render(<ErrorState message="Revisa tu conexión e inténtalo de nuevo." />)
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(screen.getByText('No pudimos cargar esto')).toBeTruthy()
    expect(screen.getByText('Revisa tu conexión e inténtalo de nuevo.')).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })
  it('calls onRetry on click', async () => {
    const onRetry = vi.fn()
    render(<ErrorState message="x" onRetry={onRetry} />)
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })
  it('accepts custom labels', () => {
    render(<ErrorState title="T" message="m" onRetry={() => {}} retryLabel="Probar de nuevo" />)
    expect(screen.getByRole('button', { name: 'Probar de nuevo' })).toBeTruthy()
  })
})

describe('EmptyState', () => {
  it('renders title, message and action', () => {
    render(<EmptyState title="Aún no hay movimientos" message="Registra el primero." action={<button>Registrar</button>} />)
    expect(screen.getByRole('heading', { name: 'Aún no hay movimientos' })).toBeTruthy()
    expect(screen.getByText('Registra el primero.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Registrar' })).toBeTruthy()
  })
  it('supports h1 and no action', () => {
    render(<EmptyState headingAs="h1" title="Vacío" message="m" />)
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })
})
