import { AuthProvider, RequireAuth } from '@/services/auth'
import { LoginPage } from '@/pages/LoginPage'
import { useState } from 'react'
import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { AppShell } from '@/components/layout/AppShell'
import { ToastProvider } from '@/components/ui/Toast'
import { EmptyState } from '@/components/ui/EmptyState'
import { createQueryClient } from '@/services/queryClient'
import { DashboardPage } from '@/pages/DashboardPage'
import { RoomsPage } from '@/pages/RoomsPage'
import { ReservationsPage } from '@/pages/ReservationsPage'
import { GuestsPage } from '@/pages/GuestsPage'
import { AnalyticsPage } from '@/pages/AnalyticsPage'
import { RevenuePage } from '@/pages/RevenuePage'
import { HousekeepingPage } from '@/pages/HousekeepingPage'
import { GeneralSettingsPage, IntegrationPage, ProfilePage } from '@/pages/SettingsPages'

export default function App() {
  // Created once per app instance, not per render: a new QueryClient would
  // throw the whole cache away on every state change.
  const [queryClient] = useState(createQueryClient)

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider><ToastProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<RequireAuth />}><Route element={<AppShell />}>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="analytics" element={<AnalyticsPage />} />
            <Route path="rooms" element={<RoomsPage />} />
            <Route path="reservations" element={<ReservationsPage />} />
            <Route path="guests" element={<GuestsPage />} />
            <Route path="revenue" element={<RevenuePage />} />
            <Route path="housekeeping" element={<HousekeepingPage />} />
            <Route path="settings">
              <Route index element={<Navigate to="/settings/profile" replace />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="general" element={<GeneralSettingsPage />} />
              <Route path="integration" element={<IntegrationPage />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Route>
          </Route>
        </Routes>
      </ToastProvider></AuthProvider>
    </QueryClientProvider>
  )
}

function NotFound() {
  return (
    <div className="py-16">
      <EmptyState
        title="Page not found"
        description="That route does not exist in HotelHub. Use the sidebar to get back to a working screen."
      />
      <p className="mt-4 text-center text-[12.5px]">
        <Link to="/dashboard" className="font-semibold text-brand-strong hover:underline">
          Return to the dashboard
        </Link>
      </p>
    </div>
  )
}
