'use server'

import { revalidatePath } from 'next/cache'
import { createServiceClient } from '@/lib/supabase/server'
import { requirePermission, getCurrentUserContext } from '@/lib/auth/permissions'
import { flagAlert } from '@/lib/auth/alerts'
import { formatBDT } from '@/lib/formatters/currency'
import type { ActionResult } from './types'

// Handover only stamps who/when on existing cash rows. Accountants can't edit
// bookings, so after the permission check the write uses the server's access.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => createServiceClient() as any

/**
 * Accounts confirm that cash advances reached the office (cash drawer /
 * accounts). Needs Expenses write (accountant, manager, admin).
 */
export async function confirmCashHandover(paymentIds: string[], note?: string): Promise<ActionResult> {
  await requirePermission('expenses', 'write')
  const ctx = await getCurrentUserContext()
  if (!ctx) return { success: false, error: 'Not signed in' }
  const ids = [...new Set(paymentIds)].filter(Boolean)
  if (!ids.length) return { success: false, error: 'Tick the cash payments that were handed over' }
  const { data: rows } = await db().from('booking_advance_payments')
    .select('id, amount, method, handed_over_at, received_by_name').in('id', ids)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const open = ((rows ?? []) as any[]).filter((r) => r.method === 'cash' && !r.handed_over_at)
  if (!open.length) return { success: false, error: 'Those payments are already handed over' }
  const { error } = await db().from('booking_advance_payments').update({
    handed_over_at: new Date().toISOString(), handed_over_by: ctx.user_id, handover_note: note?.trim() || null,
  }).in('id', open.map((r) => r.id)).is('handed_over_at', null)
  if (error) return { success: false, error: error.message }
  revalidatePath('/reports/cash-advances')
  return { success: true }
}

/** Admin correction: mark a handover as not done (logged). */
export async function undoCashHandover(paymentId: string): Promise<ActionResult> {
  const ctx = await getCurrentUserContext()
  if (!ctx || ctx.profile.role.slug !== 'admin') return { success: false, error: 'Only the admin can undo a handover' }
  const { data: r } = await db().from('booking_advance_payments').select('id, booking_id, amount, received_by_name, handed_over_at').eq('id', paymentId).maybeSingle()
  if (!r?.handed_over_at) return { success: false, error: 'Not handed over yet' }
  const { error } = await db().from('booking_advance_payments').update({ handed_over_at: null, handed_over_by: null, handover_note: null }).eq('id', paymentId)
  if (error) return { success: false, error: error.message }
  await flagAlert({
    event_type: 'advance_corrected', entity_type: 'booking', entity_id: r.booking_id,
    summary: `Cash handover undone: ${formatBDT(Number(r.amount))} received by ${r.received_by_name ?? 'unknown'}`,
    payload: { payment_id: paymentId }, created_by: ctx.user_id,
  })
  revalidatePath('/reports/cash-advances')
  return { success: true }
}
