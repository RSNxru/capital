import { StatCardSkeleton, TableSkeleton, Skeleton } from '@/components/states/Skeleton'

export default function DashboardLoading() {
  return (
    <div data-testid="dashboard-loading" className="space-y-6">
      <Skeleton height={48} width="40%" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
      </div>
      <TableSkeleton rows={5} columns={4} />
    </div>
  )
}
