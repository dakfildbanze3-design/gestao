-- Migração incremental de blindagem:
-- 1) Constraints de integridade numérica (NOT VALID para não quebrar legado)
-- 2) Triggers com SET search_path = '' e proteção contra auto-escalação de role
-- 3) Backfill idempotente de profiles e settings para contas existentes em auth.users
-- 4) RLS com WITH CHECK em profiles, índice + privacidade em feedbacks e isolamento de pasta em storage.objects

DO $$
BEGIN
  ALTER TABLE public.products ADD CONSTRAINT chk_products_non_negative
    CHECK (quantity >= 0 AND min_quantity >= 0 AND purchase_price >= 0 AND sale_price >= 0) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE public.transactions ADD CONSTRAINT chk_transactions_amount_non_negative
    CHECK (amount >= 0 AND (quantity IS NULL OR quantity > 0)) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE public.debts ADD CONSTRAINT chk_debts_amount_non_negative
    CHECK (amount >= 0) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE public.my_debts ADD CONSTRAINT chk_my_debts_amount_non_negative
    CHECK (amount >= 0) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE public.settings ADD CONSTRAINT chk_settings_tax_rate_range
    CHECK (tax_rate >= 0 AND tax_rate <= 100) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  resolved_business TEXT;
BEGIN
  resolved_business := COALESCE(NULLIF(NEW.raw_user_meta_data->>'business_name', ''), 'Meu Negócio');

  INSERT INTO public.profiles (id, email, full_name, avatar_url, business_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', NEW.email),
    COALESCE(NEW.raw_user_meta_data->>'avatar_url', NEW.raw_user_meta_data->>'picture', NULL),
    resolved_business,
    'owner'
  )
  ON CONFLICT (id) DO UPDATE
  SET
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
    avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url),
    business_name = COALESCE(NULLIF(EXCLUDED.business_name, 'Meu Negócio'), public.profiles.business_name),
    updated_at = NOW();

  INSERT INTO public.settings (user_id, store_name, currency, tax_rate)
  VALUES (
    NEW.id,
    CASE WHEN resolved_business = 'Meu Negócio' THEN 'Gestão de Negócio' ELSE resolved_business END,
    'MT (Meticais)',
    0.00
  )
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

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
    ELSIF TG_OP = 'UPDATE' AND NEW.role IS DISTINCT FROM OLD.role THEN
      NEW.role := OLD.role;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_role ON public.profiles;
CREATE TRIGGER trg_protect_profile_role
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_role();

INSERT INTO public.profiles (id, email, full_name, avatar_url, business_name, role)
SELECT
  u.id,
  u.email,
  COALESCE(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', u.email),
  COALESCE(u.raw_user_meta_data->>'avatar_url', u.raw_user_meta_data->>'picture', NULL),
  COALESCE(NULLIF(u.raw_user_meta_data->>'business_name', ''), 'Meu Negócio'),
  'owner'
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.settings (user_id, store_name, currency, tax_rate)
SELECT
  p.id,
  COALESCE(NULLIF(p.business_name, 'Meu Negócio'), 'Gestão de Negócio'),
  'MT (Meticais)',
  0.00
FROM public.profiles p
ON CONFLICT (user_id) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_feedbacks_user_id ON public.feedbacks(user_id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id);

DROP POLICY IF EXISTS "Users can delete own feedbacks" ON public.feedbacks;
CREATE POLICY "Users can delete own feedbacks"
  ON public.feedbacks FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

REVOKE SELECT ON public.feedbacks FROM anon;
GRANT SELECT (id, author_name, role, comment, rating, avatar_url, created_at) ON public.feedbacks TO anon;

DROP POLICY IF EXISTS "Apenas usuarios logados podem fazer upload em avatars" ON storage.objects;
CREATE POLICY "Apenas usuarios logados podem fazer upload em avatars"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid()::text)
  );

DROP POLICY IF EXISTS "Apenas dono do arquivo pode atualizar avatars" ON storage.objects;
CREATE POLICY "Apenas dono do arquivo pode atualizar avatars"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND auth.uid() = owner
    AND (storage.foldername(name))[1] = (SELECT auth.uid()::text)
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND auth.uid() = owner
    AND (storage.foldername(name))[1] = (SELECT auth.uid()::text)
  );

DROP POLICY IF EXISTS "Apenas dono do arquivo pode deletar avatars" ON storage.objects;
CREATE POLICY "Apenas dono do arquivo pode deletar avatars"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND auth.uid() = owner
    AND (storage.foldername(name))[1] = (SELECT auth.uid()::text)
  );
