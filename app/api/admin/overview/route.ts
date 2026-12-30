import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/serverAuth';
import { buildLastSixMonthKeys } from '@/lib/adminHelpers';
import type { AdminFeedbackRow, AdminOverviewData, AdminUserRow } from '@/lib/adminTypes';

export async function GET(req: NextRequest) {
  const auth = await verifyAdminRequest(req);
  if (!auth.adminClient || !auth.profile) {
    return NextResponse.json(
      {
        error: auth.error || 'Acesso administrativo indisponível.',
        serviceRoleMissing: Boolean(auth.serviceRoleMissing),
        cloudflareRequired: Boolean(auth.cloudflareRequired),
        cloudflareSetupNeeded: Boolean(auth.cloudflareSetupNeeded),
      },
      { status: auth.status || 403 }
    );
  }

  const db = auth.adminClient;
  const setupWarnings: string[] = [];
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

  // Fetch profiles gracefully (supports pre-migration columns)
  let profilesRaw: Array<Record<string, unknown>> = [];
  const fullProfilesRes = await db
    .from('profiles')
    .select('id, email, full_name, business_name, avatar_url, phone, role, status, plan, plan_expires_at, suspended_reason, suspended_at, created_at, updated_at')
    .order('created_at', { ascending: false })
    .limit(1000);

  if (fullProfilesRes.error) {
    setupWarnings.push('Execute a migration SQL mais recente para ativar plano, suspensão e auditoria no banco.');
    const fallbackProfilesRes = await db
      .from('profiles')
      .select('id, email, full_name, business_name, avatar_url, phone, role, created_at, updated_at')
      .order('created_at', { ascending: false })
      .limit(1000);
    profilesRaw = (fallbackProfilesRes.data || []) as Array<Record<string, unknown>>;
  } else {
    profilesRaw = (fullProfilesRes.data || []) as Array<Record<string, unknown>>;
  }

  // Parallel aggregate counts
  const [
    productsRes,
    txRes,
    aiMessagesRes,
    aiReportsRes,
    feedbacksRes,
    aiUsageRes,
  ] = await Promise.all([
    db.from('products').select('user_id', { count: 'exact' }).limit(5000),
    db.from('transactions').select('user_id', { count: 'exact' }).limit(5000),
    db.from('ai_messages').select('user_id, created_at', { count: 'exact' }).limit(5000),
    db.from('ai_reports').select('user_id, created_at', { count: 'exact' }).limit(2000),
    db
      .from('feedbacks')
      .select('id, user_id, author_name, role, comment, rating, avatar_url, status, created_at')
      .order('created_at', { ascending: false })
      .limit(500),
    db.from('ai_usage_logs').select('created_at').order('created_at', { ascending: false }).limit(5000),
  ]);

  let feedbacksRaw: Array<Record<string, unknown>> = [];
  if (feedbacksRes.error) {
    const fbFallback = await db
      .from('feedbacks')
      .select('id, user_id, author_name, role, comment, rating, avatar_url, created_at')
      .order('created_at', { ascending: false })
      .limit(500);
    feedbacksRaw = (fbFallback.data || []) as Array<Record<string, unknown>>;
  } else {
    feedbacksRaw = (feedbacksRes.data || []) as Array<Record<string, unknown>>;
  }

  if (aiUsageRes.error) {
    setupWarnings.push('Tabela ai_usage_logs ainda não criada — usando contagem básica de mensagens e relatórios.');
  }

  const productCountByUser = new Map<string, number>();
  for (const row of productsRes.data || []) {
    const uid = String(row.user_id || '');
    if (uid) productCountByUser.set(uid, (productCountByUser.get(uid) || 0) + 1);
  }

  const txCountByUser = new Map<string, number>();
  for (const row of txRes.data || []) {
    const uid = String(row.user_id || '');
    if (uid) txCountByUser.set(uid, (txCountByUser.get(uid) || 0) + 1);
  }

  const aiMsgCountByUser = new Map<string, number>();
  for (const row of aiMessagesRes.data || []) {
    const uid = String(row.user_id || '');
    if (uid) aiMsgCountByUser.set(uid, (aiMsgCountByUser.get(uid) || 0) + 1);
  }

  const aiReportCountByUser = new Map<string, number>();
  for (const row of aiReportsRes.data || []) {
    const uid = String(row.user_id || '');
    if (uid) aiReportCountByUser.set(uid, (aiReportCountByUser.get(uid) || 0) + 1);
  }

  let activeUsers7d = 0;
  let activeUsers30d = 0;
  let suspendedUsers = 0;
  let proUsers = 0;

  const recentUsers: AdminUserRow[] = [];
  const monthBuckets = buildLastSixMonthKeys(now);
  const usersByMonth = new Map<string, number>(monthBuckets.map((m) => [m.key, 0]));
  const aiByMonth = new Map<string, number>(monthBuckets.map((m) => [m.key, 0]));

  for (const p of profilesRaw) {
    const id = String(p.id || '');
    const createdAt = String(p.created_at || '');
    const updatedAt = p.updated_at ? String(p.updated_at) : createdAt;
    const status = p.status === 'suspended' ? 'suspended' : 'active';
    const plan = p.plan === 'pro' ? 'pro' : 'free';
    const role = p.role === 'admin' ? 'admin' : 'owner';

    if (status === 'suspended') suspendedUsers += 1;
    if (plan === 'pro') proUsers += 1;
    if (updatedAt >= thirtyDaysAgo || createdAt >= thirtyDaysAgo) activeUsers30d += 1;
    if (updatedAt >= sevenDaysAgo || createdAt >= sevenDaysAgo) activeUsers7d += 1;

    const mk = createdAt.slice(0, 7);
    if (usersByMonth.has(mk)) {
      usersByMonth.set(mk, (usersByMonth.get(mk) || 0) + 1);
    }

    if (recentUsers.length < 6) {
      recentUsers.push({
        id,
        email: String(p.email || ''),
        fullName: String(p.full_name || p.email || 'Sem nome'),
        businessName: String(p.business_name || 'Meu Negócio'),
        avatarUrl: p.avatar_url ? String(p.avatar_url) : null,
        phone: p.phone ? String(p.phone) : null,
        role,
        status,
        plan,
        planExpiresAt: p.plan_expires_at ? String(p.plan_expires_at) : null,
        suspendedReason: p.suspended_reason ? String(p.suspended_reason) : null,
        suspendedAt: p.suspended_at ? String(p.suspended_at) : null,
        createdAt,
        updatedAt,
        metrics: {
          products: productCountByUser.get(id) || 0,
          transactions: txCountByUser.get(id) || 0,
          debts: 0,
          aiMessages: aiMsgCountByUser.get(id) || 0,
          aiReports: aiReportCountByUser.get(id) || 0,
        },
      });
    }
  }

  const aiTimestampSource =
    !aiUsageRes.error && (aiUsageRes.data || []).length > 0
      ? aiUsageRes.data || []
      : [...(aiMessagesRes.data || []), ...(aiReportsRes.data || [])];

  for (const row of aiTimestampSource) {
    const mk = String(row.created_at || '').slice(0, 7);
    if (aiByMonth.has(mk)) {
      aiByMonth.set(mk, (aiByMonth.get(mk) || 0) + 1);
    }
  }

  let ratingSum = 0;
  let hiddenFeedbacks = 0;
  for (const f of feedbacksRaw) {
    const rating = Number(f.rating ?? 5);
    if (Number.isFinite(rating)) ratingSum += rating;
    if (f.status === 'hidden') hiddenFeedbacks += 1;
  }

  const recentFeedbacks: AdminFeedbackRow[] = feedbacksRaw.slice(0, 5).map((f) => ({
    id: String(f.id),
    userId: f.user_id ? String(f.user_id) : null,
    authorName: String(f.author_name || 'Anónimo'),
    role: String(f.role || 'Comerciante'),
    comment: String(f.comment || ''),
    rating: Number(f.rating ?? 5),
    avatarUrl: f.avatar_url ? String(f.avatar_url) : null,
    status: f.status === 'hidden' ? 'hidden' : 'published',
    createdAt: String(f.created_at || ''),
  }));

  const payload: AdminOverviewData = {
    kpis: {
      totalUsers: profilesRaw.length,
      activeUsers30d,
      activeUsers7d,
      suspendedUsers,
      proUsers,
      aiMessagesTotal: aiMessagesRes.count ?? (aiMessagesRes.data || []).length,
      aiReportsTotal: aiReportsRes.count ?? (aiReportsRes.data || []).length,
      avgRating: feedbacksRaw.length > 0 ? Number((ratingSum / feedbacksRaw.length).toFixed(2)) : 0,
      totalFeedbacks: feedbacksRaw.length,
      hiddenFeedbacks,
    },
    series: monthBuckets.map((m) => ({
      monthKey: m.key,
      label: m.label,
      users: usersByMonth.get(m.key) || 0,
      aiEvents: aiByMonth.get(m.key) || 0,
    })),
    recentFeedbacks,
    recentUsers,
    setupWarnings,
  };

  return NextResponse.json(payload);
}
