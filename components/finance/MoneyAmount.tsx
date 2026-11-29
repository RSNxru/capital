import * as React from 'react'
import { formatCLP } from '@/lib/money'
import { cn } from '@/lib/utils'

export type MoneyAmountProps = Omit<React.ComponentProps<'span'>, 'children'> & {
  /** Whole pesos (integer). */
  pesos: number
  /** auto: only "-" for negatives; always: "+" for positives too; none: absolute value. */
  sign?: 'auto' | 'always' | 'none'
  muted?: boolean
}

export function MoneyAmount({ pesos, sign = 'auto', muted = false, className, ...props }: MoneyAmountProps) {
  const negative = pesos < 0 && sign !== 'none'
  const text = formatCLP(sign === 'none' ? Math.abs(pesos) : pesos)
  const prefix = sign === 'always' && pesos > 0 ? '+' : ''
  return (
    <span
      data-negative={negative || undefined}
      className={cn('tabular-nums', negative ? 'text-ember' : muted ? 'text-mid' : 'text-ink', className)}
      {...props}
    >
      {prefix}
      {text}
    </span>
  )
}
