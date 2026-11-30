import { Breadcrumb } from './breadcrumb'
import { MobileNav } from './mobile-nav'
import { SearchTrigger } from './search-trigger'
import { ThemeToggle } from '@/components/theme/theme-toggle'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

export function TopBar({ ownerEmail, logout }: { ownerEmail: string; logout: () => Promise<void> }) {
  return (
    <header className="flex h-16 shrink-0 items-center gap-3 border-b border-hairline bg-canvas px-4 md:px-6">
      <MobileNav ownerEmail={ownerEmail} />
      <div className="min-w-0 flex-1">
        <Breadcrumb />
      </div>
      <SearchTrigger />
      {/* En móvil el tema vive en el menú lateral; aquí desde tablet. */}
      <ThemeToggle className="hidden md:inline-flex" />
      <form action={logout}>
        <button
          type="submit"
          className={`inline-flex h-11 items-center rounded-interactive border border-hairline bg-transparent px-3 text-body font-medium text-ink hover:bg-surface-alt lg:h-9 ${focusRing}`}
        >
          Salir
        </button>
      </form>
    </header>
  )
}
