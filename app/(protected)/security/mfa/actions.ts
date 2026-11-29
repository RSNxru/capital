'use server'

import { requireAAL2 } from '@/lib/auth/guards'
import { generateBackupCodes } from '@/lib/auth/mfa'

export type BackupCodesState = { codes: string[] } | { error: string } | null

/** Genera códigos de respaldo (requiere AAL2). El texto plano se devuelve UNA vez; solo se guardan hashes. */
export async function generateBackupCodesAction(): Promise<BackupCodesState> {
  await requireAAL2()
  try {
    return { codes: await generateBackupCodes() }
  } catch {
    return { error: 'No se pudieron generar los códigos de respaldo' }
  }
}
