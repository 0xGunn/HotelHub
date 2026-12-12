import type { SelectHTMLAttributes } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/cn'

export interface SelectOption {
  value: string
  label: string
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  options: readonly SelectOption[]
  /** Required for assistive tech — rendered visually only when `showLabel`. */
  label: string
  showLabel?: boolean
  size?: 'sm' | 'md'
  wrapperClassName?: string
}

/**
 * A native `<select>` with the app's styling. Native is deliberate: it gives
 * keyboard support, type-ahead and mobile pickers for free.
 */
export function Select({
  options,
  label,
  showLabel = false,
  size = 'md',
  className,
  wrapperClassName,
  ...rest
}: SelectProps) {
  return (
    <label className={cn('block', wrapperClassName)}>
      <span className={showLabel ? 'mb-1.5 block text-xs font-medium text-muted' : 'sr-only'}>
        {label}
      </span>
      <span className="relative block">
        <select
          className={cn(
            'w-full cursor-pointer appearance-none rounded-xl border border-hairline bg-surface pl-3 pr-9 font-semibold text-ink',
            'transition-colors duration-150 hover:border-brand/40 focus:border-brand/60',
            size === 'sm' ? 'h-9 text-[13px]' : 'h-10 text-sm',
            className,
          )}
          {...rest}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted"
          aria-hidden
        />
      </span>
    </label>
  )
}
