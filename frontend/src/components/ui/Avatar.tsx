import { cn } from '@/lib/cn'
import type { RoomTypeName } from '@/types'
import { BedDouble, BedSingle, Crown, Sparkles } from 'lucide-react'

/** Deterministic tint per name, so a given guest always gets the same colour. */
const TINTS = [
  'bg-[#EEEDFF] text-[#4F46E5]',
  'bg-[#E6F7F0] text-[#0E9F6E]',
  'bg-[#FFF2E0] text-[#B45309]',
  'bg-[#FDE8F3] text-[#BE185D]',
  'bg-[#E0F2FE] text-[#0369A1]',
  'bg-[#F0EBFF] text-[#6D28D9]',
]

function hash(value: string): number {
  let total = 0
  for (let i = 0; i < value.length; i += 1) total = (total * 31 + value.charCodeAt(i)) >>> 0
  return total
}

/** First letters of the first and last word: `Nguyễn Minh Anh` -> `NA`. */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/)
  if (parts.length === 0) return '?'
  const first = parts[0][0] ?? ''
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? '') : ''
  return (first + last).toUpperCase()
}

export interface AvatarProps {
  name: string
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const AVATAR_SIZES = {
  sm: 'size-8 text-[11px]',
  md: 'size-9 text-xs',
  lg: 'size-10 text-[13px]',
} as const

export function Avatar({ name, size = 'md', className }: AvatarProps) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center rounded-full font-bold',
        TINTS[hash(name) % TINTS.length],
        AVATAR_SIZES[size],
        className,
      )}
    >
      {initialsOf(name)}
    </span>
  )
}

const ROOM_STYLES: Record<RoomTypeName, { className: string; icon: typeof BedDouble }> = {
  Standard: { className: 'from-[#E4E8FF] to-[#CFD6FF] text-[#4356C9]', icon: BedSingle },
  Deluxe: { className: 'from-[#EDEBFF] to-[#D8D3FF] text-[#5B4BD6]', icon: BedDouble },
  Executive: { className: 'from-[#FFEFD9] to-[#FFDCB0] text-[#B45309]', icon: Sparkles },
  Suite: { className: 'from-[#E6F7F0] to-[#C6EEDE] text-[#0E9F6E]', icon: Crown },
}

/**
 * Stand-in for a room photo. A tinted tile keeps the layout of the reference
 * without shipping stock imagery we have no licence for.
 */
export function RoomThumb({
  roomType,
  className,
}: {
  roomType: RoomTypeName
  className?: string
}) {
  const { className: tint, icon: Icon } = ROOM_STYLES[roomType]
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br',
        tint,
        className,
      )}
    >
      <Icon className="size-5" />
    </span>
  )
}
