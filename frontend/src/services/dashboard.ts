/** Dashboard queries — one hook per card or chart on the Overview screen. */

import { useQuery } from '@tanstack/react-query'
import { api, toQuery } from './api'
import { queryKeys } from './queryKeys'
import {
  toOccupancyPoint,
  toRevenueByRoomType,
  toUpcomingBooking,
  type DashboardSummaryDto,
  type GuestInsightDto,
  type OccupancySeriesDto,
  type PerformanceReviewDto,
  type RevenueSeriesDto,
  type UpcomingBookingDto,
} from './dto'
import type { PeriodRange } from '@/types'

export function useDashboardSummary(range: PeriodRange) {
  return useQuery({
    queryKey: queryKeys.dashboard.summary(range),
    queryFn: ({ signal }) =>
      api.get<DashboardSummaryDto>(`/dashboard/summary${toQuery({ range })}`, signal),
  })
}

export function useOccupancySeries(range: PeriodRange) {
  return useQuery({
    queryKey: queryKeys.dashboard.occupancy(range),
    queryFn: async ({ signal }) => {
      const dto = await api.get<OccupancySeriesDto>(
        `/dashboard/occupancy${toQuery({ range })}`,
        signal,
      )
      // A month is too dense for weekday names; show the date instead.
      const labelAs = range === 'month' ? 'date' : 'weekday'
      return dto.points.map((point) => toOccupancyPoint(point, labelAs))
    },
  })
}

export function useRevenueByRoomType(range: PeriodRange) {
  return useQuery({
    queryKey: queryKeys.dashboard.revenue(range),
    queryFn: async ({ signal }) => {
      const dto = await api.get<RevenueSeriesDto>(
        `/dashboard/revenue-by-room-type${toQuery({ range })}`,
        signal,
      )
      return dto.items.map(toRevenueByRoomType)
    },
  })
}

export function usePerformanceReview(range: PeriodRange) {
  return useQuery({
    queryKey: queryKeys.dashboard.performance(range),
    queryFn: ({ signal }) =>
      api.get<PerformanceReviewDto>(`/dashboard/performance${toQuery({ range })}`, signal),
  })
}

export function useGuestInsights(range: PeriodRange) {
  return useQuery({
    queryKey: queryKeys.dashboard.insights(range),
    queryFn: async ({ signal }) => {
      const dto = await api.get<{ range: PeriodRange; items: GuestInsightDto[] }>(
        `/dashboard/guest-insights${toQuery({ range })}`,
        signal,
      )
      return dto.items
    },
  })
}

export function useUpcomingBookings(limit = 3) {
  return useQuery({
    queryKey: queryKeys.dashboard.upcoming(limit),
    queryFn: async ({ signal }) => {
      const dto = await api.get<UpcomingBookingDto[]>(
        `/dashboard/upcoming-bookings${toQuery({ limit })}`,
        signal,
      )
      return dto.map(toUpcomingBooking)
    },
  })
}
