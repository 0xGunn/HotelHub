import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Ban, CalendarDays, Check, LogIn, LogOut, Plus, Search } from 'lucide-react'
import { PageHeader, StatTile } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { ReservationStatusBadge } from '@/components/ui/Badge'
import { Card, CardBody } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { ConfirmModal, Modal } from '@/components/ui/Modal'
import { Avatar, RoomThumb } from '@/components/ui/Avatar'
import { ErrorState } from '@/components/ui/EmptyState'
import { useToast } from '@/components/ui/Toast'
import { ReservationForm } from '@/components/forms/ReservationForm'
import {
  useReservation,
  useReservations,
  useTransitionReservation,
} from '@/services/reservations'
import { ApiError } from '@/services/api'
import { errorMessage } from '@/services/queryClient'
import { formatVnd } from '@/lib/currency'
import { formatDay, hotelToday } from '@/lib/date'
import type { Reservation, ReservationStatus } from '@/types'

const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'checked_in', label: 'Checked in' },
  { value: 'checked_out', label: 'Checked out' },
  { value: 'cancelled', label: 'Cancelled' },
]

/** Which transitions each status allows — mirrors the API's state machine. */
const ALLOWED_TRANSITIONS: Record<ReservationStatus, ReservationStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['checked_in', 'cancelled'],
  checked_in: ['checked_out'],
  checked_out: [],
  cancelled: [],
}

