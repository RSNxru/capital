import { NavLinks } from './nav-links'
import { Brand, OwnerBlock } from './brand'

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
