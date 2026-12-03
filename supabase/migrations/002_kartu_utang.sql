-- =============================================================================
-- AnyConverter: Fitur Branch Kartu Utang
-- Migration 002: debt_branches, debt_vendors, debt_transactions, debt_payments
-- =============================================================================

-- 1.1 Debt Branches (Branch Kartu Utang di dalam Workspace)
CREATE TABLE IF NOT EXISTS public.debt_branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  company_name TEXT,
  description TEXT,
  currency TEXT NOT NULL DEFAULT 'IDR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_debt_branches_workspace
  ON public.debt_branches (workspace_id, created_at DESC);

-- 1.2 Debt Vendors (Header Sheet Vendor & Rekening Pembayaran)
CREATE TABLE IF NOT EXISTS public.debt_vendors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.debt_branches(id) ON DELETE CASCADE,
  sheet_name TEXT,
  vendor_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Umum',
  tax_type TEXT NOT NULL DEFAULT 'PPN' CHECK (tax_type IN ('PPN', 'NON_PPN')),
  address TEXT,
  phone TEXT,
  bank_name TEXT,
  bank_account_holder TEXT,
  bank_account_number TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_debt_vendors_branch_name
  ON public.debt_vendors (branch_id, vendor_name ASC);

-- 1.3 Debt Transactions (Baris Transaksi Kartu Utang & List Utang)
CREATE TABLE IF NOT EXISTS public.debt_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.debt_branches(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES public.debt_vendors(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT 'Umum',
  document_type TEXT NOT NULL DEFAULT 'Invoice',
  tax_invoice_no TEXT,
  row_no INT4,
  invoice_no TEXT,
  invoice_date DATE,
  invoice_received_date DATE,
  invoice_receipt_note TEXT,
  qty NUMERIC(18, 4),
  unit TEXT,
  product_name TEXT NOT NULL DEFAULT '',
  unit_price NUMERIC(18, 2) NOT NULL DEFAULT 0,
  amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  ppn_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
  ppn_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  pph_type TEXT,
  pph_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  other_fee NUMERIC(18, 2) NOT NULL DEFAULT 0,
  bank_admin_fee NUMERIC(18, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  payment_date DATE,
  payment_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  outstanding_balance NUMERIC(18, 2) NOT NULL DEFAULT 0,
  arrival_date DATE,
  due_date DATE,
  shift_to TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'UNPAID' CHECK (status IN ('PAID', 'PARTIAL', 'UNPAID', 'OVERDUE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_debt_transactions_branch_vendor
  ON public.debt_transactions (branch_id, vendor_id, invoice_date DESC);

CREATE INDEX IF NOT EXISTS idx_debt_transactions_branch_due
  ON public.debt_transactions (branch_id, due_date ASC);

-- 1.4 Debt Payments (Riwayat Cicilan / Pembayaran per Transaksi)
CREATE TABLE IF NOT EXISTS public.debt_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES public.debt_transactions(id) ON DELETE CASCADE,
  payment_date DATE NOT NULL,
  amount NUMERIC(18, 2) NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_debt_payments_tx
  ON public.debt_payments (transaction_id, payment_date DESC);

-- -----------------------------------------------------------------------------
-- 2. ROW LEVEL SECURITY (RLS)
-- -----------------------------------------------------------------------------

ALTER TABLE public.debt_branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.debt_vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.debt_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.debt_payments ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.debt_branches TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.debt_vendors TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.debt_transactions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.debt_payments TO authenticated;
GRANT ALL ON TABLE public.debt_branches TO service_role;
GRANT ALL ON TABLE public.debt_vendors TO service_role;
GRANT ALL ON TABLE public.debt_transactions TO service_role;
GRANT ALL ON TABLE public.debt_payments TO service_role;

-- debt_branches policies
CREATE POLICY "debt_branches_select_own"
  ON public.debt_branches FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = debt_branches.workspace_id AND w.user_id = auth.uid()
    )
  );

CREATE POLICY "debt_branches_insert_own"
  ON public.debt_branches FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = debt_branches.workspace_id AND w.user_id = auth.uid()
    )
  );

CREATE POLICY "debt_branches_update_own"
  ON public.debt_branches FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = debt_branches.workspace_id AND w.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = debt_branches.workspace_id AND w.user_id = auth.uid()
    )
  );

