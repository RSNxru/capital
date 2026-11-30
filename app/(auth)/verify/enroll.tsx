'use client'

import { useActionState } from 'react'
import { startEnrollAction, type EnrollState } from './actions'
import { CodeForm } from './code-form'
import { Button } from '@/components/ui/button'

/** El enrolamiento es una acción explícita: renderizar/refrescar la página nunca rota el secreto. */
export function Enroll() {
  const [state, action, pending] = useActionState<EnrollState, FormData>(async () => startEnrollAction(), null)
  if (state && 'secret' in state) {
    return (
      <>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={state.qrCode} alt="Código QR para la app autenticadora" width={200} height={200} className="self-center rounded-nested bg-white p-2" />
        <p className="text-body text-mid">¿No puedes escanear? Clave manual: <code data-testid="totp-secret" className="break-all font-mono text-ink">{state.secret}</code></p>
        <CodeForm label="Activar" />
      </>
    )
  }
  return (
    <form action={action} className="flex flex-col gap-3">
      {state && 'error' in state && <p role="alert" className="text-body text-ember">{state.error}</p>}
      <Button type="submit" disabled={pending}>Configurar autenticador</Button>
    </form>
  )
}
