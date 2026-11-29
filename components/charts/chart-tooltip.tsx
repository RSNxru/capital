import * as React from 'react'
import { Card } from '@/components/ui/card'
import { MoneyAmount } from '@/components/finance/MoneyAmount'

type Payload = { name?: string | number; value?: number | string }

export type ChartTooltipProps = {
  active?: boolean
  label?: string | number
  payload?: Payload[]
  /** Render values as CLP (default) or as plain numbers. */
  money?: boolean
}

/** Recharts tooltip rendered as a Card (café surface, hairline, subtle shadow). */
export function ChartTooltip({ active, label, payload, money = true }: ChartTooltipProps) {
  if (!active || !payload?.length) return null
  return (
    <Card className="rounded-nested p-3 text-body">
      <p className="mb-1 text-caption font-medium uppercase text-mid">{label}</p>
      <ul className="space-y-0.5">
        {payload.map((p, i) => (
          <li key={i} className="flex items-center justify-between gap-4">
            <span className="text-mid">{p.name}</span>
            {money ? <MoneyAmount pesos={Number(p.value)} /> : <span className="tabular-nums">{p.value}</span>}
          </li>
        ))}
      </ul>
    </Card>
  )
}
