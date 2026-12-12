export function Brand({ compact = false }: { compact?: boolean }) {
  return <div className="flex items-center gap-2.5">
    <img src="/hotelhub.svg" alt={compact ? 'HotelHub' : ''} className="size-12 shrink-0" />
    {!compact && <div><p className="text-[23px] font-extrabold tracking-tight text-[#073B56] dark:text-slate-100">Hotel<span className="text-[#008D99] dark:text-teal-400">Hub</span></p><p className="text-[10px] font-medium tracking-wide text-muted">HOTEL MANAGEMENT</p></div>}
  </div>
}
