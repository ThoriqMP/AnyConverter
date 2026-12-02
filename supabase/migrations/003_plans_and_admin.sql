-- =============================================================================
-- AnyConverter: Plans (FREE / PRO) & Admin Role + Privilege Escalation Guard
-- Migration 003: Add plan, role, plan_activated_at, plan_expires_at to workspaces
-- =============================================================================

ALTER TABLE public.workspaces
  ADD COLUMN IF NOT EXISTS plan TEXT NOT NULL DEFAULT 'FREE'
    CHECK (plan IN ('FREE', 'PRO')),
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'USER'
    CHECK (role IN ('USER', 'ADMIN')),
  ADD COLUMN IF NOT EXISTS plan_activated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS plan_expires_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_workspaces_plan_role
  ON public.workspaces (plan, role);

-- -----------------------------------------------------------------------------
-- SECURITY GUARD: Prevent authenticated users from escalating their own
-- `role` or `plan` via Supabase Client / PostgREST API.
-- Only `service_role` (Admin Server Actions) or SQL Editor (postgres) can modify
-- `role`, `plan`, `plan_activated_at`, and `plan_expires_at`.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_workspace_plan_and_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  jwt_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
BEGIN
  IF jwt_role IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.role := 'USER';
      NEW.plan := 'FREE';
      NEW.plan_activated_at := NULL;
      NEW.plan_expires_at := NULL;
    ELSIF TG_OP = 'UPDATE' THEN
      NEW.role := OLD.role;
      NEW.plan := OLD.plan;
      NEW.plan_activated_at := OLD.plan_activated_at;
      NEW.plan_expires_at := OLD.plan_expires_at;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_workspace_plan_and_role ON public.workspaces;

CREATE TRIGGER trg_guard_workspace_plan_and_role
  BEFORE INSERT OR UPDATE ON public.workspaces
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_workspace_plan_and_role();
