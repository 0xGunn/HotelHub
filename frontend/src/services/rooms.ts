/** Room inventory queries and mutations. */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, toQuery, type PageResponse } from './api'
import { BOOKING_SCOPES, queryKeys } from './queryKeys'
import { toRoom, toRoomType, type RoomDto, type RoomTypeDto } from './dto'
import type { HousekeepingStatus, OperationalStatus, RoomTypeName } from '@/types'

export interface RoomFilters {
  search?: string
  roomTypeId?: number | null
  operationalStatus?: OperationalStatus | null
  housekeepingStatus?: HousekeepingStatus | null
  page?: number
  pageSize?: number
}

export function useRooms(filters: RoomFilters = {}) {
  return useQuery({
    queryKey: queryKeys.rooms.list(filters),
    queryFn: async ({ signal }) => {
      const page = await api.get<PageResponse<RoomDto>>(
        `/rooms${toQuery({
          search: filters.search,
          room_type_id: filters.roomTypeId ?? undefined,
          operational_status: filters.operationalStatus ?? undefined,
          housekeeping_status: filters.housekeepingStatus ?? undefined,
          page: filters.page ?? 1,
          page_size: filters.pageSize ?? 200,
        })}`,
        signal,
      )
      return { items: page.items.map(toRoom), total: page.total }
    },
  })
}

export function useRoomTypes() {
  return useQuery({
    queryKey: queryKeys.rooms.types,
    queryFn: async ({ signal }) => {
      const types = await api.get<RoomTypeDto[]>('/rooms/types', signal)
      return types.map(toRoomType)
    },
    // The rate card changes about once a season; no need to refetch it often.
    staleTime: 5 * 60 * 1000,
  })
}

/**
 * Rooms free for a date range.
 *
 * Disabled until both dates make a stay of at least one night, so the hook
 * never fires a request the API would reject.
 */
export function useAvailableRooms(
  checkIn: string,
  checkOut: string,
  roomType: RoomTypeName | 'all' = 'all',
  roomTypes: { id: number; name: RoomTypeName }[] = [],
) {
  const roomTypeId =
    roomType === 'all' ? null : (roomTypes.find((type) => type.name === roomType)?.id ?? null)
  const enabled = Boolean(checkIn && checkOut && checkOut > checkIn)

  return useQuery({
    queryKey: queryKeys.rooms.available(checkIn, checkOut, roomTypeId),
    enabled,
    queryFn: async ({ signal }) => {
      const rooms = await api.get<RoomDto[]>(
        `/rooms/available${toQuery({
          check_in: checkIn,
          check_out: checkOut,
          room_type_id: roomTypeId ?? undefined,
        })}`,
        signal,
      )
      return rooms.map(toRoom)
    },
  })
}

export interface RoomInput {
  roomNumber: string
  roomTypeId: number
  floor: number
  isActive: boolean
  operationalStatus: OperationalStatus
  housekeepingStatus: HousekeepingStatus
}

function toRoomPayload(input: Partial<RoomInput>) {
  // Only keys that were supplied are sent, so a PATCH stays a partial update.
  const payload: Record<string, unknown> = {}
  if (input.roomNumber !== undefined) payload.room_number = input.roomNumber
  if (input.roomTypeId !== undefined) payload.room_type_id = input.roomTypeId
  if (input.floor !== undefined) payload.floor = input.floor
  if (input.isActive !== undefined) payload.is_active = input.isActive
  if (input.operationalStatus !== undefined) payload.operational_status = input.operationalStatus
  if (input.housekeepingStatus !== undefined) payload.housekeeping_status = input.housekeepingStatus
  return payload
}

/** Invalidate everything a room change can move, including occupancy. */
function useInvalidateBooking() {
  const client = useQueryClient()
  return () => {
    for (const scope of BOOKING_SCOPES) {
      void client.invalidateQueries({ queryKey: scope })
    }
  }
}

export function useCreateRoom() {
  const invalidate = useInvalidateBooking()
  return useMutation({
    mutationFn: (input: RoomInput) => api.post<RoomDto>('/rooms', toRoomPayload(input)),
    onSuccess: invalidate,
  })
}

export function useUpdateRoom() {
  const invalidate = useInvalidateBooking()
  return useMutation({
    mutationFn: ({ id, ...input }: Partial<RoomInput> & { id: number }) =>
      api.patch<RoomDto>(`/rooms/${id}`, toRoomPayload(input)),
    onSuccess: invalidate,
  })
}

export function useSetHousekeeping() {
  const invalidate = useInvalidateBooking()
  return useMutation({
    mutationFn: ({ roomId, status }: { roomId: number; status: HousekeepingStatus }) =>
      api.post<RoomDto>(`/housekeeping/rooms/${roomId}`, { housekeeping_status: status }),
    onSuccess: invalidate,
  })
}

export function useHousekeepingSummary() {
  return useQuery({
    queryKey: queryKeys.housekeeping.summary,
    queryFn: ({ signal }) => api.get<Record<string, number>>('/housekeeping/summary', signal),
  })
}
