-- =============================================================================
-- AnyConverter: Shareable Custom Periodic Cash Flow Report Links (Token Auth)
-- Migration 012
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.cashflow_report_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  date_from DATE NOT NULL,
  date_to DATE NOT NULL,
  account_id UUID REFERENCES public.cash_accounts(id) ON DELETE SET NULL,
  share_token TEXT NOT NULL UNIQUE,
  access_code TEXT NOT NULL,
  expires_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by_email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cashflow_report_links_ws
  ON public.cashflow_report_links (workspace_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cashflow_report_links_token
  ON public.cashflow_report_links (share_token);

ALTER TABLE public.cashflow_report_links ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cashflow_report_links TO authenticated;
GRANT ALL ON TABLE public.cashflow_report_links TO service_role;

CREATE POLICY "cashflow_report_links_own"
  ON public.cashflow_report_links FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = cashflow_report_links.workspace_id
        AND w.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = cashflow_report_links.workspace_id
        AND w.user_id = auth.uid()
    )
  );
