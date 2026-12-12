import { useAuth } from '@/services/auth'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Bell, CornerDownLeft, LogOut, Menu, Moon, Sun, Search, SlidersHorizontal, UserRound } from 'lucide-react'
import { cn } from '@/lib/cn'
import { IconButton } from '@/components/ui/Button'
import { Avatar, RoomThumb } from '@/components/ui/Avatar'
import { useGlobalSearch, type SearchHit } from '@/services/search'
import { useNotifications } from '@/services/notifications'

export interface TopbarProps {
  onOpenMobileNav: () => void
}

export function Topbar({ onOpenMobileNav }: TopbarProps) {
  const { logout } = useAuth()
  const [logoutError, setLogoutError] = useState('')
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))

  const toggleTheme = () => {
    const next = !dark
    document.documentElement.classList.toggle('dark', next)
    setDark(next)
    try {
      localStorage.setItem('hotelhub:theme', next ? 'dark' : 'light')
    } catch {
      // Theme switching works even when browser storage is unavailable.
    }
  }

  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const location = useLocation()
  const search = useGlobalSearch(query)
  const hits = search.data ?? []

  // Close the results popover on an outside click.
  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [])

  // "/" focuses search, the way most dashboards behave.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA'
      if (event.key === '/' && !typing) {
        event.preventDefault()
        inputRef.current?.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  const go = (hit: SearchHit) => {
    setOpen(false)
    setQuery('')
    navigate(hit.to)
  }

  return (
    <header className="sticky top-0 z-20 flex h-[74px] shrink-0 items-center gap-3 border-b border-hairline bg-surface/95 px-4 backdrop-blur sm:px-6">
      <button
        type="button"
        onClick={onOpenMobileNav}
        aria-label="Open navigation"
        className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-hairline text-muted transition-colors hover:bg-surface-soft hover:text-ink lg:hidden"
      >
        <Menu className="size-[18px]" aria-hidden />
      </button>

      <h1 className="min-w-0 flex-1 truncate text-[18px] font-extrabold tracking-[-0.02em] text-ink sm:text-[21px] xl:text-[26px]">
        <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">HotelHub workspace</span>
        <span className="block text-[18px] font-semibold tracking-tight text-ink">
          {({ dashboard: 'Overview', analytics: 'Analytics', rooms: 'Room inventory', reservations: 'Reservations', guests: 'Guest directory', revenue: 'Revenue', housekeeping: 'Housekeeping', settings: 'Settings' } as Record<string, string>)[location.pathname.split('/')[1]] ?? 'Workspace'}
        </span>
      </h1>

      <div ref={containerRef} className="relative hidden md:block">
        <label className="relative block">
          <span className="sr-only">Search guests, reservations, or rooms</span>
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <input
            ref={inputRef}
            type="search"
            value={query}
            placeholder="Search guests, reservations, or rooms..."
            onChange={(event) => {
              setQuery(event.target.value)
              setActiveIndex(0)
              setOpen(true)
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault()
                setActiveIndex((index) => Math.min(index + 1, hits.length - 1))
              } else if (event.key === 'ArrowUp') {
                event.preventDefault()
                setActiveIndex((index) => Math.max(index - 1, 0))
              } else if (event.key === 'Enter' && hits[activeIndex]) {
                event.preventDefault()
                go(hits[activeIndex])
              } else if (event.key === 'Escape') {
                setOpen(false)
              }
            }}
            aria-expanded={open && query.trim().length > 0}
            aria-controls="hh-search-results"
            className="h-11 w-[220px] rounded-xl border border-hairline bg-surface pl-10 pr-10 text-sm text-ink transition-colors placeholder:text-muted/90 hover:border-brand/40 focus:border-brand/60 lg:w-[250px] xl:w-[360px]"
          />
          {!query && (
            <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-hairline bg-surface-soft px-1.5 py-0.5 text-[10px] font-semibold text-muted xl:block">
              /
            </kbd>
          )}
        </label>

        {open && query.trim().length > 0 && (
          <div
            id="hh-search-results"
            role="listbox"
            className="absolute right-0 top-[calc(100%+8px)] z-30 w-[380px] animate-slide-up overflow-hidden rounded-xl border border-hairline bg-surface shadow-pop"
          >
            {search.isPending ? (
              <p className="px-4 py-5 text-center text-xs text-muted">Searching…</p>
            ) : search.isError ? (
              <p className="px-4 py-5 text-center text-xs text-danger">
                Search is unavailable — is the API running?
              </p>
            ) : hits.length === 0 ? (
              <p className="px-4 py-5 text-center text-xs text-muted">
                Nothing matches “{query.trim()}”. Try a guest name, room number or booking code.
              </p>
            ) : (
              <ul className="max-h-[320px] overflow-y-auto py-1.5">
                {hits.map((hit, index) => (
                  <li key={`${hit.kind}-${hit.id}`}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={index === activeIndex}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => go(hit)}
                      className={cn(
                        'flex w-full items-center gap-3 px-3 py-2 text-left transition-colors',
                        index === activeIndex ? 'bg-brand-softer' : 'hover:bg-surface-soft',
                      )}
                    >
                      {hit.kind === 'guest' ? (
                        <Avatar name={hit.title} size="sm" />
                      ) : (
                        <RoomThumb roomType={hit.roomType} className="size-8 rounded-lg" />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold text-ink">
                          {hit.title}
                        </span>
                        <span className="block truncate text-[11px] text-muted">{hit.subtitle}</span>
                      </span>
                      <span className="shrink-0 rounded-md bg-surface-soft px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted">
                        {hit.kind}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="flex items-center gap-1.5 border-t border-hairline bg-surface-soft/60 px-3 py-2 text-[11px] text-muted">
              <CornerDownLeft className="size-3" aria-hidden />
              Enter to open · ↑↓ to browse
            </p>
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <IconButton
          label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-pressed={dark}
          onClick={toggleTheme}
        >
          {dark ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}
        </IconButton>
        <IconButton
          label="General settings"
          className="hidden sm:inline-flex"
          onClick={() => navigate('/settings/general')}
        >
          <SlidersHorizontal className="size-4" aria-hidden />
        </IconButton>
        <NotificationBell />
        <IconButton label="Sign out" onClick={() => { setLogoutError(''); void logout().catch(() => setLogoutError('Unable to sign out. Please try again.')) }}><LogOut className="size-4" aria-hidden /></IconButton>
        {logoutError && <p role="alert" className="absolute right-4 top-full rounded-lg border border-danger/20 bg-surface p-3 text-xs text-danger">{logoutError}</p>}
        <IconButton
          label="Your profile"
          className="hidden sm:inline-flex"
          onClick={() => navigate('/settings/profile')}
        >
          <UserRound className="size-4" aria-hidden />
        </IconButton>
      </div>
    </header>
  )
}

const BELL_TONES = {
  info: 'bg-brand-soft text-brand-strong',
  warning: 'bg-warn/15 text-[#B45309]',
  success: 'bg-ok/10 text-ok',
} as const

function NotificationBell() {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const items = useNotifications().data ?? []
  const needsAttention = items.some((item) => item.tone === 'warning')

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  return (
    <div ref={containerRef} className="relative">
      <IconButton
        label={`Notifications (${items.length})`}
        badge={needsAttention}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={cn(open && 'border-brand/40 bg-brand-softer text-brand-strong')}
      >
        <Bell className="size-4" aria-hidden />
      </IconButton>

      {open && (
        <div className="absolute right-0 top-[calc(100%+8px)] z-30 w-[320px] animate-slide-up overflow-hidden rounded-xl border border-hairline bg-surface shadow-pop">
          <p className="border-b border-hairline px-4 py-3 text-[13px] font-bold text-ink">
            Today at a glance
          </p>
          <ul className="max-h-[320px] overflow-y-auto">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    navigate(item.to)
                  }}
                  className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-soft"
                >
                  <span
                    className={cn('mt-0.5 size-2 shrink-0 rounded-full', BELL_TONES[item.tone])}
                    aria-hidden
                  />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold text-ink">{item.title}</span>
                    <span className="mt-0.5 block text-[11px] leading-4 text-muted">
                      {item.description}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
