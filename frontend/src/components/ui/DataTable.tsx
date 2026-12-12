import type { ReactNode } from 'react'
import { useMemo, useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, ChevronsUpDown, ChevronUp } from 'lucide-react'
import { cn } from '@/lib/cn'
import { Button } from './Button'
import { EmptyState } from './EmptyState'
import { TableSkeleton } from './Skeleton'

export interface Column<T> {
  key: string
  header: ReactNode
  /** Cell renderer. Keep it pure — it runs on every sort and page change. */
  render: (row: T) => ReactNode
  /** Return a comparable value to make the column sortable. */
  sortBy?: (row: T) => string | number
  align?: 'left' | 'right' | 'center'
  className?: string
  headerClassName?: string
}

export interface DataTableProps<T> {
  columns: readonly Column<T>[]
  rows: readonly T[]
  rowKey: (row: T) => string | number
  loading?: boolean
  pageSize?: number
  onRowClick?: (row: T) => void
  emptyTitle?: string
  emptyDescription?: string
  /** Rendered above the table — search inputs, filters, actions. */
  toolbar?: ReactNode
  className?: string
}

type SortState = { key: string; direction: 'asc' | 'desc' } | null

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading = false,
  pageSize = 10,
  onRowClick,
  emptyTitle = 'Nothing to show',
  emptyDescription = 'No records match the current filters. Try widening your search.',
  toolbar,
  className,
}: DataTableProps<T>) {
  const [sort, setSort] = useState<SortState>(null)
  const [page, setPage] = useState(0)

  const sorted = useMemo(() => {
    if (!sort) return rows
    const column = columns.find((c) => c.key === sort.key)
    if (!column?.sortBy) return rows
    const factor = sort.direction === 'asc' ? 1 : -1
    return [...rows].sort((a, b) => {
      const left = column.sortBy!(a)
      const right = column.sortBy!(b)
      if (typeof left === 'number' && typeof right === 'number') return (left - right) * factor
      return String(left).localeCompare(String(right), 'vi') * factor
    })
  }, [rows, sort, columns])

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize))
  const safePage = Math.min(page, pageCount - 1)
  const visible = sorted.slice(safePage * pageSize, safePage * pageSize + pageSize)

  const toggleSort = (key: string) => {
    setPage(0)
    setSort((current) =>
      current?.key === key
        ? current.direction === 'asc'
          ? { key, direction: 'desc' }
          : null
        : { key, direction: 'asc' },
    )
  }

  return (
    <div className={cn('flex flex-col', className)}>
      {toolbar && <div className="mb-4">{toolbar}</div>}

      {loading ? (
        <div className="px-1 py-2">
          <TableSkeleton rows={pageSize > 6 ? 6 : pageSize} columns={columns.length} />
        </div>
      ) : sorted.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <>
          <div className="hh-scroll -mx-1 overflow-x-auto px-1">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-hairline">
                  {columns.map((column) => {
                    const active = sort?.key === column.key
                    const Icon = !active
                      ? ChevronsUpDown
                      : sort.direction === 'asc'
                        ? ChevronUp
                        : ChevronDown
                    return (
                      <th
                        key={column.key}
                        scope="col"
                        aria-sort={
                          active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'
                        }
                        className={cn(
                          'whitespace-nowrap px-3 py-2.5 text-xs font-medium text-muted',
                          column.align === 'right'
                            ? 'text-right'
                            : column.align === 'center'
                              ? 'text-center'
                              : 'text-left',
                          column.headerClassName,
                        )}
                      >
                        {column.sortBy ? (
                          <button
                            type="button"
                            onClick={() => toggleSort(column.key)}
                            className={cn(
                              'inline-flex items-center gap-1 rounded transition-colors hover:text-ink',
                              active && 'text-ink',
                              column.align === 'right' && 'flex-row-reverse',
                            )}
                          >
                            {column.header}
                            <Icon className="size-3.5 opacity-70" aria-hidden />
                          </button>
                        ) : (
                          column.header
                        )}
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr
                    key={rowKey(row)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    tabIndex={onRowClick ? 0 : undefined}
                    onKeyDown={
                      onRowClick
                        ? (event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault()
                              onRowClick(row)
                            }
                          }
                        : undefined
                    }
                    className={cn(
                      'border-b border-hairline/70 transition-colors last:border-0',
                      onRowClick && 'cursor-pointer hover:bg-brand-softer',
                    )}
                  >
                    {columns.map((column) => (
                      <td
                        key={column.key}
                        className={cn(
                          'px-3 py-3 align-middle',
                          column.align === 'right'
                            ? 'text-right'
                            : column.align === 'center'
                              ? 'text-center'
                              : 'text-left',
                          column.className,
                        )}
                      >
                        {column.render(row)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pageCount > 1 && (
            <nav
              aria-label="Table pagination"
              className="mt-4 flex items-center justify-between gap-3 border-t border-hairline pt-4"
            >
              <p className="text-xs text-muted">
                Showing{' '}
                <span className="font-semibold text-ink">
                  {safePage * pageSize + 1}–{Math.min((safePage + 1) * pageSize, sorted.length)}
                </span>{' '}
                of <span className="font-semibold text-ink">{sorted.length}</span>
              </p>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={safePage === 0}
                  onClick={() => setPage(safePage - 1)}
                  icon={<ChevronLeft className="size-4" aria-hidden />}
                >
                  Prev
                </Button>
                <span className="text-xs font-semibold text-muted">
                  {safePage + 1} / {pageCount}
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={safePage >= pageCount - 1}
                  onClick={() => setPage(safePage + 1)}
                  iconRight={<ChevronRight className="size-4" aria-hidden />}
                >
                  Next
                </Button>
              </div>
            </nav>
          )}
        </>
      )}
    </div>
  )
}
