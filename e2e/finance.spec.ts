import { test, expect, type Page } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { createHmac } from 'node:crypto'
import { existsSync } from 'node:fs'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')

const url = process.env.SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const ownerEmail = process.env.OWNER_EMAIL
const PASSWORD = 'E2e-Fin-Pass-123!'

// RFC 6238 (SHA-1, 30 s, 6 dígitos).
function totpNow(secretB32: string): string {
  const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  let bits = ''
  for (const ch of secretB32.replace(/=+$/, '').toUpperCase()) bits += alpha.indexOf(ch).toString(2).padStart(5, '0')
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)))
  const buf = Buffer.alloc(8)
  buf.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)))
  const h = createHmac('sha1', key).update(buf).digest()
  const o = h[h.length - 1] & 0xf
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]
  return String(n % 1_000_000).padStart(6, '0')
}

async function stackReachable(): Promise<boolean> {
  if (!url || !serviceKey || !ownerEmail) return false
  try {
    return (await fetch(`${url}/auth/v1/health`, { headers: { apikey: serviceKey } })).ok
  } catch {
    return false
  }
}

test.describe('finanzas del dueño (Supabase local real)', () => {
  test.describe.configure({ mode: 'serial' })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let admin: any
  let userId = ''
  let totpSecret = ''
  let accA = ''
  let accB = ''

  test.beforeAll(async () => {
    const reachable = await stackReachable()
    if (reachable && !['localhost', '127.0.0.1'].includes(new URL(url!).hostname)) {
      throw new Error('SUPABASE_URL no es local: el e2e borra/crea usuarios y se niega a correr contra otro host.')
    }
    if (!reachable && process.env.CI) throw new Error('Stack Supabase inalcanzable bajo CI: el e2e de finanzas no puede omitirse.')
    test.skip(!reachable, 'Stack Supabase local no disponible')
    admin = createClient(url!, serviceKey!, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data: list } = await admin.auth.admin.listUsers()
    for (const u of list?.users ?? []) if (u.email === ownerEmail!.toLowerCase()) await admin.auth.admin.deleteUser(u.id)
    const { data, error } = await admin.auth.admin.createUser({ email: ownerEmail!.toLowerCase(), password: PASSWORD, email_confirm: true })
    if (error) throw error
    userId = data.user.id
  })

  test.afterAll(async () => {
    if (admin && userId) await admin.auth.admin.deleteUser(userId) // cascada a cuentas y movimientos
  })

  // Cada prueba parte de datos propios y limpios (sin depender de la anterior).
  test.beforeEach(async () => {
    await admin.from('transactions').delete().eq('owner_id', userId)
    await admin.from('accounts').delete().eq('owner_id', userId)
    const mk = async (name: string, opening: number) => {
      const { data, error } = await admin.from('accounts').insert({ owner_id: userId, name, type: 'checking', opening_balance_clp: opening }).select('id').single()
      if (error) throw error
      return data.id as string
    }
    accA = await mk('Cuenta E2E A', 100_000)
    accB = await mk('Cuenta E2E B', 50_000)
  })

  const bal = async (id: string) => {
    const { data, error } = await admin.from('accounts').select('balance_clp').eq('id', id).single()
    if (error) throw error
    return Number(data.balance_clp)
  }

  async function loginAal2(page: Page) {
    await page.goto('/login')
    await page.getByPlaceholder('Correo').fill(ownerEmail!)
    await page.getByPlaceholder('Contraseña').fill(PASSWORD)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page).toHaveURL(/\/verify/)
    if (!totpSecret) {
      await page.getByRole('button', { name: 'Configurar autenticador' }).click()
      totpSecret = (await page.getByTestId('totp-secret').textContent())!.trim()
      await page.getByLabel('Código de 6 dígitos').fill(totpNow(totpSecret))
      await page.getByRole('button', { name: 'Activar' }).click()
    } else {
      await page.getByLabel('Código de 6 dígitos').fill(totpNow(totpSecret))
      await page.getByRole('button', { name: 'Verificar' }).click()
    }
    await expect(page.getByTestId('dashboard')).toBeVisible()
  }

  async function openNewMovement(page: Page) {
    await page.goto('/transactions')
    await page.getByRole('button', { name: 'Nuevo movimiento' }).click()
  }

  async function recordIncome(page: Page, accountName: string, amount: string, description: string) {
    await openNewMovement(page)
    await page.getByRole('button', { name: 'Ingreso', exact: true }).click()
    await page.getByRole('form', { name: 'Nuevo movimiento' }).getByRole('combobox', { name: 'Cuenta', exact: true }).selectOption({ label: accountName })
    await page.getByLabel('Importe (CLP)').fill(amount)
    await page.getByLabel('Descripción').fill(description)
    await page.getByRole('button', { name: 'Registrar ingreso' }).click()
    await expect(page.getByRole('cell', { name: description, exact: true })).toBeVisible()
  }

  const stat = (page: Page, id: 'stat-ingresos' | 'stat-gastos') => page.getByTestId(id).innerText()

  test('registrar un ingreso por la UI: el dashboard sube el patrimonio y muestra el ingreso del mes y el flujo', async ({ page }) => {
    await loginAal2(page)
    await expect(page.getByTestId('net-worth')).toHaveText('$150.000') // 100.000 + 50.000 de apertura

    await recordIncome(page, 'Cuenta E2E A', '250.000', 'Sueldo e2e')
    expect(await bal(accA)).toBe(350_000)

    await page.goto('/')
    await expect(page.getByTestId('net-worth')).toHaveText('$400.000')
    await expect(page.getByTestId('stat-ingresos')).toContainText('$250.000')
    await expect(page.getByTestId('stat-gastos')).toContainText('$0')
    await expect(page.getByTestId('panel-flujo')).toContainText('Ingresos y gastos') // gráfico real, no vacío
    await expect(page.getByTestId('panel-flujo')).not.toContainText('Aún no hay movimientos')
    await expect(page.getByTestId('recent-movement').first()).toContainText('Sueldo e2e')
    await expect(page.getByTestId('recent-movement').first()).toContainText('+$250.000')
  })

  test('una transferencia mueve saldos pero NO cuenta como ingreso ni gasto', async ({ page }) => {
    await loginAal2(page)
    await recordIncome(page, 'Cuenta E2E A', '10.000', 'Base e2e')
    await page.goto('/')
    const worth0 = await page.getByTestId('net-worth').innerText()
    const inc0 = await stat(page, 'stat-ingresos')
    const exp0 = await stat(page, 'stat-gastos')
    expect(inc0).toContain('$10.000')

    await openNewMovement(page)
    await page.getByRole('button', { name: 'Transferencia', exact: true }).click()
    await page.getByLabel('Cuenta origen').selectOption({ label: 'Cuenta E2E A' })
    await page.getByLabel('Cuenta destino').selectOption({ label: 'Cuenta E2E B' })
    await page.getByLabel('Importe (CLP)').fill('40.000')
    await page.getByLabel('Descripción').fill('Ahorro e2e')
    await page.getByRole('button', { name: 'Registrar transferencia' }).click()
    await expect(page.getByRole('cell', { name: 'Ahorro e2e', exact: true })).toBeVisible()

    // Solo se movieron los saldos: A baja y B sube lo mismo.
    expect(await bal(accA)).toBe(110_000 - 40_000)
    expect(await bal(accB)).toBe(50_000 + 40_000)

    await page.goto('/')
    await expect(page.getByTestId('net-worth')).toHaveText(worth0)
    expect(await stat(page, 'stat-ingresos')).toBe(inc0)
    expect(await stat(page, 'stat-gastos')).toBe(exp0)
    // Aparece en "últimos movimientos" como interna, sin signo.
    await expect(page.getByTestId('recent-movement').first()).toContainText('Interna')
  })

  test('eliminar un movimiento (ruta AAL2) lo quita y revierte el saldo', async ({ page }) => {
    await loginAal2(page)
    await recordIncome(page, 'Cuenta E2E B', '30.000', 'Borrar e2e')
    expect(await bal(accB)).toBe(80_000)
    await page.goto('/')
    await expect(page.getByTestId('net-worth')).toHaveText('$180.000')

    await page.goto('/transactions')
    page.once('dialog', (d) => d.accept())
    await page.getByRole('button', { name: /Eliminar\s+Borrar e2e/ }).click()
    await expect(page.getByRole('cell', { name: 'Borrar e2e', exact: true })).toHaveCount(0)

    await expect.poll(() => bal(accB)).toBe(50_000)
    const { data } = await admin.from('transactions').select('id').eq('owner_id', userId)
    expect(data).toHaveLength(0)
    await page.goto('/')
    await expect(page.getByTestId('net-worth')).toHaveText('$150.000')
  })
})
