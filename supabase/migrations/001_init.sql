-- =============================================================================
-- AnyConverter: BCA e-Statement PDF to Accounting Excel Converter
-- Migration 001: Schema, Triggers, Strict RLS Policies & Storage Bucket
-- =============================================================================

-- Ensure pgcrypto is available for gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. TABLES
-- -----------------------------------------------------------------------------

-- 1.1 Workspaces (1 User = 1 Personal Workspace)
CREATE TABLE IF NOT EXISTS public.workspaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Personal Workspace',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 1.2 Mapping Rules (Auto-Classification Dictionary per Workspace)
CREATE TABLE IF NOT EXISTS public.mapping_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  keyword TEXT NOT NULL,
  account_classification TEXT NOT NULL,
  default_note TEXT,
  priority INT4 NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT mapping_rules_classification_check CHECK (
    account_classification IN (
      'Piutang',
      'Persediaan',
      'Aset Tetap',
      'Utang',
      'Modal',
      'Pendapatan',
      'Beban'
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_mapping_rules_workspace_priority
  ON public.mapping_rules (workspace_id, priority DESC, created_at ASC);

-- 1.3 Statements (Conversion History)
CREATE TABLE IF NOT EXISTS public.statements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  original_filename TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  account_number TEXT,
  account_holder_name TEXT,
  period_month INT2 CHECK (period_month IS NULL OR (period_month >= 1 AND period_month <= 12)),
  period_year INT2 CHECK (period_year IS NULL OR (period_year >= 1990 AND period_year <= 2100)),
  currency TEXT NOT NULL DEFAULT 'IDR',
  opening_balance NUMERIC(18, 2) NOT NULL,
  closing_balance_pdf NUMERIC(18, 2),
  closing_balance_calculated NUMERIC(18, 2) NOT NULL,
  is_balanced BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_statements_workspace_created
  ON public.statements (workspace_id, created_at DESC);

-- 1.4 Statement Transactions (Extracted Rows)
CREATE TABLE IF NOT EXISTS public.statement_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  statement_id UUID NOT NULL REFERENCES public.statements(id) ON DELETE CASCADE,
  row_number INT4 NOT NULL,
  transaction_date DATE NOT NULL,
  description TEXT NOT NULL,
  debit NUMERIC(18, 2),
  credit NUMERIC(18, 2),
  running_balance NUMERIC(18, 2) NOT NULL,
  account_classification TEXT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT statement_transactions_classification_check CHECK (
    account_classification IS NULL OR account_classification IN (
      'Piutang',
      'Persediaan',
      'Aset Tetap',
      'Utang',
      'Modal',
      'Pendapatan',
      'Beban'
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_statement_transactions_statement_row
  ON public.statement_transactions (statement_id, row_number ASC);

-- -----------------------------------------------------------------------------
-- 2. TRIGGER: AUTO-PROVISION PERSONAL WORKSPACE + DEFAULT MAPPING RULES
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_workspace_id UUID;
BEGIN
  INSERT INTO public.workspaces (user_id, name)
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(TRIM(NEW.raw_user_meta_data ->> 'workspace_name'), ''),
      'Personal Workspace'
    )
  )
  RETURNING id INTO new_workspace_id;

  INSERT INTO public.mapping_rules (workspace_id, keyword, account_classification, default_note, priority)
  VALUES
    (new_workspace_id, 'PAJAK BUNGA', 'Beban', 'Pajak Bunga Bank', 20),
    (new_workspace_id, 'BIAYA ADM', 'Beban', 'Biaya Administrasi Bank', 15),
    (new_workspace_id, 'BA JASA E-BANKING', 'Beban', 'Biaya Jasa E-Banking', 15),
    (new_workspace_id, 'TARIKAN TUNAI', 'Beban', 'Tarikan Tunai', 10),
    (new_workspace_id, 'TARIKAN ATM', 'Beban', 'Tarikan ATM', 10),
    (new_workspace_id, 'BUNGA', 'Pendapatan', 'Pendapatan Bunga Bank', 5);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 3. STRICT ROW LEVEL SECURITY (RLS) POLICIES
-- -----------------------------------------------------------------------------

ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mapping_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.statements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.statement_transactions ENABLE ROW LEVEL SECURITY;

-- Grant table-level privileges to authenticated role (strictly enforced by RLS policies below)
GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.workspaces TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.mapping_rules TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.statements TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.statement_transactions TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;

-- 3.1 workspaces policies
CREATE POLICY "workspaces_select_own"
  ON public.workspaces
  FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "workspaces_insert_own"
  ON public.workspaces
  FOR INSERT
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "workspaces_update_own"
  ON public.workspaces
  FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "workspaces_delete_own"
  ON public.workspaces
  FOR DELETE
  USING (user_id = auth.uid());

-- 3.2 mapping_rules policies
CREATE POLICY "mapping_rules_select_own"
  ON public.mapping_rules
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = mapping_rules.workspace_id
        AND w.user_id = auth.uid()
    )
  );

