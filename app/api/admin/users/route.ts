import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/serverAuth';
import { buildUsersCsv, parsePagination, sanitizeAdminText } from '@/lib/adminHelpers';
import {
  buildIlikeOrFilter,
  chunkArray,
  fetchAllRangePages,
} from '@/lib/paginationHelpers';
import type { AdminUserRow } from '@/lib/adminTypes';

const VALID_ROLE_FILTERS = new Set(['owner', 'admin']);
const VALID_PLAN_FILTERS = new Set(['free', 'pro']);
const VALID_STATUS_FILTERS = new Set(['active', 'suspended']);

interface UserMetricRpcRow {
  user_id: string;
  products: number;
  transactions: number;
  debts: number;
  ai_messages: number;
  ai_reports: number;
}

export async function GET(req: NextRequest) {
  const auth = await verifyAdminRequest(req);
  if (!auth.adminClient || !auth.profile) {
    return NextResponse.json(
      {
        error: auth.error || 'Acesso negado.',
        serviceRoleMissing: Boolean(auth.serviceRoleMissing),
        pinRequired: Boolean(auth.pinRequired),
      },
      { status: auth.status || 403 }
    );
  }

  const db = auth.adminClient;
  const searchParams = req.nextUrl.searchParams;
  const q = sanitizeAdminText(searchParams.get('q'), 80);
  const roleFilter = searchParams.get('role') || 'all';
  const planFilter = searchParams.get('plan') || 'all';
  const statusFilter = searchParams.get('status') || 'all';
  const wantsCsv = searchParams.get('format') === 'csv';
  const { page, limit, from, to } = parsePagination(searchParams, 20, 100);
  const orFilter = buildIlikeOrFilter(['full_name', 'email', 'business_name'], q);

  const buildProfileQuery = (includeExtendedCols: boolean) => {
    const cols = includeExtendedCols
      ? 'id, email, full_name, business_name, avatar_url, phone, role, status, plan, plan_expires_at, suspended_reason, suspended_at, created_at, updated_at'
      : 'id, email, full_name, business_name, avatar_url, phone, role, created_at, updated_at';

    let query = db
      .from('profiles')
      .select(cols, wantsCsv ? undefined : { count: 'exact' })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false });

    if (VALID_ROLE_FILTERS.has(roleFilter)) {
      query = query.eq('role', roleFilter);
    }
    if (includeExtendedCols && VALID_PLAN_FILTERS.has(planFilter)) {
      query = query.eq('plan', planFilter);
    }
    if (includeExtendedCols && VALID_STATUS_FILTERS.has(statusFilter)) {
      query = query.eq('status', statusFilter);
    }
    if (orFilter) {
      query = query.or(orFilter);
    }
    return query;
  };

  let targetSlice: Array<Record<string, unknown>> = [];
  let totalCount = 0;

  if (wantsCsv) {
    const pagedCsv = await fetchAllRangePages<Record<string, unknown>>(
      (rangeFrom, rangeTo) =>
        buildProfileQuery(true).range(rangeFrom, rangeTo) as unknown as PromiseLike<{
          data: Record<string, unknown>[] | null;
          error: { message: string } | null;
        }>,
      { pageSize: 500, maxRows: 10000 }
    );
    if (pagedCsv.error) {
      const fallbackCsv = await fetchAllRangePages<Record<string, unknown>>(
        (rangeFrom, rangeTo) =>
          buildProfileQuery(false).range(rangeFrom, rangeTo) as unknown as PromiseLike<{
            data: Record<string, unknown>[] | null;
            error: { message: string } | null;
          }>,
        { pageSize: 500, maxRows: 10000 }
      );
      if (fallbackCsv.error) {
        return NextResponse.json({ error: 'Erro ao exportar utilizadores.' }, { status: 500 });
      }
      targetSlice = fallbackCsv.data;
    } else {
      targetSlice = pagedCsv.data;
    }
    totalCount = targetSlice.length;
  } else {
    const fullRes = await buildProfileQuery(true).range(from, to);
    if (fullRes.error) {
      const fallbackRes = await buildProfileQuery(false).range(from, to);
      if (fallbackRes.error) {
        return NextResponse.json({ error: 'Erro ao carregar utilizadores.' }, { status: 500 });
      }
      targetSlice = (fallbackRes.data || []) as unknown as Array<Record<string, unknown>>;
      totalCount = fallbackRes.count ?? targetSlice.length;
    } else {
      targetSlice = (fullRes.data || []) as unknown as Array<Record<string, unknown>>;
      totalCount = fullRes.count ?? targetSlice.length;
    }
  }

  const targetIds = targetSlice.map((p) => String(p.id || '')).filter(Boolean);

  const productCount = new Map<string, number>();
  const txCount = new Map<string, number>();
  const debtCount = new Map<string, number>();
  const aiMsgCount = new Map<string, number>();
  const aiReportCount = new Map<string, number>();

  if (targetIds.length > 0) {
    let usedRpcMetrics = true;
    for (const idChunk of chunkArray(targetIds, 200)) {
      const metricsRes = await db.rpc('admin_get_user_metrics', { p_user_ids: idChunk });
      if (metricsRes.error || !Array.isArray(metricsRes.data)) {
        usedRpcMetrics = false;
        break;
      }
      for (const row of metricsRes.data as UserMetricRpcRow[]) {
        const uid = String(row.user_id);
        productCount.set(uid, Number(row.products) || 0);
        txCount.set(uid, Number(row.transactions) || 0);
        debtCount.set(uid, Number(row.debts) || 0);
        aiMsgCount.set(uid, Number(row.ai_messages) || 0);
        aiReportCount.set(uid, Number(row.ai_reports) || 0);
      }
    }

    if (!usedRpcMetrics) {
      for (const idChunk of chunkArray(targetIds, 100)) {
        const [pRes, tRes, dRes, mRes, rRes] = await Promise.all([
          db.from('products').select('user_id').in('user_id', idChunk).limit(5000),
          db.from('transactions').select('user_id').in('user_id', idChunk).limit(5000),
          db.from('debts').select('user_id').in('user_id', idChunk).limit(5000),
          db.from('ai_messages').select('user_id').in('user_id', idChunk).limit(5000),
          db.from('ai_reports').select('user_id').in('user_id', idChunk).limit(2000),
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
    total: totalCount,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(totalCount / limit)),
  });
}
