export type NavItem = { href: string; label: string }

export const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Resumen' },
  { href: '/accounts', label: 'Cuentas' },
  { href: '/transactions', label: 'Movimientos' },
  { href: '/budgets', label: 'Presupuestos' },
  { href: '/goals', label: 'Metas' },
  { href: '/security/mfa', label: 'Seguridad' },
  { href: '/settings', label: 'Configuración' },
]

export function isActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/'
  // Seguridad cubre toda la sección /security/*
  const base = href === '/security/mfa' ? '/security' : href
  return pathname === base || pathname.startsWith(base + '/')
}

export function sectionLabel(pathname: string): string {
  const hit = NAV_ITEMS.find((i) => isActive(pathname, i.href))
  if (hit) return hit.label
  if (pathname.startsWith('/styleguide')) return 'Guía de estilo'
  return 'CAPITAL'
}
