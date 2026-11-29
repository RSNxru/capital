import { Breadcrumb } from './breadcrumb'
import { MobileNav } from './mobile-nav'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

export function TopBar({ ownerEmail, logout }: { ownerEmail: string; logout: () => Promise<void> }) {
  return (
    <header className="flex h-16 shrink-0 items-center gap-3 border-b border-hairline bg-canvas px-4 md:px-6">
      <MobileNav ownerEmail={ownerEmail} />
      <div className="min-w-0 flex-1">
        <Breadcrumb />
      </div>
      {/* Search trigger: solo visual por ahora */}
      <button
        type="button"
        aria-label="Buscar (Ctrl K)"
        className={`inline-flex h-9 items-center gap-2 rounded-interactive border border-hairline bg-paper px-3 text-body text-mid hover:bg-surface-alt ${focusRing}`}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
          <circle cx="7" cy="7" r="4.5" />
          <path d="M10.5 10.5L14 14" />
        </svg>
        <span className="hidden sm:inline">Buscar</span>
        <kbd className="hidden rounded-small border border-hairline bg-surface-alt px-1.5 text-caption text-mid sm:inline">⌘K</kbd>
      </button>
      <form action={logout}>
        <button
          type="submit"
          className={`inline-flex h-9 items-center rounded-interactive border border-hairline bg-transparent px-3 text-body font-medium text-ink hover:bg-surface-alt ${focusRing}`}
        >
          Salir
        </button>
      </form>
    </header>
  )
}
