/**
 * Global search across guests, reservations and rooms.
 *
 * Each resource already supports a `search` filter, so this fans out to the
 * three endpoints in parallel and merges the results rather than asking the
 * backend for a dedicated search index it does not need.
 */

import { useQuery } from '@tanstack/react-query'
import { api, toQuery, type PageResponse } from './api'
import type { GuestDto, ReservationDto, RoomDto } from './dto'
import { formatDay } from '@/lib/date'
import type { RoomTypeName } from '@/types'

export interface SearchHit {
  kind: 'guest' | 'reservation' | 'room'
  id: number
  title: string
  subtitle: string
  roomType: RoomTypeName
  to: string
}

const PER_KIND = 4

export function useGlobalSearch(term: string) {
  const query = term.trim()

  return useQuery({
    queryKey: ['search', query],
    enabled: query.length >= 1,
    // Results are cheap to refetch and go stale the moment anything changes.
    staleTime: 10_000,
    queryFn: async ({ signal }): Promise<SearchHit[]> => {
      const params = toQuery({ search: query, page_size: PER_KIND })

      const [guests, reservations, rooms] = await Promise.all([
        api.get<PageResponse<GuestDto>>(`/guests${params}`, signal),
        api.get<PageResponse<ReservationDto>>(`/reservations${params}`, signal),
        api.get<PageResponse<RoomDto>>(`/rooms${params}`, signal),
      ])

      const hits: SearchHit[] = []

      for (const guest of guests.items) {
        hits.push({
          kind: 'guest',
          id: guest.id,
          title: guest.full_name,
          subtitle: [guest.phone, guest.email].filter(Boolean).join(' · ') || 'No contact details',
          roomType: 'Standard',
          to: `/guests?guest=${guest.id}`,
        })
      }

      for (const reservation of reservations.items) {
        hits.push({
          kind: 'reservation',
          id: reservation.id,
          title: `${reservation.confirmation_code} · ${reservation.guest_name}`,
          subtitle: `Room ${reservation.room_number} · ${formatDay(
            reservation.check_in,
          )} → ${formatDay(reservation.check_out)}`,
          roomType: reservation.room_type,
          to: `/reservations?booking=${reservation.id}`,
        })
      }

      for (const room of rooms.items) {
        hits.push({
          kind: 'room',
          id: room.id,
          title: `Room ${room.room_number}`,
          subtitle: `${room.room_type} · Floor ${room.floor}`,
          roomType: room.room_type,
          to: `/rooms?room=${room.id}`,
        })
      }

      return hits
    },
  })
}
