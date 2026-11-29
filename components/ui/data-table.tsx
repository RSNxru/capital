'use client'

import * as React from 'react'
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table'
import { MoneyAmount } from '@/components/finance/MoneyAmount'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData, TValue> {
    /** Right-aligned, tabular numerals (money / counts). */
    numeric?: boolean
  }
}

/** Column helper for whole-peso values: right-aligned, tabular, rendered with MoneyAmount. Note: numeric columns sort descending first (TanStack default). */
export function moneyColumn<T>(accessorKey: keyof T & string, header: string): ColumnDef<T> {
  return {
    accessorKey,
    header,
    meta: { numeric: true },
    cell: ({ getValue }) => <MoneyAmount pesos={getValue<number>()} />,
  }
}

export type DataTableProps<T> = {
  columns: ColumnDef<T>[]
  data: T[]
  /** Accessible name for the table (required: tables need a name). */
  caption: string
  /** Rows per page; omit to disable pagination. */
  pageSize?: number
  /** Keep the header visible while scrolling the table body. */
  stickyHeader?: boolean
  /** Shown when there are no rows. */
  emptyMessage?: string
  className?: string
}

export function DataTable<T>({
  columns,
  data,
  caption,
  pageSize,
  stickyHeader = false,
  emptyMessage = 'Sin datos para mostrar.',
  className,
}: DataTableProps<T>) {
  const [sorting, setSorting] = React.useState<SortingState>([])
  const paginated = pageSize !== undefined
  // TanStack Table returns unmemoizable functions; React Compiler skipping this component is expected.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    ...(paginated ? { getPaginationRowModel: getPaginationRowModel() } : {}),
    initialState: paginated ? { pagination: { pageSize } } : undefined,
  })
  const rows = table.getRowModel().rows
  const { pageIndex } = table.getState().pagination
  const pageCount = table.getPageCount()

  return (
    <div className={cn('rounded-container border border-hairline bg-paper text-ink shadow-subtle', className)}>
      <div
        role="region"
        aria-label={caption}
        tabIndex={0}
        className={cn(
          'overflow-x-auto rounded-container focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink',
          stickyHeader && 'max-h-96 overflow-y-auto',
        )}
      >
        <table className="w-full border-collapse text-body">
          <caption className="sr-only">{caption}</caption>
          <thead className={cn(stickyHeader && 'sticky top-0 z-10')}>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id} className="border-b border-hairline bg-surface-alt">
                {hg.headers.map((header) => {
                  const numeric = header.column.columnDef.meta?.numeric
                  const sorted = header.column.getIsSorted()
                  const canSort = header.column.getCanSort()
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={canSort ? (sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none') : undefined}
                      className={cn('whitespace-nowrap px-4 py-2 text-caption font-medium uppercase text-mid', numeric ? 'text-right' : 'text-left')}
                    >
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className={cn(
                            'inline-flex items-center gap-1 rounded-small uppercase hover:text-ink',
                            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
                            numeric && 'flex-row-reverse',
                          )}
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          <span aria-hidden="true">{sorted === 'asc' ? '↑' : sorted === 'desc' ? '↓' : '↕'}</span>
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  )
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-8 text-center text-mid">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="border-b border-hairline last:border-b-0 hover:bg-surface-alt">
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className={cn('px-4 py-2', cell.column.columnDef.meta?.numeric && 'text-right tabular-nums')}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {paginated && pageCount > 1 && (
        <div className="flex items-center justify-between gap-3 border-t border-hairline px-4 py-2">
          <p className="text-caption text-mid" aria-live="polite">
            Página {pageIndex + 1} de {pageCount}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" size="compact" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}>
              Anterior
            </Button>
            <Button variant="outline" size="compact" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}>
              Siguiente
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
