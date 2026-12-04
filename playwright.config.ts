import { defineConfig, devices } from '@playwright/test'

// Puerto por defecto 3000; E2E_PORT solo permite sortear un puerto ocupado por otro proyecto local.
const port = process.env.E2E_PORT ?? '3000'
const origin = `http://localhost:${port}`

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  // Los specs del dueño comparten el único OWNER_EMAIL (crean/borran ese usuario): no pueden solaparse.
  workers: 1,
  reporter: 'list',
  use: { baseURL: origin, trace: 'on-first-retry' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npm run dev -- --port ${port}`,
    url: origin,
    reuseExistingServer: !process.env.CI,
  },
})
