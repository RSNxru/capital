import * as React from 'react'
import { Badge, type BadgeProps } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

export type CategoryTagProps = Omit<BadgeProps, 'variant'> & {
  /** Show a small decorative dot before the label. */
  dot?: boolean
}

export function CategoryTag({ dot = false, className, children, ...props }: CategoryTagProps) {
  return (
    <Badge variant="soft" className={cn('gap-1.5', className)} {...props}>
      {dot && <span aria-hidden="true" data-slot="dot" className="size-1.5 rounded-full bg-ink-soft" />}
      {children}
    </Badge>
  )
}
