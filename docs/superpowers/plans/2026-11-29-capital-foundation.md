# CAPITAL — Plan 1: Fundación Segura

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dejar una app Next.js donde el único dueño inicia sesión con email + contraseña + TOTP (AAL2) y ve un shell protegido, con todo acceso no autorizado bloqueado y verificado por pruebas negativas.

**Architecture:** Monolito Next.js (App Router) en capas (UI → borde → servicios → datos), Opción B del diseño. La autorización (ownership + AAL2) vive en una capa de servicios/guards del servidor; RLS de Supabase es defensa en profundidad. Dinero en `BIGINT` CLP nominal (aquí solo se prepara el formateo y el esquema base).

**Tech Stack:** Next.js (App Router) · TypeScript estricto · Tailwind + shadcn/ui · Supabase (Postgres + Auth + MFA/TOTP) · Zod · Vitest · Playwright · GitHub Actions.

**Spec:** `docs/specs/2026-11-29-capital-design.md`

## Global Constraints

- TypeScript en **modo estricto**; sin `any` implícito.
- Next.js **App Router**; Server Components por defecto.
- Localización: **CLP**, formato **`es-CL`**, zona horaria **`America/Santiago`**.
- Dinero como **enteros** (`BIGINT` / `number` entero de pesos); **nunca** float.
- **Un único dueño**; identificador autorizado en variable de entorno, validado en **servidor**; **registro público deshabilitado**.
- Secretos **solo** en entorno; `.env.example` sin valores reales; nada sensible al repo.
- **No** datos financieros reales; datos ficticios en desarrollo.
- Entorno dev: **Windows** + Claude Code.

## Review Focus

Entradas/fallos que el spec implica y que ninguna "ruta feliz" ejercita; cada uno tiene su test en la tarea indicada:

1. **Acceso sin sesión** a una ruta/acción protegida → redirige a login / 401, nunca filtra datos. *(Tarea 6, 7)*
2. **Sesión AAL1** (autenticado pero sin TOTP verificado) pidiendo datos financieros → denegado hasta step-up. *(Tarea 5, 6)*
3. **Login de alguien que no es el dueño** (email válido pero fuera del allowlist) → rechazado en servidor. *(Tarea 4)*
4. **Código TOTP inválido o reutilizado** → rechazado; sin avanzar AAL. *(Tarea 5)*
5. **Variables de entorno faltantes/mal formadas** (p. ej. sin `OWNER_EMAIL`) → la app **falla al arrancar** (fail-fast), no arranca insegura. *(Tarea 2)*

---

## File Structure

- `lib/money.ts` — formateo/parseo CLP (es-CL), enteros.
- `lib/env.ts` — parseo y validación Zod de variables de entorno (fail-fast).
- `lib/db/client.ts` — factorías de cliente Supabase (servidor/navegador).
- `supabase/migrations/*.sql` — esquema base + RLS.
- `lib/auth/owner.ts` — allowlist del dueño + login/guards.
- `lib/auth/mfa.ts` — enrolamiento/verificación TOTP, códigos de respaldo.
- `lib/auth/guards.ts` — `requireOwner()`, `requireAAL2()`.
- `app/(auth)/login/` · `app/(protected)/` — rutas de login y shell protegido.
- `middleware.ts` — gate de sesión + rate limiting básico + inactividad.

---

### Task 1: Scaffold + utilidad de dinero CLP

**Files:**
- Create: project scaffold (`create-next-app` TS/App Router/Tailwind), `tsconfig.json` (strict), `.eslintrc`, `vitest.config.ts`, `playwright.config.ts`, `.github/workflows/ci.yml`, `.env.example`
- Create: `lib/money.ts`
- Test: `lib/money.test.ts`

**Interfaces:**
- Produces: `formatCLP(amountInteger: number): string`, `parseCLP(input: string): number`

- [ ] **Step 1: Write the failing test** — `lib/money.test.ts`
```ts
test('formatCLP formatea pesos enteros en es-CL', () => {
  expect(formatCLP(1234567)).toBe('$1.234.567')
  expect(formatCLP(0)).toBe('$0')
})
test('parseCLP invierte el formato y rechaza decimales', () => {
  expect(parseCLP('$1.234.567')).toBe(1234567)
})
```
- [ ] **Step 2: Run test to verify it fails** — `npx vitest run lib/money.test.ts` → FAIL (módulo no existe).
- [ ] **Step 3: Implement `formatCLP` / `parseCLP` en `lib/money.ts`** usando `Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 })`.
- [ ] **Step 4: Run test to verify it passes** → PASS.
- [ ] **Step 5: Verify tooling** — `npm run build`, `npm run lint`, `npx tsc --noEmit` pasan; CI corre lint+typecheck+test.
- [ ] **Step 6: Commit** — `chore: scaffold next.js + ci + money util`

