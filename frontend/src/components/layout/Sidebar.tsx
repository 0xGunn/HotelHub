import { Brand } from '@/components/ui/Brand'
import { useAuth } from '@/services/auth'
import type { LucideIcon } from 'lucide-react'
import {
  BarChart3,
  BedDouble,
  CalendarCheck,
  ChevronDown,
  LayoutGrid,
  PanelLeftClose,
  PanelLeftOpen,
  Puzzle,
  Settings,
  SprayCan,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { cn } from '@/lib/cn'
import { Avatar } from '@/components/ui/Avatar'


export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** Shows a dot on the icon — used for items that need attention. */
  alert?: boolean
  /** Marks a route that is intentionally a placeholder, not a working feature. */
  soon?: boolean
}

const MAIN_NAV: NavItem[] = [
  { to: '/dashboard', label: 'Overview', icon: LayoutGrid },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/rooms', label: 'Rooms', icon: BedDouble },
  { to: '/reservations', label: 'Reservations', icon: CalendarCheck, alert: true },
  { to: '/guests', label: 'Guests', icon: Users },
  { to: '/revenue', label: 'Revenue', icon: Wallet },
  { to: '/housekeeping', label: 'Housekeeping', icon: SprayCan },
]

const SETTINGS_NAV: NavItem[] = [
  { to: '/settings/profile', label: 'Profile', icon: User },
  { to: '/settings/general', label: 'General', icon: Settings },
  { to: '/settings/integration', label: 'Integration', icon: Puzzle, soon: true },
]

export interface SidebarProps {
  /** Icon-rail mode on desktop. */
  collapsed: boolean
  onToggleCollapsed: () => void
  /** Drawer state on small screens. */
  mobileOpen: boolean
  onCloseMobile: () => void
}

export function Sidebar({ collapsed, onToggleCollapsed, mobileOpen, onCloseMobile }: SidebarProps) {
  const { user } = useAuth()
  const CURRENT_USER = { name: user?.name ?? 'Operator', role: user?.role ?? 'Hotel Manager' }
  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 animate-fade-in bg-[#241F4D]/40 backdrop-blur-[2px] lg:hidden"
          onClick={onCloseMobile}
          aria-hidden
        />
      )}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-[264px] shrink-0 flex-col border-r border-hairline bg-surface transition-[transform,width] duration-200 ease-out',
          'lg:static lg:z-auto lg:translate-x-0',
          mobileOpen ? 'translate-x-0 shadow-pop' : '-translate-x-full',
          collapsed ? 'lg:w-[84px]' : 'lg:w-[248px]',
        )}
        aria-label="Main navigation"
      >
        <div
          className={cn(
            'flex items-center gap-3 px-5 pb-5 pt-6',
            collapsed && 'lg:justify-center lg:px-3',
          )}
        >
          <Brand compact={collapsed} />
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            className={cn(
              'hidden size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-soft hover:text-ink lg:inline-flex',
              collapsed && 'lg:absolute lg:right-2 lg:top-2 lg:size-7',
            )}
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" aria-hidden />
            ) : (
              <PanelLeftClose className="size-4" aria-hidden />
            )}
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="inline-flex size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-soft hover:text-ink lg:hidden"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        <nav className="hh-scroll flex-1 overflow-y-auto px-3 pb-4">
          <NavSection title="Dashboard" items={MAIN_NAV} collapsed={collapsed} onNavigate={onCloseMobile} />
          <hr className="mx-2 my-4 border-t border-hairline" />
          <NavSection title="Settings" items={SETTINGS_NAV} collapsed={collapsed} onNavigate={onCloseMobile} />
        </nav>

        <div className={cn('px-3 pb-4', collapsed && 'lg:px-2')}>
          <button
            type="button"
            className={cn(
              'flex w-full items-center gap-3 rounded-[14px] border border-hairline bg-surface p-2.5 text-left transition-colors hover:border-brand/30 hover:bg-brand-softer',
              collapsed && 'lg:justify-center lg:border-transparent lg:p-1.5',
            )}
            aria-label={`Signed in as ${CURRENT_USER.name}`}
          >
            <Avatar name={CURRENT_USER.name} size="lg" />
            {!collapsed && (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-bold text-ink">
                    {CURRENT_USER.name}
                  </span>
                  <span className="block truncate text-[11px] text-muted">{CURRENT_USER.role}</span>
                </span>
                <ChevronDown className="size-4 shrink-0 text-muted" aria-hidden />
              </>
            )}
          </button>
        </div>
      </aside>
    </>
  )
}

function NavSection({
  title,
  items,
  collapsed,
  onNavigate,
}: {
  title: string
  items: NavItem[]
  collapsed: boolean
  onNavigate: () => void
}) {
  return (
    <div>
      <p
        className={cn(
          'px-3 pb-2 text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted/80',
          collapsed && 'lg:text-center lg:tracking-normal',
        )}
      >
        {collapsed ? title.slice(0, 3) : title}
      </p>
      <ul className="space-y-1">
        {items.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              onClick={onNavigate}
              title={collapsed ? item.label : undefined}
              className={({ isActive }) =>
                cn(
                  'group relative flex h-11 items-center gap-3 rounded-xl px-3.5 text-[14px] font-semibold transition-all duration-150',
                  collapsed && 'lg:justify-center lg:px-0',
                  isActive
                    ? 'bg-brand-soft text-brand-strong ring-1 ring-inset ring-brand/15'
                    : 'text-muted hover:bg-surface-soft hover:text-ink',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span className="relative shrink-0">
                    <item.icon className="size-[18px]" aria-hidden />
                    {item.alert && (
                      <span
                        className={cn(
                          'absolute -right-1 -top-0.5 size-[7px] rounded-full bg-danger ring-2',
                          isActive ? 'ring-brand-strong' : 'ring-surface',
                        )}
                      />
                    )}
                  </span>
                  {!collapsed && <span className="truncate">{item.label}</span>}
                  {!collapsed && item.soon && (
                    <span
                      className={cn(
                        'ml-auto rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide',
                        isActive ? 'bg-surface/20 text-white' : 'bg-surface-soft text-muted',
                      )}
                    >
                      Soon
                    </span>
                  )}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The HotelHub mark — an original wordmark glyph, not the reference's artwork. */
