-- =============================================================================
-- AnyConverter: Petty Cash Vault Balance Audit Log
-- Migration 006: petty_cash_vault_logs
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.petty_cash_vault_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  vault_id UUID NOT NULL REFERENCES public.petty_cash_vaults(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  user_email TEXT,
  previous_balance NUMERIC(18, 2) NOT NULL,
  new_balance NUMERIC(18, 2) NOT NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_petty_cash_vault_logs_vault_created
  ON public.petty_cash_vault_logs (vault_id, created_at DESC);

ALTER TABLE public.petty_cash_vault_logs ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.petty_cash_vault_logs TO authenticated;
GRANT ALL ON TABLE public.petty_cash_vault_logs TO service_role;

CREATE POLICY "petty_cash_vault_logs_own"
  ON public.petty_cash_vault_logs FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = petty_cash_vault_logs.workspace_id AND w.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = petty_cash_vault_logs.workspace_id AND w.user_id = auth.uid()
    )
  );
