'use client'

import { useState, useTransition } from 'react'
import { Trash2, Plus } from 'lucide-react'
import { addHolidayDate, deleteHolidayDate, setHolidayRate } from '@/lib/actions/settings'
import type { HolidayDateRow } from '@/lib/supabase/types'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { formatDate } from '@/lib/formatters/dates'
import { safeCall } from '@/lib/actions/safe-call'

interface HolidayManagerProps {
  initialHolidays: HolidayDateRow[]
}

export function HolidayManager({ initialHolidays }: HolidayManagerProps) {
  const [holidays, setHolidays] = useState<HolidayDateRow[]>(initialHolidays)
  const [newDate, setNewDate] = useState('')
  const [newLabel, setNewLabel] = useState('')
  const [newKind, setNewKind] = useState('general')
  const [newRate, setNewRate] = useState(true)
  const [addError, setAddError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const handleAdd = () => {
    if (!newDate || !newLabel.trim()) {
      setAddError('Both date and label are required')
      return
    }
    setAddError(null)

    // Optimistic add
    const tempId = `temp-${Date.now()}`
    const optimisticEntry: HolidayDateRow = {
      id: tempId,
      date: newDate,
      label: newLabel.trim(),
      kind: newKind,
      holiday_rate: newRate,
      created_at: new Date().toISOString(),
    }
    setHolidays((prev) =>
      [...prev, optimisticEntry].sort((a, b) => a.date.localeCompare(b.date)),
    )
    const savedDate = newDate
    const savedLabel = newLabel.trim()
    setNewDate('')
    setNewLabel('')

    startTransition(async () => {
      const result = await safeCall(() => addHolidayDate(savedDate, savedLabel, { kind: newKind, holiday_rate: newRate }))
      if (!result.success) {
        // Revert optimistic update
        setHolidays((prev) => prev.filter((h) => h.id !== tempId))
        setAddError(result.error ?? 'Failed to add holiday')
        return
      }
      // Swap the temp row for the real one so it can be deleted immediately —
      // it used to keep its temp id (delete disabled) until a full reload.
      const realId = result.data?.id
      if (realId) {
        setHolidays((prev) => prev.map((h) => (h.id === tempId ? { ...h, id: realId } : h)))
      }
    })
  }

  const handleRate = (id: string, on: boolean) => {
    setHolidays((prev) => prev.map((h) => (h.id === id ? { ...h, holiday_rate: on } : h)))
    startTransition(async () => {
      const result = await safeCall(() => setHolidayRate(id, on))
      if (!result.success) {
        setHolidays((prev) => prev.map((h) => (h.id === id ? { ...h, holiday_rate: !on } : h)))
        setAddError(result.error ?? 'Failed to update holiday price')
      }
    })
  }

  const handleDelete = (id: string) => {
    // Optimistic delete — keep the row so a failure can put it back.
    const removed = holidays.find((h) => h.id === id)
    setHolidays((prev) => prev.filter((h) => h.id !== id))

    startTransition(async () => {
      const result = await safeCall(() => deleteHolidayDate(id))
      if (!result.success) {
        // Restore the row and SAY so — silently keeping it deleted on screen
        // while it survives in the database meant the pricing engine kept
        // charging holiday rates for a date nobody could see.
        if (removed) {
          setHolidays((prev) =>
            [...prev, removed].sort((a, b) => a.date.localeCompare(b.date)))
        }
        setAddError(result.error ?? 'Failed to delete holiday')
      }
    })
  }

  // Group holidays by year
  const grouped = holidays.reduce<Record<string, HolidayDateRow[]>>((acc, h) => {
    const year = h.date.split('-')[0]
    if (!acc[year]) acc[year] = []
    acc[year].push(h)
    return acc
  }, {})

  const sortedYears = Object.keys(grouped).sort()

  return (
    <div className="space-y-5">
      {/* List of holidays */}
      <div className="space-y-4">
        {holidays.length === 0 ? (
          <p className="text-sm text-gray-400 py-4 text-center">No holidays added yet.</p>
        ) : (
          sortedYears.map((year) => (
            <div key={year}>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                {year}
              </p>
              <div className="space-y-1">
                {grouped[year].map((holiday) => (
                  <div
                    key={holiday.id}
                    className="flex items-center justify-between rounded-lg border border-gray-100 bg-gray-50 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <span className="text-sm font-medium text-gray-900">{holiday.label}</span>
                      <span className="ml-2 text-xs text-gray-500">{formatDate(holiday.date)}</span>
                      {holiday.kind === 'executive' && (
                        <span className="ml-2 rounded-full bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">Executive order</span>
                      )}
                      {holiday.note && <span className="block text-[11px] text-gray-400">{holiday.note}</span>}
                    </div>
                    <div className="flex flex-shrink-0 items-center gap-2">
                    {/* Holiday price: charge packages' holiday adult rate on this date. */}
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-gray-600" title="Charge the holiday adult rate on this date">
                      <input type="checkbox" className="h-4 w-4 accent-forest-600"
                        checked={holiday.holiday_rate !== false}
                        disabled={isPending || holiday.id.startsWith('temp-')}
                        onChange={(e) => handleRate(holiday.id, e.target.checked)} />
                      Holiday price
                    </label>
                    <button
                      onClick={() => handleDelete(holiday.id)}
                      disabled={isPending || holiday.id.startsWith('temp-')}
                      className="text-gray-400 hover:text-red-600 transition-colors disabled:opacity-40 p-1 rounded"
                      title="Remove holiday"
                    >
                      <Trash2 size={14} />
                    </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Add new holiday form */}
      <div className="border-t border-gray-200 pt-4 space-y-3">
        <p className="text-sm font-semibold text-gray-700">Add Holiday</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label="Date"
            type="date"
            value={newDate}
            onChange={(e) => setNewDate(e.target.value)}
          />
          <Input
            label="Label"
            placeholder='e.g. "Eid ul-Fitr"'
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex items-center gap-2 text-sm text-gray-700">
            Type
            <select value={newKind} onChange={(e) => setNewKind(e.target.value)}
              className="min-h-[38px] rounded-lg border border-gray-300 bg-white px-2 text-sm">
              <option value="general">General holiday</option>
              <option value="executive">Executive order</option>
              <option value="other">Other closure</option>
            </select>
          </label>
          <label className="inline-flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" className="h-4 w-4 accent-forest-600" checked={newRate} onChange={(e) => setNewRate(e.target.checked)} />
            Charge the holiday price on this date
          </label>
        </div>
        {addError && <p className="text-xs text-red-600">{addError}</p>}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleAdd}
          disabled={isPending}
        >
          <Plus size={14} />
          Add Holiday
        </Button>
      </div>
    </div>
  )
}
