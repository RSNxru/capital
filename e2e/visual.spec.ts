import { test, expect } from '@playwright/test'

const VIEWPORTS = [
  { name: 'móvil', width: 375, height: 812 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'escritorio', width: 1280, height: 800 },
]

for (const vp of VIEWPORTS) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`login sin desbordamiento horizontal: ${vp.name} (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await page.goto('/login')
      await expect(page.getByRole('heading', { name: 'Inicia sesión' })).toBeVisible()
      await expect(page.getByLabel('Correo')).toBeVisible()
      await expect(page.getByLabel('Contraseña')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow).toBeLessThanOrEqual(0)
      const isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'))
      expect(isDark).toBe(scheme === 'dark')
    })
  }
}
