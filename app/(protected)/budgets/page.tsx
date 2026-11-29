import { EmptyState } from '@/components/states/EmptyState'

export default function Page() {
  return (
    <EmptyState
      headingAs="h1"
      title="Aún no hay presupuestos"
      message="Crea un presupuesto para saber cuánto puedes gastar en cada categoría."
    />
  )
}
