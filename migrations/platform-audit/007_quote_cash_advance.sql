-- ─────────────────────────────────────────────────────────────────────────────
-- Platform audit · 007 — cash as an advance method when taking the booking
--
-- The quote form only allowed bKash or bank transfer. Cash is now allowed on
-- quotes and bookings, and the quote keeps who received the cash so the first
-- ledger instalment (created on conversion) carries the receiver.
-- Safe to re-run.
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE quotes   DROP CONSTRAINT IF EXISTS quotes_advance_method_check;
ALTER TABLE quotes   ADD  CONSTRAINT quotes_advance_method_check   CHECK (advance_method IN ('bkash', 'bank_transfer', 'cash'));
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_advance_method_check;
ALTER TABLE bookings ADD  CONSTRAINT bookings_advance_method_check CHECK (advance_method IN ('bkash', 'bank_transfer', 'cash', 'nagad', 'rocket', 'card', 'other'));
ALTER TABLE quotes ADD COLUMN IF NOT EXISTS advance_received_by_employee_id UUID REFERENCES employees(id) ON DELETE SET NULL;
ALTER TABLE quotes ADD COLUMN IF NOT EXISTS advance_received_by_name        TEXT;
