'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { generateBackupCodesAction, type BackupCodesState } from './actions'

export function BackupCodes() {
  const [state, action, pending] = useActionState<BackupCodesState, FormData>(
    async () => generateBackupCodesAction(),
    null,
  )
  return (
    <div>
      <form action={action}>
        <Button type="submit" disabled={pending}>Generar códigos de respaldo</Button>
      </form>
      {state && 'error' in state && <p role="alert" className="mt-3 text-body text-ember">{state.error}</p>}
      {state && 'codes' in state && (
        <div className="mt-4">
          {/* ember extiende intencionalmente la regla de DESIGN.md («solo destructivo/error»): aviso de pérdida de datos (los códigos no se vuelven a mostrar). */}
          <p className="text-body font-medium text-ember">Guárdalos ahora: no volverán a mostrarse.</p>
          <ul data-testid="backup-codes" className="mt-2 grid grid-cols-2 gap-2 font-mono text-body text-ink">
            {state.codes.map((c) => <li key={c} className="rounded-nested bg-surface-alt px-3 py-2">{c}</li>)}
          </ul>
        </div>
      )}
    </div>
  )
}
