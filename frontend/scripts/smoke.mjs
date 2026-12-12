/**
 * End-to-end smoke test of the reservation flow (GUIDE.md §10, Flow A).
 *
 * Drives the real UI in Chromium: creates a guest and a booking, confirms it,
 * then proves the room really is held — it disappears from availability for
 * the booked dates but is still offered from its check-out day onwards.
 *
 *   node scripts/smoke.mjs            # against http://localhost:4173
 *   HH_BASE=http://localhost:5173 node scripts/smoke.mjs
 */
import { chromium } from 'playwright'

const BASE = process.env.HH_BASE ?? 'http://localhost:4173'
const steps = []
let failures = 0

function check(name, condition, detail = '') {
  steps.push({ name, ok: Boolean(condition), detail })
  if (!condition) failures += 1
}

/** `YYYY-MM-DD`, `offset` days from today. */
function day(offset) {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  return date.toISOString().slice(0, 10)
}

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
const pageErrors = []
page.on('pageerror', (error) => pageErrors.push(error.message))

try {
  const checkIn = day(9)
  const checkOut = day(11)
  const spanEnd = day(13)
  const guestName = `Smoke Test ${Date.now()}`

  await page.goto(`${BASE}/reservations`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)

  // ---- Create a pending booking for a brand new guest --------------------
  await page.getByRole('button', { name: 'New Reservation' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.waitFor({ state: 'visible' })
  check('reservation dialog opens', await dialog.isVisible())

  await dialog.getByRole('button', { name: 'New guest' }).click()
  await dialog.getByLabel('Full name').fill(guestName)

  // Pick a room that is free across the whole [checkIn, spanEnd) span, then
  // book only its first half. That way the adjacency assertion below cannot be
  // spoiled by some other booking in the seed data.
  await dialog.getByLabel('Check-in').fill(checkIn)
  await dialog.getByLabel('Check-out').fill(spanEnd)
  await page.waitForTimeout(300)

  const firstOption = dialog.getByRole('button', { name: /^Room \d+/ }).first()
  const roomNumber = (await firstOption.innerText()).split('\n')[0].trim().replace('Room ', '')
  check('availability list offers a room', /^\d+$/.test(roomNumber), `room ${roomNumber}`)

  const roomPattern = new RegExp(`^Room ${roomNumber}\\b`)
  await dialog.getByLabel('Check-out').fill(checkOut)
  await page.waitForTimeout(300)
  await dialog.getByRole('button', { name: roomPattern }).click()

  const total = await dialog.getByText(/₫/).last().innerText()
  check('folio total is shown in VND', total.includes('₫'), total)

  await dialog.getByRole('button', { name: 'Create reservation' }).click()
  await page.waitForTimeout(600)

  const inlineError = await dialog.getByRole('alert').count()
  const errorText = inlineError ? await dialog.getByRole('alert').innerText() : ''
  check(
    'booking created as pending',
    (await page.getByText(/Reservation HH-\d+ created/).count()) > 0,
    errorText,
  )

  // ---- Confirm it --------------------------------------------------------
  await page.locator('#main').getByLabel('Search').fill(guestName)
  await page.waitForTimeout(300)
  const row = page.getByRole('row').filter({ hasText: guestName })
  check('new booking appears in the table', (await row.count()) === 1)
  check('new booking starts pending', await row.getByText('Pending').isVisible())

  await row.getByRole('button', { name: 'Confirm' }).click()
  await page.waitForTimeout(400)
  check('confirming succeeds', await page.getByText('Reservation confirmed').isVisible())
  check('status becomes confirmed', await row.getByText('Confirmed').isVisible())

  // ---- The room must now be held for exactly those dates -----------------
  await page.getByRole('button', { name: 'New Reservation' }).click()
  const second = page.getByRole('dialog')
  await second.waitFor({ state: 'visible' })
  await second.getByLabel('Check-in').fill(checkIn)
  await second.getByLabel('Check-out').fill(checkOut)
  await page.waitForTimeout(300)
  check(
    'confirmed room is withdrawn from availability',
    (await second.getByRole('button', { name: roomPattern }).count()) === 0,
    `room ${roomNumber}`,
  )

  // Touching check-out / check-in days do not clash (T02).
  await second.getByLabel('Check-in').fill(checkOut)
  await second.getByLabel('Check-out').fill(spanEnd)
  await page.waitForTimeout(300)
  check(
    'same room is bookable from the check-out day',
    (await second.getByRole('button', { name: roomPattern }).count()) === 1,
    `room ${roomNumber}`,
  )

  // ---- Invalid dates are refused (T04) -----------------------------------
  await second.getByLabel('Check-out').fill(checkOut)
  await page.waitForTimeout(250)
  check(
    'equal check-in and check-out is rejected',
    (await second.getByText('Must be after check-in').count()) > 0,
  )

  await second.getByRole('button', { name: 'Cancel' }).click()

  // ---- Every reporting period renders (T09 / T10) ------------------------
  await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)
  const readings = []
  for (const period of ['Today', 'This Week', 'This Month']) {
    await page.getByRole('tab', { name: period }).click()
    await page.waitForTimeout(500)
    const occupancy = await page.locator('article').first().locator('p').nth(1).innerText()
    const points = await page.locator('.recharts-dot').count()
    readings.push(`${period}=${occupancy}/${points}pts`)
    check(`${period} renders KPIs and a chart`, /%$/.test(occupancy) && points > 0, occupancy)
  }
  check('periods produce different readings', new Set(readings).size > 1, readings.join(' '))

  check('no uncaught page errors', pageErrors.length === 0, pageErrors.join(' | '))
} catch (error) {
  check('smoke run completed', false, error.message)
} finally {
  await browser.close()
}

for (const step of steps) {
  console.log(`${step.ok ? 'PASS' : 'FAIL'}  ${step.name}${step.detail ? ` — ${step.detail}` : ''}`)
}
console.log(`\n${steps.length - failures}/${steps.length} checks passed`)
process.exit(failures === 0 ? 0 : 1)
