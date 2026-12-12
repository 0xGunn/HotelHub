import { QueryClient } from '@tanstack/react-query'
import { ApiError } from './api'

/**
 * Shared cache configuration.
 *
 * The defaults are tuned for a back-office screen that one operator watches:
 * data is reused briefly, refetching on every window focus would be noise, and
 * a request the server has *refused* must never be retried — retrying a 409 or
 * a 422 cannot change the answer and only delays the error reaching the user.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => {
          if (error instanceof ApiError) {
            // 4xx is a verdict, not a hiccup.
            if (error.status >= 400 && error.status < 500) return false
            // The backend being down is worth one quiet retry.
            if (error.isOffline) return failureCount < 1
          }
          return failureCount < 2
        },
      },
      mutations: {
        retry: false,
      },
    },
  })
}

/** A message safe to show the user, whatever went wrong. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return 'Something went wrong.'
}
