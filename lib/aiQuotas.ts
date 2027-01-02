import type { SupabaseClient } from '@supabase/supabase-js';
import { checkUserRateLimit } from './geminiServer';
import { getSupabaseAdminClient } from './supabaseAdmin';

export type AiScope = 'chat' | 'report' | 'sheets_ai_map' | 'web_search';
export type EffectivePlan = 'free' | 'pro';

export interface ScopeQuotaLimits {
  burstMax: number;
  burstWindowMs: number;
  dailyMax: number;
  monthlyMax: number;
}

export const PLAN_QUOTAS: Record<EffectivePlan, Record<AiScope, ScopeQuotaLimits>> = {
  free: {
    chat: {
      burstMax: 10,
      burstWindowMs: 10 * 60 * 1000,
      dailyMax: 30,
      monthlyMax: 300,
    },
    report: {
      burstMax: 4,
      burstWindowMs: 10 * 60 * 1000,
      dailyMax: 5,
      monthlyMax: 30,
    },
    sheets_ai_map: {
      burstMax: 4,
      burstWindowMs: 10 * 60 * 1000,
      dailyMax: 5,
      monthlyMax: 40,
    },
    web_search: {
      burstMax: 3,
      burstWindowMs: 10 * 60 * 1000,
      dailyMax: 5,
      monthlyMax: 40,
    },
  },
  pro: {
    chat: {
      burstMax: 40,
      burstWindowMs: 10 * 60 * 1000,
      dailyMax: 250,
      monthlyMax: 4000,
    },
    report: {
      burstMax: 15,
      burstWindowMs: 10 * 60 * 1000,
      dailyMax: 30,
      monthlyMax: 500,
    },
    sheets_ai_map: {
      burstMax: 20,
      burstWindowMs: 10 * 60 * 1000,
      dailyMax: 50,
      monthlyMax: 600,
    },
    web_search: {
      burstMax: 15,
      burstWindowMs: 10 * 60 * 1000,
      dailyMax: 60,
      monthlyMax: 800,
    },
  },
};

export function resolveEffectivePlan(
  rawPlan?: string | null,
  planExpiresAt?: string | null,
  nowMs: number = Date.now()
): EffectivePlan {
  if (rawPlan !== 'pro') {
    return 'free';
  }
  if (planExpiresAt) {
    const expiresMs = Date.parse(planExpiresAt);
    if (Number.isFinite(expiresMs) && expiresMs < nowMs) {
      return 'free';
    }
  }
  return 'pro';
}

export function getUtcDayAndMonthBounds(now: Date = new Date()): {
  dayStartIso: string;
  monthStartIso: string;
  secondsUntilNextDay: number;
  secondsUntilNextMonth: number;
} {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const day = now.getUTCDate();

  const dayStart = new Date(Date.UTC(year, month, day, 0, 0, 0, 0));
  const nextDay = new Date(Date.UTC(year, month, day + 1, 0, 0, 0, 0));
  const monthStart = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
  const nextMonth = new Date(Date.UTC(year, month + 1, 1, 0, 0, 0, 0));

  return {
    dayStartIso: dayStart.toISOString(),
    monthStartIso: monthStart.toISOString(),
    secondsUntilNextDay: Math.max(60, Math.ceil((nextDay.getTime() - now.getTime()) / 1000)),
    secondsUntilNextMonth: Math.max(60, Math.ceil((nextMonth.getTime() - now.getTime()) / 1000)),
  };
}

export interface QuotaDecision {
  allowed: boolean;
  reason?: 'daily' | 'monthly' | 'burst';
  retryAfterSec: number;
  dailyUsed: number;
  dailyMax: number;
  dailyRemaining: number;
  monthlyUsed: number;
  monthlyMax: number;
  monthlyRemaining: number;
  message?: string;
}

const SCOPE_LABELS: Record<AiScope, string> = {
  chat: 'mensagens no Assistente IA',
  report: 'relatórios executivos com IA',
  sheets_ai_map: 'importações inteligentes de planilhas',
  web_search: 'pesquisas em tempo real na Internet',
};

