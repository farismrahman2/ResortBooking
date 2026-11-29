-- ─────────────────────────────────────────────────────────────────────────────
-- Landscaping · 006 — requisition number changes are kept
--
-- ls_requisition_number_changes: every renumbering (old → new, who, when, why).
-- ls_requisitions.previous_req_nos: earlier numbers, so a search by an old
--   number (on a paper slip or a stamped bill) still finds the requisition.
-- Landscaping tables only. Safe to re-run.
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE ls_requisitions ADD COLUMN IF NOT EXISTS previous_req_nos INTEGER[] NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS ls_requisition_number_changes (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requisition_id  UUID NOT NULL REFERENCES ls_requisitions(id) ON DELETE CASCADE,
  old_no          INTEGER NOT NULL,
  new_no          INTEGER NOT NULL,
  reason          TEXT,
  changed_by      UUID DEFAULT auth.uid(),
  changed_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ls_req_no_changes_req ON ls_requisition_number_changes (requisition_id, changed_at);

DO $$
BEGIN
  EXECUTE 'ALTER TABLE public.ls_requisition_number_changes ENABLE ROW LEVEL SECURITY';
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'ls_requisition_number_changes' AND policyname = 'ls_access') THEN
    CREATE POLICY ls_access ON public.ls_requisition_number_changes FOR ALL TO authenticated
      USING ((SELECT public.app_can('landscaping', 'read'))) WITH CHECK ((SELECT public.app_can('landscaping', 'write')));
  END IF;
  PERFORM public.sec_lock('ls_requisition_number_changes', '(SELECT public.app_can(''landscaping'', ''read''))', '(SELECT public.app_can(''landscaping'', ''write''))');
END $$;
