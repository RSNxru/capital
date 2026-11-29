import * as React from 'react'
import { cn } from '@/lib/utils'

/** Native <select> styled to match Input (arena fill, 18px radius, ink focus ring). */
export function Select({ className, children, ...props }: React.ComponentProps<'select'>) {
  return (
    <div className="relative">
      <select
        className={cn(
          'h-10 w-full appearance-none rounded-interactive border-0 bg-surface-alt py-2 pl-3 pr-9 text-body font-normal text-ink',
          'transition-colors',
          'focus-visible:bg-transparent focus-visible:ring-1 focus-visible:ring-hairline',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
          'disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-1 aria-invalid:ring-ember',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <svg aria-hidden="true" viewBox="0 0 20 20" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-mid" fill="none" stroke="currentColor" strokeWidth="1.75">
        <path d="m5 8 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  )
}
