-- ==============================================================================
-- SCHEMA SQL SUPABASE BLINDADO (IDEMPOTENTE) COM RLS ATIVO E INTEGRIDADE DE DADOS
-- ==============================================================================
-- Este script cria e atualiza de forma segura toda a estrutura do banco no Supabase.
-- Pode ser executado tanto em um banco novo quanto em um banco já existente.
--
-- Para executar: Copie todo este script, cole no SQL Editor do Supabase
-- (https://supabase.com/dashboard/project/_/sql/new) e clique em "Run".
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ==============================================================================
-- 1. TABELA DE PERFIS (PROFILES)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  full_name TEXT,
  avatar_url TEXT,
  business_name TEXT DEFAULT 'Meu Negócio',
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'owner',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 2. TABELA DE PRODUTOS / ESTOQUE (PRODUCTS)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.products (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Geral',
  quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  min_quantity INTEGER NOT NULL DEFAULT 5 CHECK (min_quantity >= 0),
  purchase_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (purchase_price >= 0),
  sale_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (sale_price >= 0),
  unit TEXT NOT NULL DEFAULT 'un',
  description TEXT,
  payment_method TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 3. TABELA DE VENDAS LEGADO (SALES - mantida para compatibilidade)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.sales (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id TEXT REFERENCES public.products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (unit_price >= 0),
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (total_amount >= 0),
  payment_method TEXT NOT NULL DEFAULT 'M-Pesa',
  category TEXT NOT NULL DEFAULT 'Venda de Produtos',
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  client_name TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 4. TABELA DE DESPESAS LEGADO (EXPENSES - mantida para compatibilidade)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.expenses (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT 'Outras Despesas',
  description TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (amount >= 0),
  payment_method TEXT NOT NULL DEFAULT 'Numerário',
  supplier_name TEXT,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 5. TABELA DE TRANSAÇÕES / FLUXO DE CAIXA (TRANSACTIONS)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.transactions (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (amount >= 0),
  payment_method TEXT NOT NULL,
  product_id TEXT REFERENCES public.products(id) ON DELETE SET NULL,
  quantity INTEGER CHECK (quantity IS NULL OR quantity > 0),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 6. TABELA DE DÍVIDAS DE CLIENTES / CONTAS A RECEBER (DEBTS)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.debts (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  client_name TEXT NOT NULL,
  phone TEXT,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (amount >= 0),
  description TEXT NOT NULL,
  date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
  due_date TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 7. TABELA DE CONTAS A PAGAR / MINHAS DÍVIDAS (MY_DEBTS)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.my_debts (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  creditor_name TEXT NOT NULL,
  phone TEXT,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (amount >= 0),
  description TEXT NOT NULL,
  date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
  due_date TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 8. TABELA DE SESSÕES DO ASSISTENTE IA (CHAT_SESSIONS)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.chat_sessions (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  updated_at BIGINT,
  messages JSONB DEFAULT '[]'::jsonb,
  summary TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 9. TABELA DE MENSAGENS DE IA (AI_MESSAGES)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.ai_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  session_id TEXT,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'model', 'ai', 'system')),
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 10. TABELA DE FEEDBACKS & AVALIAÇÕES (FEEDBACKS)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.feedbacks (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL,
  role TEXT DEFAULT 'Comerciante',
  comment TEXT NOT NULL,
  rating INTEGER NOT NULL DEFAULT 5 CHECK (rating >= 1 AND rating <= 5),
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 11. TABELA DE CONFIGURAÇÕES DA LOJA (SETTINGS)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.settings (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  store_name TEXT NOT NULL DEFAULT 'Gestão de Negócio',
  currency TEXT NOT NULL DEFAULT 'MT (Meticais)',
  tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 0.00 CHECK (tax_rate >= 0 AND tax_rate <= 100),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 12. TABELA DE MEMÓRIA DE LONGO PRAZO DA IA (AI_LONG_TERM_MEMORY)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.ai_long_term_memory (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  preferences JSONB NOT NULL DEFAULT '[]'::jsonb,
  key_facts JSONB NOT NULL DEFAULT '[]'::jsonb,
  goals JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 13. TABELA DE RELATÓRIOS EXECUTIVOS GERADOS POR IA (AI_REPORTS)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.ai_reports (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  month_key TEXT NOT NULL,
  month_label TEXT NOT NULL,
  revenue NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  expenses NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  net_profit NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  report_text TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- GARANTIA IDEMPOTENTE DE RESTRIÇÕES (PARA TABELAS JÁ EXISTENTES)
-- NOT VALID aplica a regra imediatamente a todos os novos registros/edições
-- ==============================================================================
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

-- ==============================================================================
-- TRIGGER 1: CRIAR PERFIL E CONFIGURAÇÕES INICIAIS AO CADASTRAR USUÁRIO
-- search_path vazio previne hijacking de funções SECURITY DEFINER
-- ==============================================================================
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

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ==============================================================================
-- TRIGGER 2: IMPEDIR AUTO-ESCALAÇÃO DE PRIVILÉGIO (profiles.role) VIA CLIENTE REST
-- ==============================================================================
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

-- ==============================================================================
-- BACKFILL IDEMPOTENTE: GARANTE PERFIL E SETTINGS PARA USUÁRIOS ANTIGOS DO AUTH
-- Evita erro de chave estrangeira (23503) em contas criadas antes do trigger
-- ==============================================================================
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

-- ==============================================================================
-- ÍNDICES DE DESEMPENHO
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_products_user_id ON public.products(user_id);
CREATE INDEX IF NOT EXISTS idx_sales_user_id ON public.sales(user_id);
CREATE INDEX IF NOT EXISTS idx_sales_date ON public.sales(date);
CREATE INDEX IF NOT EXISTS idx_expenses_user_id ON public.expenses(user_id);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON public.expenses(date);
CREATE INDEX IF NOT EXISTS idx_transactions_user_id ON public.transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_debts_user_id ON public.debts(user_id);
CREATE INDEX IF NOT EXISTS idx_my_debts_user_id ON public.my_debts(user_id);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_user_id ON public.chat_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_messages_user_id ON public.ai_messages(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_messages_user_session ON public.ai_messages(user_id, session_id);
CREATE INDEX IF NOT EXISTS idx_ai_messages_created ON public.ai_messages(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_feedbacks_created ON public.feedbacks(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_feedbacks_user_id ON public.feedbacks(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_reports_user_month ON public.ai_reports(user_id, month_key, created_at DESC);

-- ==============================================================================
-- HABILITAR ROW LEVEL SECURITY (RLS) EM TODAS AS TABELAS
-- ==============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.debts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.my_debts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedbacks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_long_term_memory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_reports ENABLE ROW LEVEL SECURITY;

-- ==============================================================================
-- POLÍTICAS RLS (ISOLAMENTO ESTRITO POR USUÁRIO AUTENTICADO)
-- ==============================================================================

-- 1. PROFILES
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT
  USING ((SELECT auth.uid()) = id);

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile"
  ON public.profiles FOR INSERT
  WITH CHECK ((SELECT auth.uid()) = id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id);

-- 2. PRODUCTS
DROP POLICY IF EXISTS "Users own products" ON public.products;
CREATE POLICY "Users own products"
  ON public.products FOR ALL
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 3. SALES
DROP POLICY IF EXISTS "Users own sales" ON public.sales;
CREATE POLICY "Users own sales"
  ON public.sales FOR ALL
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 4. EXPENSES
DROP POLICY IF EXISTS "Users own expenses" ON public.expenses;
CREATE POLICY "Users own expenses"
  ON public.expenses FOR ALL
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 5. TRANSACTIONS
DROP POLICY IF EXISTS "Users own transactions" ON public.transactions;
CREATE POLICY "Users own transactions"
  ON public.transactions FOR ALL
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 6. DEBTS
DROP POLICY IF EXISTS "Users own debts" ON public.debts;
CREATE POLICY "Users own debts"
  ON public.debts FOR ALL
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 7. MY_DEBTS
DROP POLICY IF EXISTS "Users own my_debts" ON public.my_debts;
CREATE POLICY "Users own my_debts"
  ON public.my_debts FOR ALL
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 8. CHAT_SESSIONS
DROP POLICY IF EXISTS "Users own chat_sessions" ON public.chat_sessions;
CREATE POLICY "Users own chat_sessions"
  ON public.chat_sessions FOR ALL
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 9. AI_MESSAGES
DROP POLICY IF EXISTS "Users own ai_messages" ON public.ai_messages;
CREATE POLICY "Users own ai_messages"
  ON public.ai_messages FOR ALL
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 10. FEEDBACKS (leitura pública sem expor user_id a anônimos; escrita/exclusão autenticada)
DROP POLICY IF EXISTS "Permitir leitura publica de feedbacks" ON public.feedbacks;
CREATE POLICY "Permitir leitura publica de feedbacks"
  ON public.feedbacks FOR SELECT
  TO public
  USING (true);

DROP POLICY IF EXISTS "Permitir insercao de feedbacks" ON public.feedbacks;
CREATE POLICY "Permitir insercao de feedbacks"
  ON public.feedbacks FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own feedbacks" ON public.feedbacks;
CREATE POLICY "Users can delete own feedbacks"
  ON public.feedbacks FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- Oculta o UUID user_id de consultas diretas via chave anônima pública
REVOKE SELECT ON public.feedbacks FROM anon;
GRANT SELECT (id, author_name, role, comment, rating, avatar_url, created_at) ON public.feedbacks TO anon;

-- 11. SETTINGS
DROP POLICY IF EXISTS "Users own settings" ON public.settings;
CREATE POLICY "Users own settings"
  ON public.settings FOR ALL
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 12. AI_LONG_TERM_MEMORY
DROP POLICY IF EXISTS "Users own ai_long_term_memory" ON public.ai_long_term_memory;
CREATE POLICY "Users own ai_long_term_memory"
  ON public.ai_long_term_memory FOR ALL
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 13. AI_REPORTS
DROP POLICY IF EXISTS "Users own ai_reports" ON public.ai_reports;
CREATE POLICY "Users own ai_reports"
  ON public.ai_reports FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- ==============================================================================
-- PERMISSÕES DE SCHEMA E TABELAS (EVITA "permission denied for table ...")
-- ==============================================================================
GRANT USAGE ON SCHEMA public TO authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.profiles,
  public.products,
  public.sales,
  public.expenses,
  public.transactions,
  public.debts,
  public.my_debts,
  public.chat_sessions,
  public.ai_messages,
  public.settings,
  public.ai_long_term_memory,
  public.ai_reports
TO authenticated;

GRANT SELECT, INSERT, DELETE ON public.feedbacks TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;

-- ==============================================================================
-- 14. STORAGE BUCKET 'avatars' COM ISOLAMENTO POR PASTA DO USUÁRIO
-- ==============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Permitir leitura publica de avatars" ON storage.objects;
CREATE POLICY "Permitir leitura publica de avatars"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'avatars');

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
