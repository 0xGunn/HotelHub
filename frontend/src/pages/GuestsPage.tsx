import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Mail, Pencil, Phone, Plus, Search, UserPlus } from 'lucide-react'
import { PageHeader, StatTile } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { Badge, ReservationStatusBadge } from '@/components/ui/Badge'
import { Card, CardBody } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { Input, Textarea } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Avatar } from '@/components/ui/Avatar'
import { EmptyState, ErrorState } from '@/components/ui/EmptyState'
import { ListSkeleton } from '@/components/ui/Skeleton'
import { useToast } from '@/components/ui/Toast'
import { ReservationForm } from '@/components/forms/ReservationForm'
import {
  useCreateGuest,
  useGuest,
  useGuestReservations,
  useGuests,
  useUpdateGuest,
  type GuestRow,
} from '@/services/guests'
import { errorMessage } from '@/services/queryClient'
import { formatVnd } from '@/lib/currency'
import { formatDay } from '@/lib/date'

export function GuestsPage() {
  const toast = useToast()
  const [params, setParams] = useSearchParams()

  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<GuestRow | 'new' | null>(null)
  const [detailId, setDetailId] = useState<number | null>(null)
  const [bookingFor, setBookingFor] = useState<GuestRow | null>(null)

  const guests = useGuests({ search: search || undefined, page, pageSize: 10 })
  const detail = useGuest(detailId)
  const createGuest = useCreateGuest()
  const updateGuest = useUpdateGuest()

  useEffect(() => {
    const guestId = params.get('guest')
    if (!guestId) return
    setDetailId(Number(guestId))
    params.delete('guest')
    setParams(params, { replace: true })
  }, [params, setParams])

  useEffect(() => setPage(1), [search])

  const items = guests.data?.items ?? []
  const total = guests.data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / 10))

  const columns: Column<GuestRow>[] = [
    {
      key: 'name',
      header: 'Guest',
      sortBy: (guest) => guest.fullName,
      render: (guest) => (
        <div className="flex items-center gap-3">
          <Avatar name={guest.fullName} />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-bold text-ink">{guest.fullName}</p>
            <p className="truncate text-[11px] text-muted">
              {guest.note ?? `Guest since ${formatDay(guest.createdAt)}`}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Contact',
      render: (guest) => (
        <div className="min-w-0 space-y-0.5">
          <p className="truncate text-[12.5px] text-ink">{guest.phone ?? '—'}</p>
          <p className="truncate text-[11px] text-muted">{guest.email ?? 'No e-mail'}</p>
        </div>
      ),
    },
    {
      key: 'bookings',
      header: 'Bookings',
      align: 'center',
      sortBy: (guest) => guest.totalBookings,
      render: (guest) =>
        guest.totalBookings >= 2 ? (
          <Badge tone="brand">{guest.totalBookings} stays</Badge>
        ) : (
          <span className="text-[13px] text-muted">{guest.totalBookings}</span>
        ),
    },
    {
      key: 'value',
      header: 'Completed value',
      align: 'right',
      sortBy: (guest) => guest.lifetimeValueVnd,
      render: (guest) => (
        <span className="whitespace-nowrap text-[12.5px] font-semibold text-ink">
          {formatVnd(guest.lifetimeValueVnd)}
        </span>
      ),
    },
    {
      key: 'lastStay',
      header: 'Last stay',
      align: 'right',
      sortBy: (guest) => guest.lastStay ?? '',
      render: (guest) => (
        <span className="whitespace-nowrap text-[12.5px] text-muted">
          {guest.lastStay ? formatDay(guest.lastStay) : 'Never stayed'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      render: (guest) => (
        <Button
          size="sm"
          variant="secondary"
          icon={<Pencil className="size-3.5" aria-hidden />}
          onClick={(event) => {
            event.stopPropagation()
            setEditing(guest)
          }}
        >
          Edit
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Guests"
        description="Guest records and their booking history. A repeat guest is one with two or more non-cancelled bookings; completed value counts only stays that finished."
        actions={
          <Button
            variant="primary"
            icon={<Plus className="size-4" aria-hidden />}
            onClick={() => setEditing('new')}
          >
            Add guest
          </Button>
        }
      />

      {guests.isError && (
        <ErrorState
          title="Could not load guests"
          description={errorMessage(guests.error)}
          onRetry={() => void guests.refetch()}
        />
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile label="Guests on file" value={String(total)} hint="Matching the current search" />
        <StatTile
          label="Repeat guests on this page"
          value={String(items.filter((guest) => guest.totalBookings >= 2).length)}
          hint="Two or more bookings"
        />
        <StatTile
          label="Never stayed"
          value={String(items.filter((guest) => !guest.lastStay).length)}
          hint="No completed stay yet"
        />
      </div>

      <Card>
        <CardBody className="pt-5">
          <DataTable
            columns={columns}
            rows={items}
            rowKey={(guest) => guest.id}
            loading={guests.isPending}
            pageSize={10}
            onRowClick={(guest) => setDetailId(guest.id)}
            emptyTitle="No guests found"
            emptyDescription="No guest matches that name, phone number or e-mail address."
            toolbar={
              <Input
                label="Search guests"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Name, phone number or e-mail"
                icon={<Search className="size-4" aria-hidden />}
                wrapperClassName="sm:max-w-sm"
              />
            }
          />

          {pageCount > 1 && (
            <nav
              aria-label="Guest pages"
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

      <GuestEditor
        guest={editing}
        saving={createGuest.isPending || updateGuest.isPending}
        onClose={() => setEditing(null)}
        onSave={async (values, id) => {
          try {
            if (id === undefined) await createGuest.mutateAsync(values)
            else await updateGuest.mutateAsync({ id, ...values })
            toast.success(id === undefined ? 'Guest created' : 'Guest updated')
            setEditing(null)
          } catch (error) {
            toast.error('Could not save the guest', errorMessage(error))
          }
        }}
      />

      <GuestDetail
        guest={detail.data ?? null}
        onClose={() => setDetailId(null)}
        onBook={(guest) => {
          setDetailId(null)
          setBookingFor(guest)
        }}
      />

      <ReservationForm
        open={bookingFor !== null}
        defaultGuestId={bookingFor?.id}
        onClose={() => setBookingFor(null)}
      />
    </div>
  )
}

interface GuestValues {
  fullName: string
  email: string | null
  phone: string | null
  note: string | null
}

function GuestEditor({
  guest,
  saving,
  onClose,
  onSave,
}: {
  guest: GuestRow | 'new' | null
  saving: boolean
  onClose: () => void
  onSave: (values: GuestValues, id?: number) => void
}) {
  const isNew = guest === 'new'
  const current = isNew ? null : guest

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [note, setNote] = useState('')

  useEffect(() => {
    if (!guest) return
    setFullName(current?.fullName ?? '')
    setEmail(current?.email ?? '')
    setPhone(current?.phone ?? '')
    setNote(current?.note ?? '')
  }, [guest, current])

  if (!guest) return null

  return (
    <Modal
      open
      onClose={onClose}
      title={isNew ? 'Add guest' : `Edit ${current?.fullName}`}
      description="The API normalises phone numbers to digits and e-mail addresses to lowercase before saving."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={saving}
            onClick={() =>
              onSave(
                {
                  fullName,
                  email: email.trim() || null,
                  phone: phone.trim() || null,
                  note: note.trim() || null,
                },
                current?.id,
              )
            }
          >
            {isNew ? 'Create guest' : 'Save changes'}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label="Full name"
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          placeholder="Nguyễn Văn An"
          icon={<UserPlus className="size-4" aria-hidden />}
          wrapperClassName="sm:col-span-2"
        />
        <Input
          label="Phone"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          placeholder="0901234567"
          inputMode="tel"
          icon={<Phone className="size-4" aria-hidden />}
        />
        <Input
          label="E-mail"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="guest@example.com"
          icon={<Mail className="size-4" aria-hidden />}
        />
        <div className="sm:col-span-2">
          <Textarea
            label="Note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Preferences, company booking, accessibility needs…"
          />
        </div>
      </div>
    </Modal>
  )
}

function GuestDetail({
  guest,
  onClose,
  onBook,
}: {
  guest: GuestRow | null
  onClose: () => void
  onBook: (guest: GuestRow) => void
}) {
  const history = useGuestReservations(guest?.id ?? null)
  if (!guest) return null

  const rows = history.data ?? []

  return (
    <Modal
      open
      onClose={onClose}
      title={guest.fullName}
      description={`Guest since ${formatDay(guest.createdAt)}`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button variant="primary" onClick={() => onBook(guest)}>
            New reservation
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-xl border border-hairline bg-surface-soft px-4 py-3">
          <Avatar name={guest.fullName} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12.5px] text-ink">{guest.phone ?? 'No phone'}</p>
            <p className="truncate text-[11.5px] text-muted">{guest.email ?? 'No e-mail'}</p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-muted">Completed stay value</p>
            <p className="text-[14px] font-extrabold text-ink">
              {formatVnd(guest.lifetimeValueVnd)}
            </p>
          </div>
        </div>

        {guest.note && (
          <p className="rounded-xl border border-hairline bg-brand-softer px-4 py-3 text-[12.5px] leading-5 text-ink">
            {guest.note}
          </p>
        )}

        <div>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">
            Booking history
          </h3>
          {history.isPending ? (
            <ListSkeleton rows={3} />
          ) : rows.length === 0 ? (
            <EmptyState
              title="No bookings yet"
              description="This guest has never been booked into a room. Create their first reservation to get started."
              compact
            />
          ) : (
            <ul className="hh-scroll max-h-[260px] divide-y divide-hairline/70 overflow-y-auto">
              {rows.map((reservation) => (
                <li key={reservation.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-ink">
                      Room {reservation.roomNumber} · {reservation.roomType}
                    </p>
                    <p className="text-[11px] text-muted">
                      {formatDay(reservation.checkIn)} → {formatDay(reservation.checkOut)} ·{' '}
                      {formatVnd(reservation.totalAmountVnd)}
                    </p>
                  </div>
                  <ReservationStatusBadge status={reservation.status} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  )
}
