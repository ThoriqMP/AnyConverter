-- =============================================================================
-- AnyConverter: Pinjaman Karyawan / Kasbon dengan Tenor & Integrasi Cash Flow
-- Migration 013
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.employee_loans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  loan_no TEXT NOT NULL,
  employee_name TEXT NOT NULL,
  employee_division TEXT,
  loan_date DATE NOT NULL,
  account_id UUID REFERENCES public.cash_accounts(id) ON DELETE SET NULL,
  cash_transaction_id UUID REFERENCES public.cash_transactions(id) ON DELETE SET NULL,
  principal_amount NUMERIC(18, 2) NOT NULL CHECK (principal_amount > 0),
  tenor_count INT4 NOT NULL DEFAULT 1 CHECK (tenor_count >= 1 AND tenor_count <= 120),
  first_due_date DATE NOT NULL,
  paid_amount NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  remaining_balance NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (remaining_balance >= 0),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PAID')),
  notes TEXT,
  created_by_email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_employee_loans_ws_date
  ON public.employee_loans (workspace_id, loan_date DESC);

CREATE TABLE IF NOT EXISTS public.employee_loan_installments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  loan_id UUID NOT NULL REFERENCES public.employee_loans(id) ON DELETE CASCADE,
  installment_no INT4 NOT NULL,
  due_date DATE NOT NULL,
  amount_due NUMERIC(18, 2) NOT NULL CHECK (amount_due > 0),
  amount_paid NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  status TEXT NOT NULL DEFAULT 'UNPAID' CHECK (status IN ('UNPAID', 'PARTIAL', 'PAID')),
  paid_at DATE,
  account_id UUID REFERENCES public.cash_accounts(id) ON DELETE SET NULL,
  cash_transaction_id UUID REFERENCES public.cash_transactions(id) ON DELETE SET NULL,
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_employee_loan_installments_loan
  ON public.employee_loan_installments (loan_id, installment_no ASC);

ALTER TABLE public.employee_loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_loan_installments ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.employee_loans TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.employee_loan_installments TO authenticated;
GRANT ALL ON TABLE public.employee_loans TO service_role;
GRANT ALL ON TABLE public.employee_loan_installments TO service_role;

CREATE POLICY "employee_loans_own" ON public.employee_loans FOR ALL
  USING (EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = employee_loans.workspace_id AND w.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = employee_loans.workspace_id AND w.user_id = auth.uid()));

CREATE POLICY "employee_loan_installments_own" ON public.employee_loan_installments FOR ALL
  USING (EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = employee_loan_installments.workspace_id AND w.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = employee_loan_installments.workspace_id AND w.user_id = auth.uid()));
