# CAPITAL — Documento de Diseño

> Estado: **LISTO para aprobación** (builder-check incorporado) · Fecha: 2026-11-29 · Base arquitectónica: **Opción B (capa de servicios tipada)**
> Este documento es la fuente de verdad del diseño. Una vez aprobado, siembra los docs persistentes de la sección 9 (ARCHITECTURE, SECURITY, THREAT-MODEL, DESIGN-SYSTEM, ROADMAP…) y da paso al plan de implementación.

---

## 1. Intención y porqué

**CAPITAL** es una plataforma privada de gestión financiera personal del ecosistema **NXRU**, para un **único propietario**. No es una app local ni un SaaS público: es una **PWA responsive e instalable**, accesible desde un dominio privado (`capital.nxru.me`), usable desde PC, móvil y tablet.

**Por qué:** centralizar y controlar toda la vida financiera personal (patrimonio, cuentas, flujo de caja, deudas, metas) en un producto propio, privado y de calidad premium, con **seguridad de nivel bancario desde la arquitectura** y preparado para crecer sin complejidad innecesaria y para integrarse a futuro con **ABI** (solo lectura, revocable).

**Cómo se ve el éxito:** el propietario gestiona todas sus finanzas en CLP desde cualquier dispositivo, con 2FA, sin fugas de datos, con trazabilidad completa de operaciones y precisión monetaria absoluta.

---

## 2. Goals / Non-goals / Anti-goals

### Goals
- PWA instalable, responsive real, modo claro y oscuro, **WCAG AA** como objetivo.
- Núcleo financiero correcto: **dinero en enteros** (nunca float), consistencia transaccional, y **transferencias internas que no se contabilizan como ingreso ni gasto**.
- Seguridad desde el diseño: single-owner, **TOTP + AAL2**, RLS como defensa en profundidad, OWASP, auditoría sin secretos.
- Documentación persistente que permita continuar entre sesiones sin el historial completo.
- Modularidad que habilite ABI (lectura, permisos limitados y revocables) sin dependencias obligatorias en el núcleo.

### Non-goals (v1)
- Conexiones bancarias reales o automáticas (y **prohibido** simularlas como reales).
- Multiusuario o registro público.
- App móvil nativa (es PWA).
- Multi-moneda y **UF/UTM indexada** (decidido: **CLP nominal** en v1; la arquitectura de dinero no lo bloquea a futuro).

### Anti-goals (fracaso aunque "funcione")
- Tratar RLS como **única** autorización.
- Guardar contraseñas, credenciales bancarias, códigos TOTP o claves privadas en el repositorio.
- Enviar información financiera real a herramientas externas de IA.
- UI genérica "de IA": tarjetas excesivas, degradados innecesarios, animaciones que estorban.
- Representar dinero con punto flotante.
- Cachear datos financieros sensibles en el service worker o en cachés públicas.

---

## 3. Restricciones

- **Stack fijo** (sección 5 del brief): Next.js (App Router), TypeScript estricto, React, Tailwind, shadcn/ui, Motion, Recharts, TanStack Table, Lucide, Zod, PostgreSQL, Supabase Auth, Vitest, Playwright, GitHub Actions, Vercel, Cloudflare.
- **Localización:** CLP, formato `es-CL`, zona horaria `America/Santiago`.
- **Entorno de desarrollo:** Windows + Claude Code.
- **Un único usuario autorizado**; identificador validado en el servidor; registro público deshabilitado.
- **No desplegar a producción ni usar datos reales** hasta completar los controles críticos y recibir autorización explícita del propietario.
- Durante el desarrollo se usan **datos ficticios**.

---

## 4. Enfoques considerados (y el elegido)

| | **A — Supabase-céntrico** | **B — Capa de servicios tipada (ELEGIDO)** |
|---|---|---|
| Dónde vive la lógica | RLS + funciones Postgres; Server Actions delgadas | Servicios TS con Zod en el borde; RLS como defensa en profundidad |
| AAL2 por operación | Difícil de centralizar | Verificación explícita en la capa de servicios |
| Integridad del dinero | En SQL, repartida | Servicios + transacciones SQL explícitas, testeable |
| Borde para ABI | Difuso | Contrato de servicios de solo lectura, limpio y revocable |
| Costo | Menos código inicial | Más andamiaje inicial (inversión) |

