import { useEffect, useState } from 'react'
import { AlertTriangle, BedDouble, CalendarDays, Search, UserPlus } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { EmptyState } from '@/components/ui/EmptyState'
import { Avatar } from '@/components/ui/Avatar'
import { Skeleton } from '@/components/ui/Skeleton'
import { useToast } from '@/components/ui/Toast'
import { useAvailableRooms, useRoomTypes } from '@/services/rooms'
import { useCreateGuest, useGuest, useGuests } from '@/services/guests'
import { useCreateReservation } from '@/services/reservations'
import { ApiError } from '@/services/api'
import { errorMessage } from '@/services/queryClient'
import { addDays, hotelToday, nightsBetween } from '@/lib/date'
import { formatVnd } from '@/lib/currency'
import { cn } from '@/lib/cn'
import type { Reservation, RoomTypeName } from '@/types'

export interface ReservationFormProps {
  open: boolean
  onClose: () => void
  onCreated?: (reservation: Reservation) => void
  /** Pre-select a guest, e.g. when booking from the guest detail screen. */
  defaultGuestId?: number
}

/**
 * Flow A from GUIDE.md §10: pick a guest and dates, see which rooms the API
 * reports free for that range, then create a `pending` booking.
 *
 * Availability comes from `GET /rooms/available`, which derives it from
 * booking overlap — never from a static flag on the room.
 */
