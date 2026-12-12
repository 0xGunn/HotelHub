import { cn } from '@/lib/cn'

export interface SegmentedOption<T extends string> {
  value: T
  label: string
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  /** Describes the group for screen readers, e.g. "Reporting period". */
  label: string
  className?: string
  size?: 'sm' | 'md'
}

/**
 * Tab-style switch used for the Today / This Week / This Month filter.
 * Implemented with `role="tablist"` so arrow keys and screen readers work.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
  size = 'md',
}: SegmentedControlProps<T>) {
  const move = (direction: 1 | -1) => {
    const index = options.findIndex((option) => option.value === value)
    const next = options[(index + direction + options.length) % options.length]
    onChange(next.value)
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        'inline-flex items-center gap-1 rounded-xl border border-hairline bg-surface-soft p-1',
        className,
      )}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight') {
          event.preventDefault()
          move(1)
        } else if (event.key === 'ArrowLeft') {
          event.preventDefault()
          move(-1)
        }
      }}
    >
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            role="tab"
            type="button"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(option.value)}
            className={cn(
              'rounded-[10px] font-semibold transition-all duration-150',
              size === 'sm' ? 'h-8 px-3 text-xs' : 'h-9 px-4 text-[13px]',
              active
                ? 'bg-gradient-to-b from-brand to-brand-strong text-white shadow-[0_4px_12px_rgba(84,90,249,0.3)]'
                : 'text-muted hover:bg-surface hover:text-ink',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
