import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  toGuest,
  toOccupancyPoint,
  toPayment,
  toReservation,
  toRevenueByRoomType,
  toRoom,
  toUpcomingBooking,
  type GuestDto,
  type OccupancyPointDto,
  type PaymentDto,
  type ReservationDto,
  type RoomDto,
  type UpcomingBookingDto,
} from '@/services/dto'
import { ApiError, toQuery } from '@/services/api'

/**
 * The API speaks snake_case and the UI speaks camelCase. These mappers are the
 * only place that knows both, so a field that quietly moves shows up here.
 */

describe('toRoom', () => {
  const dto: RoomDto = {
    id: 7,
    room_number: '201',
    floor: 2,
    is_active: true,
    operational_status: 'available',
    housekeeping_status: 'dirty',
    room_type_id: 2,
    room_type: 'Deluxe',
    base_price_vnd: 1_450_000,
    capacity: 2,
  }

  it('flattens the room type onto the room', () => {
    const room = toRoom(dto)
    assert.equal(room.roomNumber, '201')
    assert.equal(room.roomType, 'Deluxe')
    assert.equal(room.basePriceVnd, 1_450_000)
    assert.equal(room.capacity, 2)
    assert.equal(room.housekeepingStatus, 'dirty')
  })
})

describe('toGuest', () => {
  const dto: GuestDto = {
    id: 3,
    full_name: 'Nguyễn Văn An',
    email: 'an@example.com',
    phone: '0901234567',
    note: null,
    created_at: '2026-10-01T07:15:00',
    total_bookings: 4,
    last_stay: '2026-11-02',
  }

  it('reduces the created timestamp to a day', () => {
    assert.equal(toGuest(dto).createdAt, '2026-10-01')
  })

  it('defaults the aggregates when the endpoint omits them', () => {
    const bare = toGuest({ ...dto, total_bookings: undefined, last_stay: undefined })
    assert.equal(bare.totalBookings, 0)
    assert.equal(bare.lastStay, null)
  })

  it('keeps missing contact details as null, not an empty string', () => {
    const anonymous = toGuest({ ...dto, email: null, phone: null })
    assert.equal(anonymous.email, null)
    assert.equal(anonymous.phone, null)
  })
})

describe('toReservation', () => {
  const dto: ReservationDto = {
    id: 42,
    confirmation_code: 'HH-10042',
    guest_id: 3,
    guest_name: 'Nguyễn Văn An',
    room_id: 7,
    room_number: '201',
    room_type: 'Deluxe',
    check_in: '2026-11-12',
    check_out: '2026-11-15',
    nights: 3,
    status: 'confirmed',
    nightly_rate_vnd: 1_450_000,
    total_amount_vnd: 4_350_000,
    created_at: '2026-11-01T03:00:00',
    updated_at: '2026-11-01T03:00:00',
  }

  it('maps every field the tables render', () => {
    const reservation = toReservation(dto)
    assert.equal(reservation.confirmationCode, 'HH-10042')
    assert.equal(reservation.guestName, 'Nguyễn Văn An')
    assert.equal(reservation.roomNumber, '201')
    assert.equal(reservation.nights, 3)
    assert.equal(reservation.totalAmountVnd, 4_350_000)
    assert.equal(reservation.createdAt, '2026-11-01')
  })

  it('keeps the stay dates as plain days, untouched', () => {
    const reservation = toReservation(dto)
    assert.equal(reservation.checkIn, '2026-11-12')
    assert.equal(reservation.checkOut, '2026-11-15')
  })
})

describe('toPayment', () => {
  const dto: PaymentDto = {
    id: 9,
    reservation_id: 42,
    confirmation_code: 'HH-10042',
    guest_name: 'Nguyễn Văn An',
    room_type: 'Deluxe',
    amount_vnd: 4_350_000,
    method: 'card',
    status: 'paid',
    paid_at: '2026-11-15T05:00:00',
  }

  it('reduces the settlement timestamp to a day', () => {
    assert.equal(toPayment(dto).paidAt, '2026-11-15')
  })

  it('leaves an unsettled folio with no date', () => {
    assert.equal(toPayment({ ...dto, paid_at: null, status: 'pending' }).paidAt, null)
  })
})

describe('toOccupancyPoint', () => {
  const dto: OccupancyPointDto = {
    day: '2026-11-11',
    sold_room_nights: 24,
    rentable_room_nights: 30,
    occupancy_rate: 80,
  }

  it('labels by weekday for short windows', () => {
    assert.equal(toOccupancyPoint(dto, 'weekday').label, 'Wed')
  })

  it('labels by date for long windows, where weekday names repeat', () => {
    assert.equal(toOccupancyPoint(dto, 'date').label, '11 Nov')
  })

  it('carries the room-night counts the tooltip shows', () => {
    const point = toOccupancyPoint(dto, 'weekday')
    assert.equal(point.soldRoomNights, 24)
    assert.equal(point.rentableRoomNights, 30)
  })
})

describe('toRevenueByRoomType', () => {
  it('renames the money field without touching the value', () => {
    const row = toRevenueByRoomType({ room_type: 'Suite', room_nights: 12, revenue_vnd: 43_200_000 })
    assert.equal(row.roomType, 'Suite')
    assert.equal(row.revenueVnd, 43_200_000)
    assert.equal(row.roomNights, 12)
  })
})

describe('toUpcomingBooking', () => {
  const dto: UpcomingBookingDto = {
    id: 42,
    confirmation_code: 'HH-10042',
    guest_name: 'Nguyễn Văn An',
    room_number: '201',
    room_type: 'Deluxe',
    nights: 3,
    day: '2026-11-12',
    kind: 'check-in',
    status: 'confirmed',
  }

  it('leaves the arrival time blank, because the API does not record one', () => {
    // An empty string makes `relativeDayLabel` print the day alone rather
    // than "Tomorrow, " with a dangling separator.
    assert.equal(toUpcomingBooking(dto).time, '')
  })

  it('carries the event kind through', () => {
    assert.equal(toUpcomingBooking(dto).kind, 'check-in')
    assert.equal(toUpcomingBooking({ ...dto, kind: 'check-out' }).kind, 'check-out')
  })
})

describe('toQuery', () => {
  it('drops empty values so filters stay optional', () => {
    assert.equal(toQuery({ search: '', status: undefined, page: 1 }), '?page=1')
  })

  it('returns an empty string when nothing is set', () => {
    assert.equal(toQuery({ a: undefined, b: null, c: '' }), '')
  })

  it('encodes values that need it', () => {
    assert.match(toQuery({ search: 'Nguyễn Văn An' }), /search=Nguy/)
    assert.ok(!toQuery({ search: 'a b' }).includes(' '))
  })

  it('keeps a literal zero, which is a real filter value', () => {
    assert.equal(toQuery({ page: 0 }), '?page=0')
  })
})

describe('ApiError', () => {
  it('classifies the statuses the UI branches on', () => {
    assert.equal(new ApiError(409, 'conflict', 'taken').isConflict, true)
    assert.equal(new ApiError(422, 'validation_error', 'bad').isValidation, true)
    assert.equal(new ApiError(404, 'not_found', 'gone').isNotFound, true)
    assert.equal(new ApiError(0, 'network_error', 'down').isOffline, true)
  })

  it('carries the server context for the message', () => {
    const error = new ApiError(409, 'conflict', 'taken', { room_number: '101' })
    assert.equal(error.context.room_number, '101')
    assert.equal(error.message, 'taken')
  })
})