**Elegido: B.** Razón de fondo: el brief (sección 6) exige *"validar los permisos en cada operación sensible"* y *"no confiar exclusivamente en protecciones del frontend ni middleware"*. B lo cumple por construcción; A obliga a esparcir esa lógica. RLS permanece como **último muro**, no como única puerta.

---

## 5. Arquitectura decidida

Monolito web Next.js (app + API en el mismo proyecto), en capas con una sola dirección de dependencia (UI → borde → servicios → datos):

```
┌─────────────────────────────────────────────────────────┐
│ UI  — React (Server/Client Components)                   │
│      shadcn/ui · Tailwind · Motion · Recharts ·          │
│      TanStack Table · Lucide                             │
├─────────────────────────────────────────────────────────┤
│ BORDE — Server Actions / Route Handlers DELGADOS          │
│         Validación Zod de TODA entrada · rate limiting   │
├─────────────────────────────────────────────────────────┤
│ SERVICIOS (dominio) — reglas de negocio                   │
│   · Autorización por operación (ownership + AAL2)        │
│   · Reglas de dinero (doble asiento, transferencias,     │
│     idempotencia)                                        │
├─────────────────────────────────────────────────────────┤
│ DATOS — Repositorios → Supabase Postgres                  │
│         RLS restrictiva (deny por defecto) como           │
│         defensa en profundidad                           │
├─────────────────────────────────────────────────────────┤
│ AUTH — Supabase Auth: owner + TOTP (MFA) + AAL2           │
└─────────────────────────────────────────────────────────┘
```

**Decisiones clave:**
- **Dinero:** `BIGINT` en **pesos chilenos enteros** (CLP no usa decimales). Nada de float. Decidido: **CLP nominal**, sin UF/UTM indexada en v1.
- **Libro mayor (ledger) de doble asiento:** cada movimiento genera asientos balanceados; una **transferencia interna** es un par de asientos enlazados marcados como `internal`, **excluidos** de los agregados de ingreso/gasto.
- **Idempotencia:** claves de idempotencia en escrituras sensibles para evitar duplicados.
- **PWA:** service worker que cachea solo el *app shell* (nunca datos financieros); datos siempre frescos desde el servidor con sesión válida.
- **Despliegue:** Vercel (app) + Cloudflare (DNS/CDN/WAF, evaluar **Cloudflare Access** como barrera extra) + Supabase (DB/Auth). Dominio `capital.nxru.me`.
- **ABI:** se integra más adelante (v3) como consumidor **de solo lectura** del mismo contrato de servicios, mediante **tokens propios de alcance limitado y revocables** (no comparte la identidad del dueño); sin dependencias obligatorias en el núcleo.

---

## 6. Modelo de datos (alto nivel)

Todas las tablas llevan `owner_id`, timestamps con zona horaria y **RLS deny-by-default**. Montos en `BIGINT`.

- `owner_profile` — datos del único propietario (perfil, preferencias es-CL).
- `accounts` — cuentas bancarias, efectivo y billeteras digitales (tipo, saldo derivado del ledger).
- `ledger_entries` / `transactions` — libro de doble asiento (fuente de verdad del dinero).
- `categories` / `subcategories` — jerarquía de clasificación.
- `budgets` — presupuestos por categoría/periodo.
- `debts` + `installments` — deudas y cuotas.
- `savings_goals` — metas de ahorro.
- `subscriptions` — pagos recurrentes / suscripciones.
- `projects` — finanzas por proyecto.
- `documents` — comprobantes (Supabase Storage, acceso restringido).
- `audit_log` — registro de auditoría **sin secretos**.
- Auth/MFA/sesiones — gestionadas mayormente por Supabase Auth.

*(Nombres y columnas exactos se afinan en la fase de base de datos.)*

---

## 7. Plan de seguridad (mapea la sección 6)

