-- =============================================================================
-- AnyConverter: Modul Cash Flow & Petty Cash Terpadu
-- Migration 011 (Non-Destructive: only new tables + optional nullable column)
-- =============================================================================

-- Optional ceiling per transaction on existing Petty Cash vaults
ALTER TABLE public.petty_cash_vaults
  ADD COLUMN IF NOT EXISTS max_transaction_amount NUMERIC(18, 2);

-- 1. Multi-Akun Kas / Bank / Petty Cash / E-Wallet
CREATE TABLE IF NOT EXISTS public.cash_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  account_type TEXT NOT NULL DEFAULT 'BANK'
    CHECK (account_type IN ('BANK', 'CASH', 'PETTY_CASH', 'EWALLET')),
  opening_balance NUMERIC(18, 2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'IDR',
  max_tx_limit NUMERIC(18, 2),
  linked_vault_id UUID REFERENCES public.petty_cash_vaults(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cash_accounts_ws
  ON public.cash_accounts (workspace_id, created_at ASC);

-- 2. Transfer Antar-Akun & Replenishment Petty Cash (tidak dihitung Cash In/Out)
CREATE TABLE IF NOT EXISTS public.cash_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  from_account_id UUID NOT NULL REFERENCES public.cash_accounts(id) ON DELETE CASCADE,
  to_account_id UUID NOT NULL REFERENCES public.cash_accounts(id) ON DELETE CASCADE,
  transfer_date DATE NOT NULL,
  amount NUMERIC(18, 2) NOT NULL CHECK (amount > 0),
  transfer_type TEXT NOT NULL DEFAULT 'INTERNAL_TRANSFER'
    CHECK (transfer_type IN ('INTERNAL_TRANSFER', 'PETTY_CASH_REPLENISHMENT')),
  notes TEXT,
  created_by_email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cash_transfers_ws_date
  ON public.cash_transfers (workspace_id, transfer_date DESC);

-- 3. Transaksi Cash In & Cash Out
CREATE TABLE IF NOT EXISTS public.cash_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES public.cash_accounts(id) ON DELETE CASCADE,
  tx_date DATE NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('IN', 'OUT')),
  amount NUMERIC(18, 2) NOT NULL CHECK (amount > 0),
  category TEXT NOT NULL DEFAULT 'Umum',
  project_tag TEXT,
  division_tag TEXT,
  description TEXT NOT NULL,
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  source_type TEXT,
  source_id UUID,
  created_by_email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cash_transactions_ws_date
  ON public.cash_transactions (workspace_id, tx_date DESC, created_at DESC);

-- 4. Piutang & Utang (AR/AP) + Cicilan/Pelunasan
CREATE TABLE IF NOT EXISTS public.cashflow_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('RECEIVABLE', 'PAYABLE')),
  party_name TEXT NOT NULL,
  invoice_no TEXT,
  issue_date DATE NOT NULL,
  due_date DATE NOT NULL,
  total_amount NUMERIC(18, 2) NOT NULL CHECK (total_amount > 0),
  paid_amount NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  outstanding_balance NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (outstanding_balance >= 0),
  status TEXT NOT NULL DEFAULT 'UNPAID'
    CHECK (status IN ('UNPAID', 'PARTIAL', 'PAID', 'OVERDUE')),
  category TEXT NOT NULL DEFAULT 'Umum',
  project_tag TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cashflow_invoices_ws_due
  ON public.cashflow_invoices (workspace_id, due_date ASC);

