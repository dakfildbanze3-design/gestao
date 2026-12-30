import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/serverAuth';
import { parsePagination, sanitizeAdminText } from '@/lib/adminHelpers';
import type { AdminAuditLogRow } from '@/lib/adminTypes';

export async function GET(req: NextRequest) {
  const auth = await verifyAdminRequest(req);
  if (!auth.adminClient || !auth.profile) {
    return NextResponse.json({ error: auth.error || 'Acesso negado.' }, { status: auth.status || 403 });
  }

  const db = auth.adminClient;
  const searchParams = req.nextUrl.searchParams;
  const q = sanitizeAdminText(searchParams.get('q'), 80).toLowerCase();
  const actionFilter = searchParams.get('action') || 'all';
  const { page, limit, from, to } = parsePagination(searchParams, 30, 100);

  const res = await db
    .from('admin_audit_logs')
    .select('id, actor_id, actor_email, action, target_type, target_id, target_label, reason, metadata, created_at', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);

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

  const logs: AdminAuditLogRow[] = (res.data || [])
    .map((row) => ({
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
    }))
    .filter((entry) => {
      if (actionFilter !== 'all' && !entry.action.startsWith(actionFilter)) return false;
      if (q) {
        const hay = `${entry.actorEmail} ${entry.action} ${entry.targetLabel || ''} ${entry.reason || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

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
