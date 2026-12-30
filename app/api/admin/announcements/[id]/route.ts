import { NextRequest, NextResponse } from 'next/server';
import { logAdminAudit, verifyAdminRequest } from '@/lib/serverAuth';
import { isUuidLike } from '@/lib/adminHelpers';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await verifyAdminRequest(req);
  if (!auth.adminClient || !auth.profile) {
    return NextResponse.json({ error: auth.error || 'Acesso negado.' }, { status: auth.status || 403 });
  }

  const { id } = await context.params;
  if (!isUuidLike(id)) {
    return NextResponse.json({ error: 'ID de aviso inválido.' }, { status: 400 });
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

  const isActive = Boolean(body.isActive);
  const { error } = await auth.adminClient
    .from('system_announcements')
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq('id', id);

  if (error) {
    return NextResponse.json({ error: 'Erro ao atualizar aviso.' }, { status: 500 });
  }

  await logAdminAudit({
    actorId: auth.profile.id,
    actorEmail: auth.profile.email,
    action: isActive ? 'announcement.activate' : 'announcement.deactivate',
    targetType: 'announcement',
    targetId: id,
    targetLabel: id,
  });

  return NextResponse.json({ success: true, isActive });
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
  if (!isUuidLike(id)) {
    return NextResponse.json({ error: 'ID de aviso inválido.' }, { status: 400 });
  }

  const { error } = await auth.adminClient
    .from('system_announcements')
    .delete()
    .eq('id', id);

  if (error) {
    return NextResponse.json({ error: 'Erro ao eliminar aviso.' }, { status: 500 });
  }

  await logAdminAudit({
    actorId: auth.profile.id,
    actorEmail: auth.profile.email,
    action: 'announcement.delete',
    targetType: 'announcement',
    targetId: id,
    targetLabel: id,
  });

  return NextResponse.json({ success: true });
}
