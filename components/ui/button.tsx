import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

export const buttonVariants = cva(
  [
    'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-interactive',
    'text-body font-medium transition-colors',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
    'disabled:pointer-events-none disabled:opacity-50',
  ],
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-foreground hover:bg-primary/90',
        ghost: 'bg-surface-alt text-ink hover:bg-hairline',
        outline: 'border border-hairline bg-transparent text-ink hover:bg-surface-alt',
        destructive: 'bg-ember-solid text-ember-foreground hover:bg-ember-solid/90',
      },
      size: {
        compact: 'h-9 px-3',
        comfortable: 'h-10 px-4 py-2',
      },
    },
    defaultVariants: { variant: 'primary', size: 'comfortable' },
  },
)

export type ButtonProps = React.ComponentProps<'button'> & VariantProps<typeof buttonVariants>

export function Button({ className, variant, size, type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />
}
