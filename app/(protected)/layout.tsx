import { requireAAL2 } from '@/lib/auth/guards'
import { Sidebar } from '@/components/shell/sidebar'
import { TopBar } from '@/components/shell/topbar'
import { logoutAction } from './actions'

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAAL2()
  const ownerEmail = session.user.email ?? ''
  return (
    <div id="app-shell" className="flex min-h-screen bg-canvas text-ink">
      <Sidebar ownerEmail={ownerEmail} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar ownerEmail={ownerEmail} logout={logoutAction} />
        <main className="mx-auto w-full max-w-5xl flex-1 p-4 md:p-6">{children}</main>
      </div>
    </div>
  )
}
