import Link from 'next/link'
import { requireAAL2 } from '@/lib/auth/guards'
import { logoutAction } from './actions'

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  await requireAAL2()
  return (
    <div className="flex min-h-screen flex-col bg-marfil text-ink">
      <header className="flex items-center justify-between border-b border-arena bg-espresso px-6 py-3 text-marfil">
        <Link href="/" className="text-lg font-semibold tracking-wide">CAPITAL</Link>
        <nav className="flex items-center gap-4 text-sm">
          <Link href="/security/mfa" className="hover:underline">Seguridad</Link>
          <form action={logoutAction}>
            <button type="submit" className="rounded border border-arena px-3 py-1 hover:bg-cafe">Salir</button>
          </form>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-4xl flex-1 p-6">{children}</main>
    </div>
  )
}
