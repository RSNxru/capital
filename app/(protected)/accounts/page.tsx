import { EmptyState } from '@/components/states/EmptyState'

export default function Page() {
  return (
    <EmptyState
      headingAs="h1"
      title="Aún no hay cuentas"
      message="Agrega tu primera cuenta para ver tus saldos en un solo lugar."
    />
  )
}
