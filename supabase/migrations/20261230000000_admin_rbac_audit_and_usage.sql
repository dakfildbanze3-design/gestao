-- ==============================================================================
-- MIGRATION: PAINEL ADMIN, RBAC, AUDITORIA, USO DE IA E AVISOS GLOBAIS
-- Idempotente — pode ser executada com segurança em bancos já existentes.
-- ==============================================================================

-- 1. EXTENSÃO DE PROFILES: plano, expiração, estado (ativo/suspenso) e motivo
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS plan TEXT NOT NULL DEFAULT 'free';

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS plan_expires_at TIMESTAMPTZ;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS suspended_reason TEXT;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ;

DO $$
BEGIN
  ALTER TABLE public.profiles
    ADD CONSTRAINT chk_profiles_status
    CHECK (status IN ('active', 'suspended')) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE public.profiles
    ADD CONSTRAINT chk_profiles_plan
    CHECK (plan IN ('free', 'pro')) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE public.profiles
    ADD CONSTRAINT chk_profiles_role
    CHECK (role IN ('owner', 'admin')) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 2. TRIGGER BLINDADO: impede cliente REST autenticado de alterar role, status ou plan
CREATE OR REPLACE FUNCTION public.protect_profile_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN
    IF TG_OP = 'INSERT' THEN
      NEW.role := 'owner';
      NEW.status := 'active';
      NEW.plan := 'free';
      NEW.plan_expires_at := NULL;
      NEW.suspended_reason := NULL;
      NEW.suspended_at := NULL;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.role IS DISTINCT FROM OLD.role THEN
        NEW.role := OLD.role;
      END IF;
      IF NEW.status IS DISTINCT FROM OLD.status THEN
        NEW.status := OLD.status;
      END IF;
      IF NEW.plan IS DISTINCT FROM OLD.plan THEN
        NEW.plan := OLD.plan;
      END IF;
      IF NEW.plan_expires_at IS DISTINCT FROM OLD.plan_expires_at THEN
        NEW.plan_expires_at := OLD.plan_expires_at;
      END IF;
      IF NEW.suspended_reason IS DISTINCT FROM OLD.suspended_reason THEN
        NEW.suspended_reason := OLD.suspended_reason;
      END IF;
      IF NEW.suspended_at IS DISTINCT FROM OLD.suspended_at THEN
        NEW.suspended_at := OLD.suspended_at;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_role ON public.profiles;
CREATE TRIGGER trg_protect_profile_role
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_role();

-- 3. MODERAÇÃO DE FEEDBACKS (somente feedbacks 'published' aparecem publicamente)
ALTER TABLE public.feedbacks
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'published';

DO $$
BEGIN
  ALTER TABLE public.feedbacks
    ADD CONSTRAINT chk_feedbacks_status
    CHECK (status IN ('published', 'hidden')) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DROP POLICY IF EXISTS "Permitir leitura publica de feedbacks" ON public.feedbacks;
CREATE POLICY "Permitir leitura publica de feedbacks"
  ON public.feedbacks FOR SELECT
  TO public
  USING (status = 'published');

REVOKE SELECT ON public.feedbacks FROM anon;
GRANT SELECT (id, author_name, role, comment, rating, avatar_url, status, created_at) ON public.feedbacks TO anon;

-- 4. LOGS DE AUDITORIA ADMINISTRATIVA (imutável via cliente; acesso apenas service_role)
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_email TEXT,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  target_label TEXT,
  reason TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON public.admin_audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_actor ON public.admin_audit_logs(actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_target ON public.admin_audit_logs(target_type, target_id);

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_audit_logs FROM anon, authenticated;
GRANT ALL ON public.admin_audit_logs TO service_role;

-- 5. REGISTRO PERSISTENTE DE USO DE IA (apenas service_role)
CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  scope TEXT NOT NULL,
  model TEXT,
  status TEXT NOT NULL DEFAULT 'ok' CHECK (status IN ('ok', 'error', 'blocked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_created ON public.ai_usage_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_user_created ON public.ai_usage_logs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_scope ON public.ai_usage_logs(scope, created_at DESC);

ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_usage_logs FROM anon, authenticated;
GRANT ALL ON public.ai_usage_logs TO service_role;

-- 6. AVISOS GLOBAIS / MANUTENÇÃO (leitura pública só de ativos; escrita apenas service_role)
CREATE TABLE IF NOT EXISTS public.system_announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'success')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  expires_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_system_announcements_active
  ON public.system_announcements(is_active, created_at DESC);

ALTER TABLE public.system_announcements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read active announcements" ON public.system_announcements;
CREATE POLICY "Public read active announcements"
  ON public.system_announcements FOR SELECT
  TO public
  USING (is_active = true AND (expires_at IS NULL OR expires_at > NOW()));

REVOKE INSERT, UPDATE, DELETE ON public.system_announcements FROM anon, authenticated;
GRANT SELECT ON public.system_announcements TO anon, authenticated;
GRANT ALL ON public.system_announcements TO service_role;

-- 7. PROMOÇÃO INICIAL DO PRIMEIRO ADMINISTRADOR (execute no SQL Editor do Supabase)
-- Substitua o e-mail caso necessário:
UPDATE public.profiles
SET role = 'admin', status = 'active'
WHERE LOWER(email) = LOWER('dakfildbanze3@gmail.com');
