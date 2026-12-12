/** Guest queries and CRUD mutations. */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, toQuery, type PageResponse } from './api'
import { BOOKING_SCOPES, queryKeys } from './queryKeys'
import { toGuest, toReservation, type GuestDto, type ReservationDto } from './dto'
import type { Guest } from '@/types'

export interface GuestFilters {
  search?: string
  page?: number
  pageSize?: number
}

/** A guest row with the aggregates the Guests screen shows. */
export interface GuestRow extends Guest {
  lifetimeValueVnd: number
}

function toGuestRow(dto: GuestDto): GuestRow {
  return { ...toGuest(dto), lifetimeValueVnd: dto.lifetime_value_vnd ?? 0 }
}

export function useGuests(filters: GuestFilters = {}) {
  return useQuery({
    queryKey: queryKeys.guests.list(filters),
    queryFn: async ({ signal }) => {
      const page = await api.get<PageResponse<GuestDto>>(
        `/guests${toQuery({
          search: filters.search,
          page: filters.page ?? 1,
          page_size: filters.pageSize ?? 10,
        })}`,
        signal,
      )
      return {
        items: page.items.map(toGuestRow),
        total: page.total,
        page: page.page,
        pageSize: page.page_size,
      }
    },
  })
}

export function useGuest(id: number | null) {
  return useQuery({
    queryKey: queryKeys.guests.detail(id ?? 0),
    enabled: id !== null,
    queryFn: async ({ signal }) => toGuestRow(await api.get<GuestDto>(`/guests/${id}`, signal)),
  })
}

export function useGuestReservations(id: number | null) {
  return useQuery({
    queryKey: queryKeys.guests.reservations(id ?? 0),
    enabled: id !== null,
    queryFn: async ({ signal }) => {
      const rows = await api.get<ReservationDto[]>(`/guests/${id}/reservations`, signal)
      return rows.map(toReservation)
    },
  })
}

export interface GuestInput {
  fullName: string
  email: string | null
  phone: string | null
  note: string | null
}

function toGuestPayload(input: Partial<GuestInput>) {
  const payload: Record<string, unknown> = {}
  if (input.fullName !== undefined) payload.full_name = input.fullName
  if (input.email !== undefined) payload.email = input.email
  if (input.phone !== undefined) payload.phone = input.phone
  if (input.note !== undefined) payload.note = input.note
  return payload
}

function useInvalidateGuests() {
  const client = useQueryClient()
  return () => {
    for (const scope of BOOKING_SCOPES) {
      void client.invalidateQueries({ queryKey: scope })
    }
  }
}

export function useCreateGuest() {
  const invalidate = useInvalidateGuests()
  return useMutation({
    mutationFn: async (input: GuestInput) =>
      toGuest(await api.post<GuestDto>('/guests', toGuestPayload(input))),
    onSuccess: invalidate,
  })
}

export function useUpdateGuest() {
  const invalidate = useInvalidateGuests()
  return useMutation({
    mutationFn: async ({ id, ...input }: Partial<GuestInput> & { id: number }) =>
      toGuest(await api.patch<GuestDto>(`/guests/${id}`, toGuestPayload(input))),
    onSuccess: invalidate,
  })
}
