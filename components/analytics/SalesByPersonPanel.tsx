import Link from 'next/link'
import { ChevronLeft, ChevronRight, Trophy, Users } from 'lucide-react'
import { formatBDT } from '@/lib/formatters/currency'
import { nextMonth, prevMonth, type SalesByPerson, type SalesPersonRow } from '@/lib/analytics/sales-by-person'
import { cn } from '@/lib/utils'

const monthName = (m: string) =>
  new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const shortMonth = (m: string) =>
  new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })

/** "▲ 12%" / "▼ 8%" / "New" — the change against last month. */
function Change({ pct, now, before, className }: { pct: number | null; now: number; before: number; className?: string }) {
  if (pct === null) {
    return now > 0 && before === 0
      ? <span className={cn('rounded-full bg-sky-50 px-2 py-0.5 text-xs font-semibold text-sky-700', className)}>New</span>
      : <span className={cn('text-xs text-slate-400', className)}>—</span>
  }
  const tone = pct > 0 ? 'bg-emerald-50 text-emerald-700' : pct < 0 ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-600'
  return (
    <span className={cn('inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums', tone, className)}>
      {pct > 0 ? '▲' : pct < 0 ? '▼' : ''}{Math.abs(pct) >= 100 ? Math.round(Math.abs(pct)).toLocaleString('en-US') : Math.abs(pct)}%
    </span>
  )
}

function Rank({ n }: { n: number }) {
  const medal = n === 1 ? 'bg-amber-100 text-amber-800' : n === 2 ? 'bg-slate-200 text-slate-700' : n === 3 ? 'bg-orange-100 text-orange-800' : 'bg-slate-100 text-slate-500'
  return <span className={cn('flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums', medal)}>{n}</span>
}

function PersonRow({ r, rank, top, lastMonth }: { r: SalesPersonRow; rank: number | null; top: number; lastMonth: string }) {
  // Bar against the month's top seller, so the leader fills the bar.
  const width = top > 0 ? Math.max(2, (r.revenue / top) * 100) : 0
  return (
    <li className="flex gap-3 px-4 py-3.5">
      {rank ? <Rank n={rank} /> : <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full border border-dashed border-slate-300 text-slate-400">?</span>}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <p className={cn('truncate text-[15px] font-semibold', rank ? 'text-slate-900' : 'italic text-slate-500')}>{r.name}</p>
          <p className="flex-shrink-0 text-[15px] font-bold tabular-nums text-slate-900">{formatBDT(r.revenue)}</p>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden>
          <div className={cn('h-full rounded-full', rank === 1 ? 'bg-forest-600' : 'bg-forest-400')} style={{ width: `${width}%` }} />
        </div>
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-slate-500">
          <span>
            <b className="font-semibold text-slate-700">{r.bookings}</b> booking{r.bookings === 1 ? '' : 's'}
            <span className="mx-1.5 text-slate-300">·</span>
            <b className="font-semibold text-slate-700">{r.share}%</b> of the month
          </span>
          <span className="flex items-center gap-1.5">
            <span className="tabular-nums">{shortMonth(lastMonth)} {formatBDT(r.lastRevenue)}</span>
            <Change pct={r.changePct} now={r.revenue} before={r.lastRevenue} />
          </span>
        </div>
      </div>
    </li>
  )
}

/**
 * Who brought in how much revenue for a month — by Sales person on the
 * booking, counted in the month of the stay / visit, booking total. Admin
 * only (the whole Analytics page is).
 */
export function SalesByPersonPanel({ data, hrefFor }: { data: SalesByPerson; hrefFor: (month: string) => string }) {
  const { rows, total } = data
  const selling = rows.filter((r) => r.revenue > 0 || r.bookings > 0)
  const named = selling.filter((r) => r.id !== null)
  const unassigned = selling.find((r) => r.id === null)
  const quiet = rows.filter((r) => r.revenue === 0 && r.bookings === 0)   // sold last month, nothing this month
  const top = named[0]?.revenue ?? unassigned?.revenue ?? 0
  const leader = named[0]

  const navBtn = 'inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 sm:flex-none'

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Header */}
      <div className="space-y-3 border-b border-slate-100 px-4 pb-4 pt-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-forest-50 text-forest-700"><Users size={17} /></span>
              Revenue by sales person
            </h2>
            <p className="mt-1 text-xs text-slate-500">By date of stay / visit · booking total</p>
          </div>
          <div className="flex w-full gap-2 sm:w-auto">
            <Link href={hrefFor(prevMonth(data.month))} className={navBtn} scroll={false}><ChevronLeft size={15} /> {shortMonth(prevMonth(data.month))}</Link>
            <span className="inline-flex min-h-[40px] flex-[1.4] items-center justify-center rounded-lg bg-forest-700 px-3 text-sm font-semibold text-white sm:flex-none whitespace-nowrap">{shortMonth(data.month)} {data.month.slice(0, 4)}</span>
            <Link href={hrefFor(nextMonth(data.month))} className={navBtn} scroll={false}>{shortMonth(nextMonth(data.month))} <ChevronRight size={15} /></Link>
          </div>
        </div>

        {/* Summary */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="col-span-2 rounded-xl bg-forest-50 px-3 py-2.5 sm:col-span-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-forest-800">Total revenue</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-forest-900">{formatBDT(total.revenue)}</p>
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Bookings</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-slate-900">{total.bookings}</p>
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">vs {shortMonth(data.lastMonth)}</p>
            <p className="mt-1"><Change pct={total.changePct} now={total.revenue} before={total.lastRevenue} className="text-sm" /></p>
            <p className="mt-0.5 text-[11px] tabular-nums text-slate-500">{formatBDT(total.lastRevenue)}</p>
          </div>
          {leader && (
            <div className="col-span-2 rounded-xl bg-amber-50 px-3 py-2.5 sm:col-span-1">
              <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-amber-800"><Trophy size={12} /> Top seller</p>
              <p className="mt-0.5 truncate text-sm font-bold text-amber-950">{leader.name}</p>
              <p className="text-[11px] tabular-nums text-amber-800">{leader.share}% of revenue</p>
            </div>
          )}
        </div>
      </div>

      {/* People */}
      {selling.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-slate-500">No bookings with a stay or visit in {monthName(data.month)} yet.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {named.map((r, i) => <PersonRow key={r.id} r={r} rank={i + 1} top={top} lastMonth={data.lastMonth} />)}
          {unassigned && <PersonRow r={unassigned} rank={null} top={top} lastMonth={data.lastMonth} />}
        </ul>
      )}

      {quiet.length > 0 && (
        <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">No bookings in {shortMonth(data.month)} · sold in {shortMonth(data.lastMonth)}</p>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {quiet.map((r) => (
              <li key={r.id ?? 'none'} className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600">
                {r.name} <span className="tabular-nums text-slate-400">· {formatBDT(r.lastRevenue)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="border-t border-slate-100 px-4 py-2.5 text-[11px] leading-relaxed text-slate-500">
        A no-show counts only its kept advance; cancelled bookings count nothing; checkout extras are not included.
        The current month keeps changing as bookings come in.
      </p>
    </section>
  )
}
