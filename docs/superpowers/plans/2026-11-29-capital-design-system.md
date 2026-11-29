# CAPITAL — Plan 2: Sistema de Diseño ("Private Ledger")

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un sistema de diseño definitivo para CAPITAL — fiel a la ESTRUCTURA de `DESIGN.md` (layout, componentes, radios, escala tipográfica Geist, superficies, sombras) pero re-vestido en paleta **café/espresso** — con tokens claro/oscuro, componentes shadcn re-tematizados, shell/navegación, dashboard, componentes financieros, tablas/gráficos/formularios, estados (carga/error/vacío), pantallas de configuración y seguridad, responsive y animaciones discretas.

**Architecture:** La UI se construye sobre la fundación existente (App Router, guards `requireAAL2`, es-CL). `DESIGN.md` es la fuente de verdad estructural; la paleta monocroma se sustituye por café/espresso vía un token layer (Tailwind v4 `@theme` + CSS vars). Componentes shadcn/ui re-tematizados por tokens. Recharts, TanStack Table y Motion re-tematizados. **La fundación de seguridad y las pruebas existentes no se tocan salvo para envolver vistas ya existentes en el nuevo shell.**

**Tech Stack:** Next.js 16 App Router · TS strict · Tailwind v4 · shadcn/ui · Motion · Recharts · TanStack Table · Lucide · (Geist font).

**Spec:** `docs/specs/2026-11-29-capital-design.md` (§9 sistema de diseño) + `DESIGN.md` (estructura) + este plan (mapeo de paleta).

## Global Constraints

- **Estructura = `DESIGN.md`** literal: radios **18px interactivo / 24px contenedor** (10 nested, 6 small); escala tipográfica y pesos de la tabla de `DESIGN.md`; apilado de 3 superficies (canvas→sidebar→card); sombra sutil en capas; do's & don'ts.
- **Tipografía: Geist** (sustituto Inter), pesos 400/500/600; cifras **tabulares** para dinero.
- **Paleta café** (sustituye la monocroma), sin otros colores de marca más allá de `ember` (destructivo): marfil `#F2ECE2`, arena `#F7F2EA`, crema `#FDFBF7`, espresso `#221913`, café `#33251B`, café-suave `#897A68`, hairline `#E6DDD0`, ember `#C22A1C`. **Sin verde; sin bronce decorativo.** Positivo/negativo por tipografía+flecha (y ember para negativo), no por color de marca.
- **Modo claro y oscuro** (derivar el oscuro: fondo espresso, superficies cálidas, texto marfil, mismas reglas).
- Localización **es-CL**; dinero en CLP con `formatCLP` (ya existe).
- **Accesibilidad WCAG AA**: contraste, foco visible por teclado, `prefers-reduced-motion` respetado.
- **No romper la fundación:** `OWNER_EMAIL`, guards, RLS, auth y las **75 pruebas unit + e2e** siguen verdes. Nada de datos financieros ficticios presentados como reales (usar estados vacíos / etiquetas "ejemplo").
- Animación: un momento orquestado por pantalla como máximo; movimiento sobre todo como respuesta a la acción del usuario.

## Review Focus

- **Regresión de la fundación:** envolver `app/(protected)` en el nuevo shell no debe alterar el gate `requireAAL2` ni las rutas `/login`, `/verify`, `/security`. *(Tareas 3, 8)*
- **Contraste insuficiente** del texto café-suave sobre marfil/arena, y de los estados de foco — debe cumplir AA. *(Tarea 1, 9)*
- **Dark mode:** cada componente debe verse correcto en oscuro, no solo claro (sombras, hairlines, fills). *(cada tarea; verificación en 9)*
- **Datos ausentes/erróneos:** toda vista financiera debe tener estado **vacío** y **error** reales, no una tabla en blanco. *(Tarea 7)*
- **Movimiento reducido:** con `prefers-reduced-motion`, las animaciones de carga/transición no deben moverse. *(Tarea 9)*

## File Structure

- `app/globals.css` — `@theme` café (corrige el warning actual) + capas base.
- `lib/design/tokens.ts` — exports tipados de tokens (para JS: Recharts, Motion).
- `components/ui/*` — shadcn re-tematizados (button, input, badge, card, table, …).
- `components/finance/*` — MoneyAmount, StatBlock, AccountCard, DeltaIndicator, CategoryTag, …
- `components/states/*` — Skeleton, ErrorState, EmptyState.
- `components/shell/*` — Sidebar, TopBar, Breadcrumb, MobileNav.
- `app/(protected)/layout.tsx` — envuelve en el shell (mantiene `requireAAL2`).
- `app/(protected)/page.tsx` — dashboard.
- `app/(protected)/styleguide/page.tsx` — guía viva (dev) con todos los tokens/componentes.

