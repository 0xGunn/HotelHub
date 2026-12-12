import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'

const COLLAPSE_KEY = 'hotelhub:sidebar-collapsed'

/**
 * The rounded white app shell that floats on the lavender canvas.
 * On screens below `lg` the shell goes edge-to-edge and the sidebar becomes a
 * drawer, so nothing overflows horizontally on a phone.
 */
export function AppShell() {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(COLLAPSE_KEY) === '1'
    } catch {
      // Private browsing or blocked storage — fall back to the expanded rail.
      return false
    }
  })
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()

  useEffect(() => {
    try {
      window.localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0')
    } catch {
      // Remembering the rail is a convenience; ignore storage failures.
    }
  }, [collapsed])

  // Close the drawer whenever the route changes.
  useEffect(() => setMobileOpen(false), [location.pathname])

  return (
    // Edge to edge: the app fills the viewport, the sidebar is pinned and only
    // `main` scrolls. No outer gutter, no max width — the window is the frame.
    <div className="hh-shell flex w-full overflow-hidden bg-surface">
      <Sidebar
        collapsed={collapsed}
        onToggleCollapsed={() => setCollapsed((value) => !value)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onOpenMobileNav={() => setMobileOpen(true)} />
        <main
          id="main"
          className="hh-scroll flex-1 overflow-y-auto overflow-x-hidden bg-surface-soft px-4 pb-8 pt-5 sm:px-6 xl:px-8"
        >
          <Outlet />
        </main>
      </div>
    </div>
  )
}
