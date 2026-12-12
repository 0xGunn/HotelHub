import { useId } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { OccupancyPoint } from '@/types'
import { formatDay } from '@/lib/date'
import { EmptyState } from '@/components/ui/EmptyState'
import { CalendarRange } from 'lucide-react'

export interface OccupancyChartProps {
  data: readonly OccupancyPoint[]
  height?: number
}

/**
 * Single-series occupancy trend. One measure, so one hue and no legend — the
 * card title names the series. Grid and axes stay recessive; the hover layer
 * carries the per-day detail instead of printing a label on every point.
 */
export function OccupancyChart({ data, height = 300 }: OccupancyChartProps) {
  const gradientId = useId().replace(/:/g, '')

  if (data.length === 0) {
    return (
      <EmptyState
        icon={CalendarRange}
        title="No occupancy to plot"
        description="This period has no rentable room nights yet, so occupancy cannot be calculated."
        compact
      />
    )
  }

  // A padded domain keeps the line off the axis without lying about the scale.
  const values = data.map((point) => point.occupancyRate)
  const lowest = Math.min(...values)
  const floor = Math.max(0, Math.floor((lowest - 12) / 10) * 10)

  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data as OccupancyPoint[]} margin={{ top: 28, right: 12, bottom: 4, left: -8 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#545AF9" stopOpacity={0.26} />
              <stop offset="100%" stopColor="#545AF9" stopOpacity={0.02} />
            </linearGradient>
          </defs>

          <CartesianGrid vertical={false} stroke="rgb(var(--color-hairline))" strokeDasharray="4 6" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            dy={8}
            interval="preserveStartEnd"
            minTickGap={14}
            tick={{ fill: 'rgb(var(--color-muted))', fontSize: 12, fontWeight: 500 }}
          />
          <YAxis
            domain={[floor, 100]}
            tickCount={6}
            tickLine={false}
            axisLine={false}
            width={52}
            tickFormatter={(value: number) => `${Math.round(value)}%`}
            tick={{ fill: 'rgb(var(--color-muted))', fontSize: 12, fontWeight: 500 }}
          />
          <Tooltip
            cursor={{ stroke: '#C9C7F7', strokeWidth: 1.5, strokeDasharray: '4 4' }}
            content={<OccupancyTooltip />}
            offset={0}
            allowEscapeViewBox={{ y: true }}
          />
          <Area
            type="monotone"
            dataKey="occupancyRate"
            stroke="#4F46E5"
            strokeWidth={2}
            fill={`url(#${gradientId})`}
            dot={{ r: 3.5, fill: '#fff', stroke: '#4F46E5', strokeWidth: 2 }}
            activeDot={{ r: 6, fill: '#4F46E5', stroke: '#fff', strokeWidth: 2.5 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

interface TooltipProps {
  active?: boolean
  payload?: { payload: OccupancyPoint }[]
}

/** The indigo pill from the reference — day label plus the exact rate. */
function OccupancyTooltip({ active, payload }: TooltipProps) {
  if (!active || !payload?.length) return null
  const point = payload[0].payload
  return (
    <div className="-translate-y-10 rounded-lg bg-brand-strong px-2.5 py-1.5 text-center shadow-[0_6px_16px_rgba(61,67,255,0.35)]">
      <p className="whitespace-nowrap text-[12px] font-bold leading-none text-white">
        {point.label}, {Math.round(point.occupancyRate)}%
      </p>
      <p className="mt-1 whitespace-nowrap text-[10px] leading-none text-white/75">
        {formatDay(point.day)} · {point.soldRoomNights}/{point.rentableRoomNights} room nights
      </p>
    </div>
  )
}
