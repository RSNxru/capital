// Constantes de tipo de cuenta, seguras para componentes de cliente (sin server-only).
export const ACCOUNT_TYPES = ['checking', 'savings', 'credit', 'cash', 'investment'] as const
export type AccountType = (typeof ACCOUNT_TYPES)[number]

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: 'Corriente',
  savings: 'Ahorro',
  credit: 'Crédito',
  cash: 'Efectivo',
  investment: 'Inversión',
}
