import type { CSSProperties } from 'react'
import { cn } from '@/lib/cn'

export function Skeleton({ className, style }: { className?: string; style?: CSSProperties }) {
  return <div className={cn('hh-skeleton h-4 w-full', className)} style={style} aria-hidden />
}

/** Placeholder that matches the real KPI card's footprint, avoiding layout shift. */
export function MetricCardSkeleton() {
  return (
    <div className="hh-card min-h-[145px] justify-between p-5">
      <div className="flex items-center gap-3">
        <Skeleton className="size-9 rounded-[10px]" />
        <Skeleton className="h-3.5 w-28" />
      </div>
      <Skeleton className="mt-5 h-9 w-24" />
      <Skeleton className="mt-4 h-3 w-36" />
    </div>
  )
}

export function ChartSkeleton({ height = 300 }: { height?: number }) {
  return (
    <div className="flex flex-col gap-3" style={{ height }} aria-hidden>
      <div className="flex flex-1 items-end gap-3 px-2">
        {[48, 70, 38, 82, 60, 92, 74].map((value, index) => (
          <Skeleton key={index} className="flex-1 rounded-lg" style={{ height: `${value}%` }} />
        ))}
      </div>
      <Skeleton className="h-3 w-full" />
    </div>
  )
}

export function TableSkeleton({ rows = 5, columns = 4 }: { rows?: number; columns?: number }) {
  return (
    <div className="space-y-3" aria-hidden>
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div
          key={rowIndex}
          className="grid items-center gap-4"
          style={{ gridTemplateColumns: `1.6fr repeat(${Math.max(columns - 1, 1)}, 1fr)` }}
        >
          {Array.from({ length: columns }).map((__, columnIndex) => (
            <Skeleton key={columnIndex} className="h-3.5" />
          ))}
        </div>
      ))}
    </div>
  )
}

export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-4" aria-hidden>
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex items-center gap-3">
          <Skeleton className="size-11 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/2" />
            <Skeleton className="h-3 w-2/3" />
          </div>
          <Skeleton className="h-6 w-16 rounded-full" />
        </div>
      ))}
    </div>
  )
}
