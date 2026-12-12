import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  formatDeltaPercent,
  formatDeltaPp,
  formatNumber,
  formatPercent,
  formatVnd,
  formatVndCompact,
} from '@/lib/currency'
import {
  addDays,
  formatDay,
  formatDayShort,
  nightsBetween,
  parseDay,
  relativeDayLabel,
  toDayString,
  weekdayShort,
} from '@/lib/date'

/**
 * Formatting is the frontend's own responsibility — the API sends raw numbers
 * and `YYYY-MM-DD` strings, and every screen renders them through these.
 */

describe('formatVnd', () => {
  it('renders whole dong with Vietnamese grouping', () => {
    assert.match(formatVnd(1_450_000), /1\.450\.000/)
    assert.match(formatVnd(0), /0/)
  })

  it('never shows fractional dong', () => {
    assert.ok(!formatVnd(1_450_000.6).includes(','))
  })
})

describe('formatVndCompact', () => {
  it('uses the units Vietnamese hotels quote', () => {
    assert.equal(formatVndCompact(36_200_000), '36,2Tr')
    assert.equal(formatVndCompact(2_000_000), '2Tr')
    assert.equal(formatVndCompact(1_500_000_000), '1,5T')
    assert.equal(formatVndCompact(45_000), '45N')
  })

  it('contains no spaces, which would wrap inside an SVG label', () => {
    for (const value of [999, 45_000, 2_000_000, 1_500_000_000]) {
      assert.ok(!formatVndCompact(value).includes(' '), `"${formatVndCompact(value)}" has a space`)
    }
  })

  it('drops a trailing zero decimal', () => {
    assert.equal(formatVndCompact(104_000_000), '104Tr')
  })
})

describe('percentages and deltas', () => {
  it('formats a percentage with a Vietnamese decimal comma', () => {
    assert.equal(formatPercent(72), '72%')
    assert.equal(formatPercent(72.36, 1), '72,4%')
  })

  it('signs a positive delta and leaves a negative one alone', () => {
    assert.equal(formatDeltaPp(2), '+2 pp')
    assert.equal(formatDeltaPp(-1.4, 1), '-1,4 pp')
    assert.equal(formatDeltaPercent(14), '+14%')
    assert.equal(formatDeltaPercent(-17), '-17%')
  })

  it('does not sign zero', () => {
    assert.equal(formatDeltaPercent(0), '0%')
  })
})

describe('formatNumber', () => {
  it('groups thousands', () => {
    assert.match(formatNumber(12_345), /12\.345/)
  })
})

describe('day arithmetic', () => {
  it('adds and subtracts days across a month boundary', () => {
    assert.equal(addDays('2026-11-30', 1), '2026-12-01')
    assert.equal(addDays('2026-01-01', -1), '2025-12-31')
  })

  it('handles a leap day', () => {
    assert.equal(addDays('2028-02-28', 1), '2028-02-29')
    assert.equal(addDays('2028-02-29', 1), '2028-03-01')
  })

  it('counts nights as the half-open span', () => {
    assert.equal(nightsBetween('2026-11-12', '2026-11-14'), 2)
    assert.equal(nightsBetween('2026-11-12', '2026-11-12'), 0)
  })

  it('round-trips a day string through a Date without drifting', () => {
    // The whole point of anchoring at UTC midnight: no timezone can shift it.
    for (const day of ['2026-01-01', '2026-06-15', '2026-12-31']) {
      assert.equal(toDayString(parseDay(day)), day)
    }
  })
})

describe('day labels', () => {
  it('formats a full and a short date', () => {
    assert.equal(formatDay('2026-11-11'), '11 Nov 2026')
    assert.equal(formatDayShort('2026-11-11'), '11 Nov')
  })

  it('names the weekday of a known date', () => {
    // 11 Nov 2026 is a Wednesday.
    assert.equal(weekdayShort('2026-11-11'), 'Wed')
  })

  it('omits the time when none is given', () => {
    const label = relativeDayLabel('2026-11-11')
    assert.ok(!label.endsWith(', '), `"${label}" has a dangling separator`)
  })
})