---

### Task 1: Token layer (café) + guía viva + arreglo de `@theme`

**Files:** `app/globals.css`, `lib/design/tokens.ts`, `app/(protected)/styleguide/page.tsx`, `tailwind`/`postcss` config as needed.

- [ ] **Step 1:** Define el `@theme` de Tailwind v4 con la paleta café, la escala tipográfica Geist, radios (18/24/10/6), spacing y sombras de `DESIGN.md`; variables `.dark`. **Resuelve el warning "Unknown at rule @theme"** (verificar el pipeline PostCSS/Tailwind v4 correcto para Next 16; leer `node_modules/next/dist/docs/` si hace falta).
- [ ] **Step 2:** `lib/design/tokens.ts` exporta los valores (claro/oscuro) para consumo JS (Recharts/Motion), con un test unit que afirma que los hex clave existen y que claro≠oscuro.
- [ ] **Step 3:** `/styleguide` (solo dev, bajo el shell protegido) renderiza swatches de superficies/ink/ember, la escala tipográfica y el toggle claro/oscuro.
- [ ] **Step 4: Verify** — `npm run build` **sin** el warning `@theme`; `npm run test` sigue verde; a11y: contraste AA de ink/café-suave sobre cada superficie (documentar ratios).
- [ ] **Step 5: Commit** — `feat(design): café token layer + living styleguide, fix @theme`

### Task 2: Componentes base shadcn re-tematizados

**Files:** `components/ui/{button,input,badge,card}.tsx` (+ shadcn install), tests.
**Interfaces (Produces):** `Button` (variants: primary/ghost/outline/destructive), `Input`, `Badge` (solid/soft/outline), `Card` (+ `CardHeader`/`CardFooter`).

- [ ] **Step 1:** Instala shadcn y re-tematiza a los specs de `DESIGN.md` en café: filled = café `#33251B` texto marfil, ghost = arena, outline = hairline, destructive = ember; radios 18; input fill arena con ring hairline en foco; badges pill 18.
- [ ] **Step 2:** Tests de render/variantes (Vitest + testing-library) y foco por teclado visible.
- [ ] **Step 3: Verify** en `/styleguide`, claro y oscuro. **Step 4: Commit** — `feat(ui): base components (button/input/badge/card)`

### Task 3: App shell — sidebar, topbar, breadcrumb, nav móvil

**Files:** `components/shell/*`, `app/(protected)/layout.tsx` (envolver, **conservando `requireAAL2`**).
**Consumes:** guards (sin cambios).

- [ ] **Step 1:** Sidebar (superficie arena, nav con item activo café), TopBar con breadcrumb y trigger de búsqueda (⌘K visual), bloque de propietario (muestra `OWNER_EMAIL`), nav móvil colapsable.
- [ ] **Step 2:** Envuelve `(protected)/layout.tsx` sin tocar el gate; la e2e de auth (shell visible tras AAL2) debe seguir pasando.
- [ ] **Step 3: Verify** — Playwright: `/` tras login+AAL2 muestra el shell; responsive (sidebar→nav móvil). **Step 4: Commit** — `feat(shell): sidebar + topbar + responsive nav`

### Task 4: Dashboard principal

**Files:** `app/(protected)/page.tsx`, usa `components/finance/*` (Tarea 5) y charts (Tarea 6).

- [ ] **Step 1:** Hero de **patrimonio neto** (Stat Block, cifra tabular grande), fila de stat cards (cuentas/ingresos/gastos), panel de flujo (gráfico), panel de últimos movimientos (tabla). **Sin datos reales simulados:** usar estados vacíos reales ("Aún no hay movimientos") o datos claramente etiquetados como ejemplo solo en `/styleguide`.
- [ ] **Step 2: Verify** — render claro/oscuro, responsive, estados vacíos visibles cuando no hay datos. **Step 3: Commit** — `feat(dashboard): net worth hero + panels`

### Task 5: Componentes financieros reutilizables

