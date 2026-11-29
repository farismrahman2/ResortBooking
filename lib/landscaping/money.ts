/**
 * LANDSCAPING — money rules, kept pure so every screen and report agrees.
 *
 *   requisition (approved budget) → supplier bills → payments (full or part)
 *   cash float: given − returned − cash paid out (bills + expenses)
 *   project:    contract + variations − client receipts = still owed;
 *               spent = bills + direct expenses; profit = contract − spent
 */

const r2 = (n: number) => Math.round(n * 100) / 100
const sum = (xs: number[]) => r2(xs.reduce((s, x) => s + Number(x || 0), 0))

export interface ItemLine { qty: number; unit_price: number }
export const lineAmount = (l: ItemLine) => r2(Number(l.qty) * Number(l.unit_price))
export const requisitionTotal = (items: ItemLine[]) => sum(items.map(lineAmount))

export type BillStatus = 'unpaid' | 'part_paid' | 'paid'
export function billStatus(amount: number, paid: number): BillStatus {
  if (paid <= 0) return 'unpaid'
  return paid + 0.005 >= amount ? 'paid' : 'part_paid'
}

/** Approved vs. billed vs. paid for one requisition. */
export function requisitionSpend(approved: number, bills: Array<{ amount: number; paid: number }>) {
  const billed = sum(bills.map((b) => b.amount))
  const paid = sum(bills.map((b) => b.paid))
  return {
    approved: r2(approved), billed, paid,
    unpaid: r2(billed - paid),
    remainingBudget: r2(approved - billed),
    overBudget: billed > approved + 0.005,
    overBy: r2(Math.max(0, billed - approved)),
  }
}

/** What an accountant should be holding. */
export function floatBalance(m: { given: number[]; returned: number[]; paidBills: number[]; expenses: number[] }) {
  const given = sum(m.given), returned = sum(m.returned)
  const spent = r2(sum(m.paidBills) + sum(m.expenses))
  return { given, returned, spent, balance: r2(given - returned - spent) }
}

/** One project's figures. */
export function projectFinancials(p: {
  contract: number; variations: number[]; receipts: number[]
  bills: number[]; billPayments: number[]; expenses: number[]
}) {
  const contractTotal = r2(Number(p.contract) + sum(p.variations))
  const received = sum(p.receipts)
  const billed = sum(p.bills), expenses = sum(p.expenses)
  const spent = r2(billed + expenses)
  const profit = r2(contractTotal - spent)
  return {
    contractTotal, received,
    owedByClient: r2(contractTotal - received),
    billed, billsPaid: sum(p.billPayments), billsUnpaid: r2(billed - sum(p.billPayments)),
    expenses, spent, profit,
    margin: contractTotal > 0 ? Math.round((profit / contractTotal) * 1000) / 10 : null,
    spentPct: contractTotal > 0 ? Math.round((spent / contractTotal) * 1000) / 10 : null,
    cashPosition: r2(received - sum(p.billPayments) - expenses),
  }
}

/** A supplier's ledger: opening dues + bills − payments. */
export function supplierBalance(opening: number, bills: number[], payments: number[]) {
  const billed = sum(bills), paid = sum(payments)
  return { opening: r2(opening), billed, paid, owed: r2(Number(opening) + billed - paid) }
}

/** Next requisition number: one past the highest used, never below the paper slips' run. */
export const nextReqNo = (highestUsed: number | null, paperStart = 33) => Math.max(paperStart, (highestUsed ?? 0) + 1)
export const formatReqNo = (n: number) => String(n).padStart(5, '0')

/** Who may act on a requisition at its current step — never on your own. */
export function canActOnRequisition(
  step: 'check' | 'approve',
  req: { status: string; prepared_by: string | null; checked_by?: string | null },
  me: { user_id: string; can_check: boolean; can_approve: boolean; is_admin: boolean },
): { ok: true } | { ok: false; reason: string } {
  if (req.prepared_by && req.prepared_by === me.user_id) return { ok: false, reason: 'You prepared this requisition — someone else must check and approve it.' }
  if (step === 'check') {
    if (req.status !== 'submitted') return { ok: false, reason: 'Only a submitted requisition can be checked.' }
    if (!me.can_check && !me.is_admin) return { ok: false, reason: 'You are not set as a checker.' }
    return { ok: true }
  }
  if (req.status !== 'checked') return { ok: false, reason: 'A requisition must be checked before it is approved.' }
  if (req.checked_by && req.checked_by === me.user_id) return { ok: false, reason: 'You checked this one — a different person must approve it.' }
  if (!me.can_approve && !me.is_admin) return { ok: false, reason: 'You are not set as an approver.' }
  return { ok: true }
}

