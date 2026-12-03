-- =============================================================================
-- AnyConverter: Tanda Tangan Digital Pembuat & Tujuan (Share Link TTD)
-- Migration 007
-- =============================================================================

ALTER TABLE public.petty_cash_vouchers
  ADD COLUMN IF NOT EXISTS creator_signature_data_url TEXT,
  ADD COLUMN IF NOT EXISTS approver_signature_data_url TEXT,
  ADD COLUMN IF NOT EXISTS approver_signed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS sign_token TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_petty_cash_vouchers_sign_token
  ON public.petty_cash_vouchers (sign_token)
  WHERE sign_token IS NOT NULL;