export function ReservationForm({
  open,
  onClose,
  onCreated,
  defaultGuestId,
}: ReservationFormProps) {
  const toast = useToast()
  const today = hotelToday()

  const [guestMode, setGuestMode] = useState<'existing' | 'new'>('existing')
  const [guestSearch, setGuestSearch] = useState('')
  const [guestId, setGuestId] = useState<number | null>(null)
  const [newGuestName, setNewGuestName] = useState('')
  const [newGuestPhone, setNewGuestPhone] = useState('')
  const [newGuestEmail, setNewGuestEmail] = useState('')
  const [checkIn, setCheckIn] = useState(today)
  const [checkOut, setCheckOut] = useState(addDays(today, 1))
  const [roomType, setRoomType] = useState<RoomTypeName | 'all'>('all')
  const [roomId, setRoomId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  const roomTypes = useRoomTypes()
  const guestResults = useGuests({ search: guestSearch, pageSize: 6 })
  const selectedGuest = useGuest(guestMode === 'existing' ? guestId : null)

  const nights = checkIn && checkOut ? nightsBetween(checkIn, checkOut) : 0
  const datesValid = nights >= 1

  const available = useAvailableRooms(checkIn, checkOut, roomType, roomTypes.data ?? [])
  const availableRooms = available.data ?? []

  const createGuest = useCreateGuest()
  const createReservation = useCreateReservation()
  const submitting = createGuest.isPending || createReservation.isPending

  // Reset to a clean form each time the dialog opens.
  useEffect(() => {
    if (!open) return
    setGuestMode('existing')
    setGuestSearch('')
    setGuestId(defaultGuestId ?? null)
    setNewGuestName('')
    setNewGuestPhone('')
    setNewGuestEmail('')
    setCheckIn(today)
    setCheckOut(addDays(today, 1))
    setRoomType('all')
    setRoomId(null)
    setError(null)
  }, [open, defaultGuestId, today])

  // Keep the chosen room valid as the dates or the type filter change.
  useEffect(() => {
    if (availableRooms.length === 0) {
      setRoomId(null)
      return
    }
    if (!availableRooms.some((room) => room.id === roomId)) {
      setRoomId(availableRooms[0].id)
    }
  }, [availableRooms, roomId])

  const selectedRoom = availableRooms.find((room) => room.id === roomId)
  const total = selectedRoom ? selectedRoom.basePriceVnd * nights : 0

  const submit = async () => {
    setError(null)

    if (!datesValid) {
      setError('Check-out must be at least one night after check-in.')
      return
    }
    if (!selectedRoom) {
      setError('Choose a room that is free for these dates.')
      return
    }

    try {
      // Create the guest first when the operator is booking somebody new.
      let resolvedGuestId = guestId
      if (guestMode === 'new') {
        const guest = await createGuest.mutateAsync({
          fullName: newGuestName,
          email: newGuestEmail || null,
          phone: newGuestPhone || null,
          note: null,
        })
        resolvedGuestId = guest.id
      }

      if (!resolvedGuestId) {
        setError('Select the guest this booking is for.')
        return
      }

      const reservation = await createReservation.mutateAsync({
        guestId: resolvedGuestId,
        roomId: selectedRoom.id,
        checkIn,
        checkOut,
      })

      toast.success(
        `Reservation ${reservation.confirmationCode} created`,
        'It is pending — confirm it to hold the room.',
      )
      onCreated?.(reservation)
      onClose()
    } catch (caught) {
      const message = errorMessage(caught)
      setError(message)
      if (caught instanceof ApiError && caught.isConflict) {
        // Somebody took the room between loading the list and submitting.
        toast.error('Room no longer available', message)
        void available.refetch()
      }
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New reservation"
      description="Availability is checked by the API against existing confirmed bookings for the selected dates."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => void submit()}
            loading={submitting}
            disabled={!selectedRoom || !datesValid}
          >
            Create reservation
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <fieldset>
          <legend className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">
            Guest
          </legend>
          <div className="mb-3 inline-flex rounded-xl border border-hairline bg-surface-soft p-1">
            {(['existing', 'new'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setGuestMode(mode)}
                className={cn(
                  'rounded-[10px] px-3 py-1.5 text-[13px] font-semibold transition-colors',
                  guestMode === mode ? 'bg-surface text-ink shadow-card' : 'text-muted hover:text-ink',
                )}
              >
                {mode === 'existing' ? 'Existing guest' : 'New guest'}
              </button>
            ))}
          </div>

          {guestMode === 'existing' ? (
            <div className="space-y-2">
              <Input
                label="Find a guest"
                value={guestSearch}
                onChange={(event) => setGuestSearch(event.target.value)}
                placeholder="Name, phone number or e-mail"
                icon={<Search className="size-4" aria-hidden />}
              />

              {selectedGuest.data && (
                <div className="flex items-center gap-2.5 rounded-xl border border-brand bg-brand-softer px-3 py-2">
                  <Avatar name={selectedGuest.data.fullName} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-bold text-ink">
                      {selectedGuest.data.fullName}
                    </span>
                    <span className="block truncate text-[11px] text-muted">
                      {selectedGuest.data.phone ?? 'No phone on file'}
                    </span>
                  </span>
                  <span className="text-[11px] font-semibold text-brand-strong">Selected</span>
                </div>
              )}

              {guestResults.isPending ? (
                <Skeleton className="h-10 rounded-xl" />
              ) : (
                <ul className="hh-scroll max-h-[132px] space-y-1 overflow-y-auto pr-1">
                  {(guestResults.data?.items ?? [])
                    .filter((guest) => guest.id !== guestId)
                    .map((guest) => (
                      <li key={guest.id}>
                        <button
                          type="button"
                          onClick={() => setGuestId(guest.id)}
                          className="flex w-full items-center gap-2.5 rounded-xl border border-hairline px-3 py-2 text-left transition-colors hover:border-brand/40 hover:bg-surface-soft"
                        >
                          <Avatar name={guest.fullName} size="sm" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-semibold text-ink">
                              {guest.fullName}
                            </span>
                            <span className="block truncate text-[11px] text-muted">
                              {[guest.phone, guest.email].filter(Boolean).join(' · ') ||
                                'No contact details'}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Full name"
                value={newGuestName}
                onChange={(event) => setNewGuestName(event.target.value)}
                placeholder="Nguyễn Văn An"
                icon={<UserPlus className="size-4" aria-hidden />}
                wrapperClassName="sm:col-span-2"
              />
              <Input
                label="Phone"
                value={newGuestPhone}
                onChange={(event) => setNewGuestPhone(event.target.value)}
                placeholder="0901234567"
                inputMode="tel"
              />
              <Input
                label="E-mail"
                type="email"
                value={newGuestEmail}
                onChange={(event) => setNewGuestEmail(event.target.value)}
                placeholder="guest@example.com"
              />
            </div>
          )}
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">
            Stay
          </legend>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="Check-in"
              type="date"
              value={checkIn}
              onChange={(event) => {
                const value = event.target.value
                setCheckIn(value)
                if (value && checkOut <= value) setCheckOut(addDays(value, 1))
              }}
              icon={<CalendarDays className="size-4" aria-hidden />}
            />
            <Input
              label="Check-out"
              type="date"
              value={checkOut}
              min={addDays(checkIn, 1)}
              onChange={(event) => setCheckOut(event.target.value)}
              error={!datesValid ? 'Must be after check-in' : undefined}
              icon={<CalendarDays className="size-4" aria-hidden />}
            />
            <Select
              label="Room type"
              showLabel
              value={roomType}
              onChange={(event) => setRoomType(event.target.value as RoomTypeName | 'all')}
              options={[
                { value: 'all', label: 'Any room type' },
                ...(roomTypes.data ?? []).map((type) => ({ value: type.name, label: type.name })),
              ]}
            />
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">
            Room
          </legend>
          {!datesValid ? (
            <EmptyState
              icon={CalendarDays}
              title="Pick valid dates first"
              description="A stay runs from the check-in day up to, but not including, the check-out day."
              compact
            />
          ) : available.isPending ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-[54px] rounded-xl" />
              ))}
            </div>
          ) : available.isError ? (
            <EmptyState
              icon={BedDouble}
              title="Could not check availability"
              description={errorMessage(available.error)}
              actionLabel="Try again"
              onAction={() => void available.refetch()}
              compact
            />
          ) : availableRooms.length === 0 ? (
            <EmptyState
              icon={BedDouble}
              title="No rooms free for these dates"
              description="Every rentable room of this type already has a confirmed booking overlapping the range. Try other dates or another room type."
              compact
            />
          ) : (
            <div className="hh-scroll grid max-h-[180px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
              {availableRooms.map((room) => {
                const active = room.id === roomId
                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => setRoomId(room.id)}
                    aria-pressed={active}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors',
                      active
                        ? 'border-brand bg-brand-softer'
                        : 'border-hairline hover:border-brand/40 hover:bg-surface-soft',
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block text-[13px] font-bold text-ink">
                        Room {room.roomNumber}
                      </span>
                      <span className="block text-[11px] text-muted">
                        {room.roomType} · Floor {room.floor} · {room.capacity} guests
                      </span>
                    </span>
                    <span className="shrink-0 text-[12px] font-semibold text-brand-strong">
                      {formatVnd(room.basePriceVnd)}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </fieldset>

        {selectedRoom && datesValid && (
          <div className="rounded-xl border border-hairline bg-surface-soft px-4 py-3">
            <div className="flex items-center justify-between text-[13px]">
              <span className="text-muted">
                {nights} {nights === 1 ? 'night' : 'nights'} × {formatVnd(selectedRoom.basePriceVnd)}
              </span>
              <span className="text-[17px] font-extrabold text-ink">{formatVnd(total)}</span>
            </div>
            <p className="mt-1 text-[11px] text-muted">
              The rate is snapshotted when the booking is created, so later price changes do not
              alter this folio.
            </p>
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger/20 bg-danger/5 px-3 py-2.5 text-[12px] leading-5 text-danger"
          >
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
