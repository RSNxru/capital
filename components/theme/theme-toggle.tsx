'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { cn } from '@/lib/utils'
import { applyTheme, readTheme, setTheme, subscribeTheme, type ThemeChoice } from './theme'

const OPTIONS: { value: ThemeChoice; label: string }[] = [
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Oscuro' },
  { value: 'system', label: 'Sistema' },
]

export function ThemeToggle({ className }: { className?: string }) {
  const choice = useSyncExternalStore(subscribeTheme, readTheme, () => 'system' as ThemeChoice)

  // En "Sistema", seguir los cambios del SO en vivo.
  useEffect(() => {
    if (choice !== 'system' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyTheme('system')
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [choice])

  return (
    <div role="group" aria-label="Tema de color" className={cn('inline-flex rounded-interactive bg-surface-alt p-1', className)}>
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={choice === o.value}
          onClick={() => setTheme(o.value)}
          className={cn(
            'h-8 rounded-interactive px-3 text-body font-medium transition-colors',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
            choice === o.value ? 'bg-primary text-primary-foreground' : 'text-ink hover:bg-hairline',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
