/** Payment queries — money actually received. */

import { useQuery } from '@tanstack/react-query'
import { api, toQuery, type PageResponse } from './api'
import { queryKeys } from './queryKeys'
import { toPayment, type PaymentDto, type RevenueTotalsDto } from './dto'
import type { Payment } from '@/types'

export interface PaymentFilters {
  from?: string
  to?: string
  method?: Payment['method'] | 'all'
  search?: string
  page?: number
  pageSize?: number
}

function queryFor(filters: PaymentFilters) {
  return {
    from: filters.from,
    to: filters.to,
    method: filters.method && filters.method !== 'all' ? filters.method : undefined,
    search: filters.search,
  }
}

export function usePayments(filters: PaymentFilters = {}) {
  return useQuery({
    queryKey: queryKeys.payments.list(filters),
    queryFn: async ({ signal }) => {
      const page = await api.get<PageResponse<PaymentDto>>(
        `/payments${toQuery({
          ...queryFor(filters),
          page: filters.page ?? 1,
          page_size: filters.pageSize ?? 10,
        })}`,
        signal,
      )
      return {
        items: page.items.map(toPayment),
        total: page.total,
        page: page.page,
        pageSize: page.page_size,
      }
    },
  })
}

export function usePaymentTotals(filters: PaymentFilters = {}) {
  return useQuery({
    queryKey: queryKeys.payments.totals({ from: filters.from, to: filters.to }),
    queryFn: ({ signal }) =>
      api.get<RevenueTotalsDto>(
        `/payments/totals${toQuery({ from: filters.from, to: filters.to })}`,
        signal,
      ),
  })
}

/**
 * Every settled payment in the window, for the by-room-type chart.
 *
 * The chart needs the whole window rather than the current table page, so this
 * asks for a large page explicitly instead of silently charting ten rows.
 */
export function useAllPaymentsInWindow(from: string, to: string) {
  return useQuery({
    queryKey: queryKeys.payments.list({ from, to, all: true }),
    queryFn: async ({ signal }) => {
      const page = await api.get<PageResponse<PaymentDto>>(
        `/payments${toQuery({ from, to, page: 1, page_size: 200 })}`,
        signal,
      )
      return page.items.map(toPayment)
    },
  })
}
