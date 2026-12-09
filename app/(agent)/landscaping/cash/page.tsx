import { LsPage } from '@/components/landscaping/LsNav'
import { ExpenseForm } from '@/components/landscaping/CashForms'
import { ViewPhoto } from '@/components/landscaping/ViewPhoto'
import { LsEmpty, LsSection, Money, StatTile, fmtDay } from '@/components/landscaping/ui'
import { requirePermission } from '@/lib/auth/permissions'
import { getLsMe, listExpenses, listProjects, listWorkCategories } from '@/lib/queries/landscaping'
import { formatBDT } from '@/lib/formatters/currency'

export const dynamic = 'force-dynamic'

const CAT: Record<string, string> = { labour: 'Daily labour', food: 'Food', transport: 'Transport', tools: 'Tools', other: 'Other', before_system: 'Before the system' }
const METHOD: Record<string, string> = { cash: 'Cash', bkash: 'bKash', bank: 'Bank', cheque: 'Cheque' }

/**
 * Landscaping → Spending: daily labour, food, transport, tools and other
 * spending outside supplier bills. It records what was spent, on what and for
 * which project — not whose cash it came from (cash is tracked elsewhere).
 */
export default async function SpendingPage() {
  await requirePermission('landscaping', 'read')
  const [me, expenses, projects, categories] = await Promise.all([getLsMe(), listExpenses(), listProjects(), listWorkCategories()])
  const open = projects.filter((p) => p.status !== 'completed' && p.status !== 'cancelled')
  const canSpend = !!me && (me.can_pay || me.is_admin)

  const monthStart = new Date().toISOString().slice(0, 8) + '01'
  const thisMonth = expenses.filter((e) => e.exp_date >= monthStart)
  const total = (xs: typeof expenses) => xs.reduce((s, e) => s + e.amount, 0)
  const labourMonth = total(thisMonth.filter((e) => e.category === 'labour'))
  const foodMonth = total(thisMonth.filter((e) => e.category === 'food'))

  return (
    <LsPage tab="cash" title="Spending" subtitle="Daily labour, food, transport, tools and other"
      actions={canSpend ? <ExpenseForm projects={open} categories={categories} /> : undefined}>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StatTile label="Spent this month" value={<Money value={total(thisMonth)} />}
            sub={thisMonth.length ? `${thisMonth.length} entr${thisMonth.length === 1 ? 'y' : 'ies'}` : 'Nothing yet this month'} />
          <StatTile label="Labour this month" value={<Money value={labourMonth} />} />
          <StatTile label="Food this month" value={<Money value={foodMonth} />} />
        </div>

        <LsSection title="Labour / food / other spending" meta={expenses.length ? `${expenses.length} entries` : undefined}>
          {expenses.length === 0 ? <LsEmpty title="Nothing recorded yet." hint={canSpend ? 'Use the green button at the top to record daily labour, food or small spending.' : undefined} /> : (
            <ul className="divide-y divide-gray-100">
              {expenses.map((e) => (
                <li key={e.id} className="flex items-start gap-3 px-4 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-medium text-gray-900">{CAT[e.category] ?? e.category}</span>
                      <span className="text-xs text-gray-500">{fmtDay(e.exp_date)}</span>
                    </p>
                    {(e.workers || e.description || e.payee) && (
                      <p className="break-words text-gray-700">{e.workers ? `${e.workers} × ${formatBDT(Number(e.rate))}` : ''}{e.workers && (e.description || e.payee) ? ' · ' : ''}{e.description ?? ''}{e.payee ? `${e.description ? ' · ' : ''}${e.payee}` : ''}</p>
                    )}
                    <p className="text-xs text-gray-500">{e.project_code ?? 'Overhead'} · {METHOD[e.method] ?? e.method}</p>
                  </div>
                  <div className="flex flex-shrink-0 flex-col items-end">
                    <Money value={e.amount} className="font-semibold text-gray-900" />
                    {e.photo_path && <ViewPhoto path={e.photo_path} />}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </LsSection>
    </LsPage>
  )
}
