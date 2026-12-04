import { DashboardView } from '@/components/dashboard/DashboardView'
import { loadDashboard } from '@/lib/finance/dashboard'

// Server component bajo requireAAL2() (layout). Todas las cifras salen de los servicios (RLS).
export default async function DashboardPage() {
  return <DashboardView model={await loadDashboard()} />
}
