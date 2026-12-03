-- =============================================================================
-- AnyConverter: Lampiran Foto Bukti Petty Cash & Workspace Branding (Nama + Logo)
-- Migration 005
-- =============================================================================

ALTER TABLE public.petty_cash_vouchers
  ADD COLUMN IF NOT EXISTS attachments JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.workspaces
  ADD COLUMN IF NOT EXISTS logo_data_url TEXT;
