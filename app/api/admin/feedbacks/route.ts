import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/serverAuth';
import { parsePagination, sanitizeAdminText } from '@/lib/adminHelpers';
import { buildIlikeOrFilter } from '@/lib/paginationHelpers';
import type { AdminFeedbackRow } from '@/lib/adminTypes';

const VALID_FEEDBACK_STATUSES = new Set(['published', 'hidden']);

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
  const statusFilter = searchParams.get('status') || 'all';
  const ratingFilter = searchParams.get('rating') || 'all';
  const q = sanitizeAdminText(searchParams.get('q'), 80);
  const { page, limit, from, to } = parsePagination(searchParams, 100, 200);
  const orFilter = buildIlikeOrFilter(['author_name', 'role', 'comment'], q);

  const parsedRating = Number(ratingFilter);
  const hasRatingFilter =
    ratingFilter !== 'all' && Number.isInteger(parsedRating) && parsedRating >= 1 && parsedRating <= 5;

  const buildQuery = (includeStatusCol: boolean) => {
    const cols = includeStatusCol
      ? 'id, user_id, author_name, role, comment, rating, avatar_url, status, created_at'
      : 'id, user_id, author_name, role, comment, rating, avatar_url, created_at';

    let query = db
      .from('feedbacks')
      .select(cols, { count: 'exact' })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false });

    if (includeStatusCol && VALID_FEEDBACK_STATUSES.has(statusFilter)) {
      query = query.eq('status', statusFilter);
    }
    if (hasRatingFilter) {
      query = query.eq('rating', parsedRating);
    }
    if (orFilter) {
      query = query.or(orFilter);
    }
    return query;
  };

  let rawRows: Array<Record<string, unknown>> = [];
  let totalCount = 0;
  let migrationReady = true;

  const fullRes = await buildQuery(true).range(from, to);

  if (fullRes.error) {
    migrationReady = false;
    const fallbackRes = await buildQuery(false).range(from, to);
    if (fallbackRes.error) {
      return NextResponse.json({ error: 'Erro ao carregar feedbacks.' }, { status: 500 });
    }
    rawRows = (fallbackRes.data || []) as unknown as Array<Record<string, unknown>>;
    totalCount = fallbackRes.count ?? rawRows.length;
  } else {
    rawRows = (fullRes.data || []) as unknown as Array<Record<string, unknown>>;
    totalCount = fullRes.count ?? rawRows.length;
  }

  const feedbacks: AdminFeedbackRow[] = rawRows.map((f) => ({
    id: String(f.id),
    userId: f.user_id ? String(f.user_id) : null,
    authorName: String(f.author_name || 'Anónimo'),
    role: String(f.role || 'Comerciante'),
    comment: String(f.comment || ''),
    rating: Number(f.rating ?? 5),
    avatarUrl: f.avatar_url ? String(f.avatar_url) : null,
    status: f.status === 'hidden' ? ('hidden' as const) : ('published' as const),
    createdAt: String(f.created_at || ''),
  }));

  return NextResponse.json({
    feedbacks,
    total: totalCount,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(totalCount / limit)),
    migrationReady,
  });
}