// ─── Sub-projects and project accounts ──────────────────────────────────────

export interface ProjectInputs {
  contract: number; variations: number[]; receipts: number[]
  bills: number[]; billPayments: number[]; expenses: number[]
}

/**
 * A main project's figures including its sub-projects. The client contract
 * (and its changes) is the main project's; a sub-project's own contract value
 * is only its budget, so it isn't added again. Money in and money out of every
 * sub-project count toward the main project.
 */
export function withSubProjects(main: ProjectInputs, subs: ProjectInputs[]) {
  return projectFinancials({
    contract: main.contract,
    variations: [...main.variations, ...subs.flatMap((s) => s.variations)],
    receipts: [...main.receipts, ...subs.flatMap((s) => s.receipts)],
    bills: [...main.bills, ...subs.flatMap((s) => s.bills)],
    billPayments: [...main.billPayments, ...subs.flatMap((s) => s.billPayments)],
    expenses: [...main.expenses, ...subs.flatMap((s) => s.expenses)],
  })
}

/** A sub-project against its own budget. */
export function subProjectBudget(budget: number, spent: number) {
  return {
    budget: r2(budget), spent: r2(spent), remaining: r2(budget - spent),
    usedPct: budget > 0 ? Math.round((spent / budget) * 1000) / 10 : null,
    overBudget: budget > 0 && spent > budget + 0.005,
  }
}

export interface AccountEntry { date: string; direction: 'in' | 'out'; amount: number; label: string; where?: string | null }

/** A project's account: every taka in and out, oldest first, with a running balance. */
export function accountStatement(entries: AccountEntry[]) {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date) || (a.direction === 'in' ? -1 : 1))
  let bal = 0
  const lines = sorted.map((e) => {
    bal = r2(bal + (e.direction === 'in' ? e.amount : -e.amount))
    return { ...e, amount: r2(e.amount), balance: bal }
  })
  const totalIn = sum(sorted.filter((e) => e.direction === 'in').map((e) => e.amount))
  const totalOut = sum(sorted.filter((e) => e.direction === 'out').map((e) => e.amount))
  return { lines, totalIn, totalOut, balance: r2(totalIn - totalOut) }
}

// ─── Pick lists & analysis ──────────────────────────────────────────────────

/** Item names compared loosely: "Brick  Chips " and "brick chips" are the same item. */
export const itemKey = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')

export interface RateRow { description: string; unit: string | null; unit_price: number; date: string; req_no?: number; project?: string | null; suppliers?: string[] }

/** The latest unit and rate for each item, newest first — what the form suggests next time. */
export function lastRates(rows: RateRow[]) {
  const latest = new Map<string, RateRow>()
  for (const r of [...rows].sort((a, b) => b.date.localeCompare(a.date) || (b.req_no ?? 0) - (a.req_no ?? 0))) {
    const k = itemKey(r.description)
    if (k && r.unit_price > 0 && !latest.has(k)) latest.set(k, r)
  }
  return latest
}

/** How much higher than last time, in percent, when it is more than `limit` percent; otherwise null. */
export function rateJump(rate: number, lastRate: number | null | undefined, limit = 15): number | null {
  if (!lastRate || lastRate <= 0 || !(rate > 0)) return null
  const pct = Math.round(((rate - lastRate) / lastRate) * 1000) / 10
  return pct > limit ? pct : null
}

/** Each item's rate over time: first, last, lowest, highest and the change. */
export function priceHistory(rows: RateRow[]) {
  const groups = new Map<string, RateRow[]>()
  for (const r of rows) {
    const k = itemKey(r.description)
    if (!k || !(r.unit_price > 0)) continue
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k)!.push(r)
  }
  return [...groups.values()].map((g) => {
    const s = [...g].sort((a, b) => a.date.localeCompare(b.date) || (a.req_no ?? 0) - (b.req_no ?? 0))
    const first = s[0], last = s[s.length - 1]
    const rates = s.map((x) => x.unit_price)
    return {
      item: last.description.trim(), unit: last.unit, times: s.length,
      first: first.unit_price, last: last.unit_price, low: Math.min(...rates), high: Math.max(...rates),
      changePct: first.unit_price > 0 ? Math.round(((last.unit_price - first.unit_price) / first.unit_price) * 1000) / 10 : null,
      lines: s.reverse(),
    }
  }).sort((a, b) => b.times - a.times || a.item.localeCompare(b.item))
}

