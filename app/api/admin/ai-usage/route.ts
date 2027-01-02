import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/serverAuth';
import { getGeminiClient } from '@/lib/geminiServer';
import type { AdminAiUsageData } from '@/lib/adminTypes';

const RATE_LIMITS: AdminAiUsageData['rateLimits'] = [
  { scope: 'Chat IA', limit: '30 req / 10 min' },
  { scope: 'Relatórios IA', limit: '15 req / 10 min' },
  { scope: 'Mapeamento Planilhas IA', limit: '15 req / 10 min' },
  { scope: 'Exportação XLSX', limit: '20 req / 10 min' },
  { scope: 'Feedbacks', limit: '10 req / 10 min' },
];

export async function GET(req: NextRequest) {
  const auth = await verifyAdminRequest(req);
  if (!auth.adminClient || !auth.profile) {
    return NextResponse.json(
      {
        error: auth.error || 'Acesso negado.',
        pinRequired: Boolean(auth.pinRequired),
      },
      { status: auth.status || 403 }
    );
  }

  const db = auth.adminClient;
  const geminiConfigured = getGeminiClient() !== null;

  // Fast SQL RPC path (unbounded aggregation executed in PostgreSQL)
  const rpcRes = await db.rpc('admin_get_ai_usage_metrics');
  if (!rpcRes.error && rpcRes.data) {
    const payload = rpcRes.data as Partial<AdminAiUsageData>;
    const data: AdminAiUsageData = {
      source: payload.source === 'ai_usage_logs' ? 'ai_usage_logs' : 'fallback_counts',
      total30d: Number(payload.total30d) || 0,
      total7d: Number(payload.total7d) || 0,
      errors30d: Number(payload.errors30d) || 0,
      byScope: Array.isArray(payload.byScope) ? payload.byScope : [],
      byModel: Array.isArray(payload.byModel) ? payload.byModel : [],
      daily: Array.isArray(payload.daily) ? payload.daily : [],
      topUsers: Array.isArray(payload.topUsers) ? payload.topUsers : [],
      geminiConfigured,
      rateLimits: RATE_LIMITS,
    };
    return NextResponse.json(data);
  }

  // Fallback path (pre-migration database without RPC)
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const usageRes = await db
    .from('ai_usage_logs')
    .select('user_id, scope, model, status, created_at')
    .gte('created_at', thirtyDaysAgo)
    .order('created_at', { ascending: false })
    .limit(5000);

  let source: AdminAiUsageData['source'] = 'ai_usage_logs';
  let total30d = 0;
  let total7d = 0;
  let errors30d = 0;
  const scopeCounts = new Map<string, number>();
  const modelCounts = new Map<string, number>();
  const dailyCounts = new Map<string, number>();
  const userCounts = new Map<string, number>();

  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    dailyCounts.set(d.toISOString().slice(0, 10), 0);
  }

  if (usageRes.error || (usageRes.data || []).length === 0) {
    source = 'fallback_counts';
    const [msgsRes, repsRes] = await Promise.all([
      db.from('ai_messages').select('user_id, created_at').gte('created_at', thirtyDaysAgo).limit(5000),
      db.from('ai_reports').select('user_id, created_at').gte('created_at', thirtyDaysAgo).limit(2000),
    ]);

    for (const m of msgsRes.data || []) {
      const ts = String(m.created_at || '');
      const uid = String(m.user_id || '');
      total30d += 1;
      if (ts >= sevenDaysAgo) total7d += 1;
      scopeCounts.set('chat', (scopeCounts.get('chat') || 0) + 1);
      const day = ts.slice(0, 10);
      if (dailyCounts.has(day)) dailyCounts.set(day, (dailyCounts.get(day) || 0) + 1);
      if (uid) userCounts.set(uid, (userCounts.get(uid) || 0) + 1);
    }

    for (const r of repsRes.data || []) {
      const ts = String(r.created_at || '');
      const uid = String(r.user_id || '');
      total30d += 1;
      if (ts >= sevenDaysAgo) total7d += 1;
      scopeCounts.set('report', (scopeCounts.get('report') || 0) + 1);
      const day = ts.slice(0, 10);
      if (dailyCounts.has(day)) dailyCounts.set(day, (dailyCounts.get(day) || 0) + 1);
      if (uid) userCounts.set(uid, (userCounts.get(uid) || 0) + 1);
    }
  } else {
    for (const row of usageRes.data || []) {
      const ts = String(row.created_at || '');
      const uid = String(row.user_id || '');
      const scope = String(row.scope || 'chat');
      const model = String(row.model || 'não registado');
      total30d += 1;
      if (ts >= sevenDaysAgo) total7d += 1;
      if (row.status === 'error') errors30d += 1;
      scopeCounts.set(scope, (scopeCounts.get(scope) || 0) + 1);
      modelCounts.set(model, (modelCounts.get(model) || 0) + 1);
      const day = ts.slice(0, 10);
      if (dailyCounts.has(day)) dailyCounts.set(day, (dailyCounts.get(day) || 0) + 1);
      if (uid) userCounts.set(uid, (userCounts.get(uid) || 0) + 1);
    }
  }

  const topUserIds = [...userCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([uid]) => uid);

  const profileMap = new Map<string, { name: string; email: string; businessName: string }>();
  if (topUserIds.length > 0) {
    const pRes = await db
      .from('profiles')
      .select('id, full_name, email, business_name')
      .in('id', topUserIds);
    for (const p of pRes.data || []) {
      profileMap.set(String(p.id), {
        name: String(p.full_name || p.email || 'Sem nome'),
        email: String(p.email || ''),
        businessName: String(p.business_name || 'Meu Negócio'),
      });
    }
  }

  const data: AdminAiUsageData = {
    source,
    total30d,
    total7d,
    errors30d,
    byScope: [...scopeCounts.entries()]
      .map(([scope, count]) => ({ scope, count }))
      .sort((a, b) => b.count - a.count),
    byModel: [...modelCounts.entries()]
      .map(([model, count]) => ({ model, count }))
      .sort((a, b) => b.count - a.count),
    daily: [...dailyCounts.entries()].map(([date, count]) => ({ date, count })),
    topUsers: topUserIds.map((uid) => {
      const info = profileMap.get(uid) || { name: 'Utilizador', email: '', businessName: '—' };
      return {
        userId: uid,
        name: info.name,
        email: info.email,
        businessName: info.businessName,
        count: userCounts.get(uid) || 0,
      };
    }),
    geminiConfigured,
    rateLimits: RATE_LIMITS,
  };

  return NextResponse.json(data);
}
