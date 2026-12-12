import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/cn'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'subtle'
type Size = 'sm' | 'md' | 'lg'

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-[#545AF9] text-white shadow-[0_6px_16px_rgba(84,90,249,0.32)] hover:bg-[#464CE5] hover:shadow-[0_8px_20px_rgba(84,90,249,0.4)] active:translate-y-px',
  secondary:
    'bg-surface text-ink border border-hairline hover:border-brand/40 hover:bg-brand-softer active:translate-y-px',
  ghost: 'text-muted hover:bg-surface-soft hover:text-ink',
  danger:
    'bg-danger text-white shadow-[0_6px_16px_rgba(239,68,68,0.28)] hover:brightness-95 active:translate-y-px',
  subtle: 'bg-brand-soft text-brand-strong hover:bg-brand-soft/70 active:translate-y-px',
}

const SIZES: Record<Size, string> = {
  sm: 'h-9 px-3 text-[13px] gap-1.5 rounded-[10px]',
  md: 'h-10 px-4 text-sm gap-2 rounded-xl',
  lg: 'h-11 px-5 text-sm gap-2 rounded-xl',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
  icon?: ReactNode
  iconRight?: ReactNode
}

export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  icon,
  iconRight,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        'inline-flex select-none items-center justify-center whitespace-nowrap font-semibold transition-all duration-150',
        'disabled:pointer-events-none disabled:opacity-55',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
      {iconRight}
    </button>
  )
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Required: these buttons have no visible text. */
  label: string
  badge?: boolean
}

export function IconButton({ label, badge, className, children, ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        'relative inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-hairline bg-surface text-muted',
        'transition-colors duration-150 hover:border-brand/40 hover:bg-brand-softer hover:text-brand-strong',
        className,
      )}
      {...rest}
    >
      {children}
      {badge && (
        <span
          className="absolute right-2 top-2 size-2 rounded-full bg-danger ring-2 ring-surface"
          aria-hidden
        />
      )}
    </button>
  )
}
