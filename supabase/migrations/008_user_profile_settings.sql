-- =============================================================================
-- AnyConverter: User Profile Settings & Default Digital Signature
-- Migration 008
-- =============================================================================

ALTER TABLE public.workspaces
  ADD COLUMN IF NOT EXISTS owner_full_name TEXT,
  ADD COLUMN IF NOT EXISTS owner_job_title TEXT,
  ADD COLUMN IF NOT EXISTS owner_phone TEXT,
  ADD COLUMN IF NOT EXISTS owner_avatar_data_url TEXT,
  ADD COLUMN IF NOT EXISTS default_signature_data_url TEXT;
