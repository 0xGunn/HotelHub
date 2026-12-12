/**
 * Money is always handled as an integer number of VND.
 * Never introduce floats into money maths — round at the edges instead.
 */

const vndFormatter = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
})

const plainFormatter = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 })

/** `1250000` -> `1.250.000 ₫` */
export function formatVnd(amount: number): string {
  return vndFormatter.format(Math.round(amount))
}

/** `1250000` -> `1.250.000` (no currency symbol) */
export function formatNumber(value: number): string {
  return plainFormatter.format(Math.round(value))
}

/**
 * Compact VND for axis ticks and bar labels: `36.200.000` -> `36,2Tr`.
 * `Tr` = triệu (million), `T` = tỷ (billion) — the units Vietnamese hotels quote in.
 */
export function formatVndCompact(amount: number): string {
  const value = Math.round(amount)
  const abs = Math.abs(value)
  if (abs >= 1_000_000_000) return `${trim(value / 1_000_000_000)}T`
  if (abs >= 1_000_000) return `${trim(value / 1_000_000)}Tr`
  if (abs >= 1_000) return `${trim(value / 1_000)}N`
  return plainFormatter.format(value)
}

function trim(value: number): string {
  // One decimal place, Vietnamese decimal comma, no trailing ",0".
  const rounded = Math.round(value * 10) / 10
  return Number.isInteger(rounded) ? `${rounded}` : `${rounded}`.replace('.', ',')
}

/** Percentages shown on KPI cards: one decimal only when it carries information. */
export function formatPercent(value: number, digits = 0): string {
  return `${value.toFixed(digits).replace('.', ',')}%`
}

/** Signed percentage-point delta, e.g. `+2 pp` / `-1,4 pp`. */
export function formatDeltaPp(value: number, digits = 0): string {
  const sign = value > 0 ? '+' : ''
  return `${sign}${value.toFixed(digits).replace('.', ',')} pp`
}

/** Signed relative delta, e.g. `+14%` / `-17%`. */
export function formatDeltaPercent(value: number, digits = 0): string {
  const sign = value > 0 ? '+' : ''
  return `${sign}${value.toFixed(digits).replace('.', ',')}%`
}
