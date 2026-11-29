'use server'

import { redirect } from 'next/navigation'
import { requireOwner } from '@/lib/auth/guards'
import { verifyTotp } from '@/lib/auth/mfa'

export type VerifyState = { error: string } | null

export async function verifyAction(_prev: VerifyState, formData: FormData): Promise<VerifyState> {
  await requireOwner()
  const code = String(formData.get('code') ?? '').replace(/\s/g, '')
  if (!/^\d{6}$/.test(code)) return { error: 'Código inválido' }
  try {
    await verifyTotp(code)
  } catch {
    return { error: 'Código inválido' }
  }
  // TODO (recovery, later plan): flujo de pérdida de TOTP (AAL1 + código de respaldo -> re-enrolar por vía admin).
  redirect('/')
}