---

### Task 2: Validación de entorno (fail-fast)

**Files:**
- Create: `lib/env.ts`
- Test: `lib/env.test.ts`

**Interfaces:**
- Produces: `env` (objeto validado) con `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `OWNER_EMAIL`.

- [ ] **Step 1: Write the failing test**
```ts
test('rechaza entorno sin OWNER_EMAIL', () => {
  expect(() => parseEnv({ SUPABASE_URL: 'https://x', SUPABASE_ANON_KEY: 'k' })).toThrow()
})
test('acepta entorno completo y válido', () => {
  expect(parseEnv(valid).OWNER_EMAIL).toBe('owner@example.com')
})
```
- [ ] **Step 2: Run test to verify it fails** → FAIL.
- [ ] **Step 3: Implement `parseEnv(raw): Env` con un esquema Zod** en `lib/env.ts`; exportar `env = parseEnv(process.env)` para fallo al arranque.
- [ ] **Step 4: Run test to verify it passes** → PASS.
- [ ] **Step 5: Commit** — `feat: env validation with fail-fast`

---

### Task 3: Cliente Supabase + esquema base con RLS

**Files:**
- Create: `lib/db/client.ts`, `supabase/migrations/0001_base.sql`
- Test: `supabase/tests/rls.test.ts` (integración contra Supabase local)

**Interfaces:**
- Produces: `createServerClient()`, `createBrowserClient()`; tablas `owner_profile`, `accounts`, `categories`, `audit_log` con `owner_id` y RLS deny-by-default.

- [ ] **Step 1: Write the failing test** (requiere `supabase start` local)
```ts
test('un cliente anónimo no lee accounts (RLS deny)', async () => {
  const { data, error } = await anon.from('accounts').select('*')
  expect(data ?? []).toHaveLength(0)
})
test('el dueño solo ve sus propias filas', async () => { /* seed + assert owner-only */ })
```
- [ ] **Step 2: Run test to verify it fails** → FAIL (sin tablas/políticas).
- [ ] **Step 3: Escribir `0001_base.sql`**: tablas con `owner_id uuid`, montos `BIGINT`, `timestamptz`; `ENABLE ROW LEVEL SECURITY`; políticas `using (owner_id = auth.uid())` y `revoke`/deny por defecto. Implementar las factorías en `lib/db/client.ts`.
- [ ] **Step 4: Run test to verify it passes** → PASS.
- [ ] **Step 5: Commit** — `feat: base schema + deny-by-default RLS`

---

### Task 4: Login del único dueño (allowlist en servidor)

**Files:**
- Create: `lib/auth/owner.ts`, `app/(auth)/login/page.tsx`, `app/(auth)/login/actions.ts`
- Test: `lib/auth/owner.test.ts`

**Interfaces:**
- Consumes: `env.OWNER_EMAIL`, `createServerClient` (Task 2, 3)
- Produces: `assertIsOwner(email: string): void` (lanza si no es el dueño); `loginAction(formData)` (Server Action)

- [ ] **Step 1: Write the failing test**
```ts
test('rechaza email que no es el dueño', () => {
  expect(() => assertIsOwner('intruso@example.com')).toThrow('No autorizado')
})
test('acepta el email del dueño', () => {
  expect(() => assertIsOwner(env.OWNER_EMAIL)).not.toThrow()
})
```
- [ ] **Step 2: Run test to verify it fails** → FAIL.
- [ ] **Step 3: Implement `assertIsOwner`** (comparación server-side contra `env.OWNER_EMAIL`) y `loginAction` que la llama **antes** de autenticar; sin ruta de signup público.
- [ ] **Step 4: Run test to verify it passes** → PASS.
- [ ] **Step 5: Commit** — `feat: single-owner login with server allowlist`

---

### Task 5: TOTP (enrolamiento + verificación → AAL2) + códigos de respaldo

**Files:**
- Create: `lib/auth/mfa.ts`, `app/(protected)/security/mfa/` (enrolar), `app/(auth)/verify/` (verificar)
- Test: `lib/auth/mfa.test.ts`

**Interfaces:**
- Consumes: `createServerClient`
- Produces: `enrollTotp()`, `verifyTotp(code: string)`, `generateBackupCodes(): string[]`, `redeemBackupCode(code: string): boolean`

- [ ] **Step 1: Write the failing test**
```ts
test('código TOTP inválido no eleva AAL', async () => {
  await expect(verifyTotp('000000')).rejects.toThrow()
})
test('código de respaldo se canjea una sola vez', async () => {
  const [c] = await generateBackupCodes()
  expect(await redeemBackupCode(c)).toBe(true)
  expect(await redeemBackupCode(c)).toBe(false)
})
```
- [ ] **Step 2: Run test to verify it fails** → FAIL.
- [ ] **Step 3: Implement** sobre Supabase MFA (`mfa.enroll`/`challenge`/`verify`); códigos de respaldo almacenados **con hash**, canje marca como usado.
- [ ] **Step 4: Run test to verify it passes** → PASS.
- [ ] **Step 5: Commit** — `feat: TOTP enrollment/verification + backup codes`

---

### Task 6: Guards de autorización (ownership + AAL2)

**Files:**
- Create: `lib/auth/guards.ts`
- Test: `lib/auth/guards.test.ts`

**Interfaces:**
- Consumes: sesión de `createServerClient`, `assertIsOwner`
- Produces: `requireOwner(): Promise<Session>`, `requireAAL2(): Promise<Session>` (redirigen/lanzan si no se cumple)

- [ ] **Step 1: Write the failing test**
```ts
test('requireAAL2 rechaza sesión aal1', async () => {
  await expect(requireAAL2(fakeSession('aal1'))).rejects.toThrow()
})
test('requireAAL2 pasa con sesión aal2 del dueño', async () => {
  await expect(requireAAL2(fakeSession('aal2', env.OWNER_EMAIL))).resolves.toBeTruthy()
})
```
- [ ] **Step 2: Run test to verify it fails** → FAIL.
- [ ] **Step 3: Implement `requireOwner` / `requireAAL2`** leyendo el nivel AAL de la sesión y `assertIsOwner`. Esta es la pieza que la capa de servicios usará en todo el núcleo financiero.
- [ ] **Step 4: Run test to verify it passes** → PASS.
- [ ] **Step 5: Commit** — `feat: ownership + AAL2 authorization guards`

---

### Task 7: Shell protegido + middleware (sesión, inactividad, rate limiting)

**Files:**
- Create: `app/(protected)/layout.tsx`, `app/(protected)/page.tsx` (dashboard vacío), `middleware.ts`
- Test: `e2e/auth.spec.ts` (Playwright)

**Interfaces:**
- Consumes: `requireAAL2` (Task 6)

- [ ] **Step 1: Write the failing test (Playwright)**
```ts
test('sin sesión redirige a /login', async ({ page }) => {
  await page.goto('/'); await expect(page).toHaveURL(/\/login/)
})
test('dueño con AAL2 ve el shell', async ({ page }) => { /* login + totp + assert shell */ })
```
- [ ] **Step 2: Run test to verify it fails** → FAIL.
- [ ] **Step 3: Implement** el layout protegido (llama `requireAAL2`), logout, y `middleware.ts` con gate de sesión, **cierre por inactividad (15 min)** y rate limiting básico en rutas de auth.
- [ ] **Step 4: Run test to verify it passes** → PASS.
- [ ] **Step 5: Commit** — `feat: protected shell + session/inactivity/rate-limit middleware`

---

## Self-Review

1. **Spec coverage** — Fundación cubre del spec: single-owner (T4), TOTP/AAL2 (T5/T6), RLS deny-by-default (T3), validación servidor/env (T2), dinero entero es-CL (T1), sesiones/inactividad/rate-limit (T7), recuperación por códigos de respaldo (T5). CSP/HSTS/CSP-headers y auditoría completa se refuerzan en el **Plan 5 (endurecimiento)**; el esquema `audit_log` queda creado en T3.
2. **Step scan** — cada paso define exactamente una cosa (test con aserciones, o firma + archivo). Sin "TBD".
3. **Type consistency** — `requireAAL2`/`requireOwner` (T6) se consumen en T7; `assertIsOwner` (T4) se reusa en T6; nombres consistentes.
4. **Review Focus** — los 5 ítems tienen test en T2/T4/T5/T6/T7.
5. **Proportion** — plan > firmas/tests, sin cuerpos de función transcritos. OK.

---

## Execution Handoff

Plan completo y guardado. Pendiente: elección de método de ejecución (ver mensaje de entrega).
