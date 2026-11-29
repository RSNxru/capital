'use server'

import { redirect } from 'next/navigation'
import { z } from 'zod'
import { assertIsOwner } from '@/lib/auth/owner'
import { createServerClient } from '@/lib/db/client'
import { touchActivityCookie } from '@/lib/security/activity-cookie'

const credentials = z.object({
  email: z.string().trim().min(1).email(),
  password: z.string().min(1),
})

export type LoginState = { error: string } | null

const GENERIC_ERROR = 'Credenciales inválidas'

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = credentials.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  })
  if (!parsed.success) return { error: GENERIC_ERROR }

  // Allowlist ANTES de autenticar; mismo error genérico para no filtrar si el email existe.
  try {
    assertIsOwner(parsed.data.email)
  } catch {
    return { error: GENERIC_ERROR }
  }

  const supabase = await createServerClient()
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email.toLowerCase(),
    password: parsed.data.password,
  })
  if (error) return { error: GENERIC_ERROR }

  await touchActivityCookie()
  redirect('/')
}
