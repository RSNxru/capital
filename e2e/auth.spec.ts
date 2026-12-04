import { test, expect } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { createHmac } from 'node:crypto'
import { existsSync } from 'node:fs'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')

const url = process.env.SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const ownerEmail = process.env.OWNER_EMAIL
const PASSWORD = 'E2e-Test-Pass-123!'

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

test('sin sesión redirige a /login', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/login/)
})

test('/verify y /security/mfa sin sesión redirigen a /login', async ({ page }) => {
  await page.goto('/verify')
  await expect(page).toHaveURL(/\/login/)
  await page.goto('/security/mfa')
  await expect(page).toHaveURL(/\/login/)
})

async function stackReachable(): Promise<boolean> {
  if (!url || !serviceKey || !ownerEmail) return false
  try {
    return (await fetch(`${url}/auth/v1/health`, { headers: { apikey: serviceKey } })).ok
  } catch {
    return false
  }
}

test.describe('flujo del dueño (Supabase local real)', () => {
  test.describe.configure({ mode: 'serial' })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let admin: any
  let userId: string
  let totpSecret = ''

  test.beforeAll(async () => {
    const reachable = await stackReachable()
    if (reachable && !['localhost', '127.0.0.1'].includes(new URL(url!).hostname)) {
      throw new Error('SUPABASE_URL no es local: el e2e borra/crea usuarios y se niega a correr contra otro host.')
    }
    if (!reachable && process.env.CI) throw new Error('Stack Supabase inalcanzable bajo CI: el e2e del dueño no puede omitirse.')
    test.skip(!reachable, 'Stack Supabase local no disponible')
    admin = createClient(url!, serviceKey!, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data: list } = await admin.auth.admin.listUsers()
    for (const u of list?.users ?? []) if (u.email === ownerEmail!.toLowerCase()) await admin.auth.admin.deleteUser(u.id)
    const { data, error } = await admin.auth.admin.createUser({ email: ownerEmail!.toLowerCase(), password: PASSWORD, email_confirm: true })
    if (error) throw error
    userId = data.user.id
  })

  test.afterAll(async () => {
    if (admin && userId) await admin.auth.admin.deleteUser(userId)
  })

  test('login -> enrolar TOTP -> shell -> códigos de respaldo -> logout -> reto TOTP', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/\/login/)
    await page.getByPlaceholder('Correo').fill(ownerEmail!)
    await page.getByPlaceholder('Contraseña').fill(PASSWORD)
    await page.getByRole('button', { name: 'Entrar' }).click()

    // AAL1 -> el shell redirige a /verify (enrolamiento, primera vez).
    await expect(page).toHaveURL(/\/verify/)
    await page.getByRole('button', { name: 'Configurar autenticador' }).click()
    const secret = (await page.getByTestId('totp-secret').textContent())!.trim()
    totpSecret = secret
    await page.getByLabel('Código de 6 dígitos').fill(totpNow(secret))
    await page.getByRole('button', { name: 'Activar' }).click()

    await expect(page.getByTestId('dashboard')).toBeVisible()
    await expect(page).toHaveURL(/\/$/)

    // Códigos de respaldo (requiere AAL2), mostrados una vez.
    await page.getByRole('link', { name: 'Seguridad' }).click()
    await page.getByRole('button', { name: 'Generar códigos de respaldo' }).click()
    await expect(page.getByTestId('backup-codes').locator('li')).toHaveCount(10)

    // Logout -> sin acceso.
    await page.getByRole('button', { name: 'Salir' }).click()
    await expect(page).toHaveURL(/\/login/)
    await page.goto('/')
    await expect(page).toHaveURL(/\/login/)

    // Segundo login: ahora hay factor -> reto (sin QR).
    await page.getByPlaceholder('Correo').fill(ownerEmail!)
    await page.getByPlaceholder('Contraseña').fill(PASSWORD)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page).toHaveURL(/\/verify/)
    await expect(page.getByTestId('totp-secret')).toHaveCount(0)
    await page.getByLabel('Código de 6 dígitos').fill(totpNow(secret))
    await page.getByRole('button', { name: 'Verificar' }).click()
    await expect(page.getByTestId('dashboard')).toBeVisible()

    // Sesión válida pero SIN cookie de actividad firmada => expirada (falla cerrado).
    await page.context().clearCookies({ name: 'capital_last_activity' })
    await page.goto('/')
    await expect(page).toHaveURL(/\/login\?expired=1/)

    // Cookie de actividad alterada => expirada también.
    await page.getByPlaceholder('Correo').fill(ownerEmail!)
    await page.getByPlaceholder('Contraseña').fill(PASSWORD)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await page.getByLabel('Código de 6 dígitos').fill(totpNow(secret))
    await page.getByRole('button', { name: 'Verificar' }).click()
    await expect(page.getByTestId('dashboard')).toBeVisible()
    await page.context().addCookies([{ name: 'capital_last_activity', value: '1.forged', url: `http://localhost:${process.env.E2E_PORT ?? '3000'}` }])
    await page.goto('/')
    await expect(page).toHaveURL(/\/login\?expired=1/)
  })

  test('móvil: al cerrar el drawer (Esc) el foco vuelve al botón de menú', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto('/login')
    await page.getByPlaceholder('Correo').fill(ownerEmail!)
    await page.getByPlaceholder('Contraseña').fill(PASSWORD)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await page.getByLabel('Código de 6 dígitos').fill(totpNow(totpSecret))
    await page.getByRole('button', { name: 'Verificar' }).click()
    await expect(page.getByTestId('dashboard')).toBeVisible()

    const trigger = page.getByRole('button', { name: 'Abrir menú' })
    await trigger.click()
    await expect(page.getByRole('dialog', { name: 'Menú principal' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(trigger).toBeFocused()

    await trigger.click()
    await page.getByRole('button', { name: 'Cerrar menú' }).click()
    await expect(trigger).toBeFocused()
  })
})
