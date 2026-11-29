import { EmptyState } from '@/components/states/EmptyState'

export default function Page() {
  return (
    <EmptyState
      headingAs="h1"
      title="Aún no hay metas"
      message="Define una meta de ahorro y sigue tu avance mes a mes."
    />
  )
}
