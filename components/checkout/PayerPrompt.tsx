'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Check, UserRound } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { setCheckoutPayer } from '@/lib/actions/checkout'
import { normalizePayerPhone, showPhone, type CheckoutPayer } from '@/lib/checkout/payer'
import { safeCall } from '@/lib/actions/safe-call'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

export interface PayerInfo { name: string | null; phone: string | null; isBooker: boolean }

/**
 * "Who is paying the bill?" — asked once per checkout, before the first
 * payment. The booker in one tap, or someone else's name and phone.
 */
export function PayerPrompt({ open, onClose, onSaved, checkoutId, booker, current }: {
  open: boolean
  onClose: () => void
  /** Called with the saved payer (e.g. to carry on with the payment that was waiting). */
  onSaved?: (payer: CheckoutPayer) => void
  checkoutId: string
  booker: { name: string; phone: string | null }
  current?: PayerInfo | null
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [same, setSame] = useState(false)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [tried, setTried] = useState(false)

  // Opening: start from the current payer, if any.
  useEffect(() => {
    if (!open) return
    setTried(false)
    if (current?.name && current.isBooker) { setSame(true); setName(''); setPhone('') }
    else if (current?.name) { setSame(false); setName(current.name); setPhone(current.phone ?? '') }
    else { setSame(false); setName(''); setPhone('') }
  }, [open, current?.name, current?.phone, current?.isBooker])

  const nameErr = !same && name.trim().length < 2 ? "Enter the payer's name" : undefined
  const phoneErr = !same && !normalizePayerPhone(phone) ? 'Enter an 11-digit mobile number starting 01' : undefined
  const ready = same || (!nameErr && !phoneErr)

  function save() {
    setTried(true)
    if (!ready) return
    start(async () => {
      const r = await safeCall(() => setCheckoutPayer(checkoutId, { same_as_booker: same, name, phone }))
      if (!r.success) { toast.error(r.error); return }
      onSaved?.(r.data)
      onClose()
      router.refresh()
    })
  }

  const field = 'min-h-[44px] w-full rounded-lg border bg-white px-3 text-base text-gray-900 focus:outline-none focus:ring-2 focus:ring-violet-100'
  return (
    <Modal open={open} onClose={onClose} title="Who is paying the bill?" size="md"
      footer={<>
        <Button variant="outline" size="md" onClick={onClose}>Cancel</Button>
        <Button variant="primary" size="md" loading={pending} disabled={!ready} onClick={save}>Continue</Button>
      </>}>
      <p className="-mt-1 text-sm text-gray-500">One payer for this checkout. Printed on the invoice as “Final payment by”.</p>

      <button type="button" aria-pressed={same}
        onClick={() => { setSame(!same); if (!same) { setName(''); setPhone('') } }}
        className={cn('mt-3 flex w-full items-center gap-3 rounded-xl border-2 p-3 text-left transition-colors',
          same ? 'border-violet-600 bg-violet-50' : 'border-gray-200 bg-white hover:border-violet-300')}>
        <span className={cn('flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full border-2',
          same ? 'border-violet-600 bg-violet-600 text-white' : 'border-gray-300 text-transparent')}>
          <Check size={14} strokeWidth={3} />
        </span>
        <span className="min-w-0">
          <span className="block text-[15px] font-semibold text-gray-900">Same as booker</span>
          <span className="block truncate text-sm text-gray-500">{booker.name}{booker.phone ? ` · ${showPhone(normalizePayerPhone(booker.phone) ?? booker.phone)}` : ''}</span>
        </span>
      </button>

      <div className="my-3 flex items-center gap-2 text-xs text-gray-400 before:h-px before:flex-1 before:bg-gray-200 after:h-px after:flex-1 after:bg-gray-200">or someone else</div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-700">Payer&apos;s name</span>
          <input value={name} autoComplete="off" placeholder="Full name"
            onChange={(e) => { setName(e.target.value); if (e.target.value) setSame(false) }}
            className={cn(field, tried && nameErr && !same ? 'border-red-400' : 'border-gray-300 focus:border-violet-400')} />
          {tried && nameErr && !same && <span className="mt-1 block text-xs text-red-600">{nameErr}</span>}
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-700">Payer&apos;s phone</span>
          <input value={phone} inputMode="tel" autoComplete="off" placeholder="01XXXXXXXXX"
            onChange={(e) => { setPhone(e.target.value); if (e.target.value) setSame(false) }}
            className={cn(field, (tried || phone.length >= 11) && phoneErr && !same ? 'border-red-400' : 'border-gray-300 focus:border-violet-400')} />
          {(tried || phone.length >= 11) && phoneErr && !same && <span className="mt-1 block text-xs text-red-600">{phoneErr}</span>}
        </label>
      </div>
    </Modal>
  )
}

/** "Bill paid by" — the checkout's one payer, with Change while the checkout is open. */
export function PayerCard({ checkoutId, booker, payer, editable, className }: {
  checkoutId: string
  booker: { name: string; phone: string | null }
  payer: PayerInfo
  editable: boolean
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const has = !!payer.name
  if (!has && !editable) {
    return (
      <div className={cn('rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-500', className)}>
        <span className="block text-xs font-medium text-gray-500">Bill paid by</span>—
      </div>
    )
  }
  return (
    <>
      <div className={cn('flex items-center justify-between gap-3 rounded-xl border px-4 py-3',
        has ? 'border-violet-200 bg-violet-50' : 'border-amber-200 bg-amber-50', className)}>
        <div className="min-w-0">
          <span className="block text-xs font-medium text-gray-500">Bill paid by</span>
          {has ? (
            <>
              <span className="text-[15px] font-semibold text-gray-900">{payer.name}</span>
              {payer.isBooker && <span className="ml-1.5 rounded-full bg-violet-100 px-1.5 py-0.5 align-[2px] text-[10px] font-bold text-violet-700">Booker</span>}
              {payer.phone && <span className="block text-xs text-gray-500">{showPhone(payer.phone)}</span>}
            </>
          ) : (
            <span className="text-sm font-medium text-amber-900">Not named yet — needed before the first payment</span>
          )}
        </div>
        {editable && (
          <button type="button" onClick={() => setOpen(true)}
            className="inline-flex min-h-[40px] flex-shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-violet-700 hover:bg-violet-100">
            {has ? 'Change' : <><UserRound size={14} /> Add payer</>}
          </button>
        )}
      </div>
      <PayerPrompt open={open} onClose={() => setOpen(false)} checkoutId={checkoutId} booker={booker} current={payer} />
    </>
  )
}
