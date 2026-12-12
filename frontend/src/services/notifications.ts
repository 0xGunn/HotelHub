/**
 * Header notifications, derived from live counts.
 *
 * Nothing here is invented: each line is a `total` the API already reports, so
 * the bell can never claim work that does not exist. Counts are read with
 * `page_size=1` — the rows are never used, only the total.
 */

import { useQuery } from '@tanstack/react-query'
import { api, toQuery, type PageResponse } from './api'
import type { DashboardSummaryDto } from './dto'
import { hotelToday } from '@/lib/date'

export interface Notification {
  id: string
  tone: 'info' | 'warning' | 'success'
  title: string
  description: string
  to: string
}

async function countOf(path: string, signal: AbortSignal | undefined): Promise<number> {
  const page = await api.get<PageResponse<unknown>>(path, signal)
  return page.total
}

export function useNotifications() {
  const today = hotelToday()

  return useQuery({
    queryKey: ['notifications', today],
    staleTime: 30_000,
    queryFn: async ({ signal }): Promise<Notification[]> => {
      const [pending, arrivals, housekeeping, summary] = await Promise.all([
        countOf(`/reservations${toQuery({ status: 'pending', page_size: 1 })}`, signal),
        countOf(
          `/reservations${toQuery({ status: 'confirmed', from: today, to: today, page_size: 1 })}`,
          signal,
        ),
        api.get<Record<string, number>>('/housekeeping/summary', signal),
        api.get<DashboardSummaryDto>(`/dashboard/summary${toQuery({ range: 'today' })}`, signal),
      ])

      const items: Notification[] = []

      if (pending > 0) {
        items.push({
          id: 'pending',
          tone: 'warning',
          title: `${pending} reservations awaiting confirmation`,
          description: 'Pending bookings do not hold a room until they are confirmed.',
          to: '/reservations?status=pending',
        })
      }

      if (arrivals > 0) {
        items.push({
          id: 'arrivals',
          tone: 'info',
          title: `${arrivals} arrivals expected today`,
          description: 'Front desk can start check-in from the Reservations screen.',
          to: '/reservations?status=confirmed',
        })
      }

      const dirty = housekeeping.dirty ?? 0
      if (dirty > 0) {
        items.push({
          id: 'housekeeping',
          tone: 'warning',
          title: `${dirty} rooms waiting to be cleaned`,
          description: 'These rooms cannot be handed to a new guest until they are clean.',
          to: '/housekeeping',
        })
      }

      const free = summary.available_rooms_today.value
      items.push({
        id: 'availability',
        tone: free > 0 ? 'success' : 'warning',
        title: free > 0 ? `${free} rooms still sellable tonight` : 'Fully booked tonight',
        description:
          free > 0
            ? 'Walk-in guests can still be accommodated for tonight.'
            : 'Every rentable room is occupied — walk-ins must be turned away.',
        to: '/rooms',
      })

      return items
    },
  })
}
