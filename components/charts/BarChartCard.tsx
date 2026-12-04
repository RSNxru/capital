'use client'

import * as React from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card } from '@/components/ui/card'
import { formatCLP } from '@/lib/money'
import { ChartTooltip } from './chart-tooltip'
import { useChartTokens } from './use-chart-tokens'
import { usePrefersReducedMotion } from './use-reduced-motion'

export type BarChartCardProps = {
  title: string
  description?: string
  data: Record<string, string | number>[]
  /** Key of the category (x) axis. */
  xKey: string
  /** Key of the numeric value (whole pesos unless `money={false}`). */
  yKey: string
  /** Optional extra series drawn beside `yKey` (e.g. income vs expense). Tones map to café tokens. */
  extraSeries?: { key: string; label: string; tone?: 'ink' | 'mid' | 'ember' }[]
  /** Series label shown in the tooltip. */
  seriesLabel?: string
  money?: boolean
  height?: number
  className?: string
}

export function BarChartCard({ title, description, data, xKey, yKey, extraSeries, seriesLabel, money = true, height = 240, className }: BarChartCardProps) {
  const ref = React.useRef<HTMLDivElement>(null)
  const t = useChartTokens(ref)
  const animate = !usePrefersReducedMotion()
  const label = `${title}. ${description ?? (money ? 'Gráfico de valores en pesos por ' + xKey : 'Gráfico de ' + yKey + ' por ' + xKey)}`
  const tick = { fill: t.mid, fontSize: 12 }
  return (
    <Card ref={ref} className={className}>
      <h3 className="text-subheading font-semibold">{title}</h3>
      {description && <p className="mb-3 text-body text-mid">{description}</p>}
      <div role="img" aria-label={label} style={{ width: '100%', height }}>
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 480, height }}>
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={t.hairline} vertical={false} />
            <XAxis dataKey={xKey} tick={tick} tickLine={false} axisLine={{ stroke: t.hairline }} />
            <YAxis tick={tick} tickLine={false} axisLine={false} width={72} tickFormatter={(v) => (money ? formatCLP(Number(v)) : String(v))} />
            <Tooltip cursor={{ fill: t.surfaceAlt }} content={<ChartTooltip money={money} />} />
            <Bar isAnimationActive={animate} dataKey={yKey} name={seriesLabel ?? yKey} fill={t.primary} radius={[6, 6, 0, 0]} />
            {extraSeries?.map((s) => (
              <Bar key={s.key} isAnimationActive={animate} dataKey={s.key} name={s.label} fill={t[s.tone === 'ember' ? 'ember' : s.tone === 'mid' ? 'mid' : 'inkSoft']} radius={[6, 6, 0, 0]} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      {extraSeries?.length ? (
        <ul className="mt-3 flex flex-wrap gap-4 text-caption text-mid">
          {[{ key: yKey, label: seriesLabel ?? yKey, color: t.primary }, ...extraSeries.map((s) => ({ key: s.key, label: s.label, color: t[s.tone === 'ember' ? 'ember' : s.tone === 'mid' ? 'mid' : 'inkSoft'] }))].map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <span aria-hidden="true" className="inline-block size-2.5 rounded-sm" style={{ background: s.color }} />
              {s.label}
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  )
}
