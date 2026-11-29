import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

export const badgeVariants = cva(
  'inline-flex items-center rounded-interactive px-2 py-0.5 text-caption font-medium tracking-normal',
  {
    variants: {
      variant: {
        solid: 'bg-primary text-primary-foreground',
        soft: 'bg-surface-alt text-ink',
        outline: 'border border-hairline bg-transparent text-ink',
      },
    },
    defaultVariants: { variant: 'soft' },
  },
)

export type BadgeProps = React.ComponentProps<'span'> & VariantProps<typeof badgeVariants>

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />
}
