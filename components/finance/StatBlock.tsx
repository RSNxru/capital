import * as React from 'react'
import { cn } from '@/lib/utils'

export type StatBlockProps = Omit<React.ComponentProps<'div'>, 'children'> & {
  label: React.ReactNode
  value: React.ReactNode
  delta?: React.ReactNode
  size?: 'md' | 'lg'
}

/** Typography-only stat (no card chrome), per DESIGN.md "Stat Block". */
export function StatBlock({ label, value, delta, size = 'md', className, ...props }: StatBlockProps) {
  return (
    <div className={cn('flex flex-col gap-1', className)} {...props}>
      <p className="text-caption font-medium uppercase text-mid">{label}</p>
      <p className={cn('font-semibold', size === 'lg' ? 'text-heading-lg' : 'text-heading-sm')}>{value}</p>
      {delta ? <div className="text-body">{delta}</div> : null}
    </div>
  )
}
