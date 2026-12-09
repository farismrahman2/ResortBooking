import { z } from 'zod'

/**
 * Who paid the bill at checkout — one payer per checkout, named before the
 * first payment: the booker in one tap, or someone else's name and phone.
 * Shared by the prompt (client) and the server action, so both apply the
 * same rules.
 */

/** "+880 1819-999140", "8801819999140", "01819 999140" → "01819999140". Null if not a BD mobile. */
export function normalizePayerPhone(raw: string | null | undefined): string | null {
  if (!raw) return null
  let d = raw.replace(/\D/g, '')
  if (d.startsWith('880')) d = '0' + d.slice(3)
  return /^01[3-9]\d{8}$/.test(d) ? d : null
}

export const setPayerSchema = z.object({
  same_as_booker: z.boolean().default(false),
  name:  z.string().trim().max(120).optional().default(''),
  phone: z.string().trim().max(30).optional().default(''),
}).superRefine((v, ctx) => {
  if (v.same_as_booker) return
  if (v.name.length < 2) ctx.addIssue({ code: 'custom', path: ['name'], message: "Enter the payer's name" })
  if (!normalizePayerPhone(v.phone)) ctx.addIssue({ code: 'custom', path: ['phone'], message: 'Enter an 11-digit mobile number starting 01' })
})
export type SetPayerInput = z.input<typeof setPayerSchema>

export interface CheckoutPayer {
  name:     string
  phone:    string | null
  isBooker: boolean
}

/** The payer to store: the booker's own details, or the typed ones (phone normalised). */
export function resolvePayer(input: z.output<typeof setPayerSchema>, booking: { customer_name: string; customer_phone: string | null }): CheckoutPayer {
  if (input.same_as_booker) {
    return { name: booking.customer_name.trim(), phone: normalizePayerPhone(booking.customer_phone) ?? (booking.customer_phone?.trim() || null), isBooker: true }
  }
  return { name: input.name.trim(), phone: normalizePayerPhone(input.phone), isBooker: false }
}

/** 01819999140 → 01819-999140 for display. */
export function showPhone(p: string | null | undefined): string {
  if (!p) return ''
  const d = p.replace(/\D/g, '')
  return d.length === 11 ? `${d.slice(0, 5)}-${d.slice(5)}` : p
}
