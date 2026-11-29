'use client'

import * as React from 'react'
import { Area, AreaChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card } from '@/components/ui/card'
import { formatCLP } from '@/lib/money'
import { ChartTooltip } from './chart-tooltip'
import { useChartTokens } from './use-chart-tokens'
import { usePrefersReducedMotion } from './use-reduced-motion'

export type TrendChartProps = {
  title: string
  description?: string
  data: Record<string, string | number>[]
  xKey: string
  yKey: string
  seriesLabel?: string
  /** Filled area under the line. */
  area?: boolean
  money?: boolean
  height?: number
  className?: string
}

export function TrendChart({ title, description, data, xKey, yKey, seriesLabel, area = false, money = true, height = 240, className }: TrendChartProps) {
  const ref = React.useRef<HTMLDivElement>(null)
  const t = useChartTokens(ref)
  const animate = !usePrefersReducedMotion()
  const label = `${title}. ${description ?? (money ? 'Gráfico de valores en pesos por ' + xKey : 'Gráfico de ' + yKey + ' por ' + xKey)}`
  const tick = { fill: t.mid, fontSize: 12 }
  const axes = [
    <CartesianGrid key="g" stroke={t.hairline} vertical={false} />,
    <XAxis key="x" dataKey={xKey} tick={tick} tickLine={false} axisLine={{ stroke: t.hairline }} />,
    <YAxis key="y" tick={tick} tickLine={false} axisLine={false} width={72} tickFormatter={(v) => (money ? formatCLP(Number(v)) : String(v))} />,
    <Tooltip key="t" cursor={{ stroke: t.hairline }} content={<ChartTooltip money={money} />} />,
  ]
  const margin = { top: 8, right: 8, bottom: 0, left: 0 }
  const name = seriesLabel ?? yKey
  return (
    <Card ref={ref} className={className}>
      <h3 className="text-subheading font-semibold">{title}</h3>
      {description && <p className="mb-3 text-body text-mid">{description}</p>}
      <div role="img" aria-label={label} style={{ width: '100%', height }}>
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 480, height }}>
          {area ? (
            <AreaChart data={data} margin={margin}>
              {axes}
              <Area isAnimationActive={animate} type="monotone" dataKey={yKey} name={name} stroke={t.primary} strokeWidth={2} fill={t.primary} fillOpacity={0.12} />
            </AreaChart>
          ) : (
            <LineChart data={data} margin={margin}>
              {axes}
              <Line isAnimationActive={animate} type="monotone" dataKey={yKey} name={name} stroke={t.primary} strokeWidth={2} dot={false} activeDot={{ r: 4, fill: t.primary }} />
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>
    </Card>
  )
}
