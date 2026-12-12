/**
 * The wire format, and how it maps onto the app's domain types.
 *
 * The API speaks snake_case (that is what GUIDE.md §9 specifies); the UI has
 * always spoken camelCase. Rather than renaming one of them, the translation
 * lives here — one file to check when a field moves, and every component keeps
 * the types it was written against.
 */

import type {
  Guest,
  HousekeepingStatus,
  OccupancyPoint,
  OperationalStatus,
  Payment,
  Reservation,
  ReservationStatus,
  RevenueByRoomType,
  Room,
  RoomType,
  RoomTypeName,
  UpcomingBooking,
} from '@/types'
import { formatDayShort, weekdayShort } from '@/lib/date'

// ---------------------------------------------------------------------------
// Wire shapes
// ---------------------------------------------------------------------------

export interface RoomDto {
  id: number
  room_number: string
  floor: number
  is_active: boolean
  operational_status: OperationalStatus
  housekeeping_status: HousekeepingStatus
  room_type_id: number
  room_type: RoomTypeName
  base_price_vnd: number
  capacity: number
}

export interface RoomTypeDto {
  id: number
  name: RoomTypeName
  base_price_vnd: number
  capacity: number
}

export interface GuestDto {
  id: number
  full_name: string
  email: string | null
  phone: string | null
  note: string | null
  created_at: string
  total_bookings?: number
  last_stay?: string | null
  lifetime_value_vnd?: number
}

export interface ReservationDto {
  id: number
  confirmation_code: string
  guest_id: number
  guest_name: string
  room_id: number
  room_number: string
  room_type: RoomTypeName
  check_in: string
  check_out: string
  nights: number
  status: ReservationStatus
  nightly_rate_vnd: number
  total_amount_vnd: number
  created_at: string
  updated_at: string
}

export interface PaymentDto {
  id: number
  reservation_id: number
  confirmation_code: string
  guest_name: string
  room_type: RoomTypeName
  amount_vnd: number
  method: Payment['method']
  status: Payment['status']
  paid_at: string | null
}

export interface MetricValueDto {
  value: number
  previous_value: number
  unit: string | null
}

export interface WindowDto {
  start: string
  end: string
}

export interface DashboardSummaryDto {
  range: 'today' | 'week' | 'month'
  timezone: string
  window: WindowDto
  previous_window: WindowDto
  occupancy_rate: MetricValueDto
  available_rooms_today: MetricValueDto
  reservations_created: MetricValueDto
  scheduled_check_ins: MetricValueDto
}

export interface OccupancyPointDto {
  day: string
  sold_room_nights: number
  rentable_room_nights: number
  occupancy_rate: number
}

export interface OccupancySeriesDto {
  range: 'today' | 'week' | 'month' | null
  window: WindowDto
  points: OccupancyPointDto[]
}

export interface RevenueByRoomTypeDto {
  room_type: RoomTypeName
  room_nights: number
  revenue_vnd: number
}

export interface RevenueSeriesDto {
  window: WindowDto
  basis: string
  currency: string
  items: RevenueByRoomTypeDto[]
}

export interface PerformanceRowDto {
  key: string
  metric: string
  current: number
  previous: number
  change_kind: 'pp' | 'percent'
  unit: string | null
}

export interface PerformanceReviewDto {
  range: 'today' | 'week' | 'month'
  window: WindowDto
  previous_window: WindowDto
  rows: PerformanceRowDto[]
}

export interface GuestInsightDto {
  key: string
  title: string
  value: number
  previous_value: number
  unit: string | null
  detail: string
}

export interface UpcomingBookingDto {
  id: number
  confirmation_code: string
  guest_name: string
  room_number: string
  room_type: RoomTypeName
  nights: number
  day: string
  kind: 'check-in' | 'check-out'
  status: ReservationStatus
}

export interface DailyPointDto extends OccupancyPointDto {
  room_revenue_vnd: number
  adr_vnd: number
  occupancy_rolling: number
}

export interface RoomTypeBreakdownDto extends RevenueByRoomTypeDto {
  adr_vnd: number
  revenue_share_pct: number
}

export interface WeekdayProfileDto {
  weekday: string
  occupancy_rate: number
  sold_room_nights: number
  days: number
}

export interface OccupancyDistributionDto {
  min: number
  p25: number
  median: number
  p75: number
  max: number
  std_dev: number
  best_day: string
  worst_day: string
}

