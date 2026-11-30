import { Card } from '@/components/ui/card'
import { ThemeToggle } from '@/components/theme/theme-toggle'

const PREFS = [
  { label: 'Idioma y región', value: 'Español (Chile) · es-CL' },
  { label: 'Zona horaria', value: 'America/Santiago' },
  { label: 'Moneda', value: 'Peso chileno (CLP)' },
]

export default function SettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-heading-sm font-semibold text-ink">Configuración</h1>
        <p className="mt-1 text-body text-mid">Preferencias de la aplicación.</p>
      </header>

      <Card>
        <h2 className="text-subheading font-semibold text-ink">Apariencia</h2>
        <p className="mt-1 text-body text-mid">
          Elige el tema. «Sistema» sigue la preferencia de tu dispositivo. Se guarda solo en este navegador.
        </p>
        <ThemeToggle className="mt-4" />
      </Card>

      <Card>
        <h2 className="text-subheading font-semibold text-ink">Región</h2>
        <p className="mt-1 text-body text-mid">Valores fijos de CAPITAL; solo lectura.</p>
        <dl className="mt-4 divide-y divide-hairline">
          {PREFS.map((p) => (
            <div key={p.label} className="flex flex-col gap-1 py-3 sm:flex-row sm:justify-between">
              <dt className="text-body text-mid">{p.label}</dt>
              <dd className="text-body font-medium text-ink">{p.value}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </div>
  )
}
