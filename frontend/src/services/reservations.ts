/** Reservation queries and the booking lifecycle mutations. */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, toQuery, type PageResponse } from './api'
import { BOOKING_SCOPES, queryKeys } from './queryKeys'
import { toReservation, type ReservationDto } from './dto'
import type { ReservationStatus } from '@/types'

export interface ReservationFilters {
  search?: string
  status?: ReservationStatus | 'all'
  from?: string
  to?: string
  guestId?: number
  page?: number
  pageSize?: number
}

export function useReservations(filters: ReservationFilters = {}) {
  return useQuery({
    queryKey: queryKeys.reservations.list(filters),
    queryFn: async ({ signal }) => {
      const page = await api.get<PageResponse<ReservationDto>>(
        `/reservations${toQuery({
          search: filters.search,
          status: filters.status && filters.status !== 'all' ? filters.status : undefined,
          from: filters.from,
          to: filters.to,
          guest_id: filters.guestId,
          page: filters.page ?? 1,
          page_size: filters.pageSize ?? 10,
        })}`,
        signal,
      )
      return {
        items: page.items.map(toReservation),
        total: page.total,
        page: page.page,
        pageSize: page.page_size,
      }
    },
  })
}

export function useReservation(id: number | null) {
  return useQuery({
    queryKey: queryKeys.reservations.detail(id ?? 0),
    enabled: id !== null,
    queryFn: async ({ signal }) => {
      const dto = await api.get<ReservationDto>(`/reservations/${id}`, signal)
      return toReservation(dto)
    },
  })
}

/**
 * Invalidate every cache a booking change touches.
 *
 * Confirming one reservation moves occupancy, frees or holds a room, changes
 * the guest's history and may settle a folio — so the whole booking scope is
 * refreshed rather than guessing which screen is open.
 */
function useInvalidateBooking() {
  const client = useQueryClient()
  return () => {
    for (const scope of BOOKING_SCOPES) {
      void client.invalidateQueries({ queryKey: scope })
    }
  }
}

export interface CreateReservationInput {
  guestId: number
  roomId: number
  checkIn: string
  checkOut: string
}

export function useCreateReservation() {
  const invalidate = useInvalidateBooking()
  return useMutation({
    mutationFn: async (input: CreateReservationInput) => {
      const dto = await api.post<ReservationDto>('/reservations', {
        guest_id: input.guestId,
        room_id: input.roomId,
        check_in: input.checkIn,
        check_out: input.checkOut,
      })
      return toReservation(dto)
    },
    onSuccess: invalidate,
  })
}

/** The status change each lifecycle endpoint performs. */
const TRANSITION_PATHS: Record<string, string> = {
  confirmed: 'confirm',
  checked_in: 'check-in',
  checked_out: 'check-out',
  cancelled: 'cancel',
}

export function useTransitionReservation() {
  const invalidate = useInvalidateBooking()
  return useMutation({
    mutationFn: async ({ id, next }: { id: number; next: ReservationStatus }) => {
      const path = TRANSITION_PATHS[next]
      if (!path) throw new Error(`No endpoint for transition to ${next}`)
      const dto = await api.post<ReservationDto>(`/reservations/${id}/${path}`)
      return toReservation(dto)
    },
    onSuccess: invalidate,
  })
}
