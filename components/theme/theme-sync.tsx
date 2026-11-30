'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { applyTheme, readTheme, subscribeTheme, type ThemeChoice } from './theme'

/** Montado en el layout raíz: en modo «Sistema» el tema sigue al SO en cualquier página. */
export function ThemeSync() {
  const choice = useSyncExternalStore(subscribeTheme, readTheme, () => 'system' as ThemeChoice)
  useEffect(() => {
    if (choice !== 'system' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyTheme('system')
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [choice])
  return null
}