| Requisito | Enfoque |
|---|---|
| Único propietario | Identidad **independiente** (Supabase Auth): email + contraseña + TOTP. Cuenta **sembrada por migración/script server-side** con el identificador en env; allowlist validada en **servidor**; registro público off. |
| 2FA obligatorio | Supabase Auth + **TOTP**; evaluar **passkeys** como factor adicional (fase posterior). |
| AAL2 para datos financieros | Verificado en la **capa de servicios**: AAL2 para **toda la app** tras login; **reautenticación** para exportar, borrar, transferir y cambiar ajustes de seguridad. |
| Sesiones | Gestión y revocación, **cierre por inactividad (15 min)**, reautenticación para operaciones sensibles. |
| Fuerza bruta / rate limiting | En el borde (middleware) + Cloudflare. |
| OWASP | XSS (CSP estricta + escape), CSRF (SameSite + tokens), SQLi (queries parametrizadas), SSRF (sin fetch de URLs de usuario, allowlist de salidas), **IDOR** (autorización por recurso en servicios + RLS). |
| Validación de entradas | **Zod en servidor** en todo borde. |
| RLS | Políticas restrictivas, deny por defecto. |
| Transporte | HTTPS obligatorio + HSTS. |
| CSP / cookies | CSP estricta; cookies `HttpOnly`, `Secure`, `SameSite`. |
| Secretos | En variables de entorno, **nunca en el repo**; `.env.example` sin valores. |
| Respaldos | Backups automáticos + **PITR** de Supabase; restauración documentada y **probada**; región **South America (São Paulo)**. |
| Auditoría | `audit_log` sin secretos. |
| Dependencias | Detección de vulnerables (npm audit / Dependabot / escaneo en CI). |
| Recuperación de cuenta | **Códigos de respaldo** generados al activar TOTP (almacenados con hash); recuperación con esos códigos + re-verificación. |
| Barrera extra | Evaluar **Cloudflare Access** delante de la app. |
| Verificación | **Pruebas negativas** de acceso no autorizado como parte de los tests. |

---

## 8. Modelo de amenazas (resumen, siembra de THREAT-MODEL.md)

- **Activos:** datos financieros, credenciales/MFA, sesiones, respaldos, comprobantes.
- **Actores de amenaza:** atacante remoto, bot de fuerza bruta, dependencia comprometida, robo/fijación de sesión, exfiltración vía herramientas de IA.
- **STRIDE (resumen):** Spoofing → MFA/AAL2; Tampering → validación server + transacciones; Repudiation → audit_log; Information disclosure → RLS + cifrado + CSP; DoS → rate limiting + Cloudflare; Elevation → autorización por operación.
- Tabla completa de amenaza→mitigación se desarrolla en la fase de arquitectura/seguridad.

---

## 9. Sistema de diseño

- **Dirección: banca privada premium en café / espresso / arena / marfil / negro** (sección 8 del brief), evitando el verde como color principal.
- **Reutiliza la estructura de `DESIGN.md`** (referencia shadcn/ui): radios (18px interactivo / 24px contenedor), escala tipográfica, densidad compacta, sombras discretas, sistema de tokens — pero **re-tematizado a la paleta cálida**.
- Modo **claro y oscuro**.
- Tipografía elegante (propuesta: display serif/elegante + sans para UI; elección exacta en fase de diseño).
- **Gráficos financieros legibles** (Recharts) con paleta cálida accesible, siguiendo la skill `dataviz`.
- Animaciones discretas (Motion), respetando `prefers-reduced-motion`.
- Sistema de diseño **propio** — sin copiar interfaces de terceros (Monarch, Copilot, Kubera solo como referencia).

---

## 10. Módulos y alcance por versión

El brief lista 20 módulos. Propongo (mi llamada, reordenable) este secuenciamiento:

- **v1 — Núcleo financiero:** Auth + Centro de seguridad (básico) · Cuentas bancarias · Efectivo/billeteras · Ingresos y gastos (ledger) · Transferencias entre cuentas · Categorías/subcategorías · Dashboard · Patrimonio neto · Configuración.
- **v2 — Gestión y análisis:** Presupuestos · Deudas y cuotas · Metas de ahorro · Suscripciones · Calendario financiero · Importación CSV/Excel · Exportación · Informes y estadísticas · Documentos y comprobantes.
- **v3 — Avanzado + integración:** Proyecciones financieras · Finanzas por proyecto · Integración ABI (lectura).

---

## 11. Skills seleccionadas (sección 3)

