import type { LucideIcon } from 'lucide-react'
import { Clock3, Star, Users } from 'lucide-react'
import { DeltaBadge } from '@/components/ui/Badge'
import { ListSkeleton } from '@/components/ui/Skeleton'
import type { GuestInsight } from '@/types'

const ICONS: Record<GuestInsight['icon'], LucideIcon> = {
  repeat: Users,
  stay: Clock3,
  satisfaction: Star,
}

export interface GuestInsightsProps {
  insights: readonly GuestInsight[]
  comparisonLabel: string
  loading?: boolean
}

export function GuestInsights({ insights, comparisonLabel, loading = false }: GuestInsightsProps) {
  if (loading) return <ListSkeleton rows={3} />

  return (
    <ul className="divide-y divide-hairline/70">
      {insights.map((insight) => {
        const Icon = ICONS[insight.icon]
        return (
          <li key={insight.key} className="flex items-start gap-3 py-3.5 first:pt-0 last:pb-0">
            <span
              aria-hidden
              className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-strong"
            >
              <Icon className="size-[18px]" strokeWidth={2.1} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-bold leading-5 text-ink">{insight.title}</p>
              <p className="mt-0.5 text-[12px] leading-5 text-muted">{insight.description}</p>
              <div className="mt-1.5 flex items-center gap-2">
                <DeltaBadge
                  value={insight.delta}
                  kind={insight.deltaKind}
                  digits={insight.deltaKind === 'absolute' ? 1 : 1}
                />
                <span className="text-[11px] text-muted">{comparisonLabel}</span>
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
