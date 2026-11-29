'use client'

import * as React from 'react'
import { cn } from '@/lib/utils'
import { Card } from '@/components/ui/card'
import { usePrefersReducedMotion } from '@/components/charts/use-reduced-motion'

export type SkeletonShape = 'line' | 'block' | 'circle'

export type SkeletonProps = Omit<React.ComponentProps<'div'>, 'children'> & {
  shape?: SkeletonShape
  width?: number | string
  height?: number | string
}

const SHAPE: Record<SkeletonShape, string> = {
  line: 'h-4 w-full rounded-interactive',
  block: 'h-24 w-full rounded-container',
  circle: 'size-10 rounded-full',
}

/** Tonal placeholder. Decorative (aria-hidden); shimmer is off under prefers-reduced-motion. */
export function Skeleton({ shape = 'line', width, height, className, style, ...props }: SkeletonProps) {
  const reduced = usePrefersReducedMotion()
  return (
    <div
      aria-hidden="true"
      data-slot="skeleton"
      data-animated={reduced ? 'false' : 'true'}
      className={cn('bg-hairline', SHAPE[shape], !reduced && 'cap-shimmer', className)}
      style={{ width, height, ...style }}
      {...props}
    />
  )
}

/** Loading region wrapper: announces a single busy status to assistive tech. */
function Loading({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div role="status" aria-busy="true" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  )
}

export function StatCardSkeleton({ className }: { className?: string }) {
  return (
    <Loading label="Cargando indicador" className={className}>
      <Card className="space-y-3">
        <Skeleton width="40%" />
        <Skeleton height={32} width="65%" />
        <Skeleton width="30%" />
      </Card>
    </Loading>
  )
}

export function TableRowSkeleton({ columns = 4, className }: { columns?: number; className?: string }) {
  return (
    <div
      aria-hidden="true"
      data-slot="table-row-skeleton"
      className={cn('grid items-center gap-4 border-b border-hairline px-4 py-3', className)}
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {Array.from({ length: columns }, (_, i) => (
        <Skeleton key={i} width={i === 0 ? '80%' : '60%'} />
      ))}
    </div>
  )
}

export function TableSkeleton({ rows = 5, columns = 4 }: { rows?: number; columns?: number }) {
  return (
    <Loading label="Cargando tabla">
      {Array.from({ length: rows }, (_, i) => (
        <TableRowSkeleton key={i} columns={columns} />
      ))}
    </Loading>
  )
}
