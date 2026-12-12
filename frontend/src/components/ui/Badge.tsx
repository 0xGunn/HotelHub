import type { ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { cn } from '@/lib/cn'
import { formatDeltaPercent, formatDeltaPp } from '@/lib/currency'
import type { HousekeepingStatus, ReservationStatus } from '@/types'

type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info'

const TONES: Record<Tone, string> = {
  neutral: 'bg-surface-soft text-muted border-hairline',
  brand: 'bg-brand-soft text-brand-strong border-brand/15',
  success: 'bg-ok/10 text-ok border-ok/15',
  warning: 'bg-warn/10 text-[#B45309] border-warn/20',
  danger: 'bg-danger/10 text-danger border-danger/15',
  info: 'bg-[#E0F2FE] text-[#0369A1] border-[#0369A1]/15',
}

export interface BadgeProps {
  tone?: Tone
  children: ReactNode
  className?: string
  icon?: ReactNode
}

export function Badge({ tone = 'neutral', children, className, icon }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none',
        TONES[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  )
}

export interface DeltaBadgeProps {
  /** Raw change. Interpreted as percentage points or percent by `kind`. */
  value: number
  kind?: 'percent' | 'pp' | 'absolute'
  /** When false, a drop is the good outcome (e.g. rooms left unsold). */
  higherIsBetter?: boolean
  digits?: number
  className?: string
}

/** A signed change pill. The arrow follows the sign; the colour follows intent. */
export function DeltaBadge({
  value,
  kind = 'percent',
  higherIsBetter = true,
  digits = 1,
  className,
}: DeltaBadgeProps) {
  const flat = Math.abs(value) < 0.05
  const positive = value > 0
  const good = positive === higherIsBetter

  const label = flat
    ? kind === 'pp'
      ? '0 pp'
      : '0%'
    : kind === 'pp'
      ? formatDeltaPp(value, digits)
      : kind === 'absolute'
        ? `${positive ? '+' : ''}${value.toFixed(digits).replace('.', ',')}`
        : formatDeltaPercent(value, digits)

  const Icon = flat ? Minus : positive ? ArrowUpRight : ArrowDownRight

  return (
    <Badge
      tone={flat ? 'neutral' : good ? 'success' : 'danger'}
      className={className}
      icon={<Icon className="size-3" aria-hidden />}
    >
      {label}
    </Badge>
  )
}

const RESERVATION_TONES: Record<ReservationStatus, { tone: Tone; label: string }> = {
  pending: { tone: 'warning', label: 'Pending' },
  confirmed: { tone: 'brand', label: 'Confirmed' },
  checked_in: { tone: 'success', label: 'Checked in' },
  checked_out: { tone: 'neutral', label: 'Checked out' },
  cancelled: { tone: 'danger', label: 'Cancelled' },
}

export function ReservationStatusBadge({ status }: { status: ReservationStatus }) {
  const { tone, label } = RESERVATION_TONES[status]
  return <Badge tone={tone}>{label}</Badge>
}

const HOUSEKEEPING_TONES: Record<HousekeepingStatus, { tone: Tone; label: string }> = {
  clean: { tone: 'success', label: 'Clean' },
  dirty: { tone: 'warning', label: 'Dirty' },
  cleaning: { tone: 'info', label: 'Cleaning' },
  maintenance: { tone: 'danger', label: 'Maintenance' },
}

export function HousekeepingBadge({ status }: { status: HousekeepingStatus }) {
  const { tone, label } = HOUSEKEEPING_TONES[status]
  return <Badge tone={tone}>{label}</Badge>
}
