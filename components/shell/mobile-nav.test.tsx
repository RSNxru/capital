// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MobileNav } from './mobile-nav'

let mockPath = '/'
vi.mock('next/navigation', () => ({ usePathname: () => mockPath }))

afterEach(cleanup)

function setup() {
  render(
    <div id="app-shell">
      <MobileNav ownerEmail="a@b.cl" />
    </div>,
  )
}

describe('MobileNav drawer', () => {
  it('traps Tab, makes the background inert, locks scroll and restores focus', async () => {
    const user = userEvent.setup()
    setup()
    const trigger = screen.getByRole('button', { name: 'Abrir menú' })
    await user.click(trigger)
    const dialog = await screen.findByRole('dialog', { name: 'Menú principal' })
    expect(document.getElementById('app-shell')!.hasAttribute('inert')).toBe(true)
    expect(document.body.style.overflow).toBe('hidden')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cerrar menú' }))
    for (let i = 0; i < 12; i++) {
      await user.tab()
      expect(dialog.contains(document.activeElement)).toBe(true)
    }
    await user.keyboard('{Escape}')
    expect(document.activeElement).toBe(trigger)
    expect(document.getElementById('app-shell')!.hasAttribute('inert')).toBe(false)
    expect(document.body.style.overflow).toBe('')
  })
  it('restores focus on link click close', async () => {
    const user = userEvent.setup()
    setup()
    const trigger = screen.getByRole('button', { name: 'Abrir menú' })
    await user.click(trigger)
    await user.click(await screen.findByRole('link', { name: 'Seguridad' }))
    await waitFor(() => expect(document.activeElement).toBe(trigger))
  })
  it('does not reopen when returning to the path it was opened on', async () => {
    const user = userEvent.setup()
    mockPath = '/a'
    const ui = () => (
      <div id="app-shell">
        <MobileNav ownerEmail="a@b.cl" />
      </div>
    )
    const { rerender } = render(ui())
    await user.click(screen.getByRole('button', { name: 'Abrir menú' }))
    await screen.findByRole('dialog')
    mockPath = '/b'
    rerender(ui())
    // (el nodo puede seguir montado durante la animación de salida: se comprueba el estado abierto)
    await waitFor(() => expect(document.body.style.overflow).toBe(''))
    mockPath = '/a'
    rerender(ui())
    expect(screen.getByRole('button', { name: 'Abrir menú' }).getAttribute('aria-expanded')).toBe('false')
    expect(document.body.style.overflow).toBe('')
    expect(document.getElementById('app-shell')!.hasAttribute('inert')).toBe(false)
    mockPath = '/'
  })
})
