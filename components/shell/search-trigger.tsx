'use client'

import { useSyncExternalStore } from 'react'

const noop = () => () => {}
const isMac = () => /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent)

/** Búsqueda aún no implementada: se muestra deshabilitada, con el atajo propio de la plataforma. */
export function SearchTrigger() {
  const mac = useSyncExternalStore(noop, isMac, () => false)
  const shortcut = mac ? '⌘K' : 'Ctrl K'
  return (
    <button
      type="button"
      aria-disabled="true"
      aria-label={`Buscar (próximamente, ${shortcut})`}
      title="Búsqueda: próximamente"
      onClick={(e) => e.preventDefault()}
      className="inline-flex h-11 lg:h-9 cursor-not-allowed items-center gap-2 rounded-interactive border border-hairline bg-paper px-3 text-body text-mid opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
        <circle cx="7" cy="7" r="4.5" />
        <path d="M10.5 10.5L14 14" />
      </svg>
      <span className="hidden sm:inline">Buscar</span>
      <kbd className="hidden rounded-small border border-hairline bg-surface-alt px-1.5 text-caption text-mid sm:inline">{shortcut}</kbd>
    </button>
  )
}
