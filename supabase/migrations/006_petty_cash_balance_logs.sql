-- =============================================================================
-- AnyConverter: Audit Log Perubahan Saldo Awal Brankas Petty Cash
-- Migration 006: petty_cash_balance_logs
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.petty_cash_balance_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  vault_id UUID NOT NULL REFERENCES public.petty_cash_vaults(id) ON DELETE CASCADE,
  previous_balance NUMERIC(18, 2) NOT NULL,
  new_balance NUMERIC(18, 2) NOT NULL,
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) >= 3),
  changed_by_email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_petty_cash_balance_logs_vault
  ON public.petty_cash_balance_logs (vault_id, created_at DESC);

ALTER TABLE public.petty_cash_balance_logs ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.petty_cash_balance_logs TO authenticated;
GRANT ALL ON TABLE public.petty_cash_balance_logs TO service_role;

CREATE POLICY "petty_cash_balance_logs_select_own"
  ON public.petty_cash_balance_logs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = petty_cash_balance_logs.workspace_id AND w.user_id = auth.uid()
    )
  );

CREATE POLICY "petty_cash_balance_logs_insert_own"
  ON public.petty_cash_balance_logs FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = petty_cash_balance_logs.workspace_id AND w.user_id = auth.uid()
    )
  );
