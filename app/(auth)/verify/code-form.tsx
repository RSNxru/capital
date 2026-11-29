'use client'

import { useActionState } from 'react'
import { verifyAction, type VerifyState } from './actions'

export function CodeForm({ label }: { label: string }) {
  const [state, action, pending] = useActionState<VerifyState, FormData>(verifyAction, null)
  return (
    <form action={action} className="flex flex-col gap-3">
      <input
        name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6}
        placeholder="Código de 6 dígitos" required aria-label="Código de 6 dígitos" className="rounded border p-2"
      />
      {state?.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      <button type="submit" disabled={pending} className="rounded bg-black p-2 text-white disabled:opacity-50">{label}</button>
    </form>
  )
}
