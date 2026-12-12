import { DeltaBadge } from '@/components/ui/Badge'
import { TableSkeleton } from '@/components/ui/Skeleton'
import type { PerformanceRow } from '@/types'

export interface PerformanceReviewProps {
  rows: readonly PerformanceRow[]
  currentLabel: string
  previousLabel: string
  loading?: boolean
}

/** Change is percentage points for rates, relative percent for everything else. */
function changeOf(row: PerformanceRow): number {
  if (row.changeKind === 'pp') return row.current - row.previous
  if (row.previous === 0) return row.current === 0 ? 0 : 100
  return ((row.current - row.previous) / row.previous) * 100
}

export function PerformanceReview({
  rows,
  currentLabel,
  previousLabel,
  loading = false,
}: PerformanceReviewProps) {
  if (loading) return <TableSkeleton rows={5} columns={4} />

  return (
    <div className="hh-scroll -mx-1 overflow-x-auto px-1">
      <table className="w-full min-w-[380px] border-collapse text-sm">
        <caption className="sr-only">
          Hotel performance for {currentLabel} compared with {previousLabel}
        </caption>
        <thead>
          <tr className="border-b border-hairline">
            <th scope="col" className="py-2.5 pr-3 text-left text-xs font-medium text-muted">
              Metric
            </th>
            <th scope="col" className="px-2 py-2.5 text-right text-xs font-medium text-muted">
              {currentLabel}
            </th>
            <th scope="col" className="px-2 py-2.5 text-right text-xs font-medium text-muted">
              {previousLabel}
            </th>
            <th scope="col" className="py-2.5 pl-2 text-right text-xs font-medium text-muted">
              Change
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="border-b border-hairline/70 last:border-0">
              <th
                scope="row"
                className="max-w-[170px] py-3 pr-3 text-left text-[13px] font-medium leading-5 text-ink"
              >
                {row.metric}
              </th>
              <td className="whitespace-nowrap px-2 py-3 text-right text-[14px] font-bold text-ink">
                {row.currentLabel}
              </td>
              <td className="whitespace-nowrap px-2 py-3 text-right text-[13px] font-medium text-muted">
                {row.previousLabel}
              </td>
              <td className="py-3 pl-2 text-right">
                <DeltaBadge
                  value={changeOf(row)}
                  kind={row.changeKind}
                  higherIsBetter={row.higherIsBetter}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
