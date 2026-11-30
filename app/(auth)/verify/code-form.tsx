'use client'

import { useActionState } from 'react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { verifyAction, type VerifyState } from './actions'

export function CodeForm({ label }: { label: string }) {
  const [state, action, pending] = useActionState<VerifyState, FormData>(verifyAction, null)
  return (
    <form action={action} className="flex flex-col gap-3">
      <Input
        name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6}
        placeholder="Código de 6 dígitos" required aria-label="Código de 6 dígitos" />
      {state?.error && <p role="alert" className="text-body text-ember">{state.error}</p>}
      <Button type="submit" disabled={pending}>{label}</Button>
    </form>
  )
}