export function evaluateQuotaDecision(params: {
  plan: EffectivePlan;
  scope: AiScope;
  dailyUsed: number;
  monthlyUsed: number;
  burstAllowed: boolean;
  burstRetryAfterSec: number;
  now?: Date;
}): QuotaDecision {
  const limits = PLAN_QUOTAS[params.plan][params.scope];
  const dailyUsed = Math.max(0, Math.floor(params.dailyUsed));
  const monthlyUsed = Math.max(0, Math.floor(params.monthlyUsed));
  const dailyRemaining = Math.max(0, limits.dailyMax - dailyUsed);
  const monthlyRemaining = Math.max(0, limits.monthlyMax - monthlyUsed);
  const bounds = getUtcDayAndMonthBounds(params.now);
  const scopeLabel = SCOPE_LABELS[params.scope];
  const upgradeHint =
    params.plan === 'free'
      ? ' Faça upgrade para o Plano Empresarial (/planos) para ampliar os limites.'
      : '';

  if (dailyUsed >= limits.dailyMax) {
    return {
      allowed: false,
      reason: 'daily',
      retryAfterSec: bounds.secondsUntilNextDay,
      dailyUsed,
      dailyMax: limits.dailyMax,
      dailyRemaining: 0,
      monthlyUsed,
      monthlyMax: limits.monthlyMax,
      monthlyRemaining,
      message: `Limite diário de ${limits.dailyMax} ${scopeLabel} atingido no plano ${
        params.plan === 'pro' ? 'Empresarial' : 'Gratuito'
      }.${upgradeHint}`,
    };
  }

  if (monthlyUsed >= limits.monthlyMax) {
    return {
      allowed: false,
      reason: 'monthly',
      retryAfterSec: bounds.secondsUntilNextMonth,
      dailyUsed,
      dailyMax: limits.dailyMax,
      dailyRemaining,
      monthlyUsed,
      monthlyMax: limits.monthlyMax,
      monthlyRemaining: 0,
      message: `Limite mensal de ${limits.monthlyMax} ${scopeLabel} atingido no plano ${
        params.plan === 'pro' ? 'Empresarial' : 'Gratuito'
      }.${upgradeHint}`,
    };
  }

  if (!params.burstAllowed) {
    return {
      allowed: false,
      reason: 'burst',
      retryAfterSec: Math.max(1, params.burstRetryAfterSec),
      dailyUsed,
      dailyMax: limits.dailyMax,
      dailyRemaining,
      monthlyUsed,
      monthlyMax: limits.monthlyMax,
      monthlyRemaining,
      message: `Muitas requisições seguidas. Aguarde ${Math.max(1, params.burstRetryAfterSec)}s antes de tentar novamente.`,
    };
  }

  return {
    allowed: true,
    retryAfterSec: 0,
    dailyUsed,
    dailyMax: limits.dailyMax,
    dailyRemaining,
    monthlyUsed,
    monthlyMax: limits.monthlyMax,
    monthlyRemaining,
  };
}

async function fetchUserPlanInfo(
  userClient: SupabaseClient,
  userId: string
): Promise<{ rawPlan: string; effectivePlan: EffectivePlan; planExpiresAt: string | null }> {
  const db = getSupabaseAdminClient() || userClient;
  try {
    const { data, error } = await db
      .from('profiles')
      .select('plan, plan_expires_at')
      .eq('id', userId)
      .maybeSingle();

    if (error || !data) {
      return { rawPlan: 'free', effectivePlan: 'free', planExpiresAt: null };
    }
    const row = data as { plan?: string | null; plan_expires_at?: string | null };
    const rawPlan = row.plan === 'pro' ? 'pro' : 'free';
    const planExpiresAt = row.plan_expires_at || null;
    return {
      rawPlan,
      effectivePlan: resolveEffectivePlan(rawPlan, planExpiresAt),
      planExpiresAt,
    };
  } catch {
    return { rawPlan: 'free', effectivePlan: 'free', planExpiresAt: null };
  }
}

async function countScopeUsageFromDb(
  userClient: SupabaseClient,
  userId: string,
  scope: AiScope
): Promise<{ dailyUsed: number; monthlyUsed: number }> {
  const db = getSupabaseAdminClient() || userClient;
  const { dayStartIso, monthStartIso } = getUtcDayAndMonthBounds();

  try {
    const [dayRes, monthRes] = await Promise.all([
      db
        .from('ai_usage_logs')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('scope', scope)
        .eq('status', 'ok')
        .gte('created_at', dayStartIso),
      db
        .from('ai_usage_logs')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('scope', scope)
        .eq('status', 'ok')
        .gte('created_at', monthStartIso),
    ]);

    if (!dayRes.error && !monthRes.error) {
      return {
        dailyUsed: dayRes.count ?? 0,
        monthlyUsed: monthRes.count ?? 0,
      };
    }
  } catch {
    // Fallback below if ai_usage_logs hasn't been migrated yet
  }

  try {
    if (scope === 'chat') {
      const [dayMsg, monthMsg] = await Promise.all([
        userClient
          .from('ai_messages')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId)
          .eq('role', 'user')
          .gte('created_at', dayStartIso),
        userClient
          .from('ai_messages')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId)
          .eq('role', 'user')
          .gte('created_at', monthStartIso),
      ]);
      return {
        dailyUsed: dayMsg.count ?? 0,
        monthlyUsed: monthMsg.count ?? 0,
      };
    }

    if (scope === 'report') {
      const [dayRep, monthRep] = await Promise.all([
        userClient
          .from('ai_reports')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId)
          .gte('created_at', dayStartIso),
        userClient
          .from('ai_reports')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId)
          .gte('created_at', monthStartIso),
      ]);
      return {
        dailyUsed: dayRep.count ?? 0,
        monthlyUsed: monthRep.count ?? 0,
      };
    }
  } catch {
    // Non-blocking fallback
  }

  return { dailyUsed: 0, monthlyUsed: 0 };
}

