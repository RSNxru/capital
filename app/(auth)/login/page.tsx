'use client'

import { useActionState } from 'react'
import { loginAction, type LoginState } from './actions'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'

export default function LoginPage() {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, null)
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-4 text-ink">
      <Card className="flex w-full max-w-sm flex-col gap-6 p-6 sm:p-8">
        <div>
          <p className="text-subheading font-semibold tracking-wide">CAPITAL</p>
          <h1 className="mt-6 text-heading-sm font-semibold">Inicia sesión</h1>
          <p className="mt-1 text-body text-mid">Acceso privado del propietario.</p>
        </div>
        <form action={action} className="flex flex-col gap-4">
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="block text-body font-medium text-ink">Correo</label>
            <Input id="login-email" name="email" type="email" autoComplete="username" placeholder="Correo" required />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="login-password" className="block text-body font-medium text-ink">Contraseña</label>
            <Input id="login-password" name="password" type="password" autoComplete="current-password" placeholder="Contraseña" required />
          </div>
          {state?.error && <p role="alert" className="text-body text-ember">{state.error}</p>}
          <Button type="submit" disabled={pending} className="w-full">
            Entrar
          </Button>
        </form>
      </Card>
    </main>
  )
}
