-- =============================================================================
-- AnyConverter: Multi-Workspace Support (Free: max 1, Pro: unlimited)
-- Migration 009
-- =============================================================================

ALTER TABLE public.workspaces
  DROP CONSTRAINT IF EXISTS workspaces_user_id_key;

CREATE INDEX IF NOT EXISTS idx_workspaces_user_id_created
  ON public.workspaces (user_id, created_at ASC);
