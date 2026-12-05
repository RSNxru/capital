# CAPITAL — Plan 3: Núcleo Financiero (v1)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Dar vida financiera a CAPITAL: el dueño registra cuentas, categorías, ingresos/gastos y transferencias; el ledger mantiene saldos con integridad transaccional; y el dashboard pasa de estados vacíos a **datos reales** (patrimonio neto, flujo del mes, últimos movimientos) — todo en CLP, es-CL, tras AAL2.

**Architecture:** Opción B (capa de servicios tipada). Toda mutación de dinero pasa por `lib/finance/*` con Zod en el borde, `requireAAL2()`, idempotencia y una transacción atómica; RLS owner-only + AAL2 como defensa en profundidad. Se construye sobre la fundación (auth/guards/RLS) y el sistema de diseño (componentes `ui`/`finance`/`charts`/`states`, shell).

**Tech Stack:** Next 16 App Router · TS strict · Supabase Postgres (+ migraciones) · Zod · Recharts/TanStack (ya integrados) · Vitest · Playwright.

**Spec:** `docs/specs/2026-11-29-capital-design.md` (§5 arquitectura, §6 seguridad, §7 módulos) + este plan (modelo de ledger).

## Global Constraints
- Dinero en **BIGINT CLP** (pesos enteros), es-CL, America/Santiago. Nunca float.
- **Toda escritura de dinero**: `requireAAL2()` + validación Zod en servidor + idempotencia + transacción atómica. RLS owner-only en cada tabla nueva, con `with check` y predicado **AAL2** en INSERT/UPDATE (como los códigos de respaldo).
- **Transferencias internas NO se cuentan como ingreso ni gasto** (nunca entran en los agregados income/expense).
- **No introducir datos financieros ficticios como reales.** Lo único que se siembra son **categorías por defecto** (nombres es-CL = configuración, no movimientos). El dashboard muestra datos reales del dueño o estados vacíos.
- No tocar la lógica de la fundación (guards/auth/RLS base). Las pruebas existentes (unit + e2e) siguen verdes.

## Modelo de ledger (ruling)
- `transactions` (cabecera): `kind` ('income'|'expense'|'transfer'), `occurred_at` (date), `description`, `category_id` (solo income/expense), `amount_clp` (bruto, positivo), timestamps. Transfer guarda el par via sus entries.
- `entries` (doble registro): `transaction_id`, `account_id`, `amount_clp` **con signo** (+ entra, − sale). Income = 1 entry (+). Expense = 1 entry (−). Transfer = 2 entries (− origen, + destino) que **suman 0** (dinero conservado). Modelo deliberado de finanzas personales: doble asiento para transferencias (conservado), asiento único para income/expense (flujo con el "mundo exterior").
- `accounts.opening_balance_clp` (ALTER, default 0) = saldo inicial. `accounts.balance_clp` es el **saldo cacheado** = `opening_balance_clp + sum(entries)`, mantenido por **trigger** dentro de la misma transacción. Invariante testeado: `balance_clp == opening + sum(entries)`; para toda transfer, las 2 entries suman 0.
- Agregados: income/expense = `sum(transactions.amount_clp where kind in income/expense)`, **nunca** transfer. Patrimonio neto = `sum(accounts.balance_clp)`.

## Review Focus
1. Transferencia contada como ingreso/gasto → debe quedar EXCLUIDA de los agregados y del flujo. *(T2, T6, T7)*
2. Escritura de dinero desde sesión AAL1 (sin 2FA fresco) → denegada por servicio Y por RLS. *(T2, T8)*
3. Saldo que se desincroniza del ledger (balance_clp ≠ opening+Σentries) → el trigger/invariante lo impide. *(T1)*
4. Importe 0 o negativo, cuenta inexistente o de otro dueño (IDOR) en un movimiento → rechazado. *(T2, T8)*
5. Doble envío del mismo movimiento (idempotencia) → no duplica. *(T2)*

---

### Task 1: Esquema del ledger + saldo por trigger (migración 0003)
**Files:** `supabase/migrations/0003_ledger.sql`, `supabase/tests/ledger.test.ts`.
- [ ] **Step 1:** Escribe `0003_ledger.sql`: `alter table accounts add column opening_balance_clp bigint not null default 0`; crea `transactions` y `entries` (BIGINT, owner_id default auth.uid(), FKs a accounts/categories con owner enforce); índices por owner/account/occurred_at; `enable`+`force` RLS; políticas owner-only con `with check (owner_id = auth.uid() and (auth.jwt()->>'aal')='aal2')` en INSERT/UPDATE (SELECT solo owner); trigger `AFTER INSERT/UPDATE/DELETE on entries` que recomputa `accounts.balance_clp = opening + Σentries` de la cuenta afectada.
- [ ] **Step 2:** Test de integración (stack local, patrón fail-loud en CI): insertar income/expense/transfer actualiza balance correctamente; transfer deja Σentries=0 y no cambia el patrimonio total; `balance_clp == opening+Σentries` siempre.
- [ ] **Step 3:** `supabase db reset`, corre el test. **Step 4: Commit** — `feat(db): ledger schema + trigger-maintained balances + RLS`

