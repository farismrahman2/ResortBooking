-- ─────────────────────────────────────────────────────────────────────────────
-- Platform audit · 006 — who received a cash advance, and its handover
--
-- received_by_employee_id / received_by_name: the employee who physically took
--   the money (required by the app for cash; the name is kept as written even
--   if the employee record changes later).
-- handed_over_at / handed_over_by / handover_note: when that cash reached the
--   office (cash drawer / accounts) and who confirmed it.
-- Safe to re-run.
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE booking_advance_payments ADD COLUMN IF NOT EXISTS received_by_employee_id UUID REFERENCES employees(id) ON DELETE SET NULL;
ALTER TABLE booking_advance_payments ADD COLUMN IF NOT EXISTS received_by_name        TEXT;
ALTER TABLE booking_advance_payments ADD COLUMN IF NOT EXISTS handed_over_at          TIMESTAMPTZ;
ALTER TABLE booking_advance_payments ADD COLUMN IF NOT EXISTS handed_over_by          UUID;
ALTER TABLE booking_advance_payments ADD COLUMN IF NOT EXISTS handover_note           TEXT;
CREATE INDEX IF NOT EXISTS booking_advance_payments_cash_open
  ON booking_advance_payments (received_by_employee_id) WHERE method = 'cash' AND handed_over_at IS NULL;