CREATE POLICY "debt_branches_delete_own"
  ON public.debt_branches FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = debt_branches.workspace_id AND w.user_id = auth.uid()
    )
  );

-- debt_vendors policies
CREATE POLICY "debt_vendors_select_own"
  ON public.debt_vendors FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.debt_branches b
      JOIN public.workspaces w ON w.id = b.workspace_id
      WHERE b.id = debt_vendors.branch_id AND w.user_id = auth.uid()
    )
  );

CREATE POLICY "debt_vendors_insert_own"
  ON public.debt_vendors FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.debt_branches b
      JOIN public.workspaces w ON w.id = b.workspace_id
      WHERE b.id = debt_vendors.branch_id AND w.user_id = auth.uid()
    )
  );

CREATE POLICY "debt_vendors_update_own"
  ON public.debt_vendors FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.debt_branches b
      JOIN public.workspaces w ON w.id = b.workspace_id
      WHERE b.id = debt_vendors.branch_id AND w.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.debt_branches b
      JOIN public.workspaces w ON w.id = b.workspace_id
      WHERE b.id = debt_vendors.branch_id AND w.user_id = auth.uid()
    )
  );

CREATE POLICY "debt_vendors_delete_own"
  ON public.debt_vendors FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.debt_branches b
      JOIN public.workspaces w ON w.id = b.workspace_id
      WHERE b.id = debt_vendors.branch_id AND w.user_id = auth.uid()
    )
  );

-- debt_transactions policies
CREATE POLICY "debt_transactions_select_own"
  ON public.debt_transactions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.debt_branches b
      JOIN public.workspaces w ON w.id = b.workspace_id
      WHERE b.id = debt_transactions.branch_id AND w.user_id = auth.uid()
    )
  );

CREATE POLICY "debt_transactions_insert_own"
  ON public.debt_transactions FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.debt_branches b
      JOIN public.workspaces w ON w.id = b.workspace_id
      WHERE b.id = debt_transactions.branch_id AND w.user_id = auth.uid()
    )
  );

CREATE POLICY "debt_transactions_update_own"
  ON public.debt_transactions FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.debt_branches b
      JOIN public.workspaces w ON w.id = b.workspace_id
      WHERE b.id = debt_transactions.branch_id AND w.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.debt_branches b
      JOIN public.workspaces w ON w.id = b.workspace_id
      WHERE b.id = debt_transactions.branch_id AND w.user_id = auth.uid()
    )
  );

CREATE POLICY "debt_transactions_delete_own"
  ON public.debt_transactions FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.debt_branches b
      JOIN public.workspaces w ON w.id = b.workspace_id
      WHERE b.id = debt_transactions.branch_id AND w.user_id = auth.uid()
    )
  );

-- debt_payments policies
CREATE POLICY "debt_payments_select_own"
  ON public.debt_payments FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.debt_transactions t
      JOIN public.debt_branches b ON b.id = t.branch_id
      JOIN public.workspaces w ON w.id = b.workspace_id
      WHERE t.id = debt_payments.transaction_id AND w.user_id = auth.uid()
    )
  );

CREATE POLICY "debt_payments_insert_own"
  ON public.debt_payments FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.debt_transactions t
      JOIN public.debt_branches b ON b.id = t.branch_id
      JOIN public.workspaces w ON w.id = b.workspace_id
      WHERE t.id = debt_payments.transaction_id AND w.user_id = auth.uid()
    )
  );

CREATE POLICY "debt_payments_delete_own"
  ON public.debt_payments FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.debt_transactions t
      JOIN public.debt_branches b ON b.id = t.branch_id
      JOIN public.workspaces w ON w.id = b.workspace_id
      WHERE t.id = debt_payments.transaction_id AND w.user_id = auth.uid()
    )
  );
