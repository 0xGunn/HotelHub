import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, ShieldCheck } from 'lucide-react'
import { useAuth } from '@/services/auth'
import { Brand } from '@/components/ui/Brand'
import { Button } from '@/components/ui/Button'
export function LoginPage() {
  const {user, loading, login} = useAuth()
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  const location = useLocation(); const navigate = useNavigate()
  const from = (location.state as {from?: string} | null)?.from
  const destination = from?.startsWith('/') && !from.startsWith('//') && !from.startsWith('/login') ? from : '/dashboard'
  if (loading) return <div className="grid h-dvh place-items-center bg-surface-soft text-muted">Loading?</div>
  if (user) return <Navigate to={destination} replace />
  const submit = async (event: FormEvent) => { event.preventDefault(); setError(''); setBusy(true); try { await login(email.trim(), password); navigate(destination, {replace:true}) } catch (e) { setError(e instanceof Error ? e.message : 'Unable to sign in. Please try again.') } finally { setBusy(false) } }
  return <main className="grid h-dvh overflow-y-auto bg-surface lg:grid-cols-2">
    <section className="relative hidden flex-col justify-between overflow-hidden bg-[#063B53] p-14 text-white lg:flex">
      <div className="absolute -right-40 top-24 size-[520px] rounded-full border border-white/10" /><div className="absolute -right-24 top-40 size-[390px] rounded-full border border-teal-300/20" />
      <p className="relative text-xs font-semibold uppercase tracking-[0.24em] text-teal-200">Hospitality, connected.</p>
      <div className="relative max-w-lg"><img src="/hotelhub.svg" alt="" className="mb-8 size-36 rounded-3xl bg-white p-3" /><h1 className="text-5xl font-semibold leading-[1.15] tracking-tight">Every stay.<br />Every detail.<br /><span className="text-teal-300">One workspace.</span></h1><p className="mt-6 max-w-sm text-base leading-7 text-slate-300">A clearer view of your hotel. Manage reservations, welcome guests and keep your team in sync.</p></div>
      <p className="relative text-xs text-slate-400">HotelHub ? Hotel operations & performance</p>
    </section>
    <section className="flex min-h-full items-center justify-center px-6 py-12 sm:px-12"><div className="w-full max-w-[390px]">
      <Brand /><div className="mb-8 mt-12"><h2 className="text-3xl font-semibold tracking-tight text-ink">Welcome back</h2><p className="mt-2 text-sm text-muted">Sign in to your hotel workspace.</p></div>
      <form onSubmit={submit} className="space-y-5">
        <div><label htmlFor="email" className="mb-2 block text-sm font-medium text-ink">Email address</label><input id="email" type="email" required autoComplete="username" maxLength={160} value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@hotel.com" className="h-12 w-full rounded-xl border border-hairline bg-surface px-4 text-sm text-ink placeholder:text-muted focus:border-brand" /></div>
        <div><label htmlFor="password" className="mb-2 block text-sm font-medium text-ink">Password</label><div className="relative"><input id="password" type={visible ? 'text' : 'password'} required autoComplete="current-password" maxLength={256} value={password} onChange={e=>setPassword(e.target.value)} className="h-12 w-full rounded-xl border border-hairline bg-surface pl-4 pr-12 text-sm text-ink focus:border-brand" /><button type="button" onClick={()=>setVisible(!visible)} aria-label={visible ? 'Hide password' : 'Show password'} className="absolute right-0 top-0 grid size-12 place-items-center text-muted">{visible ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div></div>
        {error && <p role="alert" className="rounded-xl border border-danger/20 bg-danger/10 px-4 py-3 text-sm text-danger">{error}</p>}
        <Button type="submit" variant="primary" loading={busy} className="h-12 w-full" iconRight={<ArrowRight size={17}/>}>Sign in</Button>
      </form><p className="mt-6 text-center text-xs leading-5 text-muted">Need an account or a password reset?<br />Contact your hotel administrator.</p><p className="mt-12 flex items-center justify-center gap-2 border-t border-hairline pt-6 text-xs text-muted"><ShieldCheck size={15}/> Access for authorized hotel staff</p>
    </div></section>
  </main>
}
