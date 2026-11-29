'use client'

import { useState } from 'react'

export function ThemeScope({ children }: { children: React.ReactNode }) {
  const [dark, setDark] = useState(false)
  return (
    <div className={dark ? 'dark' : undefined}>
      <div className="rounded-container bg-canvas p-6 text-ink">
        <button
          type="button"
          onClick={() => setDark((d) => !d)}
          aria-pressed={dark}
          className="mb-8 rounded-interactive bg-primary px-4 py-2 text-body font-medium text-primary-foreground"
        >
          {dark ? 'Modo oscuro (cambiar a claro)' : 'Modo claro (cambiar a oscuro)'}
        </button>
        {children}
      </div>
    </div>
  )
}
