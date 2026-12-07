-- =============================================================================
-- AnyConverter: Pengajuan Dana & Reimbursement dengan Tanda Tangan & Share Link
-- Migration 010
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.reimbursement_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  request_no TEXT NOT NULL,
  request_type TEXT NOT NULL CHECK (request_type IN ('PENGAJUAN', 'REIMBURSEMENT')),
  request_date DATE NOT NULL,
  requester_name TEXT NOT NULL,
  requester_division TEXT,
  title TEXT NOT NULL,
  category TEXT,
  payment_method TEXT,
  bank_account_info TEXT,
  total_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'PENDING_SIGN'
    CHECK (status IN ('DRAFT', 'PENDING_SIGN', 'APPROVED', 'PAID', 'REJECTED')),
  notes TEXT,
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  creator_signature_data_url TEXT,
  approver_name TEXT,
  approver_signature_data_url TEXT,
  approver_signed_at TIMESTAMPTZ,
  sign_token TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reimbursement_requests_ws_date
  ON public.reimbursement_requests (workspace_id, request_date DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_reimbursement_requests_sign_token
  ON public.reimbursement_requests (sign_token)
  WHERE sign_token IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.reimbursement_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.reimbursement_requests(id) ON DELETE CASCADE,
  row_number INTEGER NOT NULL,
  description TEXT NOT NULL,
  amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_reimbursement_items_req_id
  ON public.reimbursement_items (request_id, row_number);

-- Enable RLS & Grants
ALTER TABLE public.reimbursement_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reimbursement_items ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.reimbursement_requests TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.reimbursement_items TO authenticated;
GRANT ALL ON TABLE public.reimbursement_requests TO service_role;
GRANT ALL ON TABLE public.reimbursement_items TO service_role;

DROP POLICY IF EXISTS "Users can manage own reimbursement requests" ON public.reimbursement_requests;
CREATE POLICY "Users can manage own reimbursement requests"
  ON public.reimbursement_requests FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = reimbursement_requests.workspace_id
        AND w.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = reimbursement_requests.workspace_id
        AND w.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users can manage own reimbursement items" ON public.reimbursement_items;
CREATE POLICY "Users can manage own reimbursement items"
  ON public.reimbursement_items FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.reimbursement_requests r
      JOIN public.workspaces w ON w.id = r.workspace_id
      WHERE r.id = reimbursement_items.request_id
        AND w.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.reimbursement_requests r
      JOIN public.workspaces w ON w.id = r.workspace_id
      WHERE r.id = reimbursement_items.request_id
        AND w.user_id = auth.uid()
    )
  );
