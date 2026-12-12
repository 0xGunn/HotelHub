/** Domain types shared by the mock layer and, from Phase 3, the API client. */

export type PeriodRange = 'today' | 'week' | 'month'

export const PERIOD_LABELS: Record<PeriodRange, string> = {
  today: 'Today',
  week: 'This Week',
  month: 'This Month',
}

/** "vs last week" style caption that matches the selected range. */
export const PERIOD_COMPARISON: Record<PeriodRange, string> = {
  today: 'vs yesterday',
  week: 'vs last week',
  month: 'vs last month',
}

export type RoomTypeName = 'Standard' | 'Deluxe' | 'Executive' | 'Suite'

export type OperationalStatus = 'available' | 'maintenance'
export type HousekeepingStatus = 'clean' | 'dirty' | 'cleaning' | 'maintenance'

export interface RoomType {
  id: number
  name: RoomTypeName
  basePriceVnd: number
  capacity: number
}

export interface Room {
  id: number
  roomNumber: string
  roomType: RoomTypeName
  floor: number
  basePriceVnd: number
  capacity: number
  isActive: boolean
  operationalStatus: OperationalStatus
  housekeepingStatus: HousekeepingStatus
}

export interface Guest {
  id: number
  fullName: string
  email: string | null
  phone: string | null
  note: string | null
  createdAt: string
  totalBookings: number
  lastStay: string | null
}

export type ReservationStatus =
  | 'pending'
  | 'confirmed'
  | 'checked_in'
  | 'checked_out'
  | 'cancelled'

export interface Reservation {
  id: number
  confirmationCode: string
  guestId: number
  guestName: string
  roomId: number
  roomNumber: string
  roomType: RoomTypeName
  /** `YYYY-MM-DD`, inclusive. */
  checkIn: string
  /** `YYYY-MM-DD`, exclusive — the stay is `[checkIn, checkOut)`. */
  checkOut: string
  nights: number
  status: ReservationStatus
  nightlyRateVnd: number
  totalAmountVnd: number
  createdAt: string
}

export type PaymentStatus = 'pending' | 'paid' | 'refunded'

export interface Payment {
  id: number
  reservationId: number
  confirmationCode: string
  guestName: string
  roomType: RoomTypeName
  amountVnd: number
  method: 'card' | 'cash' | 'transfer'
  status: PaymentStatus
  paidAt: string | null
}

/** A KPI value together with the same measure over the preceding period. */
export interface MetricValue {
  value: number
  previousValue: number
}

export interface DashboardSummary {
  range: PeriodRange
  timezone: string
  occupancyRate: MetricValue
  availableRoomsToday: MetricValue
  reservationsCreated: MetricValue
  scheduledCheckIns: MetricValue
}

export interface OccupancyPoint {
  /** `YYYY-MM-DD` */
  day: string
  label: string
  occupancyRate: number
  soldRoomNights: number
  rentableRoomNights: number
}

export interface RevenueByRoomType {
  roomType: RoomTypeName
  revenueVnd: number
  roomNights: number
}

export interface PerformanceRow {
  key: string
  metric: string
  /** Pre-formatted for display — the raw numbers live in `current` / `previous`. */
  currentLabel: string
  previousLabel: string
  current: number
  previous: number
  /** `percent` = relative change, `pp` = percentage-point change. */
  changeKind: 'percent' | 'pp'
  /** `true` when a rise is good (all current metrics), kept explicit for clarity. */
  higherIsBetter: boolean
}

export interface GuestInsight {
  key: string
  title: string
  description: string
  delta: number
  deltaKind: 'percent' | 'pp' | 'absolute'
  icon: 'repeat' | 'stay' | 'satisfaction'
}

export interface UpcomingBooking {
  id: number
  confirmationCode: string
  guestName: string
  roomType: RoomTypeName
  roomNumber: string
  nights: number
  /** `YYYY-MM-DD` of the event this row is about. */
  day: string
  time: string
  kind: 'check-in' | 'check-out'
}

export interface HousekeepingTask {
  id: number
  roomId: number
  roomNumber: string
  roomType: RoomTypeName
  floor: number
  status: 'todo' | 'in_progress' | 'done'
  housekeepingStatus: HousekeepingStatus
  assignedTo: string | null
  scheduledAt: string
  completedAt: string | null
}
