import * as React from 'react'
import { formatCLP } from '@/lib/money'
import { cn } from '@/lib/utils'

export type MoneyAmountProps = Omit<React.ComponentProps<'span'>, 'children'> & {
  /** Whole pesos (integer). */
  pesos: number
  /**
   * auto (default): "-" on negatives only. always: also "+" on positives.
   * none: drops the sign entirely (absolute value, no ember) - only for places where the
   * surrounding context conveys the meaning, e.g. a column header or "Quedan ...".
   */
  sign?: 'auto' | 'always' | 'none'
  /** Use text-mid. Ignored when the amount is negative (ember wins). */
  muted?: boolean
}

export function MoneyAmount({ pesos, sign = 'auto', muted = false, className, ...props }: MoneyAmountProps) {
  const negative = pesos < 0 && sign !== 'none'
  const positiveSigned = pesos > 0 && sign === 'always'
  const text = formatCLP(Math.abs(pesos))
  return (
    <span
      data-negative={negative || undefined}
      // ember para importes negativos: extensión intencional y documentada de la regla de DESIGN.md («ember = destructivo/error»).
      className={cn('tabular-nums', negative ? 'text-ember' : muted ? 'text-mid' : 'text-ink', className)}
      {...props}
    >
      {negative && (
        <>
          <span aria-hidden="true">−</span>
          <span className="sr-only">menos </span>
        </>
      )}
      {positiveSigned && '+'}
      {text}
    </span>
  )
}
