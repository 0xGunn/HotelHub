/**
 * The hotel operates on `Asia/Ho_Chi_Minh` local days.
 * Dates that identify a day are passed around as `YYYY-MM-DD` strings so that
 * no timezone conversion can shift them.
 */

export const HOTEL_TIMEZONE = 'Asia/Ho_Chi_Minh'

/** Today in hotel-local time, as `YYYY-MM-DD`. */
export function hotelToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: HOTEL_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

/** Parse `YYYY-MM-DD` into a Date anchored at UTC midnight (no drift). */
export function parseDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

/** `YYYY-MM-DD` of a Date, read in UTC. */
export function toDayString(date: Date): string {
  return date.toISOString().slice(0, 10)
}

/** Add whole days to a `YYYY-MM-DD` string. */
export function addDays(day: string, amount: number): string {
  const date = parseDay(day)
  date.setUTCDate(date.getUTCDate() + amount)
  return toDayString(date)
}

/** Nights in the half-open stay `[checkIn, checkOut)`. */
export function nightsBetween(checkIn: string, checkOut: string): number {
  const ms = parseDay(checkOut).getTime() - parseDay(checkIn).getTime()
  return Math.round(ms / 86_400_000)
}

/** `2026-11-11` -> `11 Nov 2026` */
export function formatDay(day: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parseDay(day))
}

/** `2026-11-11` -> `11 Nov` */
export function formatDayShort(day: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  }).format(parseDay(day))
}

/** `2026-11-11` -> `Mon` */
export function weekdayShort(day: string): string {
  return new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' }).format(
    parseDay(day),
  )
}

/** Human label for a check-in moment: `Today, 2:00 PM` / `Tomorrow, 11:00 AM`. */
export function relativeDayLabel(day: string, time?: string): string {
  const today = hotelToday()
  let prefix: string
  if (day === today) prefix = 'Today'
  else if (day === addDays(today, 1)) prefix = 'Tomorrow'
  else if (day === addDays(today, -1)) prefix = 'Yesterday'
  else prefix = formatDayShort(day)
  return time ? `${prefix}, ${time}` : prefix
}