export interface AnalyticsSummaryDto {
  window: WindowDto
  previous_window: WindowDto
  timezone: string
  currency: string
  basis: string
  sold_room_nights: number
  rentable_room_nights: number
  occupancy_rate: number
  room_revenue_vnd: number
  adr_vnd: number
  revpar_vnd: number
  average_stay_nights: number
  reservations_created: number
  repeat_guest_rate: number
  occupancy_growth_pct: number
  revenue_growth_pct: number
  distribution: OccupancyDistributionDto
  occupancy_by_day: DailyPointDto[]
  revenue_by_room_type: RoomTypeBreakdownDto[]
  weekday_profile: WeekdayProfileDto[]
}

export interface RevenueTotalsDto {
  received_vnd: number
  outstanding_vnd: number
  settled_count: number
}

// ---------------------------------------------------------------------------
// Mappers
// ---------------------------------------------------------------------------

export function toRoom(dto: RoomDto): Room {
  return {
    id: dto.id,
    roomNumber: dto.room_number,
    roomType: dto.room_type,
    floor: dto.floor,
    basePriceVnd: dto.base_price_vnd,
    capacity: dto.capacity,
    isActive: dto.is_active,
    operationalStatus: dto.operational_status,
    housekeepingStatus: dto.housekeeping_status,
  }
}

export function toRoomType(dto: RoomTypeDto): RoomType {
  return {
    id: dto.id,
    name: dto.name,
    basePriceVnd: dto.base_price_vnd,
    capacity: dto.capacity,
  }
}

export function toGuest(dto: GuestDto): Guest {
  return {
    id: dto.id,
    fullName: dto.full_name,
    email: dto.email,
    phone: dto.phone,
    note: dto.note,
    createdAt: dto.created_at.slice(0, 10),
    totalBookings: dto.total_bookings ?? 0,
    lastStay: dto.last_stay ?? null,
  }
}

export function toReservation(dto: ReservationDto): Reservation {
  return {
    id: dto.id,
    confirmationCode: dto.confirmation_code,
    guestId: dto.guest_id,
    guestName: dto.guest_name,
    roomId: dto.room_id,
    roomNumber: dto.room_number,
    roomType: dto.room_type,
    checkIn: dto.check_in,
    checkOut: dto.check_out,
    nights: dto.nights,
    status: dto.status,
    nightlyRateVnd: dto.nightly_rate_vnd,
    totalAmountVnd: dto.total_amount_vnd,
    // Timestamps arrive as UTC instants; the UI only ever shows the day.
    createdAt: dto.created_at.slice(0, 10),
  }
}

export function toPayment(dto: PaymentDto): Payment {
  return {
    id: dto.id,
    reservationId: dto.reservation_id,
    confirmationCode: dto.confirmation_code,
    guestName: dto.guest_name,
    roomType: dto.room_type,
    amountVnd: dto.amount_vnd,
    method: dto.method,
    status: dto.status,
    paidAt: dto.paid_at ? dto.paid_at.slice(0, 10) : null,
  }
}

/**
 * Chart point labels are a presentation concern, so they are attached here
 * rather than being sent over the wire.
 */
export function toOccupancyPoint(dto: OccupancyPointDto, labelAs: 'weekday' | 'date'): OccupancyPoint {
  return {
    day: dto.day,
    label: labelAs === 'weekday' ? weekdayShort(dto.day) : formatDayShort(dto.day),
    occupancyRate: dto.occupancy_rate,
    soldRoomNights: dto.sold_room_nights,
    rentableRoomNights: dto.rentable_room_nights,
  }
}

export function toRevenueByRoomType(dto: RevenueByRoomTypeDto): RevenueByRoomType {
  return {
    roomType: dto.room_type,
    revenueVnd: dto.revenue_vnd,
    roomNights: dto.room_nights,
  }
}

export function toUpcomingBooking(dto: UpcomingBookingDto): UpcomingBooking {
  return {
    id: dto.id,
    confirmationCode: dto.confirmation_code,
    guestName: dto.guest_name,
    roomType: dto.room_type,
    roomNumber: dto.room_number,
    nights: dto.nights,
    day: dto.day,
    // The API models the stay in days; the arrival hour is front-desk detail
    // the backend does not record, so the UI shows the day alone.
    time: '',
    kind: dto.kind,
  }
}
