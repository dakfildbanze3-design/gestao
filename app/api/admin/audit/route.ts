import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/serverAuth';
import { parsePagination, sanitizeAdminText } from '@/lib/adminHelpers';
import { buildIlikeOrFilter } from '@/lib/paginationHelpers';
import type { AdminAuditLogRow } from '@/lib/adminTypes';

const SAFE_ACTION_PREFIX = /^[a-z0-9_.-]{1,40}$/i;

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
  const searchParams = req.nextUrl.searchParams;
  const q = sanitizeAdminText(searchParams.get('q'), 80);
  const rawAction = (searchParams.get('action') || 'all').trim();
  const { page, limit, from, to } = parsePagination(searchParams, 30, 100);

  let query = db
    .from('admin_audit_logs')
    .select(
      'id, actor_id, actor_email, action, target_type, target_id, target_label, reason, metadata, created_at',
      { count: 'exact' }
    )
    .order('created_at', { ascending: false })
    .order('id', { ascending: false });

  if (rawAction !== 'all' && SAFE_ACTION_PREFIX.test(rawAction)) {
    query = query.like('action', `${rawAction}%`);
  }

  const orFilter = buildIlikeOrFilter(['actor_email', 'action', 'target_label', 'reason'], q);
  if (orFilter) {
    query = query.or(orFilter);
  }

  const res = await query.range(from, to);

  if (res.error) {
    return NextResponse.json({
      logs: [],
      total: 0,
      page,
      limit,
      totalPages: 1,
      migrationReady: false,
    });
  }

  const logs: AdminAuditLogRow[] = (res.data || []).map((row) => ({
    id: String(row.id),
    actorId: row.actor_id ? String(row.actor_id) : null,
    actorEmail: String(row.actor_email || 'sistema'),
    action: String(row.action || ''),
    targetType: String(row.target_type || ''),
    targetId: row.target_id ? String(row.target_id) : null,
    targetLabel: row.target_label ? String(row.target_label) : null,
    reason: row.reason ? String(row.reason) : null,
    metadata: row.metadata && typeof row.metadata === 'object' ? (row.metadata as Record<string, unknown>) : {},
    createdAt: String(row.created_at || ''),
  }));

  const total = res.count ?? logs.length;
  return NextResponse.json({
    logs,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    migrationReady: true,
  });
}
