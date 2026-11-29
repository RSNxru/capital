import 'server-only'
import { createServerClient } from '@/lib/db/client'
import { generateBackupCodeList, hashBackupCode } from '@/lib/auth/backup-codes'

/** Inicia el enrolamiento TOTP. Devuelve factorId + QR (svg) + secreto para la app autenticadora. */
export async function enrollTotp() {
  const supabase = await createServerClient()
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp' })
  if (error || !data) throw new Error(`No se pudo iniciar el enrolamiento TOTP: ${error?.message ?? 'sin datos'}`)
  return { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret, uri: data.totp.uri }
}

/**
 * Verifica un codigo TOTP (challenge + verify). Si es correcto Supabase eleva la sesion a AAL2.
 * Un codigo invalido LANZA y la sesion permanece en AAL1.
 */
export async function verifyTotp(code: string): Promise<void> {
  const supabase = await createServerClient()
  const { data: factors, error: listError } = await supabase.auth.mfa.listFactors()
  if (listError || !factors) throw new Error('No se pudieron listar los factores MFA')
  const totp = factors.all.filter((f) => f.factor_type === 'totp')
  // Preferir el factor verificado; si aun no hay (primer enrolamiento), el mas reciente sin verificar.
  const factor =
    totp.find((f) => f.status === 'verified') ??
    [...totp].sort((a, b) => b.created_at.localeCompare(a.created_at))[0]
  if (!factor) throw new Error('No hay factor TOTP enrolado')

  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code })
  if (error) throw new Error('Codigo TOTP invalido')
}

/**
 * Genera 10 codigos de respaldo nuevos. Devuelve el texto plano UNA sola vez; solo se guardan hashes.
 * Invalida los previos e inserta los nuevos en UNA transaccion (RPC SECURITY INVOKER: RLS + AAL2 aplican).
 */
export async function generateBackupCodes(): Promise<string[]> {
  const supabase = await createServerClient()
  const codes = generateBackupCodeList()
  const { error } = await supabase.rpc('regenerate_mfa_backup_codes', {
    p_hashes: codes.map((c) => hashBackupCode(c)),
  })
  if (error) throw new Error('No se pudieron regenerar los codigos de respaldo')
  return codes
}

/**
 * Canjea un codigo de respaldo. La unicidad de uso la garantiza el UPDATE condicional atomico
 * (`used_at is null`), no una lectura previa. true sii exactamente una fila cambio.
 */
export async function redeemBackupCode(code: string): Promise<boolean> {
  const supabase = await createServerClient()
  const { data, error } = await supabase
    .from('mfa_backup_codes')
    .update({ used_at: new Date().toISOString() })
    .eq('code_hash', hashBackupCode(code))
    .is('used_at', null)
    .select('id')
  if (error) {
    // Permiso/RLS denegado: se trata como codigo invalido. Cualquier otro error (caida de BD) se propaga.
    if (error.code === '42501') return false
    throw new Error(`Error de base de datos al canjear codigo de respaldo (${error.code ?? 'desconocido'})`)
  }
  return data?.length === 1
}
