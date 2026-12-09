import Link from 'next/link'
import { ChevronLeft, ChevronRight, Users } from 'lucide-react'
import { formatBDT } from '@/lib/formatters/currency'
import { nextMonth, prevMonth, type SalesByPerson } from '@/lib/analytics/sales-by-person'
import { cn } from '@/lib/utils'

const monthName = (m: string) =>
  new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })

function Change({ pct, now, before }: { pct: number | null; now: number; before: number }) {
  if (pct === null) return <span className="text-slate-400">{now > 0 && before === 0 ? 'new' : '—'}</span>
  const up = pct > 0
  return (
    <span className={cn('font-medium tabular-nums', up ? 'text-emerald-700' : pct < 0 ? 'text-red-600' : 'text-slate-500')}>
      {up ? '▲' : pct < 0 ? '▼' : ''} {Math.abs(pct)}%
    </span>
  )
}

/**
 * Who brought in how much revenue for a month — by Sales person on the
 * booking, counted in the month of the stay / visit, booking total. Admin
 * only (the whole Analytics page is).
 */
export function SalesByPersonPanel({ data, hrefFor }: { data: SalesByPerson; hrefFor: (month: string) => string }) {
  const { rows, total } = data
  const navBtn = 'inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 hover:bg-slate-50'

  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
        <div>
          <h2 className="flex items-center gap-1.5 text-base font-semibold text-slate-900">
            <Users size={16} className="text-forest-700" /> Revenue by sales person
          </h2>
          <p className="text-xs text-slate-500">
            {monthName(data.month)} · by date of stay / visit · booking total · compared with {monthName(data.lastMonth)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href={hrefFor(prevMonth(data.month))} className={navBtn} scroll={false}><ChevronLeft size={15} /> {monthName(prevMonth(data.month)).split(' ')[0]}</Link>
          <Link href={hrefFor(nextMonth(data.month))} className={navBtn} scroll={false}>{monthName(nextMonth(data.month)).split(' ')[0]} <ChevronRight size={15} /></Link>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-slate-500">No bookings with a stay or visit in {monthName(data.month)}.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-4 py-2">Sales person</th>
                <th className="px-3 py-2 text-right">Bookings</th>
                <th className="px-3 py-2 text-right">Revenue</th>
                <th className="px-3 py-2">Share</th>
                <th className="px-3 py-2 text-right">Last month</th>
                <th className="px-4 py-2 text-right">Change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {rows.map((r, i) => (
                <tr key={r.id ?? 'none'} className={cn(r.id === null && 'text-slate-500')}>
                  <td className="px-4 py-2.5">
                    <span className="mr-2 inline-block w-5 text-right text-xs tabular-nums text-slate-400">{r.id === null ? '' : i + 1}</span>
                    <span className={cn('font-medium', r.id === null ? 'italic' : 'text-slate-900')}>{r.name}</span>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{r.bookings}</td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">{formatBDT(r.revenue)}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                        <div className="h-full rounded-full bg-forest-600" style={{ width: `${Math.min(100, r.share)}%` }} />
                      </div>
                      <span className="text-xs tabular-nums text-slate-600">{r.share}%</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-500">
                    {formatBDT(r.lastRevenue)}<span className="ml-1 font-sans text-[11px] text-slate-400">({r.lastBookings})</span>
                  </td>
                  <td className="px-4 py-2.5 text-right"><Change pct={r.changePct} now={r.revenue} before={r.lastRevenue} /></td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-900">
                <td className="px-4 py-2.5"><span className="ml-7">Total</span></td>
                <td className="px-3 py-2.5 text-right tabular-nums">{total.bookings}</td>
                <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatBDT(total.revenue)}</td>
                <td className="px-3 py-2.5 text-xs text-slate-500">100%</td>
                <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600">
                  {formatBDT(total.lastRevenue)}<span className="ml-1 font-sans text-[11px] font-normal text-slate-400">({total.lastBookings})</span>
                </td>
                <td className="px-4 py-2.5 text-right"><Change pct={total.changePct} now={total.revenue} before={total.lastRevenue} /></td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <p className="border-t border-slate-100 px-4 py-2 text-[11px] text-slate-500">
        A no-show counts only its kept advance; cancelled bookings count nothing. Checkout extras are not included.
      </p>
    </section>
  )
}
