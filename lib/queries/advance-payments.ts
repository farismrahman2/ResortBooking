import { createClient, createServiceClient } from '@/lib/supabase/server'
import { isMissingRelation } from '@/lib/supabase/errors'
import type { AdvancePaymentRow } from '@/lib/bookings/advance-methods'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => createClient() as any

export type { AdvancePaymentRow }

/** Every advance instalment against a booking, oldest first. */
export async function listAdvancePayments(bookingId: string): Promise<AdvancePaymentRow[]> {
  const { data, error } = await db()
    .from('booking_advance_payments')
    .select('*')
    .eq('booking_id', bookingId)
    .order('paid_at', { ascending: true })
  // The ledger is optional until migration 003 runs — an absent table means
  // "no instalments recorded", not a broken booking page.
  if (error) {
    if (isMissingRelation(error)) return []
    throw new Error(`[advancePayments] ${error.message}`)
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return ((data ?? []) as any[]).map((r) => ({ ...r, amount: Number(r.amount) })) as AdvancePaymentRow[]
}

/**
 * Staff who can receive a cash advance: active employees, names only. Read
 * with the server's access because most booking roles can't open HR records.
 */
export async function listCashReceivers(): Promise<Array<{ id: string; name: string; designation: string | null }>> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (createServiceClient({ fresh: true }) as any).from('employees')
    .select('id, full_name, designation').in('employment_status', ['active', 'on_leave']).order('full_name')
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return ((data ?? []) as any[]).map((e) => ({ id: e.id, name: e.full_name, designation: e.designation ?? null }))
}
