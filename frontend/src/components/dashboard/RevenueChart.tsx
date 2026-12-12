import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Wallet } from 'lucide-react'
import type { RevenueByRoomType } from '@/types'
import { formatVnd, formatVndCompact } from '@/lib/currency'
import { EmptyState } from '@/components/ui/EmptyState'

export interface RevenueChartProps {
  data: readonly RevenueByRoomType[]
  height?: number
}

/**
 * Recognised room revenue per room type. One measure across four categories,
 * so it is a single hue with the hovered bar emphasised — not four colours
 * competing for meaning they do not carry.
 */
export function RevenueChart({ data, height = 300 }: RevenueChartProps) {
  const [hovered, setHovered] = useState<number | null>(null)

  const total = data.reduce((sum, row) => sum + row.revenueVnd, 0)
  // With nothing hovered, the best-performing type carries the accent so the
  // chart still has a focal point — the same role the reference's filled bar plays.
  const leader = data.reduce(
    (best, row, index) => (row.revenueVnd > (data[best]?.revenueVnd ?? -1) ? index : best),
    0,
  )
  const activeIndex = hovered ?? leader
  if (total === 0) {
    return (
      <EmptyState
        icon={Wallet}
        title="No room revenue in this period"
        description="Revenue is recognised per night stayed, so a period with no stays shows nothing here."
        compact
      />
    )
  }

  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data as RevenueByRoomType[]}
          margin={{ top: 30, right: 8, bottom: 4, left: 4 }}
          barCategoryGap="28%"
          onMouseLeave={() => setHovered(null)}
        >
          <CartesianGrid vertical={false} stroke="rgb(var(--color-hairline))" strokeDasharray="4 6" />
          <XAxis
            dataKey="roomType"
            tickLine={false}
            axisLine={false}
            dy={8}
            tick={{ fill: 'rgb(var(--color-muted))', fontSize: 12, fontWeight: 500 }}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={62}
            tickFormatter={(value: number) => formatVndCompact(value)}
            tick={{ fill: 'rgb(var(--color-muted))', fontSize: 12, fontWeight: 500 }}
          />
          <Tooltip cursor={{ fill: 'rgba(84,90,249,0.06)' }} content={<RevenueTooltip />} />
          <Bar
            dataKey="revenueVnd"
            radius={[6, 6, 4, 4]}
            isAnimationActive={false}
            onMouseEnter={(_: unknown, index: number) => setHovered(index)}
          >
            {data.map((row, index) => (
              <Cell
                key={row.roomType}
                fill={index === activeIndex ? '#4F46E5' : '#D9D6FB'}
                className="transition-[fill] duration-150"
              />
            ))}
            <LabelList
              dataKey="revenueVnd"
              position="top"
              offset={10}
              formatter={(value) => formatVndCompact(Number(value ?? 0))}
              className="fill-ink"
              fontSize={11.5}
              fontWeight={700}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

interface TooltipProps {
  active?: boolean
  payload?: { payload: RevenueByRoomType }[]
}

function RevenueTooltip({ active, payload }: TooltipProps) {
  if (!active || !payload?.length) return null
  const row = payload[0].payload
  return (
    <div className="rounded-xl border border-hairline bg-surface px-3 py-2 shadow-pop">
      <p className="text-[12px] font-bold text-ink">{row.roomType}</p>
      <p className="mt-1 text-[12px] font-semibold text-brand-strong">{formatVnd(row.revenueVnd)}</p>
      <p className="mt-0.5 text-[11px] text-muted">{row.roomNights} room nights sold</p>
    </div>
  )
}
