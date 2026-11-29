import * as React from 'react'
import { cn } from '@/lib/utils'
import { Card } from '@/components/ui/card'

export type EmptyStateProps = {
  title: string
  message: string
  action?: React.ReactNode
  icon?: React.ReactNode
  /** Heading level; use 'h1' when the state is the page's main content. */
  headingAs?: 'h1' | 'h2' | 'h3'
  className?: string
}

export function EmptyState({ title, message, action, icon, headingAs: Heading = 'h2', className }: EmptyStateProps) {
  return (
    <Card className={cn('flex flex-col items-start gap-3 p-8', className)}>
      {icon && (
        <div aria-hidden="true" className="text-mid [&_svg]:size-8">
          {icon}
        </div>
      )}
      <Heading className="text-heading-sm font-semibold text-ink">{title}</Heading>
      <p className="max-w-prose text-body text-mid">{message}</p>
      {action && <div className="mt-2">{action}</div>}
    </Card>
  )
}
