import { redirect } from 'next/navigation'
import { requireOwner } from '@/lib/auth/guards'
import { Enroll } from './enroll'
import { createServerClient } from '@/lib/db/client'
import { CodeForm } from './code-form'
import { Card } from '@/components/ui/card'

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

  // Sin factor verificado: enrolamiento, iniciado por una acción explícita (el render no tiene efectos).
  return (
    <Shell title="Configura tu autenticador" hint="Escanea el QR con tu app autenticadora y escribe el primer código.">
      <Enroll />
    </Shell>
  )
}

function Shell({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-4 text-ink">
      <Card className="flex w-full max-w-sm flex-col gap-4 p-6">
        <div>
          <p className="text-subheading font-semibold tracking-wide">CAPITAL</p>
          <h1 className="mt-4 text-heading-sm font-semibold">{title}</h1>
          <p className="mt-1 text-body text-mid">{hint}</p>
        </div>
        {children}
      </Card>
    </main>
  )
}
