import { NextRequest, NextResponse } from 'next/server';
import { logAdminAudit, verifyAdminRequest } from '@/lib/serverAuth';
import { sanitizeAdminText, validateFeedbackStatus } from '@/lib/adminHelpers';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await verifyAdminRequest(req);
  if (!auth.adminClient || !auth.profile) {
    return NextResponse.json({ error: auth.error || 'Acesso negado.' }, { status: auth.status || 403 });
  }

  const { id } = await context.params;
  const safeId = sanitizeAdminText(id, 128);
  if (!safeId) {
    return NextResponse.json({ error: 'ID de feedback inválido.' }, { status: 400 });
  }

  let body: Record<string, unknown>;
  try {
    const raw = await req.json();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return NextResponse.json({ error: 'Formato inválido.' }, { status: 400 });
    }
    body = raw as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const nextStatus = validateFeedbackStatus(body.status);
  if (!nextStatus) {
    return NextResponse.json({ error: 'Estado inválido. Use published ou hidden.' }, { status: 400 });
  }

  const db = auth.adminClient;
  const { error } = await db
    .from('feedbacks')
    .update({ status: nextStatus })
    .eq('id', safeId);

  if (error) {
    return NextResponse.json(
      { error: 'Não foi possível atualizar o feedback. Confirme se a migration SQL foi executada.' },
      { status: 500 }
    );
  }

  await logAdminAudit({
    actorId: auth.profile.id,
    actorEmail: auth.profile.email,
    action: nextStatus === 'hidden' ? 'feedback.hide' : 'feedback.publish',
    targetType: 'feedback',
    targetId: safeId,
    targetLabel: safeId,
    reason: sanitizeAdminText(body.reason, 200) || null,
  });

  return NextResponse.json({ success: true, status: nextStatus });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await verifyAdminRequest(req);
  if (!auth.adminClient || !auth.profile) {
    return NextResponse.json({ error: auth.error || 'Acesso negado.' }, { status: auth.status || 403 });
  }

  const { id } = await context.params;
  const safeId = sanitizeAdminText(id, 128);
  if (!safeId) {
    return NextResponse.json({ error: 'ID de feedback inválido.' }, { status: 400 });
  }

  const db = auth.adminClient;
  const { data: existing } = await db
    .from('feedbacks')
    .select('id, author_name')
    .eq('id', safeId)
    .maybeSingle();

  const { error } = await db.from('feedbacks').delete().eq('id', safeId);
  if (error) {
    return NextResponse.json({ error: 'Erro ao eliminar feedback.' }, { status: 500 });
  }

  await logAdminAudit({
    actorId: auth.profile.id,
    actorEmail: auth.profile.email,
    action: 'feedback.delete',
    targetType: 'feedback',
    targetId: safeId,
    targetLabel: String(existing?.author_name || safeId),
  });

  return NextResponse.json({ success: true });
}
