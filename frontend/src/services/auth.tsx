import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { api } from './api'
interface User { id: number; name: string; email: string; role: string }
interface Auth { user: User | null; loading: boolean; login: (email: string, password: string) => Promise<void>; logout: () => Promise<void> }
const Context = createContext<Auth | null>(null)
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const client = useQueryClient()
  useEffect(() => { let alive = true; api.get<User>('/auth/me').then(u => { if (alive) setUser(u) }).catch(() => {}).finally(() => { if (alive) setLoading(false) }); return () => { alive = false } }, [])
  useEffect(() => { const expired = () => { setUser(null); client.clear() }; window.addEventListener('hotelhub:unauthorized', expired); return () => window.removeEventListener('hotelhub:unauthorized', expired) }, [client])
  const login = async (email: string, password: string) => { const u = await api.post<User>('/auth/login', {email, password}); client.clear(); setUser(u) }
  const logout = async () => { await api.post('/auth/logout'); client.clear(); setUser(null) }
  return <Context.Provider value={{user, loading, login, logout}}>{children}</Context.Provider>
}
export function useAuth() { const value = useContext(Context); if (!value) throw new Error('AuthProvider missing'); return value }
export function RequireAuth() {
  const {user, loading} = useAuth(); const location = useLocation()
  if (loading) return <div className="grid h-dvh place-items-center bg-surface-soft text-muted" role="status">Loading your workspace?</div>
  return user ? <Outlet /> : <Navigate to="/login" state={{from: location.pathname + location.search}} replace />
}
