'use client'

import { useActionState } from 'react'
import { generateBackupCodesAction, type BackupCodesState } from './actions'

export default function MfaPage() {
  const [state, action, pending] = useActionState<BackupCodesState, FormData>(
    async () => generateBackupCodesAction(),
    null,
  )
  return (
    <section className="rounded-lg border border-arena bg-white p-8">
      <h1 className="text-2xl font-semibold text-espresso">Autenticación en dos pasos</h1>
      <p className="mt-2 text-cafe">
        Genera códigos de respaldo para recuperar el acceso si pierdes tu app autenticadora. Se muestran una sola vez;
        generar nuevos invalida los anteriores.
      </p>
      <form action={action} className="mt-4">
        <button type="submit" disabled={pending} className="rounded bg-espresso px-4 py-2 text-marfil disabled:opacity-50">
          Generar códigos de respaldo
        </button>
      </form>
      {state && 'error' in state && <p role="alert" className="mt-3 text-sm text-ember">{state.error}</p>}
      {state && 'codes' in state && (
        <div className="mt-4">
          <p className="text-sm font-medium text-ember">Guárdalos ahora: no volverán a mostrarse.</p>
          <ul data-testid="backup-codes" className="mt-2 grid grid-cols-2 gap-2 font-mono">
            {state.codes.map((c) => <li key={c} className="rounded bg-arena px-2 py-1">{c}</li>)}
          </ul>
        </div>
      )}
    </section>
  )
}
