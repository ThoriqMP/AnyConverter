-- =============================================================================
-- AnyConverter: Modul Petty Cash (Pro User) & Configurable PDF Voucher Export
-- Migration 004: petty_cash_vaults, petty_cash_vouchers, petty_cash_items,
--                petty_cash_pdf_settings
-- =============================================================================

-- 1.1 Brankas / Kas Kecil per Workspace
CREATE TABLE IF NOT EXISTS public.petty_cash_vaults (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Brankas OPS',
  description TEXT,
  opening_balance NUMERIC(18, 2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'IDR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_petty_cash_vaults_workspace
  ON public.petty_cash_vaults (workspace_id, created_at ASC);

-- 1.2 Voucher / Bukti Petty Cash (1 lembar bukti bisa punya banyak item)
CREATE TABLE IF NOT EXISTS public.petty_cash_vouchers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  vault_id UUID NOT NULL REFERENCES public.petty_cash_vaults(id) ON DELETE CASCADE,
  voucher_no TEXT NOT NULL,
  voucher_date DATE NOT NULL,
  direction TEXT NOT NULL DEFAULT 'OUT' CHECK (direction IN ('IN', 'OUT')),
  general_description TEXT NOT NULL DEFAULT '',
  budget_code TEXT,
  account_classification TEXT CHECK (
    account_classification IS NULL OR account_classification IN (
      'Piutang',
      'Persediaan',
      'Aset Tetap',
      'Utang',
      'Modal',
      'Pendapatan',
      'Beban'
    )
  ),
  total_amount NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  created_by_name TEXT,
  approved_by_name TEXT,
  status TEXT NOT NULL DEFAULT 'APPROVED' CHECK (status IN ('DRAFT', 'APPROVED')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_petty_cash_vouchers_vault_date
  ON public.petty_cash_vouchers (vault_id, voucher_date ASC, created_at ASC);

-- 1.3 Rincian Item per Voucher Petty Cash
CREATE TABLE IF NOT EXISTS public.petty_cash_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_id UUID NOT NULL REFERENCES public.petty_cash_vouchers(id) ON DELETE CASCADE,
  row_number INT4 NOT NULL DEFAULT 1,
  description TEXT NOT NULL,
  amount NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_petty_cash_items_voucher
  ON public.petty_cash_items (voucher_id, row_number ASC);

-- 1.4 Pengaturan Identitas Perusahaan & Layout PDF per Workspace
CREATE TABLE IF NOT EXISTS public.petty_cash_pdf_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL UNIQUE REFERENCES public.workspaces(id) ON DELETE CASCADE,
  company_name TEXT NOT NULL DEFAULT 'PT. SENTOSA AIR SOLUSINDO',
  tagline TEXT DEFAULT 'Delivering new solutions your best liquid asset',
  logo_data_url TEXT,
  show_logo BOOLEAN NOT NULL DEFAULT true,
  address TEXT,
  contact_info TEXT,
  npwp TEXT,
  footer_note TEXT,
  show_footer BOOLEAN NOT NULL DEFAULT true,
  paper_size TEXT NOT NULL DEFAULT 'A4' CHECK (paper_size IN ('A4', 'A5', 'LETTER')),
  orientation TEXT NOT NULL DEFAULT 'PORTRAIT' CHECK (orientation IN ('PORTRAIT', 'LANDSCAPE')),
  style_preset TEXT NOT NULL DEFAULT 'INK_FRIENDLY' CHECK (style_preset IN ('INK_FRIENDLY', 'ACCENT_BLUE')),
  show_budget_code BOOLEAN NOT NULL DEFAULT true,
  show_classification BOOLEAN NOT NULL DEFAULT true,
  min_voucher_rows INT2 NOT NULL DEFAULT 6 CHECK (min_voucher_rows >= 1 AND min_voucher_rows <= 20),
  created_by_label TEXT NOT NULL DEFAULT 'Dibuat oleh',
  approved_by_label TEXT NOT NULL DEFAULT 'Disetujui oleh',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 2. GRANTS & ROW LEVEL SECURITY (RLS)
-- -----------------------------------------------------------------------------

ALTER TABLE public.petty_cash_vaults ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.petty_cash_vouchers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.petty_cash_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.petty_cash_pdf_settings ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.petty_cash_vaults TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.petty_cash_vouchers TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.petty_cash_items TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.petty_cash_pdf_settings TO authenticated;
GRANT ALL ON TABLE public.petty_cash_vaults TO service_role;
GRANT ALL ON TABLE public.petty_cash_vouchers TO service_role;
GRANT ALL ON TABLE public.petty_cash_items TO service_role;
GRANT ALL ON TABLE public.petty_cash_pdf_settings TO service_role;

-- petty_cash_vaults policies
CREATE POLICY "petty_cash_vaults_own"
  ON public.petty_cash_vaults FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = petty_cash_vaults.workspace_id AND w.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = petty_cash_vaults.workspace_id AND w.user_id = auth.uid()
    )
  );

-- petty_cash_vouchers policies
CREATE POLICY "petty_cash_vouchers_own"
  ON public.petty_cash_vouchers FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = petty_cash_vouchers.workspace_id AND w.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = petty_cash_vouchers.workspace_id AND w.user_id = auth.uid()
    )
  );

-- petty_cash_items policies
CREATE POLICY "petty_cash_items_own"
  ON public.petty_cash_items FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.petty_cash_vouchers v
      JOIN public.workspaces w ON w.id = v.workspace_id
      WHERE v.id = petty_cash_items.voucher_id AND w.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.petty_cash_vouchers v
      JOIN public.workspaces w ON w.id = v.workspace_id
      WHERE v.id = petty_cash_items.voucher_id AND w.user_id = auth.uid()
    )
  );

-- petty_cash_pdf_settings policies
CREATE POLICY "petty_cash_pdf_settings_own"
  ON public.petty_cash_pdf_settings FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = petty_cash_pdf_settings.workspace_id AND w.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = petty_cash_pdf_settings.workspace_id AND w.user_id = auth.uid()
    )
  );