CREATE TABLE IF NOT EXISTS public.cashflow_invoice_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  invoice_id UUID NOT NULL REFERENCES public.cashflow_invoices(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES public.cash_accounts(id) ON DELETE CASCADE,
  cash_transaction_id UUID REFERENCES public.cash_transactions(id) ON DELETE SET NULL,
  payment_date DATE NOT NULL,
  amount NUMERIC(18, 2) NOT NULL CHECK (amount > 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cashflow_invoice_payments_inv
  ON public.cashflow_invoice_payments (invoice_id, payment_date DESC);

-- 5. Transaksi Berulang & Pengingat
CREATE TABLE IF NOT EXISTS public.cashflow_recurring_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES public.cash_accounts(id) ON DELETE CASCADE,
  direction TEXT NOT NULL CHECK (direction IN ('IN', 'OUT')),
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Umum',
  project_tag TEXT,
  division_tag TEXT,
  amount NUMERIC(18, 2) NOT NULL CHECK (amount > 0),
  frequency TEXT NOT NULL DEFAULT 'MONTHLY'
    CHECK (frequency IN ('WEEKLY', 'MONTHLY', 'YEARLY')),
  next_run_date DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_generated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cashflow_recurring_ws_next
  ON public.cashflow_recurring_rules (workspace_id, next_run_date ASC);

-- 6. Tutup Buku (Lock Period) & Audit Trail
CREATE TABLE IF NOT EXISTS public.cashflow_period_locks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  period_year INT4 NOT NULL,
  period_month INT4 NOT NULL CHECK (period_month >= 1 AND period_month <= 12),
  reason TEXT NOT NULL,
  locked_by_email TEXT,
  locked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (workspace_id, period_year, period_month)
);

CREATE TABLE IF NOT EXISTS public.cashflow_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  actor_email TEXT,
  summary TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cashflow_audit_logs_ws
  ON public.cashflow_audit_logs (workspace_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- GRANTS & ROW LEVEL SECURITY (RLS)
-- -----------------------------------------------------------------------------
ALTER TABLE public.cash_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cashflow_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cashflow_invoice_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cashflow_recurring_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cashflow_period_locks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cashflow_audit_logs ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cash_accounts TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cash_transfers TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cash_transactions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cashflow_invoices TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cashflow_invoice_payments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cashflow_recurring_rules TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cashflow_period_locks TO authenticated;
GRANT SELECT, INSERT ON TABLE public.cashflow_audit_logs TO authenticated;

GRANT ALL ON TABLE public.cash_accounts TO service_role;
GRANT ALL ON TABLE public.cash_transfers TO service_role;
GRANT ALL ON TABLE public.cash_transactions TO service_role;
GRANT ALL ON TABLE public.cashflow_invoices TO service_role;
GRANT ALL ON TABLE public.cashflow_invoice_payments TO service_role;
GRANT ALL ON TABLE public.cashflow_recurring_rules TO service_role;
GRANT ALL ON TABLE public.cashflow_period_locks TO service_role;
GRANT ALL ON TABLE public.cashflow_audit_logs TO service_role;

CREATE POLICY "cash_accounts_own" ON public.cash_accounts FOR ALL
  USING (EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = cash_accounts.workspace_id AND w.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = cash_accounts.workspace_id AND w.user_id = auth.uid()));

CREATE POLICY "cash_transfers_own" ON public.cash_transfers FOR ALL
  USING (EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = cash_transfers.workspace_id AND w.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = cash_transfers.workspace_id AND w.user_id = auth.uid()));

CREATE POLICY "cash_transactions_own" ON public.cash_transactions FOR ALL
  USING (EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = cash_transactions.workspace_id AND w.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = cash_transactions.workspace_id AND w.user_id = auth.uid()));

CREATE POLICY "cashflow_invoices_own" ON public.cashflow_invoices FOR ALL
  USING (EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = cashflow_invoices.workspace_id AND w.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = cashflow_invoices.workspace_id AND w.user_id = auth.uid()));

CREATE POLICY "cashflow_invoice_payments_own" ON public.cashflow_invoice_payments FOR ALL
  USING (EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = cashflow_invoice_payments.workspace_id AND w.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = cashflow_invoice_payments.workspace_id AND w.user_id = auth.uid()));

CREATE POLICY "cashflow_recurring_rules_own" ON public.cashflow_recurring_rules FOR ALL
  USING (EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = cashflow_recurring_rules.workspace_id AND w.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = cashflow_recurring_rules.workspace_id AND w.user_id = auth.uid()));

CREATE POLICY "cashflow_period_locks_own" ON public.cashflow_period_locks FOR ALL
  USING (EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = cashflow_period_locks.workspace_id AND w.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = cashflow_period_locks.workspace_id AND w.user_id = auth.uid()));

CREATE POLICY "cashflow_audit_logs_own" ON public.cashflow_audit_logs FOR ALL
  USING (EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = cashflow_audit_logs.workspace_id AND w.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = cashflow_audit_logs.workspace_id AND w.user_id = auth.uid()));
