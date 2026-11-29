import * as React from 'react'
import { cn } from '@/lib/utils'

export type DeltaIndicatorProps = Omit<React.ComponentProps<'span'>, 'children'> & {
  value: number
  suffix?: string
}

export function DeltaIndicator({ value, suffix = '', className, ...props }: DeltaIndicatorProps) {
  const negative = value < 0
  const flat = value === 0
  const arrow = flat ? '' : negative ? '▼' : '▲'
  const text = `${negative ? '-' : value > 0 ? '+' : ''}${Math.abs(value).toLocaleString('es-CL')}${suffix}`
  return (
    <span
      className={cn('inline-flex items-center gap-1 text-body font-medium tabular-nums', negative ? 'text-ember' : 'text-ink', className)}
      {...props}
    >
      {arrow && (
        <span aria-hidden="true" className="text-caption">
          {arrow}
        </span>
      )}
      <span>{text}</span>
      <span className="sr-only">{flat ? ' sin variación' : negative ? ' (baja)' : ' (alza)'}</span>
    </span>
  )
}
