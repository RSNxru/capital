import * as React from 'react'
import { Card } from '@/components/ui/card'
import { MoneyAmount } from './MoneyAmount'
import { cn } from '@/lib/utils'

export type AccountCardProps = Omit<React.ComponentProps<'div'>, 'children'> & {
  name: string
  type: string
  balancePesos: number
  institution?: string
}

export function AccountCard({ name, type, balancePesos, institution, className, ...props }: AccountCardProps) {
  return (
    <Card className={cn('flex flex-col gap-4', className)} {...props}>
      <div>
        <h3 className="text-subheading font-semibold">{name}</h3>
        <p className="text-body text-mid">{[type, institution].filter(Boolean).join(' · ')}</p>
      </div>
      <p className="text-heading-sm font-semibold">
        <MoneyAmount pesos={balancePesos} />
      </p>
    </Card>
  )
}