**Files:** `components/finance/{MoneyAmount,StatBlock,AccountCard,DeltaIndicator,CategoryTag,ProgressMeter}.tsx`, tests.
**Interfaces:** `MoneyAmount({ cents|pesos, sign })` usa `formatCLP`; `DeltaIndicator({ value })` flecha+peso (ember si negativo), sin verde.

- [ ] **Step 1:** Implementa cada componente según tokens; `MoneyAmount` tabular, negativos en ember; `StatBlock` sin chrome (tipografía sola, por `DESIGN.md`).
- [ ] **Step 2:** Tests: `MoneyAmount` formatea CLP y marca signo; `DeltaIndicator` no usa verde.
- [ ] **Step 3: Verify** en `/styleguide`. **Step 4: Commit** — `feat(finance): reusable financial components`

### Task 6: Tablas, gráficos y formularios

**Files:** `components/ui/{table,form,select,…}.tsx`, Recharts wrapper `components/charts/*`.

- [ ] **Step 1:** TanStack Table re-tematizada (hairlines, densidad compacta, cifras tabulares, orden/paginación); Recharts con paleta café (ejes/grid hairline, barras café, tooltip card); formularios con Zod + display de error en la voz de la interfaz.
- [ ] **Step 2: Verify** — tabla y gráfico en claro/oscuro, responsive; formulario muestra errores accesibles. **Step 3: Commit** — `feat(ui): tables, charts, forms`

### Task 7: Estados — carga, error, vacío

**Files:** `components/states/{Skeleton,ErrorState,EmptyState}.tsx`.

- [ ] **Step 1:** Skeletons por tono (shimmer discreto, respeta reduced-motion); `ErrorState` explica qué pasó y cómo seguir (voz de la interfaz, sin disculpas); `EmptyState` es una invitación a actuar. Aplícalos en dashboard/tablas.
- [ ] **Step 2: Verify** — los tres estados en claro/oscuro; con reduced-motion el shimmer no se mueve. **Step 3: Commit** — `feat(states): loading/error/empty`

### Task 8: Pantallas de configuración y seguridad

**Files:** `app/(protected)/settings/*`, re-tematiza `app/(protected)/security/*` (MFA ya existente).

- [ ] **Step 1:** Configuración (preferencias es-CL, tema claro/oscuro) y Centro de seguridad re-vestido: gestión MFA/TOTP (de la fundación), sesiones, **con los requisitos pendientes visibles** (recuperación, notificaciones a `OWNER_EMAIL`) tomados de `docs/SECURITY.md` — como estado "pendiente", sin construir esa infraestructura.
- [ ] **Step 2: Verify** — el flujo MFA existente sigue funcionando (e2e verde); responsive. **Step 3: Commit** — `feat(screens): settings + security center`

### Task 9: Pase responsive + animación + accesibilidad

**Files:** ajustes transversales; `e2e/visual.spec.ts`.

- [ ] **Step 1:** Verifica desktop/tablet/móvil en las vistas clave; añade las animaciones discretas con Motion (un momento por pantalla; transiciones de apertura/confirmación), todo bajo `prefers-reduced-motion`.
- [ ] **Step 2:** a11y pass (foco visible, roles, contraste AA) y un smoke visual Playwright en 3 viewports.
- [ ] **Step 3: Verify** — suite completa (75 + nuevas) y e2e verdes; sin regresiones de la fundación. **Step 4: Commit** — `feat(design): responsive + motion + a11y pass`

---

## Self-Review

1. **Spec coverage** — tokens(T1), claro/oscuro(T1+cada tarea), componentes base(T2), sidebar/nav(T3), dashboard(T4), financieros(T5), tablas/gráficos/formularios(T6), estados(T7), config/seguridad(T8), responsive/animación(T9). Cubre la lista del encargo.
2. **Estructura = DESIGN.md** — radios/escala/superficies/sombras tomados literalmente; solo cambia la paleta. Verificado en Global Constraints.
3. **No regresión** — T3 y T8 envuelven vistas existentes sin tocar guards; la condición de cierre de cada tarea incluye "e2e/suite verdes".
4. **Review Focus** — contraste, dark mode, estados vacíos, reduced-motion y regresión de la fundación tienen tarea dueña.
5. **Proporción** — plan descriptivo (no transcribe componentes); los specs exactos viven en `DESIGN.md`.

## Execution Handoff

Plan completo y guardado. Método de ejecución: subagent-driven (como el Plan 1).