/** Money grouped by a label (category, requester…), largest first, with each one's share. */
export function groupSpend(rows: Array<{ key: string; amount: number }>) {
  const m = new Map<string, number>()
  for (const r of rows) m.set(r.key, (m.get(r.key) ?? 0) + r.amount)
  const total = sum([...m.values()])
  return [...m.entries()].map(([key, amount]) => ({ key, amount: r2(amount), pct: total > 0 ? Math.round((amount / total) * 1000) / 10 : 0 }))
    .sort((a, b) => b.amount - a.amount)
}

/**
 * Who may still change a requisition. The preparer (or admin) can fix it while
 * it is a draft, sent back, or sent but not yet checked; the admin can also fix
 * a checked one. Once approved it is locked. Fixing a sent one keeps it sent.
 */
export function editRule(status: string, isPreparer: boolean, isAdmin: boolean):
  { ok: true; alreadySent: boolean; keepApproved?: boolean } | { ok: false; why: string } {
  if (!isPreparer && !isAdmin) return { ok: false, why: 'Only the person who prepared it can edit it' }
  if (status === 'draft' || status === 'rejected') return { ok: true, alreadySent: false }
  if (status === 'submitted') return { ok: true, alreadySent: true }
  if (status === 'checked') return isAdmin ? { ok: true, alreadySent: true } : { ok: false, why: 'It has been checked — ask the admin to fix it' }
  // The admin may correct an approved one; it stays approved and the change is logged.
  if (status === 'approved') return isAdmin ? { ok: true, alreadySent: true, keepApproved: true } : { ok: false, why: 'It is approved — ask the admin to fix it' }
  return { ok: false, why: 'This requisition cannot be edited' }
}

/**
 * May this person approve a requisition they prepared, in one step? Only
 * approvers and the admin. Everyone else still goes prepared → checked → approved.
 */
export function canSelfApprove(status: string, me: { can_approve: boolean; is_admin: boolean }): { ok: true } | { ok: false; reason: string } {
  if (!me.can_approve && !me.is_admin) return { ok: false, reason: 'Only approvers can approve their own requisition.' }
  if (!['draft', 'rejected', 'submitted', 'checked'].includes(status)) return { ok: false, reason: 'This requisition cannot be approved now.' }
  return { ok: true }
}

/**
 * Who may delete a requisition: the admin, any time it has no bills; the
 * preparer, while it is not yet approved and has no bills.
 */
export function deleteRule(status: string, hasBills: boolean, isPreparer: boolean, isAdmin: boolean): { ok: true } | { ok: false; why: string } {
  if (hasBills) return { ok: false, why: 'It has supplier bills — remove those first, or cancel it instead' }
  if (isAdmin) return { ok: true }
  if (!isPreparer) return { ok: false, why: 'Only the person who prepared it, or the admin, can delete it' }
  if (status === 'approved') return { ok: false, why: 'It is approved — ask the admin to delete it' }
  return { ok: true }
}

/**
 * Who may change a requisition's number: the admin at any time; the person
 * who prepared it until it is approved. A reason is always required, and the
 * old number is kept in its history.
 */
export function renumberRule(status: string, isPreparer: boolean, isAdmin: boolean): { ok: true } | { ok: false; why: string } {
  if (isAdmin) return { ok: true }
  if (!isPreparer) return { ok: false, why: 'Only the person who prepared it, or the admin, can change its number' }
  if (status === 'approved') return { ok: false, why: 'It is approved — ask the admin to change the number' }
  if (status === 'cancelled') return { ok: false, why: 'It is cancelled' }
  return { ok: true }
}

/** Earlier numbers after a change: old number added, the new one removed, no repeats. */
export function nextPreviousNos(previous: number[], oldNo: number, newNo: number): number[] {
  return [...new Set([...previous, oldNo])].filter((n) => n !== newNo)
}
