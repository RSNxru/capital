import Link from 'next/link'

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
  const label = email || 'Sesión del propietario'
  return (
    <div className="border-t border-hairline px-3 pt-4">
      <p className="text-caption uppercase text-mid">Propietario</p>
      <p className="mt-1 truncate text-body text-ink" title={label}>{label}</p>
    </div>
  )
}
