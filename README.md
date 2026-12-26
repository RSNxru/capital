# CAPITAL

Plataforma privada de finanzas personales para un único propietario: cuentas, ingresos, gastos, transferencias y patrimonio neto en un solo lugar. Es una PWA responsive construida con un nivel de seguridad que no se suele ver en un proyecto personal: verificación en dos pasos obligatoria, Row Level Security en todas las tablas y un libro contable con saldos que mantiene la base de datos.

<p align="center"><img src="docs/screenshots/recorrido.gif" alt="Resumen de CAPITAL en tema claro y oscuro" width="900"></p>

> **Estado:** en desarrollo. El núcleo financiero (cuentas, categorías, movimientos, transferencias y resumen) está implementado y probado. Presupuestos y metas todavía muestran solo su estado vacío.

## Qué hace

- **Un solo dueño.** Inicio de sesión limitado a un correo permitido en el servidor; el registro público está desactivado.
- **Verificación en dos pasos (TOTP) con códigos de respaldo.** Las rutas protegidas exigen nivel AAL2.
- **Sesión endurecida.** Cookie de inactividad firmada con HMAC que falla cerrada, límite de intentos y guardas de autorización en cada acción del servidor.
- **Libro contable.** Ingresos, gastos y transferencias internas; los saldos se mantienen con triggers y las transferencias no cuentan como ingreso ni gasto.
- **Cuentas y categorías** con valores por defecto en español de Chile y montos en CLP.
- **Resumen** con patrimonio neto (solo cuentas activas), flujo mensual y últimos movimientos.
- **Sistema de diseño propio** («café»): tema claro, oscuro o del sistema, estados de carga, vacío y error, y revisión de accesibilidad y movimiento reducido.

## Capturas

> Capturas del sistema de diseño en una cuenta sin datos. CAPITAL guarda información financiera real, así que no se publican capturas con movimientos.

<table>
<tr><td width="50%" valign="top"><img src="docs/screenshots/resumen-claro.jpg" alt="Resumen en tema claro" width="420"><br><sub>Resumen en tema claro</sub></td><td width="50%" valign="top"><img src="docs/screenshots/resumen-oscuro.jpg" alt="Resumen en tema oscuro" width="420"><br><sub>Resumen en tema oscuro</sub></td></tr>
<tr><td width="50%" valign="top"><img src="docs/screenshots/login.jpg" alt="Inicio de sesión" width="420"><br><sub>Acceso privado del propietario</sub></td><td width="50%" valign="top"><img src="docs/screenshots/movil.jpg" alt="Menú en móvil" width="200"><br><sub>Navegación en móvil</sub></td></tr>
</table>

## Stack

Next.js · React · TypeScript · Tailwind CSS · Supabase (Auth, PostgreSQL, RLS) · TanStack Table · Recharts · Motion · Zod · Vitest · Playwright · GitHub Actions

## Desarrollo local

Requiere Node.js 24, Docker Desktop y la CLI de Supabase.

```bash
npm install
npx supabase start          # Supabase local en Docker (aplica supabase/migrations)
cp .env.example .env.local  # completa las claves locales y OWNER_EMAIL
npm run dev                 # http://localhost:3000
```

`OWNER_EMAIL` es el único correo que puede iniciar sesión. `ACTIVITY_COOKIE_SECRET` debe ser una cadena aleatoria larga (por ejemplo `openssl rand -base64 48`).

## Verificación

```bash
npm run typecheck
npm run lint
npm test            # unitarias e integración, incluidas pruebas de RLS por tabla
npm run test:e2e    # Playwright (solo contra Supabase local)
```

## Documentación

- [Documento de diseño](docs/specs/2026-11-29-capital-design.md)
- [Seguridad](docs/SECURITY.md)
- [Sistema de diseño](docs/DESIGN.md)
- [Planes de implementación](docs/superpowers/plans/)
