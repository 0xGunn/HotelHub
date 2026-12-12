import { useState } from 'react'
import { CalendarDays, Download, Image as ImageIcon, Info } from 'lucide-react'
import { PageHeader, StatTile } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Badge } from '@/components/ui/Badge'
import { ChartSkeleton } from '@/components/ui/Skeleton'
import { ErrorState } from '@/components/ui/EmptyState'
import { OccupancyChart } from '@/components/dashboard/OccupancyChart'
import { RevenueChart } from '@/components/dashboard/RevenueChart'
import { analyticsArtefacts, useAnalyticsSummary } from '@/services/analytics'
import { errorMessage } from '@/services/queryClient'
import { formatNumber, formatPercent, formatVnd } from '@/lib/currency'
import { addDays, formatDay, formatDayShort, hotelToday } from '@/lib/date'

export function AnalyticsPage() {
  const today = hotelToday()
  const [from, setFrom] = useState(addDays(today, -29))
  const [to, setTo] = useState(today)

  const valid = from <= to
  const report = useAnalyticsSummary(from, to)
  const artefacts = analyticsArtefacts(from, to)
  const data = report.data

  return (
    <div className="space-y-4">
      <PageHeader
        title="Analytics"
        description="Occupancy, ADR and RevPAR over any date range. Revenue is recognised per night stayed, so a booking contributes only the nights that fall inside the window."
        actions={
          <Button
            variant="primary"
            icon={<Download className="size-4" aria-hidden />}
            // A plain link, so the browser handles the download and the file
            // comes straight from the API rather than being rebuilt here.
            onClick={() => window.open(artefacts.exportCsv, '_blank', 'noopener')}
            disabled={!valid}
          >
            Export CSV
          </Button>
        }
      />

      <Card>
        <CardBody className="pt-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto] lg:items-end">
            <Input
              label="From"
              type="date"
              value={from}
              max={to}
              onChange={(event) => setFrom(event.target.value)}
              icon={<CalendarDays className="size-4" aria-hidden />}
            />
            <Input
              label="To"
              type="date"
              value={to}
              min={from}
              onChange={(event) => setTo(event.target.value)}
              error={!valid ? 'End date must not precede the start date' : undefined}
              icon={<CalendarDays className="size-4" aria-hidden />}
            />
            <div className="flex flex-wrap gap-2">
              {[
                { label: 'Last 7 days', days: 6 },
                { label: 'Last 30 days', days: 29 },
                { label: 'Last 90 days', days: 89 },
              ].map((preset) => (
                <Button
                  key={preset.days}
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setFrom(addDays(today, -preset.days))
                    setTo(today)
                  }}
                >
                  {preset.label}
                </Button>
              ))}
            </div>
          </div>
        </CardBody>
      </Card>

      {report.isError && (
        <ErrorState
          title="Could not load the report"
          description={errorMessage(report.error)}
          onRetry={() => void report.refetch()}
        />
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Occupancy rate"
          value={data ? formatPercent(data.occupancy_rate, 1) : '—'}
          hint={
            data
              ? `${formatNumber(data.sold_room_nights)} of ${formatNumber(
                  data.rentable_room_nights,
                )} room nights`
              : 'Loading…'
          }
        />
        <StatTile
          label="ADR"
          value={data ? formatVnd(data.adr_vnd) : '—'}
          hint="Room revenue ÷ room nights sold"
        />
        <StatTile
          label="RevPAR"
          value={data ? formatVnd(data.revpar_vnd) : '—'}
          hint="Room revenue ÷ rentable room nights"
        />
        <StatTile
          label="Room revenue"
          value={data ? formatVnd(data.room_revenue_vnd) : '—'}
          hint={`${formatDay(from)} – ${formatDay(to)}`}
        />
      </div>

      {/* Interactive charts, drawn in the browser from the JSON figures. */}
      <div className="grid gap-4 lg:grid-cols-[1.12fr_1fr]">
        <Card>
          <CardHeader title="Occupancy by day" subtitle="Sold ÷ rentable room nights" />
          <CardBody>
            {report.isPending || !data ? (
              <ChartSkeleton />
            ) : (
              <OccupancyChart
                data={data.occupancy_by_day.map((point) => ({
                  day: point.day,
                  label: formatDayShort(point.day),
                  occupancyRate: point.occupancy_rate,
                  soldRoomNights: point.sold_room_nights,
                  rentableRoomNights: point.rentable_room_nights,
                }))}
              />
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Room revenue by type" subtitle="Recognised revenue, VND" />
          <CardBody>
            {report.isPending || !data ? (
              <ChartSkeleton />
            ) : (
              <RevenueChart
                data={data.revenue_by_room_type.map((row) => ({
                  roomType: row.room_type,
                  revenueVnd: row.revenue_vnd,
                  roomNights: row.room_nights,
                }))}
              />
            )}
          </CardBody>
        </Card>
      </div>

      {/* The same two figures, rendered by Matplotlib on the server. */}
      <Card>
        <CardHeader
          title="Report charts"
          subtitle="Rendered server-side with Matplotlib — the images used in printed reports"
          action={
            <Badge tone="brand" icon={<ImageIcon className="size-3" aria-hidden />}>
              PNG
            </Badge>
          }
        />
        <CardBody className="grid gap-4 lg:grid-cols-2">
          <ServerChart
            src={artefacts.occupancyChart}
            alt={`Occupancy by day from ${from} to ${to}, rendered by Matplotlib`}
            caption="Daily occupancy with its 7-day trailing average; the best and worst days are marked."
          />
          <ServerChart
            src={artefacts.revenueChart}
            alt={`Room revenue by type from ${from} to ${to}, rendered by Matplotlib`}
            caption="Recognised revenue per room type, with the leading type accented."
          />
        </CardBody>
      </Card>

      {data && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader
              title="Room type breakdown"
              subtitle="Derived from the same figures as the charts above"
            />
            <CardBody>
              <div className="hh-scroll -mx-1 overflow-x-auto px-1">
                <table className="w-full min-w-[460px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-hairline">
                      <th className="py-2.5 pr-3 text-left text-xs font-medium text-muted">
                        Room type
                      </th>
                      <th className="px-2 py-2.5 text-right text-xs font-medium text-muted">
                        Room nights
                      </th>
                      <th className="px-2 py-2.5 text-right text-xs font-medium text-muted">
                        Revenue
                      </th>
                      <th className="px-2 py-2.5 text-right text-xs font-medium text-muted">ADR</th>
                      <th className="py-2.5 pl-2 text-right text-xs font-medium text-muted">
                        Share
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.revenue_by_room_type.map((row) => (
                      <tr key={row.room_type} className="border-b border-hairline/70 last:border-0">
                        <th
                          scope="row"
                          className="py-3 pr-3 text-left text-[13px] font-semibold text-ink"
                        >
                          {row.room_type}
                        </th>
                        <td className="px-2 py-3 text-right text-[13px] text-ink">
                          {formatNumber(row.room_nights)}
                        </td>
                        <td className="px-2 py-3 text-right text-[13px] font-semibold text-ink">
                          {formatVnd(row.revenue_vnd)}
                        </td>
                        <td className="px-2 py-3 text-right text-[13px] text-ink">
                          {row.room_nights ? formatVnd(row.adr_vnd) : '—'}
                        </td>
                        <td className="py-3 pl-2 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <span className="h-1.5 w-20 overflow-hidden rounded-full bg-surface-soft">
                              <span
                                className="block h-full rounded-full bg-brand"
                                style={{ width: `${row.revenue_share_pct}%` }}
                              />
                            </span>
                            <span className="w-11 text-[12px] font-semibold text-muted">
                              {formatPercent(row.revenue_share_pct, 1)}
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Demand pattern"
              subtitle="Mean occupancy per weekday, and how far daily occupancy swings"
            />
            <CardBody className="space-y-4">
              <ul className="space-y-1.5">
                {data.weekday_profile.map((row) => (
                  <li key={row.weekday} className="flex items-center gap-3">
                    <span className="w-20 shrink-0 text-[12.5px] text-ink">
                      {row.weekday}
                    </span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-soft">
                      <span
                        className="block h-full rounded-full bg-brand"
                        style={{ width: `${Math.min(row.occupancy_rate, 100)}%` }}
                      />
                    </span>
                    <span className="w-12 shrink-0 text-right text-[12px] font-semibold text-ink">
                      {formatPercent(row.occupancy_rate)}
                    </span>
                  </li>
                ))}
              </ul>

              <dl className="grid grid-cols-2 gap-2 border-t border-hairline pt-3 sm:grid-cols-4">
                {[
                  { label: 'Lowest', value: formatPercent(data.distribution.min) },
                  { label: 'Median', value: formatPercent(data.distribution.median) },
                  { label: 'Highest', value: formatPercent(data.distribution.max) },
                  {
                    label: 'Std. dev.',
                    value: `${data.distribution.std_dev.toFixed(1).replace('.', ',')} pp`,
                  },
                ].map((stat) => (
                  <div key={stat.label}>
                    <dt className="text-[11px] text-muted">{stat.label}</dt>
                    <dd className="text-[14px] font-bold text-ink">{stat.value}</dd>
                  </div>
                ))}
              </dl>

              <p className="text-[11.5px] leading-5 text-muted">
                Best day {formatDay(data.distribution.best_day)}, worst day{' '}
                {formatDay(data.distribution.worst_day)}. A wide spread means the average hides
                nights that were nearly empty.
              </p>
            </CardBody>
          </Card>
        </div>
      )}

      <p className="flex items-start gap-2 rounded-xl border border-hairline bg-brand-softer px-4 py-3 text-[12px] leading-5 text-ink">
        <Info className="mt-0.5 size-3.5 shrink-0 text-brand-strong" aria-hidden />
        <span>
          Every figure on this page is computed on the server with Pandas and NumPy, from the
          same formulas the dashboard uses. The two PNGs are drawn by Matplotlib on its Agg
          backend, and the CSV export is the exact dataset behind them.
        </span>
      </p>
    </div>
  )
}

/**
 * A server-rendered chart.
 *
 * Images are not fetched through the query client — the browser requests them
 * directly — so the loading and failure states are handled on the element.
 */
function ServerChart({ src, alt, caption }: { src: string; alt: string; caption: string }) {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')

  return (
    <figure className="min-w-0">
      <div className="relative overflow-hidden rounded-xl border border-hairline bg-surface">
        {state === 'loading' && (
          <div className="absolute inset-0 p-4">
            <ChartSkeleton height={220} />
          </div>
        )}
        {state === 'error' ? (
          <div className="p-4">
            <ErrorState
              title="Chart unavailable"
              description="The API did not return an image. Check that the backend is running."
            />
          </div>
        ) : (
          <img
            // `key` forces a reload when the range changes, rather than keeping
            // the previous range's image on screen.
            key={src}
            src={src}
            alt={alt}
            loading="lazy"
            onLoad={() => setState('ready')}
            onError={() => setState('error')}
            className="block h-auto w-full"
          />
        )}
      </div>
      <figcaption className="mt-2 text-[11.5px] leading-4 text-muted">{caption}</figcaption>
    </figure>
  )
}
