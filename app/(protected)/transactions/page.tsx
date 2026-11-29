import { EmptyState } from '@/components/states/EmptyState'

export default function Page() {
  return (
    <EmptyState
      headingAs="h1"
      title="Aún no hay movimientos"
      message="Registra tu primer ingreso o gasto para empezar."
    />
  )
}