### Task 2: Capa de servicios de dinero
**Files:** `lib/finance/{ledger,transactions,transfers}.ts`, tests.
**Interfaces (Produces):** `recordIncome(input)`, `recordExpense(input)`, `recordTransfer(input)`, `listMovements(filter)`, `monthlyFlow(range)`, `netWorth()` — todas async, server-only.
- [ ] **Step 1:** Implementa los servicios: Zod en el borde (amount_clp entero > 0; account/category del dueño; occurred_at válido), `requireAAL2()`, **clave de idempotencia** (rechaza duplicado), inserción atómica (transaction + entries) vía RPC `SECURITY INVOKER` o transacción; transfer = 2 entries conservadas, kind='transfer'. Agregados excluyen transfer.
- [ ] **Step 2:** Tests en vivo: transfer NO cuenta como income/expense; AAL1 denegado; importe ≤0 rechazado; cuenta de otro dueño rechazada (IDOR); doble envío idempotente.
- [ ] **Step 3: Commit** — `feat(finance): money services (income/expense/transfer, aggregates)`

### Task 3: Módulo Cuentas
**Files:** `lib/finance/accounts.ts`, `app/(protected)/accounts/*`, tests.
- [ ] CRUD de cuentas (crear/editar/archivar; tipo; opening_balance), saldo derivado; server actions con `requireAAL2()`; UI: lista con `AccountCard`, formulario (Form/Field+Zod), estado vacío cuando no hay cuentas. Reemplaza el EmptyState placeholder de `/accounts`. Test + **Commit** `feat(accounts): module + UI`.

### Task 4: Módulo Categorías + semilla por defecto
**Files:** `lib/finance/categories.ts`, `app/(protected)/categories/*` (o dentro de ajustes), seed, tests.
- [ ] CRUD de categorías (kind income/expense, presupuesto mensual opcional); **siembra categorías por defecto es-CL** en el primer uso (Sueldo, Arriendo, Alimentación, Transporte, Servicios, Salud, Ocio…); UI de gestión. Test + **Commit** `feat(categories): module + es-CL defaults`.

### Task 5: Ingresos y gastos (Movimientos)
**Files:** `app/(protected)/transactions/*`, tests.
- [ ] Formulario de movimiento (tipo ingreso/gasto, cuenta, categoría, importe CLP, fecha, descripción) con Zod → `recordIncome`/`recordExpense`; lista con `DataTable` + `MoneyAmount` (filtros por mes/categoría/cuenta), editar/eliminar (reauth para eliminar). Reemplaza el EmptyState de `/transactions`. Test + **Commit** `feat(transactions): record/list/edit income & expense`.

### Task 6: Transferencias entre cuentas
**Files:** `app/(protected)/transactions/transfer/*` (o un modo del formulario), tests.
- [ ] Formulario de transferencia (origen, destino, importe, fecha) → `recordTransfer` (par de entries); se muestra en la lista marcada como **interna** y nunca suma a ingresos/gastos. Validación: origen≠destino, ambas del dueño. Test (en vivo) que confirma exclusión de agregados. **Commit** `feat(transfers): internal transfers (excluded from income/expense)`.

### Task 7: Dashboard con datos reales
**Files:** `app/(protected)/page.tsx` (y helpers), tests.
- [ ] Cablea el dashboard a los servicios: **patrimonio neto** = Σ saldos; stat cards de ingresos/gastos del mes (excl. transfer); **gráfico de flujo** desde agregados reales (Recharts, theme-aware); **últimos movimientos** desde `listMovements`. Mantiene los **estados vacíos** cuando no hay datos (dueño nuevo). Sin cifras ficticias. Mantiene `data-testid="dashboard"` (e2e). Test + **Commit** `feat(dashboard): real net worth, flow, movements`.

### Task 8: Verificación + pase de seguridad
**Files:** `e2e/finance.spec.ts`, ajustes.
- [ ] e2e en vivo: el dueño registra un ingreso → el dashboard lo refleja (patrimonio y flujo); una transferencia → NO aparece en ingresos/gastos; eliminar pide reauth. Pruebas negativas de RLS/AAL2 para `transactions`/`entries`. Corre la suite completa en modo CI (unit + e2e) verde, sin regresión de la fundación/diseño. **Commit** `test(finance): e2e + RLS/AAL2 negatives`.

---

## Self-Review
1. **Cobertura:** ledger+saldos(T1), servicios+integridad(T2), cuentas(T3), categorías(T4), movimientos(T5), transferencias(T6), dashboard real(T7), verificación(T8). Cubre §7 núcleo.
2. **Transfer excluida** tiene dueño en T2/T6/T7 y test en T2/T6.
3. **AAL2+RLS** en toda escritura (T1 políticas, T2 servicios, T8 negativas).
4. **Sin datos ficticios**: solo semilla de categorías (config); dashboard real o vacío.
5. **Proporción:** el plan fija esquema, firmas y pruebas; no transcribe implementación.

## Execution Handoff
Método: subagent-driven (como Planes 1 y 2).
