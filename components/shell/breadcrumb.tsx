'use client'

import { usePathname } from 'next/navigation'
import { sectionLabel } from './nav'

export function Breadcrumb() {
  const pathname = usePathname()
  const label = sectionLabel(pathname)
  return (
    <nav aria-label="Ruta de navegación">
      <ol className="flex items-center gap-2 text-body">
        <li className="text-mid">CAPITAL</li>
        {label && (
          <>
            <li aria-hidden="true" className="text-mid">
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 3l5 5-5 5" />
              </svg>
            </li>
            <li aria-current="page" className="font-medium text-ink">{label}</li>
          </>
        )}
      </ol>
    </nav>
  )
}
