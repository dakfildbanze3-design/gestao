-- ==============================================================================
-- MIGRATION: MEMÓRIA DE LONGO PRAZO E HISTÓRICO DE RELATÓRIOS DA IA
-- ==============================================================================

-- 1. Tabela de memória de longo prazo sincronizada por utilizador
CREATE TABLE IF NOT EXISTS public.ai_long_term_memory (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  preferences JSONB NOT NULL DEFAULT '[]'::jsonb,
  key_facts JSONB NOT NULL DEFAULT '[]'::jsonb,
  goals JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Tabela de relatórios executivos gerados por IA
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

CREATE INDEX IF NOT EXISTS idx_ai_reports_user_month ON public.ai_reports(user_id, month_key, created_at DESC);

ALTER TABLE public.ai_long_term_memory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users own ai_long_term_memory" ON public.ai_long_term_memory;
CREATE POLICY "Users own ai_long_term_memory"
  ON public.ai_long_term_memory FOR ALL
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users own ai_reports" ON public.ai_reports;
CREATE POLICY "Users own ai_reports"
  ON public.ai_reports FOR ALL
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
