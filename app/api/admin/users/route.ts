import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/serverAuth';
import { buildUsersCsv, parsePagination, sanitizeAdminText } from '@/lib/adminHelpers';
import type { AdminUserRow } from '@/lib/adminTypes';

export async function GET(req: NextRequest) {
  const auth = await verifyAdminRequest(req);
  if (!auth.adminClient || !auth.profile) {
    return NextResponse.json(
      { error: auth.error || 'Acesso negado.', serviceRoleMissing: Boolean(auth.serviceRoleMissing) },
      { status: auth.status || 403 }
    );
  }

  const db = auth.adminClient;
  const searchParams = req.nextUrl.searchParams;
  const q = sanitizeAdminText(searchParams.get('q'), 80).toLowerCase();
  const roleFilter = searchParams.get('role') || 'all';
  const planFilter = searchParams.get('plan') || 'all';
  const statusFilter = searchParams.get('status') || 'all';
  const wantsCsv = searchParams.get('format') === 'csv';
  const { page, limit, from, to } = parsePagination(searchParams, 20, 100);

  let profilesRaw: Array<Record<string, unknown>> = [];
  const fullRes = await db
    .from('profiles')
    .select('id, email, full_name, business_name, avatar_url, phone, role, status, plan, plan_expires_at, suspended_reason, suspended_at, created_at, updated_at')
    .order('created_at', { ascending: false })
    .limit(1000);

  if (fullRes.error) {
    const fallbackRes = await db
      .from('profiles')
      .select('id, email, full_name, business_name, avatar_url, phone, role, created_at, updated_at')
      .order('created_at', { ascending: false })
      .limit(1000);
    if (fallbackRes.error) {
      return NextResponse.json({ error: 'Erro ao carregar utilizadores.' }, { status: 500 });
    }
    profilesRaw = (fallbackRes.data || []) as Array<Record<string, unknown>>;
  } else {
    profilesRaw = (fullRes.data || []) as Array<Record<string, unknown>>;
  }

  const filtered = profilesRaw.filter((p) => {
    const role = p.role === 'admin' ? 'admin' : 'owner';
    const plan = p.plan === 'pro' ? 'pro' : 'free';
    const status = p.status === 'suspended' ? 'suspended' : 'active';

    if (roleFilter !== 'all' && role !== roleFilter) return false;
    if (planFilter !== 'all' && plan !== planFilter) return false;
    if (statusFilter !== 'all' && status !== statusFilter) return false;
    if (q) {
      const hay = `${p.full_name || ''} ${p.email || ''} ${p.business_name || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const targetSlice = wantsCsv ? filtered : filtered.slice(from, to + 1);
  const targetIds = targetSlice.map((p) => String(p.id || '')).filter(Boolean);

  const productCount = new Map<string, number>();
  const txCount = new Map<string, number>();
  const debtCount = new Map<string, number>();
  const aiMsgCount = new Map<string, number>();
  const aiReportCount = new Map<string, number>();

  if (targetIds.length > 0) {
    const [pRes, tRes, dRes, mRes, rRes] = await Promise.all([
      db.from('products').select('user_id').in('user_id', targetIds).limit(5000),
      db.from('transactions').select('user_id').in('user_id', targetIds).limit(5000),
      db.from('debts').select('user_id').in('user_id', targetIds).limit(5000),
      db.from('ai_messages').select('user_id').in('user_id', targetIds).limit(5000),
      db.from('ai_reports').select('user_id').in('user_id', targetIds).limit(2000),
    ]);

    for (const row of pRes.data || []) {
      const uid = String(row.user_id || '');
      productCount.set(uid, (productCount.get(uid) || 0) + 1);
    }
    for (const row of tRes.data || []) {
      const uid = String(row.user_id || '');
      txCount.set(uid, (txCount.get(uid) || 0) + 1);
    }
    for (const row of dRes.data || []) {
      const uid = String(row.user_id || '');
      debtCount.set(uid, (debtCount.get(uid) || 0) + 1);
    }
    for (const row of mRes.data || []) {
      const uid = String(row.user_id || '');
      aiMsgCount.set(uid, (aiMsgCount.get(uid) || 0) + 1);
    }
    for (const row of rRes.data || []) {
      const uid = String(row.user_id || '');
      aiReportCount.set(uid, (aiReportCount.get(uid) || 0) + 1);
    }
  }

  const users: AdminUserRow[] = targetSlice.map((p) => {
    const id = String(p.id || '');
    return {
      id,
      email: String(p.email || ''),
      fullName: String(p.full_name || p.email || 'Sem nome'),
      businessName: String(p.business_name || 'Meu Negócio'),
      avatarUrl: p.avatar_url ? String(p.avatar_url) : null,
      phone: p.phone ? String(p.phone) : null,
      role: p.role === 'admin' ? 'admin' : 'owner',
      status: p.status === 'suspended' ? 'suspended' : 'active',
      plan: p.plan === 'pro' ? 'pro' : 'free',
      planExpiresAt: p.plan_expires_at ? String(p.plan_expires_at) : null,
      suspendedReason: p.suspended_reason ? String(p.suspended_reason) : null,
      suspendedAt: p.suspended_at ? String(p.suspended_at) : null,
      createdAt: String(p.created_at || ''),
      updatedAt: p.updated_at ? String(p.updated_at) : null,
      metrics: {
        products: productCount.get(id) || 0,
        transactions: txCount.get(id) || 0,
        debts: debtCount.get(id) || 0,
        aiMessages: aiMsgCount.get(id) || 0,
        aiReports: aiReportCount.get(id) || 0,
      },
    };
  });

  if (wantsCsv) {
    const csv = buildUsersCsv(users);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="utilizadores-gestao-negocio.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  return NextResponse.json({
    users,
    total: filtered.length,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
  });
}
