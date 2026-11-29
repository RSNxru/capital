import * as React from 'react'
import { MoneyAmount } from './MoneyAmount'
import { cn } from '@/lib/utils'

export type ProgressMeterProps = Omit<React.ComponentProps<'div'>, 'children'> & {
  valuePesos: number
  targetPesos: number
  label?: string
}

export function ProgressMeter({ valuePesos, targetPesos, label, className, ...props }: ProgressMeterProps) {
  const pct = targetPesos > 0 ? Math.min(100, Math.max(0, Math.round((valuePesos / targetPesos) * 100))) : 0
  const remaining = Math.max(0, targetPesos - valuePesos)
  return (
    <div className={cn('flex flex-col gap-2', className)} {...props}>
      <div className="flex items-baseline justify-between gap-3 text-body">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums text-mid">{pct}%</span>
      </div>
      <div
        role="progressbar"
        aria-label={label ?? 'Progreso'}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={`${pct}%`}
        className="h-1.5 w-full overflow-hidden rounded-full bg-hairline"
      >
        <div className="h-full rounded-full bg-ink-soft" style={{ width: `${pct}%` }} />
      </div>
      <p className="text-caption text-mid">
        Quedan <MoneyAmount pesos={remaining} muted /> de <MoneyAmount pesos={targetPesos} muted />
      </p>
    </div>
  )
}
