'use client'

import { useActionState } from 'react'
import { startEnrollAction, type EnrollState } from './actions'
import { CodeForm } from './code-form'

/** El enrolamiento es una acción explícita: renderizar/refrescar la página nunca rota el secreto. */
export function Enroll() {
  const [state, action, pending] = useActionState<EnrollState, FormData>(async () => startEnrollAction(), null)
  if (state && 'secret' in state) {
    return (
      <>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={state.qrCode} alt="Código QR para la app autenticadora" width={200} height={200} />
        <p className="text-sm">¿No puedes escanear? Clave manual: <code data-testid="totp-secret" className="font-mono">{state.secret}</code></p>
        <CodeForm label="Activar" />
      </>
    )
  }
  return (
    <form action={action} className="flex flex-col gap-3">
      {state && 'error' in state && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      <button type="submit" disabled={pending} className="rounded bg-black p-2 text-white disabled:opacity-50">
        Configurar autenticador
      </button>
    </form>
  )
}
