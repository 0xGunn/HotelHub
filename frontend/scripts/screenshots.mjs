import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const OUT = process.argv[2]
const BASE = process.env.HH_BASE ?? 'http://localhost:5173'
mkdirSync(OUT, { recursive: true })

const shots = [
  { name: 'dashboard-1920', path: '/dashboard', width: 1920, height: 1080 },
  { name: 'dashboard-1440', path: '/dashboard', width: 1440, height: 1000 },
  { name: 'dashboard-1280', path: '/dashboard', width: 1280, height: 900 },
  { name: 'dashboard-1024', path: '/dashboard', width: 1024, height: 900 },
  { name: 'dashboard-390', path: '/dashboard', width: 390, height: 1400 },
  { name: 'rooms-1440', path: '/rooms', width: 1440, height: 1000 },
  { name: 'reservations-1440', path: '/reservations', width: 1440, height: 1000 },
  { name: 'guests-1440', path: '/guests', width: 1440, height: 1000 },
  { name: 'analytics-1440', path: '/analytics', width: 1440, height: 1100 },
  { name: 'revenue-1440', path: '/revenue', width: 1440, height: 1000 },
  { name: 'housekeeping-1440', path: '/housekeeping', width: 1440, height: 1000 },
]

const browser = await chromium.launch()
const errors = []

for (const shot of shots) {
  const context = await browser.newContext({
    viewport: { width: shot.width, height: shot.height },
    deviceScaleFactor: 2,
  })
  const page = await context.newPage()
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`[${shot.name}] console: ${msg.text()}`)
  })
  page.on('pageerror', (err) => errors.push(`[${shot.name}] pageerror: ${err.message}`))

  await page.goto(`${BASE}${shot.path}`, { waitUntil: 'networkidle' })
  // The store fakes a 500ms first load; wait past the skeletons.
  await page.waitForTimeout(1200)

  // Horizontal overflow check — the brief forbids sideways scrolling.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  if (overflow > 1) errors.push(`[${shot.name}] horizontal overflow: ${overflow}px`)

  await page.screenshot({ path: `${OUT}/${shot.name}.png`, fullPage: false })
  await context.close()
}

await browser.close()

if (errors.length) {
  console.log('ISSUES:')
  for (const line of errors) console.log(' -', line)
} else {
  console.log('No console errors, page errors, or horizontal overflow.')
}
