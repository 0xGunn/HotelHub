import { Link } from 'react-router-dom'
import { CalendarClock } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { ListSkeleton } from '@/components/ui/Skeleton'
import { RoomThumb } from '@/components/ui/Avatar'
import { relativeDayLabel } from '@/lib/date'
import type { UpcomingBooking } from '@/types'

export interface UpcomingBookingsProps {
  bookings: readonly UpcomingBooking[]
  loading?: boolean
}

export function UpcomingBookings({ bookings, loading = false }: UpcomingBookingsProps) {
  if (loading) return <ListSkeleton rows={3} />

  if (bookings.length === 0) {
    return (
      <EmptyState
        icon={CalendarClock}
        title="No arrivals scheduled"
        description="Nothing is booked from today onwards. New reservations appear here as soon as they are created."
        compact
      />
    )
  }

  return (
    <ul className="divide-y divide-hairline/70">
      {bookings.map((booking) => (
        <li key={`${booking.kind}-${booking.id}`}>
          <Link
            to={`/reservations?booking=${booking.id}`}
            className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-brand-softer"
          >
            <RoomThumb roomType={booking.roomType} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-bold leading-5 text-ink">
                {booking.guestName}
              </p>
              <p className="mt-0.5 truncate text-[12px] text-muted">
                {booking.roomType} · {booking.nights}{' '}
                {booking.nights === 1 ? 'night' : 'nights'}
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <Badge tone={booking.kind === 'check-in' ? 'success' : 'warning'}>
                {booking.kind === 'check-in' ? 'Check-in' : 'Check-out'}
              </Badge>
              <span className="whitespace-nowrap text-[11px] text-muted">
                {relativeDayLabel(booking.day, booking.time)}
              </span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  )
}
