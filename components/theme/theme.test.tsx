// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeToggle } from './theme-toggle'
import { THEME_BOOTSTRAP, THEME_KEY } from './theme'
import SettingsPage from '@/app/(protected)/settings/page'
import MfaPage from '@/app/(protected)/security/mfa/page'

vi.mock('server-only', () => ({}))
vi.mock('@/app/(protected)/security/mfa/actions', () => ({ generateBackupCodesAction: async () => null }))

beforeEach(() => {
  localStorage.clear()
  document.documentElement.className = ''
})
afterEach(cleanup)

describe('ThemeToggle', () => {
  it('switches the .dark class and persists the choice', async () => {
    const user = userEvent.setup()
    render(<ThemeToggle />)
    await user.click(screen.getByRole('button', { name: 'Oscuro' }))
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(localStorage.getItem(THEME_KEY)).toBe('dark')
    expect(screen.getByRole('button', { name: 'Oscuro' }).getAttribute('aria-pressed')).toBe('true')
    await user.click(screen.getByRole('button', { name: 'Claro' }))
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(localStorage.getItem(THEME_KEY)).toBe('light')
    await user.click(screen.getByRole('button', { name: 'Sistema' }))
    expect(localStorage.getItem(THEME_KEY)).toBeNull()
  })
  it('bootstrap script applies the stored theme before paint', () => {
    localStorage.setItem(THEME_KEY, 'dark')
    new Function(THEME_BOOTSTRAP)()
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })
})

describe('Settings', () => {
  it('renders theme and read-only es-CL info', () => {
    render(<SettingsPage />)
    expect(screen.getByRole('heading', { name: 'Configuración' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Tema de color' })).toBeTruthy()
    expect(screen.getByText('America/Santiago')).toBeTruthy()
    expect(screen.getByText(/CLP/)).toBeTruthy()
  })
})

describe('Security center', () => {
  it('shows pending deferred items and the backup-codes action', () => {
    render(<MfaPage />)
    expect(screen.getAllByText('Pendiente')).toHaveLength(2)
    expect(screen.getByText(/correo del propietario/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Generar códigos de respaldo' })).toBeTruthy()
  })
})
