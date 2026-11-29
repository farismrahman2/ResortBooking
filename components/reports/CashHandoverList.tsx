'use client'

import { useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CheckCheck, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import { confirmCashHandover, undoCashHandover } from '@/lib/actions/cash-advances'
import { safeCall } from '@/lib/actions/safe-call'
import { toast } from '@/lib/toast'
import { formatBDT } from '@/lib/formatters/currency'
import type { CashAdvanceRow } from '@/lib/queries/cash-advances'

const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const daysAgo = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)

/** Cash still with staff: tick what was handed in, confirm in one step. */
export function CashHandoverList({ rows, canConfirm }: { rows: CashAdvanceRow[]; canConfirm: boolean }) {
  const router = useRouter()
  const confirm = useConfirm()
  const [pending, start] = useTransition()
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [person, setPerson] = useState('')
  const [note, setNote] = useState('')
  const people = useMemo(() => [...new Set(rows.map((r) => r.received_by_name?.trim() || 'Not recorded'))].sort(), [rows])
  const shown = rows.filter((r) => !person || (r.received_by_name?.trim() || 'Not recorded') === person)
  const sum = shown.filter((r) => picked.has(r.id)).reduce((s, r) => s + r.amount, 0)
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n })

  async function save() {
    const ids = shown.filter((r) => picked.has(r.id)).map((r) => r.id)
    if (!ids.length) { toast.error('Tick the payments that were handed over'); return }
    if (!(await confirm({ title: `Confirm ${formatBDT(sum)} received in the office?`, description: `${ids.length} cash payment${ids.length === 1 ? '' : 's'}${person ? ` from ${person}` : ''}. You are recorded as the person who confirmed it.`, confirmLabel: 'Confirm handover' }))) return
    start(async () => {
      const r = await safeCall(() => confirmCashHandover(ids, note))
      if (!r.success) { toast.error(r.error); return }
      toast.success(`${formatBDT(sum)} marked as handed over`)
      setPicked(new Set()); setNote(''); router.refresh()
    })
  }

  if (!rows.length) return <p className="px-4 py-6 text-center text-sm text-gray-500">No cash is waiting — every cash advance has been handed over.</p>
  return (
    <div>
      <div className="flex flex-wrap items-end gap-2 border-b border-gray-100 px-4 py-3">
        <div>
          <label className="field-label">Person</label>
          <select value={person} onChange={(e) => { setPerson(e.target.value); setPicked(new Set()) }} className="min-h-[40px] rounded-lg border border-gray-300 bg-white px-2 text-sm">
            <option value="">Everyone</option>
            {people.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        {canConfirm && (
          <button type="button" className="min-h-[40px] rounded-lg border border-gray-300 bg-white px-3 text-sm" onClick={() => setPicked(new Set(shown.map((r) => r.id)))}>Tick all shown</button>
        )}
      </div>
      <ul className="divide-y divide-gray-100">
        {shown.map((r) => {
          const age = daysAgo(r.paid_at)
          return (
            <li key={r.id}>
              <label className={`flex items-start gap-3 px-4 py-3 ${canConfirm ? 'cursor-pointer hover:bg-gray-50' : ''}`}>
                {canConfirm && <input type="checkbox" checked={picked.has(r.id)} onChange={() => toggle(r.id)} className="mt-1 h-5 w-5 flex-shrink-0 rounded border-gray-300" />}
                <span className="min-w-0 flex-1">
                  <span className="block text-sm"><b>{r.received_by_name ?? 'Not recorded'}</b> received <b className="font-mono">{formatBDT(r.amount)}</b></span>
                  <span className="block text-xs text-gray-500">
                    {when(r.paid_at)} · <Link href={`/bookings/${r.booking_id}`} className="text-forest-700 hover:underline" onClick={(e) => e.stopPropagation()}>{r.booking_number ?? 'booking'}</Link> {r.customer_name ? `· ${r.customer_name}` : ''}{r.recorded_by_name ? ` · logged by ${r.recorded_by_name}` : ''}
                  </span>
                </span>
                <span className={`flex-shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${age >= 3 ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'}`}>{age === 0 ? 'today' : `${age} day${age === 1 ? '' : 's'}`}</span>
              </label>
            </li>
          )
        })}
      </ul>
      {canConfirm && (
        <div className="sticky bottom-0 flex flex-wrap items-end gap-2 border-t border-gray-200 bg-white/95 px-4 py-3 backdrop-blur">
          <div className="min-w-[200px] flex-1"><Input label="Note (optional)" placeholder="e.g. counted by Rahim, put in the cash box" value={note} onChange={(e) => setNote(e.target.value)} /></div>
          <Button variant="primary" size="md" className="min-h-[40px] gap-1.5" loading={pending} onClick={save} disabled={!picked.size}>
            <CheckCheck size={15} /> Confirm handover{picked.size ? ` · ${formatBDT(sum)}` : ''}
          </Button>
        </div>
      )}
    </div>
  )
}

/** Admin: undo a handover marked by mistake. */
export function UndoHandoverButton({ id }: { id: string }) {
  const router = useRouter()
  const confirm = useConfirm()
  const [pending, start] = useTransition()
  return (
    <button type="button" disabled={pending} title="Undo handover" aria-label="Undo handover"
      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-red-600"
      onClick={async () => {
        if (!(await confirm({ title: 'Undo this handover?', description: 'The cash goes back to "still with" the person. Recorded in the Audit Log.', confirmLabel: 'Undo', danger: true }))) return
        start(async () => { const r = await safeCall(() => undoCashHandover(id)); if (!r.success) toast.error(r.error); else { toast.success('Handover undone'); router.refresh() } })
      }}><Undo2 size={15} /></button>
  )
}
