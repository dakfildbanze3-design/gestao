import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/serverAuth';
import { sanitizeAdminText } from '@/lib/adminHelpers';
import type { AdminFeedbackRow } from '@/lib/adminTypes';

export async function GET(req: NextRequest) {
  const auth = await verifyAdminRequest(req);
  if (!auth.adminClient || !auth.profile) {
    return NextResponse.json({ error: auth.error || 'Acesso negado.' }, { status: auth.status || 403 });
  }

  const db = auth.adminClient;
  const searchParams = req.nextUrl.searchParams;
  const statusFilter = searchParams.get('status') || 'all';
  const ratingFilter = searchParams.get('rating') || 'all';
  const q = sanitizeAdminText(searchParams.get('q'), 80).toLowerCase();

  let rawRows: Array<Record<string, unknown>> = [];
  let migrationReady = true;

  const fullRes = await db
    .from('feedbacks')
    .select('id, user_id, author_name, role, comment, rating, avatar_url, status, created_at')
    .order('created_at', { ascending: false })
    .limit(500);

  if (fullRes.error) {
    migrationReady = false;
    const fallbackRes = await db
      .from('feedbacks')
      .select('id, user_id, author_name, role, comment, rating, avatar_url, created_at')
      .order('created_at', { ascending: false })
      .limit(500);
    if (fallbackRes.error) {
      return NextResponse.json({ error: 'Erro ao carregar feedbacks.' }, { status: 500 });
    }
    rawRows = (fallbackRes.data || []) as Array<Record<string, unknown>>;
  } else {
    rawRows = (fullRes.data || []) as Array<Record<string, unknown>>;
  }

  const feedbacks: AdminFeedbackRow[] = rawRows
    .map((f) => ({
      id: String(f.id),
      userId: f.user_id ? String(f.user_id) : null,
      authorName: String(f.author_name || 'Anónimo'),
      role: String(f.role || 'Comerciante'),
      comment: String(f.comment || ''),
      rating: Number(f.rating ?? 5),
      avatarUrl: f.avatar_url ? String(f.avatar_url) : null,
      status: f.status === 'hidden' ? ('hidden' as const) : ('published' as const),
      createdAt: String(f.created_at || ''),
    }))
    .filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (ratingFilter !== 'all' && String(item.rating) !== ratingFilter) return false;
      if (q) {
        const hay = `${item.authorName} ${item.role} ${item.comment}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  return NextResponse.json({ feedbacks, migrationReady });
}
