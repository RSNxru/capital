import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { INACTIVITY_MS } from '@/lib/security/inactivity'

const INACTIVITY_MIN = Math.round(INACTIVITY_MS / 60000)

function Row({ title, status, children }: { title: string; status: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex flex-col gap-1 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <div>
        <p className="text-body font-medium text-ink">{title}</p>
        <p className="mt-1 text-body text-mid">{children}</p>
      </div>
      <div className="shrink-0">{status}</div>
    </li>
  )
}

/** Estado de seguridad. Los ítems «Pendiente» vienen de docs/SECURITY.md y aún no tienen infraestructura. */
export function SecurityCenter({ backupCodes }: { backupCodes: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-heading-sm font-semibold text-ink">Seguridad</h1>
        <p className="mt-1 text-body text-mid">Protección de tu acceso a CAPITAL.</p>
      </header>

      <Card>
        <h2 className="text-subheading font-semibold text-ink">Estado</h2>
        <ul className="mt-2 divide-y divide-hairline">
          <Row title="Autenticación en dos pasos (TOTP)" status={<Badge variant="solid">Activa</Badge>}>
            Esta sesión está verificada con tu app autenticadora.
          </Row>
          <Row title="Sesión" status={<Badge variant="soft">{INACTIVITY_MIN} min</Badge>}>
            La sesión se cierra tras {INACTIVITY_MIN} minutos de inactividad.
          </Row>
          <Row title="Recuperación si pierdes el autenticador" status={<Badge variant="outline">Pendiente</Badge>}>
            Los códigos de respaldo se pueden generar, pero aún no sirven para recuperar el acceso: falta una vía
            de recuperación segura en el servidor.
          </Row>
          <Row title="Notificaciones de seguridad" status={<Badge variant="outline">Pendiente</Badge>}>
            Alertas de acceso y confirmaciones aún no se envían. Cuando existan, llegarán al correo del propietario.
          </Row>
        </ul>
      </Card>

      <Card>
        <h2 className="text-subheading font-semibold text-ink">Códigos de respaldo</h2>
        <p className="mb-4 mt-1 text-body text-mid">
          Genera códigos de respaldo para recuperar el acceso si pierdes tu app autenticadora. Se muestran una sola
          vez; generar nuevos invalida los anteriores.
        </p>
        {backupCodes}
      </Card>
    </div>
  )
}
