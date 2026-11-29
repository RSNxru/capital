import { redirect } from 'next/navigation'
import { requireOwner } from '@/lib/auth/guards'
import { enrollTotp } from '@/lib/auth/mfa'
import { createServerClient } from '@/lib/db/client'
import { CodeForm } from './code-form'

export const dynamic = 'force-dynamic'

export default async function VerifyPage() {
  await requireOwner()
  const supabase = await createServerClient()

  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  if (aal?.currentLevel === 'aal2') redirect('/')

  const { data: factors } = await supabase.auth.mfa.listFactors()
  const totp = factors?.all.filter((f) => f.factor_type === 'totp') ?? []

  // Con factor verificado: desafío. verifyTotp prefiere el factor verificado.
  if (totp.some((f) => f.status === 'verified')) {
    return (
      <Shell title="Verificación en dos pasos" hint="Ingresa el código de tu app autenticadora.">
        <CodeForm label="Verificar" />
      </Shell>
    )
  }

  // Sin factor verificado: enrolamiento. Se descartan enrolamientos a medias para que el
  // factor no verificado más reciente (el que usa verifyTotp) sea el que se muestra aquí.
  for (const f of totp) await supabase.auth.mfa.unenroll({ factorId: f.id })
  const { qrCode, secret } = await enrollTotp()
  return (
    <Shell title="Configura tu autenticador" hint="Escanea el QR con tu app autenticadora y escribe el primer código.">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={qrCode} alt="Código QR para la app autenticadora" width={200} height={200} />
      <p className="text-sm">¿No puedes escanear? Clave manual: <code data-testid="totp-secret" className="font-mono">{secret}</code></p>
      <CodeForm label="Activar" />
    </Shell>
  )
}

function Shell({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 p-6">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="text-sm text-zinc-600">{hint}</p>
      {children}
    </main>
  )
}
