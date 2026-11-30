'use client'

import { useEffect, useState } from 'react'
import { Controller, useWatch, type Control, type UseFormSetValue } from 'react-hook-form'
import type { CreateQuoteInput } from '@/lib/validators/quote'

const OTHER = '__other'

/**
 * When the advance is taken in cash: who physically received it. Shown only
 * for cash with an amount; the employee is remembered on this device.
 */
export function CashReceiverField({ control, setValue, receivers, error }: {
  control: Control<CreateQuoteInput>
  setValue: UseFormSetValue<CreateQuoteInput>
  receivers: Array<{ id: string; name: string; designation: string | null }>
  error?: string
}) {
  const [method, paid, empId, typed] = useWatch({ control, name: ['advance_method', 'advance_paid', 'advance_received_by_employee_id', 'advance_received_by_name'] })
  const [other, setOther] = useState(!empId && !!typed)
  const show = method === 'cash' && Number(paid) > 0

  // Pre-select the last person who took cash on this device.
  useEffect(() => {
    if (!show || empId || typed) return
    try {
      const last = window.localStorage.getItem('adv.receiver')
      if (last && receivers.some((r) => r.id === last)) setValue('advance_received_by_employee_id', last, { shouldValidate: true })
    } catch { /* private mode */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show])

  if (!show) return null
  return (
    <div className="mt-3 space-y-2 rounded-lg border border-amber-200 bg-amber-50/60 p-3">
      <label className="field-label">Cash received by <span className="text-red-600">*</span></label>
      <Controller name="advance_received_by_employee_id" control={control} render={({ field }) => (
        <select
          value={other ? OTHER : field.value ?? ''}
          onChange={(e) => {
            const v = e.target.value
            if (v === OTHER) { setOther(true); field.onChange(null) }
            else {
              setOther(false); field.onChange(v || null); setValue('advance_received_by_name', null)
              try { if (v) window.localStorage.setItem('adv.receiver', v) } catch { /* private mode */ }
            }
          }}
          className={`min-h-[44px] w-full rounded-lg border bg-white px-3 text-sm focus:border-forest-600 focus:outline-none ${error ? 'border-red-400' : 'border-gray-300'}`}
        >
          <option value="">— Who took the cash? —</option>
          {receivers.map((r) => <option key={r.id} value={r.id}>{r.name}{r.designation ? ` (${r.designation})` : ''}</option>)}
          <option value={OTHER}>Someone else (type the name)…</option>
        </select>
      )} />
      {other && (
        <Controller name="advance_received_by_name" control={control} render={({ field }) => (
          <input value={field.value ?? ''} onChange={(e) => field.onChange(e.target.value)} placeholder="Name of the person who received the cash"
            className="min-h-[44px] w-full rounded-lg border border-gray-300 bg-white px-3 text-sm focus:border-forest-600 focus:outline-none" />
        )} />
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
      <p className="text-[11px] text-gray-600">The cash shows as “with” this person until accounts confirm it reached the office (Reports → Cash advances).</p>
    </div>
  )
}