export interface EnforceAiQuotaResult extends QuotaDecision {
  rawPlan: string;
  effectivePlan: EffectivePlan;
  planExpiresAt: string | null;
  headers: Record<string, string>;
}

export async function enforceAiQuota(params: {
  supabase: SupabaseClient;
  userId: string;
  scope: AiScope;
}): Promise<EnforceAiQuotaResult> {
  const [planInfo, usage] = await Promise.all([
    fetchUserPlanInfo(params.supabase, params.userId),
    countScopeUsageFromDb(params.supabase, params.userId, params.scope),
  ]);

  const limits = PLAN_QUOTAS[planInfo.effectivePlan][params.scope];

  // Check burst limit only if daily/monthly quotas are still available
  let burstAllowed = true;
  let burstRetryAfterSec = 0;
  if (usage.dailyUsed < limits.dailyMax && usage.monthlyUsed < limits.monthlyMax) {
    const burstRes = checkUserRateLimit(
      params.userId,
      params.scope,
      limits.burstMax,
      limits.burstWindowMs
    );
    burstAllowed = burstRes.allowed;
    burstRetryAfterSec = burstRes.retryAfterSec;
  }

  const decision = evaluateQuotaDecision({
    plan: planInfo.effectivePlan,
    scope: params.scope,
    dailyUsed: usage.dailyUsed,
    monthlyUsed: usage.monthlyUsed,
    burstAllowed,
    burstRetryAfterSec,
  });

  const headers: Record<string, string> = {
    'X-AI-Plan': planInfo.effectivePlan,
    'X-RateLimit-Limit-Daily': String(decision.dailyMax),
    'X-RateLimit-Remaining-Daily': String(decision.dailyRemaining),
    'X-RateLimit-Limit-Monthly': String(decision.monthlyMax),
    'X-RateLimit-Remaining-Monthly': String(decision.monthlyRemaining),
  };

  if (!decision.allowed && decision.retryAfterSec > 0) {
    headers['Retry-After'] = String(decision.retryAfterSec);
  }

  return {
    ...decision,
    rawPlan: planInfo.rawPlan,
    effectivePlan: planInfo.effectivePlan,
    planExpiresAt: planInfo.planExpiresAt,
    headers,
  };
}

export interface UserAiUsageSummary {
  rawPlan: string;
  effectivePlan: EffectivePlan;
  planExpiresAt: string | null;
  scopes: Record<
    AiScope,
    {
      dailyUsed: number;
      dailyMax: number;
      monthlyUsed: number;
      monthlyMax: number;
      burstMax: number;
    }
  >;
}

export async function getUserAiUsageSummary(
  supabase: SupabaseClient,
  userId: string
): Promise<UserAiUsageSummary> {
  const [planInfo, chatUsage, reportUsage, sheetsUsage, webUsage] = await Promise.all([
    fetchUserPlanInfo(supabase, userId),
    countScopeUsageFromDb(supabase, userId, 'chat'),
    countScopeUsageFromDb(supabase, userId, 'report'),
    countScopeUsageFromDb(supabase, userId, 'sheets_ai_map'),
    countScopeUsageFromDb(supabase, userId, 'web_search'),
  ]);

  const planLimits = PLAN_QUOTAS[planInfo.effectivePlan];

  return {
    rawPlan: planInfo.rawPlan,
    effectivePlan: planInfo.effectivePlan,
    planExpiresAt: planInfo.planExpiresAt,
    scopes: {
      chat: {
        dailyUsed: chatUsage.dailyUsed,
        dailyMax: planLimits.chat.dailyMax,
        monthlyUsed: chatUsage.monthlyUsed,
        monthlyMax: planLimits.chat.monthlyMax,
        burstMax: planLimits.chat.burstMax,
      },
      report: {
        dailyUsed: reportUsage.dailyUsed,
        dailyMax: planLimits.report.dailyMax,
        monthlyUsed: reportUsage.monthlyUsed,
        monthlyMax: planLimits.report.monthlyMax,
        burstMax: planLimits.report.burstMax,
      },
      sheets_ai_map: {
        dailyUsed: sheetsUsage.dailyUsed,
        dailyMax: planLimits.sheets_ai_map.dailyMax,
        monthlyUsed: sheetsUsage.monthlyUsed,
        monthlyMax: planLimits.sheets_ai_map.monthlyMax,
        burstMax: planLimits.sheets_ai_map.burstMax,
      },
      web_search: {
        dailyUsed: webUsage.dailyUsed,
        dailyMax: planLimits.web_search.dailyMax,
        monthlyUsed: webUsage.monthlyUsed,
        monthlyMax: planLimits.web_search.monthlyMax,
        burstMax: planLimits.web_search.burstMax,
      },
    },
  };
}
