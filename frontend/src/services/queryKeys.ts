/**
 * Query key registry.
 *
 * Keys are declared in one place so an invalidation after a mutation cannot
 * silently miss a cache entry because two files spelled the key differently.
 * Every list key is prefixed by its resource, so invalidating `['rooms']`
 * refreshes every room query regardless of its filters.
 */

export const queryKeys = {
  dashboard: {
    all: ['dashboard'] as const,
    summary: (range: string) => ['dashboard', 'summary', range] as const,
    occupancy: (range: string) => ['dashboard', 'occupancy', range] as const,
    revenue: (range: string) => ['dashboard', 'revenue', range] as const,
    performance: (range: string) => ['dashboard', 'performance', range] as const,
    insights: (range: string) => ['dashboard', 'insights', range] as const,
    upcoming: (limit: number) => ['dashboard', 'upcoming', limit] as const,
  },

  rooms: {
    all: ['rooms'] as const,
    list: (filters: unknown) => ['rooms', 'list', filters] as const,
    types: ['rooms', 'types'] as const,
    available: (checkIn: string, checkOut: string, roomTypeId: number | null) =>
      ['rooms', 'available', checkIn, checkOut, roomTypeId] as const,
  },

  reservations: {
    all: ['reservations'] as const,
    list: (filters: unknown) => ['reservations', 'list', filters] as const,
    detail: (id: number) => ['reservations', 'detail', id] as const,
  },

  guests: {
    all: ['guests'] as const,
    list: (filters: unknown) => ['guests', 'list', filters] as const,
    detail: (id: number) => ['guests', 'detail', id] as const,
    reservations: (id: number) => ['guests', 'reservations', id] as const,
  },

  payments: {
    all: ['payments'] as const,
    list: (filters: unknown) => ['payments', 'list', filters] as const,
    totals: (filters: unknown) => ['payments', 'totals', filters] as const,
  },

  housekeeping: {
    all: ['housekeeping'] as const,
    rooms: (status: string | null) => ['housekeeping', 'rooms', status] as const,
    summary: ['housekeeping', 'summary'] as const,
  },

  analytics: {
    all: ['analytics'] as const,
    summary: (from: string, to: string) => ['analytics', 'summary', from, to] as const,
  },
} as const

/**
 * Anything a booking change can affect.
 *
 * Creating or confirming a reservation moves occupancy, room availability,
 * the guest's history, the housekeeping queue and the folio totals — so a
 * mutation invalidates all of them rather than guessing which screen is open.
 */
export const BOOKING_SCOPES = [
  queryKeys.reservations.all,
  queryKeys.rooms.all,
  queryKeys.guests.all,
  queryKeys.dashboard.all,
  queryKeys.analytics.all,
  queryKeys.payments.all,
  queryKeys.housekeeping.all,
] as const
