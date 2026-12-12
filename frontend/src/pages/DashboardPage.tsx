import { useState } from 'react'
import { ArrowRight, BedDouble, CalendarCheck2, LogIn, Plus, RotateCw, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { Select } from '@/components/ui/Select'
import { ErrorState } from '@/components/ui/EmptyState'
import { ChartSkeleton, MetricCardSkeleton } from '@/components/ui/Skeleton'
import { MetricCard } from '@/components/dashboard/MetricCard'
import { OccupancyChart } from '@/components/dashboard/OccupancyChart'
import { RevenueChart } from '@/components/dashboard/RevenueChart'
import { PerformanceReview } from '@/components/dashboard/PerformanceReview'
import { GuestInsights } from '@/components/dashboard/GuestInsights'
import { UpcomingBookings } from '@/components/dashboard/UpcomingBookings'
import { ReservationForm } from '@/components/forms/ReservationForm'
import {
  useDashboardSummary,
  useGuestInsights,
  useOccupancySeries,
  usePerformanceReview,
  useRevenueByRoomType,
  useUpcomingBookings,
} from '@/services/dashboard'
import { queryKeys } from '@/services/queryKeys'
import { errorMessage } from '@/services/queryClient'
import { formatDeltaPp, formatPercent, formatVnd } from '@/lib/currency'
import { formatDay } from '@/lib/date'
import { PERIOD_COMPARISON, PERIOD_LABELS, type PeriodRange } from '@/types'
import type { GuestInsight, PerformanceRow } from '@/types'

const PERIOD_OPTIONS = (['today', 'week', 'month'] as const).map((value) => ({
  value,
  label: PERIOD_LABELS[value],
}))

/** Label for the column the current period is compared against. */
const PREVIOUS_LABELS: Record<PeriodRange, string> = {
  today: 'Yesterday',
  week: 'Last Week',
  month: 'Last Month',
}

/** Relative change in percent, with a defined answer when the base is zero. */
function relative(current: number, previous: number): number {
  if (previous === 0) return current === 0 ? 0 : 100
  return ((current - previous) / previous) * 100
}

function signed(value: number, digits = 0): string {
  return `${value > 0 ? '+' : ''}${value.toFixed(digits)}%`
}

export function DashboardPage() {
  const [range, setRange] = useState<PeriodRange>('week')
  const [formOpen, setFormOpen] = useState(false)
  const queryClient = useQueryClient()

  const summary = useDashboardSummary(range)
  const occupancy = useOccupancySeries(range)
  const revenue = useRevenueByRoomType(range)
  const performance = usePerformanceReview(range)
  const insights = useGuestInsights(range)
  const upcoming = useUpcomingBookings(3)

  const refreshing = [summary, occupancy, revenue, performance, insights, upcoming].some(
    (query) => query.isFetching,
  )

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all })
  }

  const data = summary.data
  const comparison = PERIOD_COMPARISON[range]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-brand">Hotel performance</p>
          <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-[28px]">Your hotel, at a glance</h1>
          <p className="mt-1.5 text-sm text-muted">Monitor occupancy, manage arrivals and keep every stay running smoothly.</p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full border border-hairline bg-surface px-3 py-1.5 text-xs font-medium text-muted">
          <span className="size-1.5 rounded-full bg-ok" /> Live overview
        </span>
      </div>
      {/* Toolbar: period filter left, period-independent actions right. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          label="Reporting period"
          options={PERIOD_OPTIONS}
          value={range}
          onChange={setRange}
        />
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            onClick={refresh}
            loading={refreshing}
            iconRight={!refreshing ? <RotateCw className="size-4" aria-hidden /> : undefined}
          >
            Refresh
          </Button>
          <Button
            variant="primary"
            onClick={() => setFormOpen(true)}
            icon={<Plus className="size-4" aria-hidden />}
          >
            New Reservation
          </Button>
        </div>
      </div>

      {data && (
        <p className="-mt-1 text-[11.5px] text-muted">
          {formatDay(data.window.start)} – {formatDay(data.window.end)} ·{' '}
          {data.timezone.replace('_', ' ')}
        </p>
      )}

      {summary.isError && (
        <ErrorState
          title="Could not load the dashboard"
          description={errorMessage(summary.error)}
          onRetry={() => void summary.refetch()}
        />
      )}

      {/* KPI row */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summary.isPending || !data ? (
          Array.from({ length: 4 }).map((_, index) => <MetricCardSkeleton key={index} />)
        ) : (
          <>
            <MetricCard
              label="Occupancy"
              icon={BedDouble}
              tone="brand"
              value={formatPercent(data.occupancy_rate.value)}
              previousLabel={`from ${formatPercent(data.occupancy_rate.previous_value)}`}
              comparisonLabel={comparison}
              deltaLabel={formatDeltaPp(
                data.occupancy_rate.value - data.occupancy_rate.previous_value,
              )}
              delta={data.occupancy_rate.value - data.occupancy_rate.previous_value}
              deltaKind="pp"
              progress={data.occupancy_rate.value / 100}
              to="/analytics"
              moreLabel="Open Analytics for occupancy detail"
            />
            <MetricCard
              label="Available Rooms"
              icon={BedDouble}
              tone="green"
              value={String(data.available_rooms_today.value)}
              previousLabel={`from ${data.available_rooms_today.previous_value}`}
              comparisonLabel={comparison}
              deltaLabel={`${
                data.available_rooms_today.value - data.available_rooms_today.previous_value > 0
                  ? '+'
                  : ''
              }${data.available_rooms_today.value - data.available_rooms_today.previous_value} rooms`}
              delta={relative(
                data.available_rooms_today.value,
                data.available_rooms_today.previous_value,
              )}
              // Fewer rooms left to sell means more of the hotel was sold.
              higherIsBetter={false}
              progress={
                occupancy.data?.length
                  ? data.available_rooms_today.value /
                    (occupancy.data.at(-1)?.rentableRoomNights || 1)
                  : 0
              }
              to="/rooms"
              moreLabel="Open Rooms"
            />
            <MetricCard
              label="Daily Reservations"
              icon={CalendarCheck2}
              tone="orange"
              value={String(data.reservations_created.value)}
              previousLabel={`from ${data.reservations_created.previous_value}`}
              comparisonLabel={comparison}
              deltaLabel={signed(
                relative(
                  data.reservations_created.value,
                  data.reservations_created.previous_value,
                ),
              )}
              delta={relative(
                data.reservations_created.value,
                data.reservations_created.previous_value,
              )}
              // Gauge reads as "this period against the better of the two".
              progress={
                data.reservations_created.value /
                Math.max(
                  data.reservations_created.value,
                  data.reservations_created.previous_value,
                  1,
                )
              }
              to="/reservations"
              moreLabel="Open Reservations"
            />
            <MetricCard
              label="Check-ins"
              icon={LogIn}
              tone="violet"
              value={String(data.scheduled_check_ins.value)}
              previousLabel={`from ${data.scheduled_check_ins.previous_value}`}
              comparisonLabel={comparison}
              deltaLabel={signed(
                relative(data.scheduled_check_ins.value, data.scheduled_check_ins.previous_value),
              )}
              delta={relative(
                data.scheduled_check_ins.value,
                data.scheduled_check_ins.previous_value,
              )}
              progress={
                data.scheduled_check_ins.value /
                Math.max(data.scheduled_check_ins.value, data.scheduled_check_ins.previous_value, 1)
              }
              to="/reservations?status=confirmed"
              moreLabel="Open scheduled arrivals"
            />
          </>
        )}
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-[1.12fr_1fr]">
        <Card>
          <CardHeader
            title="Occupancy Trend"
            subtitle={range === 'today' ? 'Last 7 days' : `${PERIOD_LABELS[range]}, by day`}
            action={<Badge tone="neutral">Daily</Badge>}
          />
          <CardBody>
            {occupancy.isPending ? (
              <ChartSkeleton />
            ) : occupancy.isError ? (
              <ErrorState
                description={errorMessage(occupancy.error)}
                onRetry={() => void occupancy.refetch()}
              />
            ) : (
              <OccupancyChart data={occupancy.data ?? []} />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Revenue by Room Type"
            subtitle="Recognised room revenue, VND"
            action={
              <Select
                label="Revenue period"
                size="sm"
                value={range}
                onChange={(event) => setRange(event.target.value as PeriodRange)}
                options={PERIOD_OPTIONS}
                className="w-[126px]"
              />
            }
          />
          <CardBody>
            {revenue.isPending ? (
              <ChartSkeleton />
            ) : revenue.isError ? (
              <ErrorState
                description={errorMessage(revenue.error)}
                onRetry={() => void revenue.refetch()}
              />
            ) : (
              <RevenueChart data={revenue.data ?? []} />
            )}
          </CardBody>
        </Card>
      </div>

      {/* Bottom row */}
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardHeader
            title="Performance Review"
            action={
              <Select
                label="Performance period"
                size="sm"
                value={range}
                onChange={(event) => setRange(event.target.value as PeriodRange)}
                options={PERIOD_OPTIONS}
                className="w-[126px]"
              />
            }
          />
          <CardBody>
            <PerformanceReview
              rows={toPerformanceRows(performance.data?.rows ?? [])}
              currentLabel={PERIOD_LABELS[range]}
              previousLabel={PREVIOUS_LABELS[range]}
              loading={performance.isPending}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Guest Trends & Insights"
            action={
              <Badge tone="brand" icon={<Sparkles className="size-3" aria-hidden />}>
                Rule-based
              </Badge>
            }
          />
          <CardBody>
            <GuestInsights
              insights={toInsights(insights.data ?? [])}
              comparisonLabel={comparison}
              loading={insights.isPending}
            />
          </CardBody>
        </Card>

        <Card className="lg:col-span-2 xl:col-span-1">
          <CardHeader
            title="Upcoming Bookings"
            action={
              <Link
                to="/reservations"
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[12.5px] font-semibold text-brand-strong transition-colors hover:bg-brand-softer"
              >
                View All
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            }
          />
          <CardBody>
            <UpcomingBookings bookings={upcoming.data ?? []} loading={upcoming.isPending} />
          </CardBody>
        </Card>
      </div>

      <ReservationForm open={formOpen} onClose={() => setFormOpen(false)} />
    </div>
  )
}

