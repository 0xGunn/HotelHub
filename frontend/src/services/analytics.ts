/**
 * Analytics queries, and the URLs of the server-rendered artefacts.
 *
 * The two charts and the CSV are produced by Matplotlib and Pandas on the
 * backend. They are not fetched as JSON — the PNG goes straight into an
 * `<img>` and the CSV into a download link — so this module exposes their URLs
 * rather than their contents.
 */

import { useQuery } from '@tanstack/react-query'
import { api, apiUrl, toQuery } from './api'
import { queryKeys } from './queryKeys'
import type { AnalyticsSummaryDto } from './dto'

export function useAnalyticsSummary(from: string, to: string) {
  return useQuery({
    queryKey: queryKeys.analytics.summary(from, to),
    enabled: Boolean(from && to && from <= to),
    queryFn: ({ signal }) =>
      api.get<AnalyticsSummaryDto>(`/analytics/summary${toQuery({ from, to })}`, signal),
  })
}

export interface AnalyticsArtefacts {
  occupancyChart: string
  revenueChart: string
  exportCsv: string
}

/**
 * URLs for the current window.
 *
 * The range is part of the query string, so the browser treats a new range as
 * a new image and will not serve a stale chart from cache.
 */
export function analyticsArtefacts(from: string, to: string): AnalyticsArtefacts {
  return {
    occupancyChart: apiUrl('/analytics/occupancy-chart.png', { from, to }),
    revenueChart: apiUrl('/analytics/revenue-chart.png', { from, to }),
    exportCsv: apiUrl('/analytics/export.csv', { from, to }),
  }
}
