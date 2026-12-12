import { useMemo, useState } from 'react'
import { CalendarDays, Search } from 'lucide-react'
import { PageHeader, StatTile } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/Badge'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { ErrorState } from '@/components/ui/EmptyState'
import { ChartSkeleton } from '@/components/ui/Skeleton'
import { RevenueChart } from '@/components/dashboard/RevenueChart'
import { useAllPaymentsInWindow, usePaymentTotals, usePayments } from '@/services/payments'
import { useRoomTypes } from '@/services/rooms'
import { errorMessage } from '@/services/queryClient'
import { formatVnd } from '@/lib/currency'
import { addDays, formatDay, hotelToday } from '@/lib/date'
import type { Payment, RoomTypeName } from '@/types'

const METHOD_LABELS: Record<Payment['method'], string> = {
  card: 'Card',
  cash: 'Cash',
  transfer: 'Bank transfer',
}

export function RevenuePage() {
  const today = hotelToday()
  const [from, setFrom] = useState(addDays(today, -29))
  const [to, setTo] = useState(today)
  const [search, setSearch] = useState('')
  const [method, setMethod] = useState<Payment['method'] | 'all'>('all')
  const [page, setPage] = useState(1)

  const filters = { from, to, method, search: search || undefined, page, pageSize: 10 }
  const payments = usePayments(filters)
  const totals = usePaymentTotals({ from, to })
  const windowPayments = useAllPaymentsInWindow(from, to)
  const roomTypes = useRoomTypes()

  /**
   * Payments received per room type.
   *
   * Deliberately *not* the same number as the dashboard's revenue chart: this
   * is money that cleared, that one is revenue recognised per night stayed.
   */
  const byRoomType = useMemo(() => {
    const names = (roomTypes.data ?? []).map((type) => type.name)
    const totalsByType = new Map<RoomTypeName, { revenueVnd: number; roomNights: number }>(
      names.map((name) => [name, { revenueVnd: 0, roomNights: 0 }]),
    )
    for (const payment of windowPayments.data ?? []) {
      const bucket = totalsByType.get(payment.roomType)
      if (!bucket) continue
      bucket.revenueVnd += payment.amountVnd
      bucket.roomNights += 1
    }
    return names.map((roomType) => ({
      roomType,
      ...(totalsByType.get(roomType) ?? { revenueVnd: 0, roomNights: 0 }),
    }))
  }, [windowPayments.data, roomTypes.data])

  const items = payments.data?.items ?? []
  const total = payments.data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / 10))
  const received = totals.data?.received_vnd ?? 0
  const settled = totals.data?.settled_count ?? 0

  const columns: Column<Payment>[] = [
    {
      key: 'guest',
      header: 'Guest',
      sortBy: (payment) => payment.guestName,
      render: (payment) => (
        <div className="flex items-center gap-3">
          <Avatar name={payment.guestName} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-bold text-ink">{payment.guestName}</p>
            <p className="text-[11px] text-muted">{payment.confirmationCode}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'roomType',
      header: 'Room type',
      sortBy: (payment) => payment.roomType,
      render: (payment) => <span className="text-[13px] text-ink">{payment.roomType}</span>,
    },
    {
      key: 'method',
      header: 'Method',
      render: (payment) => <Badge tone="neutral">{METHOD_LABELS[payment.method]}</Badge>,
    },
    {
      key: 'paidAt',
      header: 'Settled',
      sortBy: (payment) => payment.paidAt ?? '',
      render: (payment) => (
        <span className="whitespace-nowrap text-[12.5px] text-muted">
          {payment.paidAt ? formatDay(payment.paidAt) : '—'}
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      sortBy: (payment) => payment.amountVnd,
      render: (payment) => (
        <span className="whitespace-nowrap text-[13px] font-bold text-ink">
          {formatVnd(payment.amountVnd)}
        </span>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Revenue"
        description="Payments actually received, by settlement date. Booked value that has not been paid is tracked separately as outstanding — the two are never added together."
      />

      {payments.isError && (
        <ErrorState
          title="Could not load payments"
          description={errorMessage(payments.error)}
          onRetry={() => void payments.refetch()}
        />
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Received in range"
          value={formatVnd(received)}
          hint={`${settled} settled folios`}
        />
        <StatTile
          label="Outstanding"
          value={formatVnd(totals.data?.outstanding_vnd ?? 0)}
          hint="In-house and confirmed, not yet settled"
        />
        <StatTile
          label="Average folio"
          value={formatVnd(settled ? received / settled : 0)}
          hint="Received ÷ settled folios"
        />
        <StatTile
          label="Range"
          value={String(settled)}
          hint={`${formatDay(from)} – ${formatDay(to)}`}
        />
      </div>

      <Card>
        <CardHeader
          title="Payments received by room type"
          subtitle="Settled amounts only — not recognised stay revenue"
        />
        <CardBody>
          {windowPayments.isPending ? (
            <ChartSkeleton height={260} />
          ) : (
            <RevenueChart data={byRoomType} height={260} />
          )}
        </CardBody>
      </Card>

      <Card>
        <CardBody className="pt-5">
          <DataTable
            columns={columns}
            rows={items}
            rowKey={(payment) => payment.id}
            loading={payments.isPending}
            pageSize={10}
            emptyTitle="No payments in this range"
            emptyDescription="Nothing was settled between these dates. Widen the range or clear the method filter."
            toolbar={
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[1.4fr_1fr_1fr_1fr]">
                <Input
                  label="Search"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value)
                    setPage(1)
                  }}
                  placeholder="Guest or booking code"
                  icon={<Search className="size-4" aria-hidden />}
                />
                <Select
                  label="Method"
                  showLabel
                  value={method}
                  onChange={(event) => {
                    setMethod(event.target.value as Payment['method'] | 'all')
                    setPage(1)
                  }}
                  options={[
                    { value: 'all', label: 'All methods' },
                    { value: 'card', label: 'Card' },
                    { value: 'cash', label: 'Cash' },
                    { value: 'transfer', label: 'Bank transfer' },
                  ]}
                />
                <Input
                  label="Paid from"
                  type="date"
                  value={from}
                  max={to}
                  onChange={(event) => {
                    setFrom(event.target.value)
                    setPage(1)
                  }}
                  icon={<CalendarDays className="size-4" aria-hidden />}
                />
                <Input
                  label="Paid until"
                  type="date"
                  value={to}
                  min={from}
                  onChange={(event) => {
                    setTo(event.target.value)
                    setPage(1)
                  }}
                  icon={<CalendarDays className="size-4" aria-hidden />}
                />
              </div>
            }
          />

          {pageCount > 1 && (
            <nav
              aria-label="Payment pages"
              className="mt-4 flex items-center justify-between gap-3 border-t border-hairline pt-4"
            >
              <p className="text-xs text-muted">
                Page <span className="font-semibold text-ink">{page}</span> of{' '}
                <span className="font-semibold text-ink">{pageCount}</span>
              </p>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page === 1}
                  onClick={() => setPage((value) => value - 1)}
                >
                  Prev
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page >= pageCount}
                  onClick={() => setPage((value) => value + 1)}
                >
                  Next
                </Button>
              </div>
            </nav>
          )}
        </CardBody>
      </Card>
    </div>
  )
}