export function ReservationsPage() {
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const today = hotelToday()

  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<string>(params.get('status') ?? 'all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [detailId, setDetailId] = useState<number | null>(null)
  const [cancelling, setCancelling] = useState<Reservation | null>(null)

  const filters = {
    search: search || undefined,
    status: status as ReservationStatus | 'all',
    from: from || undefined,
    to: to || undefined,
    page,
    pageSize: 10,
  }
  const reservations = useReservations(filters)
  const detail = useReservation(detailId)
  const transition = useTransitionReservation()

  // Counts for the stat tiles. Each is one row fetched purely for its total.
  const pendingCount = useReservations({ status: 'pending', pageSize: 1 })
  const confirmedCount = useReservations({ status: 'confirmed', pageSize: 1 })
  const inHouseCount = useReservations({ status: 'checked_in', pageSize: 1 })
  const arrivingToday = useReservations({ from: today, to: today, pageSize: 1 })

  // Deep links: /reservations?booking=42 and ?status=pending
  useEffect(() => {
    const bookingId = params.get('booking')
    const statusParam = params.get('status')
    let changed = false
    if (statusParam) {
      setStatus(statusParam)
      params.delete('status')
      changed = true
    }
    if (bookingId) {
      setDetailId(Number(bookingId))
      params.delete('booking')
      changed = true
    }
    if (changed) setParams(params, { replace: true })
  }, [params, setParams])

  // Any filter change puts the user back on the first page.
  useEffect(() => setPage(1), [search, status, from, to])

  const act = async (reservation: Reservation, next: ReservationStatus, message: string) => {
    try {
      await transition.mutateAsync({ id: reservation.id, next })
      toast.success(message, `${reservation.confirmationCode} · ${reservation.guestName}`)
    } catch (error) {
      const conflict = error instanceof ApiError && error.isConflict
      toast.error(conflict ? 'Room not available' : 'Action not allowed', errorMessage(error))
    }
  }

  const columns: Column<Reservation>[] = [
    {
      key: 'code',
      header: 'Booking',
      sortBy: (r) => r.confirmationCode,
      render: (r) => (
        <div className="flex items-center gap-3">
          <Avatar name={r.guestName} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-bold text-ink">{r.guestName}</p>
            <p className="text-[11px] text-muted">{r.confirmationCode}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'room',
      header: 'Room',
      sortBy: (r) => r.roomNumber,
      render: (r) => (
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-ink">Room {r.roomNumber}</p>
          <p className="text-[11px] text-muted">{r.roomType}</p>
        </div>
      ),
    },
    {
      key: 'stay',
      header: 'Stay',
      sortBy: (r) => r.checkIn,
      render: (r) => (
        <div className="min-w-0">
          <p className="whitespace-nowrap text-[12.5px] text-ink">
            {formatDay(r.checkIn)} → {formatDay(r.checkOut)}
          </p>
          <p className="text-[11px] text-muted">
            {r.nights} {r.nights === 1 ? 'night' : 'nights'}
          </p>
        </div>
      ),
    },
    {
      key: 'total',
      header: 'Total',
      align: 'right',
      sortBy: (r) => r.totalAmountVnd,
      render: (r) => (
        <span className="whitespace-nowrap text-[13px] font-semibold text-ink">
          {formatVnd(r.totalAmountVnd)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortBy: (r) => r.status,
      render: (r) => <ReservationStatusBadge status={r.status} />,
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      render: (r) => (
        <RowActions
          reservation={r}
          today={today}
          busy={transition.isPending}
          onAct={act}
          onCancel={setCancelling}
        />
      ),
    },
  ]

  const items = reservations.data?.items ?? []
  const total = reservations.data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / 10))

  return (
    <div className="space-y-4">
      <PageHeader
        title="Reservations"
        description="A stay runs from the check-in day up to, but not including, the check-out day. Pending bookings do not hold a room — the API rechecks availability when you confirm."
        actions={
          <Button
            variant="primary"
            icon={<Plus className="size-4" aria-hidden />}
            onClick={() => setFormOpen(true)}
          >
            New Reservation
          </Button>
        }
      />

      {reservations.isError && (
        <ErrorState
          title="Could not load reservations"
          description={errorMessage(reservations.error)}
          onRetry={() => void reservations.refetch()}
        />
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Awaiting confirmation"
          value={String(pendingCount.data?.total ?? 0)}
          hint="Not holding a room yet"
        />
        <StatTile
          label="Confirmed"
          value={String(confirmedCount.data?.total ?? 0)}
          hint="Room is held"
        />
        <StatTile
          label="In house"
          value={String(inHouseCount.data?.total ?? 0)}
          hint="Currently staying"
        />
        <StatTile
          label="Arriving today"
          value={String(arrivingToday.data?.total ?? 0)}
          hint={formatDay(today)}
        />
      </div>

      <Card>
        <CardBody className="pt-5">
          <DataTable
            columns={columns}
            rows={items}
            rowKey={(r) => r.id}
            loading={reservations.isPending}
            // The API paginates; the table shows exactly the page it was given.
            pageSize={10}
            onRowClick={(row) => setDetailId(row.id)}
            emptyTitle="No reservations match these filters"
            emptyDescription="Adjust the date range or status filter, or create a new reservation."
            toolbar={
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[1.4fr_1fr_1fr_1fr]">
                <Input
                  label="Search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Guest, booking code or room"
                  icon={<Search className="size-4" aria-hidden />}
                />
                <Select
                  label="Status"
                  showLabel
                  value={status}
                  onChange={(event) => setStatus(event.target.value)}
                  options={STATUS_OPTIONS}
                />
                <Input
                  label="Staying from"
                  type="date"
                  value={from}
                  onChange={(event) => setFrom(event.target.value)}
                  icon={<CalendarDays className="size-4" aria-hidden />}
                />
                <Input
                  label="Staying until"
                  type="date"
                  value={to}
                  onChange={(event) => setTo(event.target.value)}
                  icon={<CalendarDays className="size-4" aria-hidden />}
                />
              </div>
            }
          />

          {pageCount > 1 && (
            <nav
              aria-label="Reservation pages"
              className="mt-4 flex items-center justify-between gap-3 border-t border-hairline pt-4"
            >
              <p className="text-xs text-muted">
                Page <span className="font-semibold text-ink">{page}</span> of{' '}
                <span className="font-semibold text-ink">{pageCount}</span> ·{' '}
                <span className="font-semibold text-ink">{total}</span> reservations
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

      <ReservationForm open={formOpen} onClose={() => setFormOpen(false)} />

      <ReservationDetail
        reservation={detail.data ?? null}
        today={today}
        busy={transition.isPending}
        onClose={() => setDetailId(null)}
        onAct={act}
        onCancel={(r) => {
          setDetailId(null)
          setCancelling(r)
        }}
      />

      <ConfirmModal
        open={cancelling !== null}
        onClose={() => setCancelling(null)}
        onConfirm={() => {
          if (cancelling) void act(cancelling, 'cancelled', 'Reservation cancelled')
          setCancelling(null)
        }}
        title="Cancel this reservation?"
        description={
          cancelling
            ? `${cancelling.confirmationCode} for ${cancelling.guestName} will be cancelled and room ${cancelling.roomNumber} released for those dates. This cannot be undone.`
            : ''
        }
        confirmLabel="Cancel reservation"
        destructive
        loading={transition.isPending}
      />
    </div>
  )
}

interface ActionProps {
  reservation: Reservation
  today: string
  busy: boolean
  onAct: (reservation: Reservation, next: ReservationStatus, message: string) => void
  onCancel: (reservation: Reservation) => void
  size?: 'sm' | 'md'
}

/** Only the transitions the state machine allows are rendered — no dead buttons. */
function RowActions({ reservation, today, busy, onAct, onCancel, size = 'sm' }: ActionProps) {
  const allowed = ALLOWED_TRANSITIONS[reservation.status]
  // Check-in opens on the arrival day; the API enforces this too.
  const canCheckIn =
    allowed.includes('checked_in') && reservation.checkIn <= today && reservation.checkOut > today

  if (allowed.length === 0) {
    return <span className="text-[11px] text-muted">No actions</span>
  }

  return (
    <div className="flex items-center justify-end gap-1.5">
      {allowed.includes('confirmed') && (
        <Button
          size={size}
          variant="primary"
          disabled={busy}
          icon={<Check className="size-3.5" aria-hidden />}
          onClick={(event) => {
            event.stopPropagation()
            onAct(reservation, 'confirmed', 'Reservation confirmed')
          }}
        >
          Confirm
        </Button>
      )}
      {canCheckIn && (
        <Button
          size={size}
          variant="primary"
          disabled={busy}
          icon={<LogIn className="size-3.5" aria-hidden />}
          onClick={(event) => {
            event.stopPropagation()
            onAct(reservation, 'checked_in', 'Guest checked in')
          }}
        >
          Check in
        </Button>
      )}
      {allowed.includes('checked_out') && (
        <Button
          size={size}
          variant="secondary"
          disabled={busy}
          icon={<LogOut className="size-3.5" aria-hidden />}
          onClick={(event) => {
            event.stopPropagation()
            onAct(reservation, 'checked_out', 'Guest checked out')
          }}
        >
          Check out
        </Button>
      )}
      {allowed.includes('cancelled') && (
        <Button
          size={size}
          variant="ghost"
          disabled={busy}
          aria-label={`Cancel ${reservation.confirmationCode}`}
          icon={<Ban className="size-3.5" aria-hidden />}
          onClick={(event) => {
            event.stopPropagation()
            onCancel(reservation)
          }}
        />
      )}
    </div>
  )
}

function ReservationDetail({
  reservation,
  today,
  busy,
  onClose,
  onAct,
  onCancel,
}: {
  reservation: Reservation | null
  today: string
  busy: boolean
  onClose: () => void
  onAct: ActionProps['onAct']
  onCancel: ActionProps['onCancel']
}) {
  if (!reservation) return null

  return (
    <Modal
      open
      onClose={onClose}
      title={reservation.confirmationCode}
      description={`Created ${formatDay(reservation.createdAt)} · rate snapshotted at booking time`}
      footer={
        <RowActions
          reservation={reservation}
          today={today}
          busy={busy}
          onAct={onAct}
          onCancel={onCancel}
          size="md"
        />
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-xl border border-hairline bg-surface-soft px-4 py-3">
          <Avatar name={reservation.guestName} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-bold text-ink">{reservation.guestName}</p>
            <p className="truncate text-[11.5px] text-muted">Guest #{reservation.guestId}</p>
          </div>
          <ReservationStatusBadge status={reservation.status} />
        </div>

        <div className="flex items-center gap-3">
          <RoomThumb roomType={reservation.roomType} />
          <div>
            <p className="text-[13px] font-bold text-ink">
              Room {reservation.roomNumber} · {reservation.roomType}
            </p>
            <p className="text-[11.5px] text-muted">
              {reservation.nights} {reservation.nights === 1 ? 'night' : 'nights'}
            </p>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-3 text-[13px]">
          <Field label="Check-in" value={formatDay(reservation.checkIn)} />
          <Field label="Check-out" value={formatDay(reservation.checkOut)} />
          <Field label="Nightly rate" value={formatVnd(reservation.nightlyRateVnd)} />
          <Field label="Nights" value={String(reservation.nights)} />
          <Field
            label="Total"
            value={formatVnd(reservation.totalAmountVnd)}
            className="col-span-2"
          />
        </dl>
      </div>
    </Modal>
  )
}

function Field({
  label,
  value,
  className = '',
}: {
  label: string
  value: string
  className?: string
}) {
  return (
    <div className={`rounded-xl border border-hairline px-3 py-2.5 ${className}`}>
      <dt className="text-[11px] font-medium text-muted">{label}</dt>
      <dd className="mt-0.5 text-[13.5px] font-bold text-ink">{value}</dd>
    </div>
  )
}
