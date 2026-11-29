'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Trash2, Pencil, AlertCircle, Banknote } from 'lucide-react'
import { NumberInput } from '@/components/ui/NumberInput'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { addAdvancePayment, updateAdvancePayment, deleteAdvancePayment } from '@/lib/actions/bookings'
import { safeCall } from '@/lib/actions/safe-call'
import { toast } from '@/lib/toast'
import { formatBDT } from '@/lib/formatters/currency'
import {
  ADVANCE_METHODS, ADVANCE_METHOD_LABEL,
  type AdvancePaymentRow, type AdvanceMethod,
} from '@/lib/bookings/advance-methods'
import {
  requiresAccount, missingAccountError, ACCOUNT_LABEL, ACCOUNT_PLACEHOLDER,
} from '@/lib/payments/account-rules'

/** 'YYYY-MM-DDTHH:mm' in Dhaka time — what a datetime-local input expects. */
function dhakaLocal(at: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(at)
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? '00'
  return `${g('year')}-${g('month')}-${g('day')}T${g('hour')}:${g('minute')}`
}
const nowDhakaLocal = () => dhakaLocal(new Date())

function fmtWhen(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Dhaka',
  })
}

/**
 * The advance ledger.
 *
 * Advances arrive in steps — ৳20,000 by bKash today, the rest by bank transfer
 * next week. Each instalment is its own line with the date, the time and the
 * method it came through, so the booking shows how the money actually arrived
 * and the money-received report can bucket each part on its own day.
 */
