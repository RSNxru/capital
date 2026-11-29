import Link from 'next/link'
import { NavLinks } from './nav-links'

export function Brand() {
  return (
    <Link
      href="/"
      className="rounded-interactive px-3 text-subheading font-semibold tracking-wide text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
    >
      CAPITAL
    </Link>
  )
}

export function OwnerBlock({ email }: { email: string }) {
  return (
    <div className="border-t border-hairline px-3 pt-4">
      <p className="text-caption uppercase text-mid">Propietario</p>
      <p className="mt-1 truncate text-body text-ink" title={email}>{email}</p>
    </div>
  )
}

export function Sidebar({ ownerEmail }: { ownerEmail: string }) {
  return (
    <aside className="hidden w-64 shrink-0 flex-col gap-6 border-r border-hairline bg-surface-alt px-3 py-5 md:flex">
      <Brand />
      <div className="flex-1">
        <NavLinks />
      </div>
      <OwnerBlock email={ownerEmail} />
    </aside>
  )
}
