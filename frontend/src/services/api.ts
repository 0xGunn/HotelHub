/**
 * HTTP client for the HotelHub API.
 *
 * One place owns the base URL, query-string building, JSON parsing and error
 * shaping, so every call site deals with the same `ApiError` rather than a raw
 * `Response`.
 */

// `import.meta.env` only exists inside a Vite bundle. The optional access
// keeps this module importable from the Node test runner, where it is not
// defined — the tests exercise the mappers and query building, not fetching.
const BASE_URL = (import.meta.env?.VITE_API_BASE_URL ?? '/api/v1').replace(/\/$/, '')

/** The error envelope every handled failure returns (see `app/main.py`). */
export interface ApiErrorBody {
  error_code: string
  detail: string
  context?: Record<string, unknown>
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly context: Record<string, unknown>

  constructor(status: number, code: string, detail: string, context: Record<string, unknown> = {}) {
    super(detail)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.context = context
  }

  /** A double booking: the room is already held for those dates. */
  get isConflict(): boolean {
    return this.status === 409
  }

  /** A business rule refused the request — bad dates, closed room, bad transition. */
  get isValidation(): boolean {
    return this.status === 422
  }

  get isNotFound(): boolean {
    return this.status === 404
  }

  /** The API could not be reached at all, rather than refusing the request. */
  get isOffline(): boolean {
    return this.status === 0
  }
}

export type QueryValue = string | number | boolean | null | undefined

/** Build a query string, dropping empty values so filters stay optional. */
export function toQuery(params: Record<string, QueryValue> = {}): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    search.set(key, String(value))
  }
  const query = search.toString()
  return query ? `?${query}` : ''
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
}

async function parseError(response: Response): Promise<ApiError> {
  let body: Partial<ApiErrorBody> = {}
  try {
    body = (await response.json()) as ApiErrorBody
  } catch {
    // Not every failure has a JSON body — a proxy 502, for instance.
  }

  // FastAPI's own request-validation errors use `detail` as an array of issues.
  const detail = Array.isArray(body.detail)
    ? (body.detail as { msg?: string }[]).map((issue) => issue.msg ?? '').join('; ')
    : body.detail

  return new ApiError(
    response.status,
    body.error_code ?? `http_${response.status}`,
    detail || `Request failed with status ${response.status}.`,
    body.context ?? {},
  )
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, signal } = options

  let response: Response
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      credentials: 'include',
      method,
      signal,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch (error) {
    // An abort is the caller's own doing; let it propagate untouched so
    // TanStack Query can tell a cancellation from a real failure.
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError(
      0,
      'network_error',
      'Could not reach the HotelHub API. Is the backend running on port 8000?',
    )
  }

  if (response.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('hotelhub:unauthorized'))
  if (!response.ok) throw await parseError(response)
  if (response.status === 204) return undefined as T

  return (await response.json()) as T
}

export const api = {
  get: <T>(path: string, signal?: AbortSignal) => request<T>(path, { signal }),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body }),
}

/**
 * Absolute URL for a binary endpoint — a Matplotlib PNG or the CSV export.
 * These are handed to `<img src>` or a download link rather than fetched.
 */
export function apiUrl(path: string, params: Record<string, QueryValue> = {}): string {
  return `${BASE_URL}${path}${toQuery(params)}`
}

/** A page of results, matching `app/schemas/common.py`. */
export interface PageResponse<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}