export function AdvancePaymentsPanel({
  bookingId, payments, advanceRequired, disabled, cancelled, accounts = [], receivers = [],
}: {
  bookingId:       string
  payments:        AdvancePaymentRow[]
  advanceRequired: number
  disabled?:       boolean
  /** The booking is cancelled. Its ledger stays editable — the money arrived
   *  before the cancellation and can still be mis-keyed — but say so. */
  cancelled?:      boolean
  /** Where the money lands — banks, wallets, terminals. */
  accounts?:       Array<{
    id: string; display_name: string; method: string; bank_name: string | null
    is_advance_default?: boolean
  }>
  /** Staff who can take cash (active employees). */
  receivers?:      Array<{ id: string; name: string; designation: string | null }>
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [open, setOpen]  = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** The instalment being corrected, or null when logging a new one. */
  const [editing, setEditing] = useState<AdvancePaymentRow | null>(null)

  const [amount, setAmount] = useState(0)
  const [method, setMethod] = useState<AdvanceMethod>('bkash')
  const [paidAt, setPaidAt] = useState(nowDhakaLocal)
  const [reference, setReference] = useState('')
  const matching = accounts.filter((a) => a.method === method)
  const [accountId, setAccountId] = useState<string>('')
  // Who physically took the cash: an employee from the list, or a typed name.
  const OTHER = '__other'
  const lastReceiver = () => { try { const v = window.localStorage.getItem('adv.receiver') ?? ''; return receivers.some((r) => r.id === v) ? v : '' } catch { return '' } }
  const [receiverId, setReceiverId] = useState<string>('')
  const [receiverName, setReceiverName] = useState('')
  const isCash = method === 'cash'

  // Advances land in a fixed place per tender — a bank transfer is always EBL —
  // so where a default is flagged the destination is shown, not asked for.
  const fixed = matching.find((a) => a.is_advance_default)
    ?? (matching.length === 1 ? matching[0] : undefined)
  // A card advance is the exception: three POS machines, so it must be chosen.
  const mustChoose = requiresAccount(method) && !fixed && matching.length > 0
  const effectiveAccountId = fixed?.id ?? accountId
  const blocked = mustChoose && !effectiveAccountId

  const total = payments.reduce((s, p) => s + p.amount, 0)
  const due   = Math.max(0, advanceRequired - total)

  function reset() {
    setReceiverId(''); setReceiverName('')
    setAmount(0); setReference(''); setAccountId(''); setPaidAt(nowDhakaLocal())
    setEditing(null); setOpen(false); setError(null)
  }

  /** Open the form on an existing instalment — a wrong amount, a bKash logged
   *  as a bank transfer, the wrong day — with its values filled in. */
  function startEdit(p: AdvancePaymentRow) {
    setEditing(p)
    setAmount(p.amount)
    setMethod(p.method)
    setPaidAt(dhakaLocal(new Date(p.paid_at)))
    setReference(p.reference ?? '')
    setAccountId(p.account_id ?? '')
    setReceiverId(p.received_by_employee_id ?? (p.received_by_name ? OTHER : ''))
    setReceiverName(p.received_by_employee_id ? '' : p.received_by_name ?? '')
    setError(null)
    setOpen(true)
  }

  function submit() {
    if (amount <= 0) { setError('Enter the amount received'); return }
    if (blocked) { setError(missingAccountError(method)); return }
    if (isCash && !receiverId) { setError('Who received the cash? Pick the employee.'); return }
    if (isCash && receiverId === OTHER && !receiverName.trim()) { setError('Type the name of the person who received the cash'); return }
    setError(null)
    start(async () => {
      const payload = {
        amount, method, paid_at: paidAt, reference: reference || null,
        account_id: effectiveAccountId || null,
        received_by_employee_id: isCash && receiverId && receiverId !== OTHER ? receiverId : null,
        received_by_name: isCash && receiverId === OTHER ? receiverName.trim() : null,
      }
      const r = await safeCall(() => editing
        ? updateAdvancePayment(editing.id, payload)
        : addAdvancePayment(bookingId, payload))
      if (!r.success) { setError(r.error); return }
      if (isCash && receiverId && receiverId !== OTHER) { try { window.localStorage.setItem('adv.receiver', receiverId) } catch { /* private mode */ } }
      toast.success(editing
        ? `Instalment corrected — ${formatBDT(amount)} ${ADVANCE_METHOD_LABEL[method]}`
        : `${formatBDT(amount)} logged — ${ADVANCE_METHOD_LABEL[method]}`)
      reset()
      router.refresh()
    })
  }

  function remove(id: string) {
    if (!confirm('Remove this advance instalment? The advance total will be recalculated.')) return
    start(async () => {
      const r = await safeCall(() => deleteAdvancePayment(id))
      if (!r.success) { toast.error(r.error); return }
      toast.success('Instalment removed')
      router.refresh()
    })
  }

  return (
    <div className="space-y-3 border-t border-gray-100 pt-4">
      <div className="flex items-center justify-between">
        <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gray-500">
          <Banknote size={13} /> Advance payments
        </h4>
        <span className="font-mono text-sm font-bold text-gray-900">{formatBDT(total)}</span>
      </div>

      {payments.length === 0 ? (
        <p className="rounded-lg border border-dashed border-gray-300 px-3 py-3 text-center text-xs text-gray-500">
          No advance logged yet.
        </p>
      ) : (
        <ul className="divide-y divide-gray-100 overflow-hidden rounded-lg border border-gray-200">
          {payments.map((p) => (
            <li key={p.id} className="flex items-center gap-2 px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-gray-900">
                  {formatBDT(p.amount)}
                  <span className="ml-1.5 rounded-full bg-forest-50 px-1.5 py-0.5 text-[10px] font-semibold text-forest-800">
                    {ADVANCE_METHOD_LABEL[p.method] ?? p.method}
                  </span>
                </span>
                <span className="block text-[11px] text-gray-500">
                  {fmtWhen(p.paid_at)}
                  {p.reference ? ` · ref ${p.reference}` : ''}
                </span>
                {p.method === 'cash' && (
                  <span className="block text-[11px]">
                    <span className="text-gray-600">Received by <b className="text-gray-800">{p.received_by_name ?? 'not recorded'}</b></span>
                    {' · '}
                    {p.handed_over_at
                      ? <span className="text-emerald-700">handed over {fmtWhen(p.handed_over_at)}</span>
                      : <span className="font-medium text-amber-700">cash still with {p.received_by_name ? p.received_by_name.split(' ')[0] : 'staff'}</span>}
                  </span>
                )}
              </span>
              {!disabled && (
                <>
                  <button
                    type="button" onClick={() => startEdit(p)} disabled={pending}
                    aria-label="Correct instalment" title="Correct amount, method or date"
                    className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-gray-500 hover:text-forest-700 disabled:opacity-40"
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button" onClick={() => remove(p.id)} disabled={pending}
                    aria-label="Remove instalment"
                    className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-red-500 disabled:opacity-40"
                  >
                    <Trash2 size={13} />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {due > 0 && payments.length > 0 && !cancelled && (
        <p className="text-xs text-amber-700">
          {formatBDT(due)} of the required advance is still outstanding.
        </p>
      )}
      {cancelled && (
        <p className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-600">
          This booking is cancelled. Its advance can still be corrected here — every change is
          recorded in the Audit Log.
        </p>
      )}

      {error && (
        <p className="flex items-start gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertCircle size={13} className="mt-0.5 flex-shrink-0" /> {error}
        </p>
      )}

      {!disabled && (open ? (
        <div className="space-y-2 rounded-lg border border-forest-200 bg-forest-50/40 p-3">
          {editing && (
            <p className="text-xs font-medium text-forest-800">
              Correcting the {formatBDT(editing.amount)} {ADVANCE_METHOD_LABEL[editing.method] ?? editing.method} instalment
              of {fmtWhen(editing.paid_at)} — the previous values stay in the booking history.
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <NumberInput label="Amount received" prefix="৳" value={amount} onChange={setAmount} />
            <div>
              <label className="field-label">Received via</label>
              <select
                value={method}
                onChange={(e) => {
                  const m = e.target.value as AdvanceMethod
                  setMethod(m)
                  if (m === 'cash' && !receiverId && !editing) setReceiverId(lastReceiver())
                }}
                className="min-h-[42px] w-full rounded-lg border border-gray-300 bg-white px-2 text-sm"
              >
                {ADVANCE_METHODS.map((m) => (
                  <option key={m} value={m}>{ADVANCE_METHOD_LABEL[m]}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="field-label">When it arrived</label>
              <input
                type="datetime-local" value={paidAt}
                onChange={(e) => setPaidAt(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-gray-300 px-2 text-sm"
              />
            </div>
            <Input
              label="Reference (optional)"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="bKash trx / slip no."
            />
          </div>
          {isCash && (
            <div className="space-y-2">
              <label className="field-label">Received by <span className="text-red-600">*</span></label>
              <select
                value={receiverId}
                onChange={(e) => setReceiverId(e.target.value)}
                className={`min-h-[42px] w-full rounded-lg border bg-white px-2 text-sm ${isCash && !receiverId && error ? 'border-red-400 ring-1 ring-red-200' : 'border-gray-300'}`}
              >
                <option value="">— Who took the cash? —</option>
                {receivers.map((r) => <option key={r.id} value={r.id}>{r.name}{r.designation ? ` (${r.designation})` : ''}</option>)}
                <option value={OTHER}>Someone else (type the name)…</option>
              </select>
              {receiverId === OTHER && (
                <Input value={receiverName} onChange={(e) => setReceiverName(e.target.value)} placeholder="Name of the person who received the cash" />
              )}
              <p className="text-[11px] text-gray-500">The cash stays listed as “with” this person until accounts confirm the handover (Reports → Cash advances).</p>
            </div>
          )}
          {accounts.length > 0 && (fixed ? (
            <p className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-gray-600">
              Lands in <strong className="text-gray-900">{fixed.display_name}</strong>
              {fixed.bank_name ? ` · ${fixed.bank_name}` : ''} — fixed for{' '}
              {ADVANCE_METHOD_LABEL[method]?.toLowerCase() ?? method} advances.
            </p>
          ) : (
            <div>
              <label className={`field-label ${mustChoose ? 'text-forest-800' : ''}`}>
                {ACCOUNT_LABEL[method] ?? 'Landed in'}
                {mustChoose && <span className="ml-1 text-red-600">*</span>}
              </label>
              <select
                value={effectiveAccountId}
                onChange={(e) => setAccountId(e.target.value)}
                className={`min-h-[42px] w-full rounded-lg border bg-white px-2 text-sm ${
                  blocked ? 'border-red-400 ring-1 ring-red-200' : 'border-gray-300'}`}
              >
                <option value="">
                  {ACCOUNT_PLACEHOLDER[method] ?? '— not specified —'}
                </option>
                {(matching.length ? matching : accounts).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.display_name}{a.bank_name ? ` · ${a.bank_name}` : ''}
                  </option>
                ))}
              </select>
            </div>
          ))}
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="md" className="flex-1"
              onClick={reset}>
              Cancel
            </Button>
            <Button type="button" variant="primary" size="md" className="flex-1"
              loading={pending} disabled={blocked} onClick={submit}>
              {editing ? 'Save correction' : 'Log payment'}
            </Button>
          </div>
        </div>
      ) : (
        <Button type="button" variant="outline" size="md" className="w-full gap-1.5"
          onClick={() => { setOpen(true); setPaidAt(nowDhakaLocal()) }}>
          <Plus size={14} /> Log an advance payment
        </Button>
      ))}
    </div>
  )
}
