/** Dirección de una transferencia a partir de sus entries (-origen, +destino). Función pura (sin servidor). */
export type TransferEntry = { amountClp: number; accountName: string | null }

export type TransferDirection = {
  /** Cuenta de la que salió el dinero (null si no se conoce: lista filtrada por la cuenta destino). */
  from: string | null
  /** Cuenta que recibió el dinero (null si no se conoce: lista filtrada por la cuenta origen). */
  to: string | null
}

export function transferDirection(entries: TransferEntry[]): TransferDirection {
  const out = entries.find((e) => e.amountClp < 0)
  const inn = entries.find((e) => e.amountClp > 0)
  return { from: out ? (out.accountName ?? '—') : null, to: inn ? (inn.accountName ?? '—') : null }
}

/** «Origen → Destino»; si la lista está filtrada por una cuenta y solo se ve una pata, la otra se muestra como «otra cuenta». */
export function transferLabel(entries: TransferEntry[]): string {
  const { from, to } = transferDirection(entries)
  return `${from ?? 'otra cuenta'} → ${to ?? 'otra cuenta'}`
}