Las capacidades priorizadas **ya están cubiertas localmente**; no hace falta clonar los repos externos:

| Prioridad del brief | Skill local |
|---|---|
| Frontend Design | `frontend-design` |
| UI/UX Pro Max | `ui-ux-pro-max` |
| Web Design Guidelines | `web-design-guidelines` |
| React Best Practices / Composition | `vercel-react-best-practices` |
| Next.js Best Practices | `vercel-react-best-practices` |
| PostgreSQL Best Practices | `supabase` (agent-skills) |
| Security Guidance | `security-review` |
| Systematic Debugging | `superpowers:systematic-debugging` |
| Test Driven Development | `superpowers:test-driven-development` |
| Writing Plans | `superpowers:writing-plans` |
| Differential Review | `code-review` |
| Static Analysis | `code-review` / `simplify` + tsc/eslint |
| Verification Before Completion | `superpowers:verification-before-completion` |
| Web App Testing | `run` + Playwright |
| Componentes shadcn | `shadcn-ui` |
| Gráficos | `dataviz` |

**RTK / Context-Mode (sección 4):** se evalúan más adelante por compatibilidad con Windows + Claude Code; no son críticos y **no deben ocultar errores, vulnerabilidades ni resultados de pruebas**.

---

## 12. Fases verificables (sección 10)

Cada fase termina con un criterio de verificación concreto; nada se declara terminado sin verificarse.

1. **Análisis** del brief y referencias → *este documento, aprobado*.
2. **Entorno y skills** → `.env.example`, config base, skills confirmadas.
3. **Arquitectura + modelo de amenazas** → ARCHITECTURE.md + THREAT-MODEL.md.
4. **Sistema de diseño** → tokens café + componentes base en claro/oscuro.
5. **Base de datos + auth** → migraciones, RLS, TOTP/AAL2 funcionando con pruebas negativas.
6. **Núcleo financiero** → cuentas, ledger, transferencias; tests de integridad del dinero.
7. **Módulos complementarios** → v2.
8. **Responsive + PWA** → instalable, SW sin datos sensibles.
9. **Pruebas funcionales y financieras** → Vitest + Playwright verdes.
10. **Auditoría de seguridad** → checklist OWASP + pruebas negativas.
11. **Preparación de despliegue** → Vercel/Cloudflare/Supabase, sin datos reales.
12. **Documentación final** → docs de sección 9 completos.

---

## 13. Qué queda a quien implemente

- Elección tipográfica exacta y matices finos de UI por pantalla.
- Nombres finales de tablas/columnas y categorías por defecto en es-CL.
- Textos de interfaz en es-CL.
- Detalles de layout responsive por breakpoint.

---

## Decisiones registradas (siembra de DECISIONS.md)

- **D1:** Arquitectura = Opción B (capa de servicios tipada). RLS como defensa en profundidad.
- **D2:** Dinero = `BIGINT` pesos enteros; ledger de doble asiento; transferencias internas excluidas de agregados.
- **D3:** Paleta = café premium re-tematizando la estructura de `DESIGN.md`.
- **D4:** Alcance por versiones v1/v2/v3 (reordenable).
- **D5:** Skills cubiertas localmente; sin clonado de repos externos.
- **D6:** Dinero en v1 = **CLP nominal**; sin UF/UTM indexada (la arquitectura no lo bloquea a futuro).
- **D7:** Identidad = **independiente** (Supabase email + contraseña + TOTP); ABI usa tokens propios, no identidad compartida.
- **D8:** Política AAL2 = toda la app tras login; reautenticación para exportar/borrar/transferir/seguridad; inactividad 15 min.
- **D9:** Respaldos = Supabase backups + PITR con restauración probada; región São Paulo; Storage con RLS.
- **D10:** ABI = adaptador de **solo lectura** en v3 sobre la capa de servicios, con tokens de alcance limitado y revocables.

> **Decisiones resueltas tras el builder-check:** contracuentas del ledger (activo/pasivo/patrimonio + ingreso/gasto), política AAL2/reautenticación/inactividad, respaldos+PITR+región, bootstrap/recuperación del dueño, y supuesto de ABI — todas registradas arriba como D6–D10 y en las secciones 5 y 7.
