-- ==============================================================================
-- MIGRATION: ÍNDICES COMPOSTOS & RPCs DE ESCALABILIDADE (SEM PLANO PAGO NO SUPABASE)
-- Idempotente — pode ser executada com segurança no SQL Editor do Supabase.
-- ==============================================================================

-- 1. ÍNDICES COMPOSTOS PARA PAGINAÇÃO RÁPIDA COM ORDENAÇÃO ESTÁVEL
CREATE INDEX IF NOT EXISTS idx_products_user_created_id
  ON public.products(user_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_user_created_id
  ON public.transactions(user_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_user_date_id
  ON public.transactions(user_id, date DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_debts_user_created_id
  ON public.debts(user_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_my_debts_user_created_id
  ON public.my_debts(user_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_ai_messages_created_at
  ON public.ai_messages(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_reports_created_at
  ON public.ai_reports(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_profiles_created_id
  ON public.profiles(created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_profiles_role_plan_status
  ON public.profiles(role, plan, status);

CREATE INDEX IF NOT EXISTS idx_feedbacks_status_rating_created
  ON public.feedbacks(status, rating, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_audit_action_created_id
  ON public.admin_audit_logs(action, created_at DESC, id DESC);

-- 2. RPC: MÉTRICAS GLOBAIS EXATAS DO PAINEL ADMIN (/558 -> Visão Geral)
-- Substitui agregação em memória JS limitada a 1.000/5.000 linhas por cálculo direto no PostgreSQL.
CREATE OR REPLACE FUNCTION public.admin_get_overview_metrics()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_7d TIMESTAMPTZ := v_now - INTERVAL '7 days';
  v_30d TIMESTAMPTZ := v_now - INTERVAL '30 days';
  v_start_month TIMESTAMPTZ := date_trunc('month', v_now AT TIME ZONE 'UTC') - INTERVAL '5 months';

  v_total_users BIGINT := 0;
  v_active_30d BIGINT := 0;
  v_active_7d BIGINT := 0;
  v_suspended_users BIGINT := 0;
  v_pro_users BIGINT := 0;

  v_ai_messages_total BIGINT := 0;
  v_ai_reports_total BIGINT := 0;

  v_total_feedbacks BIGINT := 0;
  v_hidden_feedbacks BIGINT := 0;
  v_avg_rating NUMERIC(5, 2) := 0;

  v_has_usage_logs BOOLEAN := FALSE;
  v_series JSONB := '[]'::jsonb;
BEGIN
  SELECT
    COUNT(*),
    COUNT(*) FILTER (WHERE COALESCE(updated_at, created_at) >= v_30d OR created_at >= v_30d),
    COUNT(*) FILTER (WHERE COALESCE(updated_at, created_at) >= v_7d OR created_at >= v_7d),
    COUNT(*) FILTER (WHERE status = 'suspended'),
    COUNT(*) FILTER (WHERE plan = 'pro')
  INTO
    v_total_users,
    v_active_30d,
    v_active_7d,
    v_suspended_users,
    v_pro_users
  FROM public.profiles;

  SELECT COUNT(*) INTO v_ai_messages_total FROM public.ai_messages;
  SELECT COUNT(*) INTO v_ai_reports_total FROM public.ai_reports;

  SELECT
    COUNT(*),
    COUNT(*) FILTER (WHERE status = 'hidden'),
    COALESCE(ROUND(AVG(rating)::numeric, 2), 0)
  INTO
    v_total_feedbacks,
    v_hidden_feedbacks,
    v_avg_rating
  FROM public.feedbacks;

  SELECT EXISTS (
    SELECT 1 FROM public.ai_usage_logs LIMIT 1
  ) INTO v_has_usage_logs;

  WITH months AS (
    SELECT
      gs AS month_start,
      to_char(gs, 'YYYY-MM') AS month_key
    FROM generate_series(
      date_trunc('month', v_now AT TIME ZONE 'UTC') - INTERVAL '5 months',
      date_trunc('month', v_now AT TIME ZONE 'UTC'),
      INTERVAL '1 month'
    ) AS gs
  ),
  user_counts AS (
    SELECT
      to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month_key,
      COUNT(*) AS cnt
    FROM public.profiles
    WHERE created_at >= (v_start_month AT TIME ZONE 'UTC')
    GROUP BY 1
  ),
  ai_counts AS (
    SELECT month_key, SUM(cnt)::BIGINT AS cnt
    FROM (
      SELECT
        to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month_key,
        COUNT(*) AS cnt
      FROM public.ai_usage_logs
      WHERE v_has_usage_logs AND created_at >= (v_start_month AT TIME ZONE 'UTC')
      GROUP BY 1

      UNION ALL

      SELECT
        to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month_key,
        COUNT(*) AS cnt
      FROM public.ai_messages
      WHERE NOT v_has_usage_logs AND created_at >= (v_start_month AT TIME ZONE 'UTC')
      GROUP BY 1

      UNION ALL

      SELECT
        to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month_key,
        COUNT(*) AS cnt
      FROM public.ai_reports
      WHERE NOT v_has_usage_logs AND created_at >= (v_start_month AT TIME ZONE 'UTC')
      GROUP BY 1
    ) sub
    GROUP BY month_key
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'monthKey', m.month_key,
        'users', COALESCE(u.cnt, 0),
        'aiEvents', COALESCE(a.cnt, 0)
      )
      ORDER BY m.month_start ASC
    ),
    '[]'::jsonb
  )
  INTO v_series
  FROM months m
  LEFT JOIN user_counts u ON u.month_key = m.month_key
  LEFT JOIN ai_counts a ON a.month_key = m.month_key;

  RETURN jsonb_build_object(
    'kpis', jsonb_build_object(
      'totalUsers', v_total_users,
      'activeUsers30d', v_active_30d,
      'activeUsers7d', v_active_7d,
      'suspendedUsers', v_suspended_users,
      'proUsers', v_pro_users,
      'aiMessagesTotal', v_ai_messages_total,
      'aiReportsTotal', v_ai_reports_total,
      'avgRating', v_avg_rating,
      'totalFeedbacks', v_total_feedbacks,
      'hiddenFeedbacks', v_hidden_feedbacks
    ),
    'series', v_series
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_get_overview_metrics() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_overview_metrics() TO service_role;

-- 3. RPC: MÉTRICAS POR UTILIZADOR PARA LISTA PAGINADA (/558 -> Utilizadores)
CREATE OR REPLACE FUNCTION public.admin_get_user_metrics(p_user_ids UUID[])
RETURNS TABLE (
  user_id UUID,
  products BIGINT,
  transactions BIGINT,
  debts BIGINT,
  ai_messages BIGINT,
  ai_reports BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_user_ids IS NULL OR COALESCE(array_length(p_user_ids, 1), 0) = 0 THEN
    RETURN;
  END IF;

  RETURN QUERY
  WITH target_users AS (
    SELECT DISTINCT uid AS id
    FROM unnest(p_user_ids) AS uid
    WHERE uid IS NOT NULL
  ),
  p AS (
    SELECT t.user_id, COUNT(*)::BIGINT AS cnt
    FROM public.products t
    WHERE t.user_id = ANY(p_user_ids)
    GROUP BY t.user_id
  ),
  tx AS (
    SELECT t.user_id, COUNT(*)::BIGINT AS cnt
    FROM public.transactions t
    WHERE t.user_id = ANY(p_user_ids)
    GROUP BY t.user_id
  ),
  d AS (
    SELECT t.user_id, COUNT(*)::BIGINT AS cnt
    FROM public.debts t
    WHERE t.user_id = ANY(p_user_ids)
    GROUP BY t.user_id
  ),
  m AS (
    SELECT t.user_id, COUNT(*)::BIGINT AS cnt
    FROM public.ai_messages t
    WHERE t.user_id = ANY(p_user_ids)
    GROUP BY t.user_id
  ),
  r AS (
    SELECT t.user_id, COUNT(*)::BIGINT AS cnt
    FROM public.ai_reports t
    WHERE t.user_id = ANY(p_user_ids)
    GROUP BY t.user_id
  )
  SELECT
    tu.id AS user_id,
    COALESCE(p.cnt, 0) AS products,
    COALESCE(tx.cnt, 0) AS transactions,
    COALESCE(d.cnt, 0) AS debts,
    COALESCE(m.cnt, 0) AS ai_messages,
    COALESCE(r.cnt, 0) AS ai_reports
  FROM target_users tu
  LEFT JOIN p ON p.user_id = tu.id
  LEFT JOIN tx ON tx.user_id = tu.id
  LEFT JOIN d ON d.user_id = tu.id
  LEFT JOIN m ON m.user_id = tu.id
  LEFT JOIN r ON r.user_id = tu.id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_get_user_metrics(UUID[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_user_metrics(UUID[]) TO service_role;

-- 4. RPC: TELEMETRIA AGREGADA DE USO DE IA (/558 -> Uso de IA)
CREATE OR REPLACE FUNCTION public.admin_get_ai_usage_metrics()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_7d TIMESTAMPTZ := v_now - INTERVAL '7 days';
  v_30d TIMESTAMPTZ := v_now - INTERVAL '30 days';
  v_has_logs BOOLEAN := FALSE;

  v_total_30d BIGINT := 0;
  v_total_7d BIGINT := 0;
  v_errors_30d BIGINT := 0;

  v_by_scope JSONB := '[]'::jsonb;
  v_by_model JSONB := '[]'::jsonb;
  v_daily JSONB := '[]'::jsonb;
  v_top_users JSONB := '[]'::jsonb;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.ai_usage_logs WHERE created_at >= v_30d LIMIT 1
  ) INTO v_has_logs;

  IF v_has_logs THEN
    SELECT
      COUNT(*),
      COUNT(*) FILTER (WHERE created_at >= v_7d),
      COUNT(*) FILTER (WHERE status = 'error')
    INTO v_total_30d, v_total_7d, v_errors_30d
    FROM public.ai_usage_logs
    WHERE created_at >= v_30d;

    SELECT COALESCE(
      jsonb_agg(jsonb_build_object('scope', scope, 'count', cnt) ORDER BY cnt DESC),
      '[]'::jsonb
    )
    INTO v_by_scope
    FROM (
      SELECT COALESCE(NULLIF(scope, ''), 'chat') AS scope, COUNT(*)::BIGINT AS cnt
      FROM public.ai_usage_logs
      WHERE created_at >= v_30d
      GROUP BY 1
    ) s;

    SELECT COALESCE(
      jsonb_agg(jsonb_build_object('model', model, 'count', cnt) ORDER BY cnt DESC),
      '[]'::jsonb
    )
    INTO v_by_model
    FROM (
      SELECT COALESCE(NULLIF(model, ''), 'não registado') AS model, COUNT(*)::BIGINT AS cnt
      FROM public.ai_usage_logs
      WHERE created_at >= v_30d
      GROUP BY 1
    ) m;

    WITH days AS (
      SELECT to_char(gs, 'YYYY-MM-DD') AS day_key
      FROM generate_series(
        (v_now AT TIME ZONE 'UTC')::date - 13,
        (v_now AT TIME ZONE 'UTC')::date,
        INTERVAL '1 day'
      ) AS gs
    ),
    day_counts AS (
      SELECT
        to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day_key,
        COUNT(*)::BIGINT AS cnt
      FROM public.ai_usage_logs
      WHERE created_at >= ((v_now AT TIME ZONE 'UTC')::date - 13)
      GROUP BY 1
    )
    SELECT COALESCE(
      jsonb_agg(jsonb_build_object('date', d.day_key, 'count', COALESCE(dc.cnt, 0)) ORDER BY d.day_key ASC),
      '[]'::jsonb
    )
    INTO v_daily
    FROM days d
    LEFT JOIN day_counts dc ON dc.day_key = d.day_key;

    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'userId', agg.user_id,
          'name', COALESCE(NULLIF(p.full_name, ''), p.email, 'Utilizador'),
          'email', COALESCE(p.email, ''),
          'businessName', COALESCE(NULLIF(p.business_name, ''), 'Meu Negócio'),
          'count', agg.cnt
        )
        ORDER BY agg.cnt DESC
      ),
      '[]'::jsonb
    )
    INTO v_top_users
    FROM (
      SELECT user_id, COUNT(*)::BIGINT AS cnt
      FROM public.ai_usage_logs
      WHERE created_at >= v_30d AND user_id IS NOT NULL
      GROUP BY user_id
      ORDER BY cnt DESC
      LIMIT 10
    ) agg
    LEFT JOIN public.profiles p ON p.id = agg.user_id;
  ELSE
    WITH raw_events AS (
      SELECT user_id, 'chat'::TEXT AS scope, created_at
      FROM public.ai_messages
      WHERE created_at >= v_30d
      UNION ALL
      SELECT user_id, 'report'::TEXT AS scope, created_at
      FROM public.ai_reports
      WHERE created_at >= v_30d
    )
    SELECT
      COUNT(*),
      COUNT(*) FILTER (WHERE created_at >= v_7d)
    INTO v_total_30d, v_total_7d
    FROM raw_events;

    WITH raw_events AS (
      SELECT user_id, 'chat'::TEXT AS scope, created_at
      FROM public.ai_messages
      WHERE created_at >= v_30d
      UNION ALL
      SELECT user_id, 'report'::TEXT AS scope, created_at
      FROM public.ai_reports
      WHERE created_at >= v_30d
    )
    SELECT COALESCE(
      jsonb_agg(jsonb_build_object('scope', scope, 'count', cnt) ORDER BY cnt DESC),
      '[]'::jsonb
    )
    INTO v_by_scope
    FROM (
      SELECT scope, COUNT(*)::BIGINT AS cnt
      FROM raw_events
      GROUP BY scope
    ) s;

    WITH days AS (
      SELECT to_char(gs, 'YYYY-MM-DD') AS day_key
      FROM generate_series(
        (v_now AT TIME ZONE 'UTC')::date - 13,
        (v_now AT TIME ZONE 'UTC')::date,
        INTERVAL '1 day'
      ) AS gs
    ),
    raw_events AS (
      SELECT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day_key
      FROM public.ai_messages
      WHERE created_at >= ((v_now AT TIME ZONE 'UTC')::date - 13)
      UNION ALL
      SELECT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day_key
      FROM public.ai_reports
      WHERE created_at >= ((v_now AT TIME ZONE 'UTC')::date - 13)
    ),
    day_counts AS (
      SELECT day_key, COUNT(*)::BIGINT AS cnt
      FROM raw_events
      GROUP BY day_key
    )
    SELECT COALESCE(
      jsonb_agg(jsonb_build_object('date', d.day_key, 'count', COALESCE(dc.cnt, 0)) ORDER BY d.day_key ASC),
      '[]'::jsonb
    )
    INTO v_daily
    FROM days d
    LEFT JOIN day_counts dc ON dc.day_key = d.day_key;

    WITH raw_events AS (
      SELECT user_id
      FROM public.ai_messages
      WHERE created_at >= v_30d AND user_id IS NOT NULL
      UNION ALL
      SELECT user_id
      FROM public.ai_reports
      WHERE created_at >= v_30d AND user_id IS NOT NULL
    )
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'userId', agg.user_id,
          'name', COALESCE(NULLIF(p.full_name, ''), p.email, 'Utilizador'),
          'email', COALESCE(p.email, ''),
          'businessName', COALESCE(NULLIF(p.business_name, ''), 'Meu Negócio'),
          'count', agg.cnt
        )
        ORDER BY agg.cnt DESC
      ),
      '[]'::jsonb
    )
    INTO v_top_users
    FROM (
      SELECT user_id, COUNT(*)::BIGINT AS cnt
      FROM raw_events
      GROUP BY user_id
      ORDER BY cnt DESC
      LIMIT 10
    ) agg
    LEFT JOIN public.profiles p ON p.id = agg.user_id;
  END IF;

  RETURN jsonb_build_object(
    'source', CASE WHEN v_has_logs THEN 'ai_usage_logs' ELSE 'fallback_counts' END,
    'total30d', v_total_30d,
    'total7d', v_total_7d,
    'errors30d', v_errors_30d,
    'byScope', v_by_scope,
    'byModel', v_by_model,
    'daily', v_daily,
    'topUsers', v_top_users
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_get_ai_usage_metrics() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_ai_usage_metrics() TO service_role;