CREATE POLICY "mapping_rules_insert_own"
  ON public.mapping_rules
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = mapping_rules.workspace_id
        AND w.user_id = auth.uid()
    )
  );

CREATE POLICY "mapping_rules_update_own"
  ON public.mapping_rules
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = mapping_rules.workspace_id
        AND w.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = mapping_rules.workspace_id
        AND w.user_id = auth.uid()
    )
  );

CREATE POLICY "mapping_rules_delete_own"
  ON public.mapping_rules
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = mapping_rules.workspace_id
        AND w.user_id = auth.uid()
    )
  );

-- 3.3 statements policies
CREATE POLICY "statements_select_own"
  ON public.statements
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = statements.workspace_id
        AND w.user_id = auth.uid()
    )
  );

CREATE POLICY "statements_insert_own"
  ON public.statements
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = statements.workspace_id
        AND w.user_id = auth.uid()
    )
  );

CREATE POLICY "statements_update_own"
  ON public.statements
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = statements.workspace_id
        AND w.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = statements.workspace_id
        AND w.user_id = auth.uid()
    )
  );

CREATE POLICY "statements_delete_own"
  ON public.statements
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = statements.workspace_id
        AND w.user_id = auth.uid()
    )
  );

-- 3.4 statement_transactions policies
CREATE POLICY "statement_transactions_select_own"
  ON public.statement_transactions
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.statements s
      JOIN public.workspaces w ON w.id = s.workspace_id
      WHERE s.id = statement_transactions.statement_id
        AND w.user_id = auth.uid()
    )
  );

CREATE POLICY "statement_transactions_insert_own"
  ON public.statement_transactions
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.statements s
      JOIN public.workspaces w ON w.id = s.workspace_id
      WHERE s.id = statement_transactions.statement_id
        AND w.user_id = auth.uid()
    )
  );

CREATE POLICY "statement_transactions_update_own"
  ON public.statement_transactions
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1
      FROM public.statements s
      JOIN public.workspaces w ON w.id = s.workspace_id
      WHERE s.id = statement_transactions.statement_id
        AND w.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.statements s
      JOIN public.workspaces w ON w.id = s.workspace_id
      WHERE s.id = statement_transactions.statement_id
        AND w.user_id = auth.uid()
    )
  );

CREATE POLICY "statement_transactions_delete_own"
  ON public.statement_transactions
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1
      FROM public.statements s
      JOIN public.workspaces w ON w.id = s.workspace_id
      WHERE s.id = statement_transactions.statement_id
        AND w.user_id = auth.uid()
    )
  );

-- -----------------------------------------------------------------------------
-- 4. SUPABASE STORAGE: PRIVATE BUCKET & USER-SCOPED RLS POLICIES
-- -----------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'bca-statements',
  'bca-statements',
  false,
  26214400, -- 25 MB max per PDF file
  ARRAY['application/pdf']
)
ON CONFLICT (id) DO UPDATE
SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY "bca_statements_select_own"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'bca-statements'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "bca_statements_insert_own"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'bca-statements'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "bca_statements_update_own"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'bca-statements'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'bca-statements'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "bca_statements_delete_own"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'bca-statements'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
