'use client'

import { useActionState } from 'react'
import { loginAction, type LoginState } from './actions'

export default function LoginPage() {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, null)
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 p-6">
      <h1 className="text-2xl font-semibold">Capital</h1>
      <form action={action} className="flex flex-col gap-3">
        <input name="email" type="email" autoComplete="username" placeholder="Correo" required className="rounded border p-2" />
        <input name="password" type="password" autoComplete="current-password" placeholder="Contraseña" required className="rounded border p-2" />
        {state?.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
        <button type="submit" disabled={pending} className="rounded bg-black p-2 text-white disabled:opacity-50">
          Entrar
        </button>
      </form>
    </main>
  )
}
