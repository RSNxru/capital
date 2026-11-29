'use server'

import { redirect } from 'next/navigation'
import { requireOwner } from '@/lib/auth/guards'
import { enrollTotp, verifyTotp } from '@/lib/auth/mfa'
import { createServerClient } from '@/lib/db/client'
import { touchActivityCookie } from '@/lib/security/activity-cookie'

export type VerifyState = { error: string } | null

export type EnrollState = { qrCode: string; secret: string } | { error: string } | null

/** Inicia el enrolamiento TOTP (acción explícita). Descarta enrolamientos a medias; nunca toca uno verificado. */
export async function startEnrollAction(): Promise<EnrollState> {
  await requireOwner()
  try {
    const supabase = await createServerClient()
    const { data: factors } = await supabase.auth.mfa.listFactors()
    const totp = factors?.all.filter((f) => f.factor_type === 'totp') ?? []
    if (totp.some((f) => f.status === 'verified')) return { error: 'Ya hay un autenticador configurado' }
    for (const f of totp) await supabase.auth.mfa.unenroll({ factorId: f.id })
    const { qrCode, secret } = await enrollTotp()
    return { qrCode, secret }
  } catch {
    return { error: 'No se pudo iniciar la configuración' }
  }
}

export async function verifyAction(_prev: VerifyState, formData: FormData): Promise<VerifyState> {
  await requireOwner()
  const code = String(formData.get('code') ?? '').replace(/\s/g, '')
  if (!/^\d{6}$/.test(code)) return { error: 'Código inválido' }
  try {
    await verifyTotp(code)
  } catch {
    return { error: 'Código inválido' }
  }
  await touchActivityCookie()
  // TODO (recovery, later plan): flujo de pérdida de TOTP (AAL1 + código de respaldo -> re-enrolar por vía admin).
  redirect('/')
}
