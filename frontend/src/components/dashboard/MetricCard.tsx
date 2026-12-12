import type { LucideIcon } from 'lucide-react'
import { MoreHorizontal } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/cn'
import { DeltaBadge } from '@/components/ui/Badge'

export type MetricTone = 'brand' | 'green' | 'orange' | 'violet'

const TONE_ICON: Record<MetricTone, string> = {
  brand: 'from-[#6A6FFF] to-[#4A46F0]',
  green: 'from-[#34D399] to-[#0E9F6E]',
  orange: 'from-[#FBB040] to-[#F59E0B]',
  violet: 'from-[#8B7BFF] to-[#5B4BE0]',
}

const TONE_ARC: Record<MetricTone, { stroke: string; track: string }> = {
  brand: { stroke: '#4F46E5', track: '#E4E3FB' },
  green: { stroke: '#10B981', track: '#DCF2E8' },
  orange: { stroke: '#F59E0B', track: '#F2E6D8' },
  violet: { stroke: '#6D5BF0', track: '#E6E2FB' },
}

export interface MetricCardProps {
  label: string
  icon: LucideIcon
  tone: MetricTone
  /** Already formatted for display — e.g. `87%`, `24`. */
  value: string
  /** The same measure one period earlier, e.g. `from 85%`. */
  previousLabel: string
  /** e.g. `vs last week`. */
  comparisonLabel: string
  /** Inline signed change next to the comparison label, e.g. `+2 pp`. */
  deltaLabel: string
  /** Raw change driving the pill's arrow and colour. */
  delta: number
  deltaKind?: 'percent' | 'pp' | 'absolute'
  higherIsBetter?: boolean
  /** Gauge fill, 0–1. */
  progress: number
  /** Where the "more" button goes — the screen that explains this number. */
  to: string
  moreLabel: string
}

export function MetricCard({
  label,
  icon: Icon,
  tone,
  value,
  previousLabel,
  comparisonLabel,
  deltaLabel,
  delta,
  deltaKind = 'percent',
  higherIsBetter = true,
  progress,
  to,
  moreLabel,
}: MetricCardProps) {
  const good = delta === 0 ? null : delta > 0 === higherIsBetter

  return (
    <article className="hh-card relative min-h-[148px] justify-between overflow-hidden p-5 transition-shadow duration-200 hover:shadow-[0_8px_26px_rgba(39,42,90,0.09)]">
      <div className="pointer-events-none opacity-25"><Gauge tone={tone} progress={progress} /></div>

      <header className="relative flex items-center gap-2.5">
        <span
          aria-hidden
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-gradient-to-br text-white shadow-[0_6px_14px_rgba(39,42,90,0.16)]',
            TONE_ICON[tone],
          )}
        >
          <Icon className="size-5" strokeWidth={2.1} />
        </span>
        <h3 className="min-w-0 flex-1 truncate text-[14.5px] font-semibold tracking-[-0.01em] text-ink">
          {label}
        </h3>
        <Link
          to={to}
          aria-label={moreLabel}
          title={moreLabel}
          className="flex size-7 shrink-0 items-center justify-center rounded-[9px] bg-surface-soft text-muted transition-colors hover:bg-brand-soft hover:text-brand-strong"
        >
          <MoreHorizontal className="size-3.5" aria-hidden />
        </Link>
      </header>

      <div className="relative mt-3.5 flex items-baseline gap-1.5">
        <p className="text-[32px] font-extrabold leading-none tracking-[-0.03em] text-ink">
          {value}
        </p>
        <p className="truncate text-[13px] font-medium text-muted">{previousLabel}</p>
      </div>

      <footer className="relative mt-3.5 flex items-center justify-between gap-1.5">
        <p className="truncate text-[11.5px] font-medium text-muted">
          {comparisonLabel}:{' '}
          <span
            className={cn(
              'font-bold',
              good === null ? 'text-ink' : good ? 'text-ok' : 'text-danger',
            )}
          >
            {deltaLabel}
          </span>
        </p>
        {/* Opaque backing: the gauge sweeps through this corner behind it. */}
        <span className="shrink-0 rounded-full bg-surface">
          <DeltaBadge
            value={delta}
            kind={deltaKind}
            higherIsBetter={higherIsBetter}
            digits={0}
          />
        </span>
      </footer>
    </article>
  )
}

/**
 * Quarter-circle gauge anchored to the bottom-right corner, sweeping from
 * 6 o'clock up to 3 o'clock. The card clips it, which is what gives the
 * reference its oversized-arc look.
 */
function Gauge({ tone, progress }: { tone: MetricTone; progress: number }) {
  const { stroke, track } = TONE_ARC[tone]
  const clamped = Math.min(Math.max(progress, 0), 1)

  // Geometry chosen so the knob tracks the very right edge of the card — clear
  // of the delta pill — while the arc's foot stays left of the footer text.
  const width = 150
  const height = 112
  const R = 84
  const cx = width - R - 13
  const cy = height - R

  const point = (degrees: number) => {
    const radians = (degrees * Math.PI) / 180
    return [cx + R * Math.cos(radians), cy + R * Math.sin(radians)] as const
  }

  const [startX, startY] = point(90)
  const [trackX, trackY] = point(0)
  const endAngle = 90 * (1 - clamped)
  const [endX, endY] = point(endAngle)

  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      className="pointer-events-none absolute bottom-0 right-0"
    >
      <path
        d={`M ${startX} ${startY} A ${R} ${R} 0 0 0 ${trackX} ${trackY}`}
        fill="none"
        stroke={track}
        strokeWidth="11"
        strokeLinecap="round"
      />
      {clamped > 0.01 && (
        <>
          <path
            d={`M ${startX} ${startY} A ${R} ${R} 0 0 0 ${endX} ${endY}`}
            fill="none"
            stroke={stroke}
            strokeWidth="11"
            strokeLinecap="round"
          />
          <circle cx={endX} cy={endY} r="9" fill={stroke} stroke="#fff" strokeWidth="2.5" />
        </>
      )}
    </svg>
  )
}
