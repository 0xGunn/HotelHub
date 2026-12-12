import type { ReactNode } from 'react'

export interface PageHeaderProps {
  title: string
  /** One line explaining what this screen is for and how its numbers are defined. */
  description: string
  actions?: ReactNode
}

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-[20px] font-extrabold tracking-[-0.02em] text-ink">{title}</h2>
        <p className="mt-1 max-w-2xl text-[12.5px] leading-5 text-muted">{description}</p>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export interface StatTileProps {
  label: string
  value: string
  hint?: string
}

/** Compact figure used above the tables on the secondary screens. */
export function StatTile({ label, value, hint }: StatTileProps) {
  return (
    <div className="hh-card px-4 py-3.5">
      <p className="text-[11.5px] font-medium text-muted">{label}</p>
      <p className="mt-1 text-[22px] font-extrabold leading-none tracking-[-0.02em] text-ink">
        {value}
      </p>
      {hint && <p className="mt-1.5 text-[11px] leading-4 text-muted">{hint}</p>}
    </div>
  )
}
