'use client'

import { useState } from 'react'
import { Skeleton, StatCardSkeleton, TableSkeleton } from '@/components/states/Skeleton'
import { ErrorState } from '@/components/states/ErrorState'
import { EmptyState } from '@/components/states/EmptyState'
import { Button } from '@/components/ui/button'

export function StatesDemo() {
  const [retries, setRetries] = useState(0)
  return (
    <div className="space-y-8">
      <div>
        <h3 className="mb-3 text-body font-semibold">Cargando</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
        </div>
        <div className="mt-4 flex items-center gap-3">
          <Skeleton shape="circle" />
          <Skeleton shape="line" width="40%" />
        </div>
        <div className="mt-4">
          <TableSkeleton rows={3} />
        </div>
      </div>
      <div>
        <h3 className="mb-3 text-body font-semibold">Error</h3>
        <ErrorState
          message="Revisa tu conexión e inténtalo de nuevo."
          onRetry={() => setRetries((n) => n + 1)}
        />
        <p className="mt-2 text-caption text-mid" aria-live="polite">
          Reintentos: {retries}
        </p>
      </div>
      <div>
        <h3 className="mb-3 text-body font-semibold">Vacío</h3>
        <EmptyState
          title="Aún no hay movimientos"
          message="Registra tu primer ingreso o gasto para empezar."
          action={<Button>Registrar movimiento</Button>}
        />
      </div>
    </div>
  )
}
