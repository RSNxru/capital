import * as React from 'react'
import { cn } from '@/lib/utils'

export function Input({ className, type = 'text', ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      className={cn(
        'h-10 w-full rounded-interactive border-0 bg-surface-alt px-3 py-2 text-body font-normal text-ink',
        'placeholder:text-mid transition-colors',
        'focus-visible:bg-transparent focus-visible:ring-1 focus-visible:ring-hairline',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
        'disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-1 aria-invalid:ring-ember',
        className,
      )}
      {...props}
    />
  )
}