/** Format the API's raw figures for the review table. */
function toPerformanceRows(
  rows: { key: string; metric: string; current: number; previous: number; change_kind: 'pp' | 'percent'; unit: string | null }[],
): PerformanceRow[] {
  const render = (value: number, unit: string | null): string => {
    if (unit === '%') return formatPercent(value)
    if (unit === 'VND') return formatVnd(value)
    if (unit === 'nights') return `${value.toFixed(1).replace('.', ',')} nights`
    return String(value)
  }

  return rows.map((row) => ({
    key: row.key,
    metric: row.metric,
    current: row.current,
    previous: row.previous,
    currentLabel: render(row.current, row.unit),
    previousLabel: render(row.previous, row.unit),
    changeKind: row.change_kind,
    higherIsBetter: true,
  }))
}

const INSIGHT_ICONS: Record<string, GuestInsight['icon']> = {
  repeat: 'repeat',
  stay: 'stay',
  satisfaction: 'satisfaction',
}

function toInsights(
  items: { key: string; title: string; value: number; previous_value: number; unit: string | null; detail: string }[],
): GuestInsight[] {
  return items.map((item) => {
    const isRate = item.unit === '%'
    return {
      key: item.key,
      title: item.title,
      description: isRate
        ? `${formatPercent(item.value)} — ${item.detail}`
        : `${item.value.toFixed(1).replace('.', ',')} ${item.unit ?? ''} — ${item.detail}`.trim(),
      // A rate moves in percentage points; everything else moves relatively.
      delta: isRate ? item.value - item.previous_value : relative(item.value, item.previous_value),
      deltaKind: isRate ? 'pp' : 'percent',
      icon: INSIGHT_ICONS[item.key] ?? 'repeat',
    }
  })
}
