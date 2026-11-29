import { createClient } from '@/lib/supabase/server'

/**
 * Cash advances: who received each one, and whether it has reached the office.
 * Read with the signed-in user's access (Reports).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => createClient() as any

export interface CashAdvanceRow {
  id: string
  booking_id: string
  booking_number: string | null
  customer_name: string | null
  booking_status: string | null
  amount: number
  paid_at: string
  reference: string | null
  received_by_employee_id: string | null
  received_by_name: string | null
  recorded_by_name: string | null
  handed_over_at: string | null
  handed_over_by_name: string | null
  handover_note: string | null
}

/** Cash advances that arrived in the period, plus every one still not handed over. */
export async function getCashAdvances(fromIso: string, toIso: string) {
  const sel = 'id, booking_id, amount, paid_at, reference, received_by_employee_id, received_by_name, recorded_by, handed_over_at, handed_over_by, handover_note, booking:bookings(booking_number, customer_name, status)'
  const [{ data: inPeriod }, { data: open }] = await Promise.all([
    db().from('booking_advance_payments').select(sel).eq('method', 'cash')
      .gte('paid_at', `${fromIso}T00:00:00+06:00`).lte('paid_at', `${toIso}T23:59:59+06:00`).order('paid_at', { ascending: false }),
    db().from('booking_advance_payments').select(sel).eq('method', 'cash').is('handed_over_at', null).order('paid_at', { ascending: true }),
  ])
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const raw = [...((inPeriod ?? []) as any[]), ...((open ?? []) as any[])]
  const userIds = [...new Set(raw.flatMap((r) => [r.recorded_by, r.handed_over_by]).filter(Boolean))] as string[]
  const names = new Map<string, string>()
  if (userIds.length) {
    const { data } = await db().from('user_profiles').select('user_id, full_name').in('user_id', userIds)
    for (const u of (data ?? []) as Array<{ user_id: string; full_name: string }>) names.set(u.user_id, u.full_name)
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const map = (r: any): CashAdvanceRow => {
    const bk = Array.isArray(r.booking) ? r.booking[0] : r.booking
    return {
      id: r.id, booking_id: r.booking_id, booking_number: bk?.booking_number ?? null, customer_name: bk?.customer_name ?? null,
      booking_status: bk?.status ?? null, amount: Number(r.amount), paid_at: r.paid_at, reference: r.reference,
      received_by_employee_id: r.received_by_employee_id, received_by_name: r.received_by_name,
      recorded_by_name: r.recorded_by ? names.get(r.recorded_by) ?? null : null,
      handed_over_at: r.handed_over_at, handed_over_by_name: r.handed_over_by ? names.get(r.handed_over_by) ?? null : null,
      handover_note: r.handover_note,
    }
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const period = ((inPeriod ?? []) as any[]).map(map)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const outstanding = ((open ?? []) as any[]).map(map)

  // Per person: received in the period, handed over in the period, still holding (all time).
  const people = new Map<string, { name: string; received: number; count: number; handed: number; holding: number; holdingCount: number; oldest: string | null }>()
  const key = (r: CashAdvanceRow) => r.received_by_name?.trim() || 'Not recorded'
  for (const r of period) {
    const p = people.get(key(r)) ?? { name: key(r), received: 0, count: 0, handed: 0, holding: 0, holdingCount: 0, oldest: null }
    p.received += r.amount; p.count += 1
    if (r.handed_over_at) p.handed += r.amount
    people.set(key(r), p)
  }
  for (const r of outstanding) {
    const p = people.get(key(r)) ?? { name: key(r), received: 0, count: 0, handed: 0, holding: 0, holdingCount: 0, oldest: null }
    p.holding += r.amount; p.holdingCount += 1
    if (!p.oldest || r.paid_at < p.oldest) p.oldest = r.paid_at
    people.set(key(r), p)
  }
  return {
    period, outstanding,
    people: [...people.values()].sort((a, b) => b.holding - a.holding || b.received - a.received),
    totals: {
      received: period.reduce((s, r) => s + r.amount, 0),
      handed: period.filter((r) => r.handed_over_at).reduce((s, r) => s + r.amount, 0),
      holding: outstanding.reduce((s, r) => s + r.amount, 0),
    },
  }
}
