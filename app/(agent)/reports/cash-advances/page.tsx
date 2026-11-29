import Link from 'next/link'
import { requirePermission, hasPermission, getCurrentUserContext } from '@/lib/auth/permissions'
import { resolvePeriod } from '@/lib/reports/page-params'
import { toIsoDate } from '@/lib/reports/periods'
import { getCashAdvances } from '@/lib/queries/cash-advances'
import { ReportShell } from '@/components/reports/ReportShell'
import { KpiCard } from '@/components/reports/KpiCard'
import { CashHandoverList, UndoHandoverButton } from '@/components/reports/CashHandoverList'
import { formatBDT } from '@/lib/formatters/currency'

export const dynamic = 'force-dynamic'

const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/**
 * Cash advances: who took the cash, how much is still with each person, and
 * accounts' confirmation when it reaches the office.
 */
export default async function CashAdvancesPage({ searchParams }: { searchParams: { period?: string; from?: string; to?: string; compare?: string } }) {
  await requirePermission('reports', 'read')
  const { preset, period, mode, customFrom, customTo } = resolvePeriod(searchParams)
  const [data, canConfirm, ctx] = await Promise.all([
    getCashAdvances(toIsoDate(period.from), toIsoDate(period.to)),
    hasPermission('expenses', 'write'),
    getCurrentUserContext(),
  ])
  const isAdmin = ctx?.profile.role.slug === 'admin'
  const notNamed = data.outstanding.filter((r) => !r.received_by_name).length

  return (
    <ReportShell title="Cash advances" subtitle="Who received each cash advance, and whether it reached the office"
      period={period} preset={preset} customFrom={customFrom} customTo={customTo} mode={mode}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <KpiCard label="Still with staff (all dates)" value={formatBDT(data.totals.holding)} mode="off" emphasis={data.totals.holding > 0 ? 'negative' : 'default'}
          note={`${data.outstanding.length} cash payment${data.outstanding.length === 1 ? '' : 's'} not yet handed over`} />
        <KpiCard label="Cash advances received" value={formatBDT(data.totals.received)} mode="off" note={`${data.period.length} in the period`} />
        <KpiCard label="Handed over (of those)" value={formatBDT(data.totals.handed)} mode="off" />
      </div>
      {notNamed > 0 && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {notNamed} older cash payment{notNamed === 1 ? ' has' : 's have'} no receiver recorded (logged before this was added). Open the booking and correct the instalment to add the name.
        </p>
      )}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="border-b border-gray-100 px-4 py-3"><h3 className="text-sm font-semibold">By person</h3></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-gray-50 text-left text-xs text-gray-500">
              <tr><th className="px-4 py-2">Received by</th><th className="px-2 py-2 text-right">Received in period</th><th className="px-2 py-2 text-right">Handed over</th><th className="px-2 py-2 text-right">Still holding</th><th className="px-4 py-2 text-right">Oldest waiting</th></tr>
            </thead>
            <tbody>
              {data.people.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-gray-500">No cash advances in this period.</td></tr>}
              {data.people.map((p) => (
                <tr key={p.name} className="border-t border-gray-100">
                  <td className="px-4 py-2 font-medium">{p.name}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{formatBDT(p.received)} <span className="text-xs text-gray-400">({p.count})</span></td>
                  <td className="px-2 py-2 text-right tabular-nums">{formatBDT(p.handed)}</td>
                  <td className={`px-2 py-2 text-right font-semibold tabular-nums ${p.holding > 0 ? 'text-red-600' : 'text-gray-500'}`}>{formatBDT(p.holding)}</td>
                  <td className="px-4 py-2 text-right text-xs text-gray-500">{p.oldest ? when(p.oldest) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="border-b border-gray-100 px-4 py-3">
          <h3 className="text-sm font-semibold">Waiting to be handed over</h3>
          <p className="text-xs text-gray-500">{canConfirm ? 'Tick the payments whose cash reached the office, then confirm.' : 'Accounts confirm these when the cash reaches the office.'}</p>
        </div>
        <CashHandoverList rows={data.outstanding} canConfirm={canConfirm} />
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="border-b border-gray-100 px-4 py-3"><h3 className="text-sm font-semibold">All cash advances in the period</h3></div>
        {data.period.length === 0 ? <p className="px-4 py-6 text-center text-sm text-gray-500">None.</p> : (
          <ul className="divide-y divide-gray-100">
            {data.period.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
                <span className="min-w-0 flex-1">
                  <b className="font-mono">{formatBDT(r.amount)}</b> · {r.received_by_name ?? <span className="text-amber-700">receiver not recorded</span>}
                  <span className="block text-xs text-gray-500">{when(r.paid_at)} · <Link href={`/bookings/${r.booking_id}`} className="text-forest-700 hover:underline">{r.booking_number}</Link> {r.customer_name ? `· ${r.customer_name}` : ''}</span>
                </span>
                {r.handed_over_at
                  ? <span className="text-xs text-emerald-700">Handed over {when(r.handed_over_at)}{r.handed_over_by_name ? ` · confirmed by ${r.handed_over_by_name}` : ''}{r.handover_note ? ` · ${r.handover_note}` : ''}</span>
                  : <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">With {r.received_by_name ?? 'staff'}</span>}
                {r.handed_over_at && isAdmin && <UndoHandoverButton id={r.id} />}
              </li>
            ))}
          </ul>
        )}
      </div>
    </ReportShell>
  )
}
