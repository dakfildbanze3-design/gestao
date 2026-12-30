import { NextRequest, NextResponse } from 'next/server';
import { logAdminAudit, verifyAdminRequest } from '@/lib/serverAuth';
import {
  isUuidLike,
  sanitizeAdminText,
  validateAdminUserDelete,
  validateAdminUserMutation,
} from '@/lib/adminHelpers';
import type { AccountStatus, AdminRole, AdminUserDetail } from '@/lib/adminTypes';

async function getActiveAdminCount(
  db: NonNullable<Awaited<ReturnType<typeof verifyAdminRequest>>['adminClient']>
): Promise<number> {
  const res = await db
    .from('profiles')
    .select('id, status')
    .eq('role', 'admin');
  if (res.error) return 1;
  return (res.data || []).filter((r) => r.status !== 'suspended').length;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await verifyAdminRequest(req);
  if (!auth.adminClient || !auth.profile) {
    return NextResponse.json({ error: auth.error || 'Acesso negado.' }, { status: auth.status || 403 });
  }

  const { id } = await context.params;
  if (!isUuidLike(id)) {
    return NextResponse.json({ error: 'ID de utilizador inválido.' }, { status: 400 });
  }

  const db = auth.adminClient;
  const fullRes = await db
    .from('profiles')
    .select('id, email, full_name, business_name, avatar_url, phone, role, status, plan, plan_expires_at, suspended_reason, suspended_at, created_at, updated_at')
    .eq('id', id)
    .maybeSingle();

  let profileRow = fullRes.data as Record<string, unknown> | null;
  if (fullRes.error) {
    const fallbackRes = await db
      .from('profiles')
      .select('id, email, full_name, business_name, avatar_url, phone, role, created_at, updated_at')
      .eq('id', id)
      .maybeSingle();
    profileRow = fallbackRes.data as Record<string, unknown> | null;
  }

  if (!profileRow) {
    return NextResponse.json({ error: 'Utilizador não encontrado.' }, { status: 404 });
  }

  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const [settingsRes, prodCount, txCount, debtCount, msgCount, reportCount, usage30dRes] = await Promise.all([
    db.from('settings').select('store_name, currency, tax_rate').eq('user_id', id).maybeSingle(),
    db.from('products').select('id', { count: 'exact', head: true }).eq('user_id', id),
    db.from('transactions').select('id', { count: 'exact', head: true }).eq('user_id', id),
    db.from('debts').select('id', { count: 'exact', head: true }).eq('user_id', id),
    db.from('ai_messages').select('id', { count: 'exact', head: true }).eq('user_id', id),
    db.from('ai_reports').select('id', { count: 'exact', head: true }).eq('user_id', id),
    db.from('ai_messages').select('id', { count: 'exact', head: true }).eq('user_id', id).gte('created_at', thirtyDaysAgo),
  ]);

  const detail: AdminUserDetail = {
    id: String(profileRow.id),
    email: String(profileRow.email || ''),
    fullName: String(profileRow.full_name || profileRow.email || 'Sem nome'),
    businessName: String(profileRow.business_name || 'Meu Negócio'),
    avatarUrl: profileRow.avatar_url ? String(profileRow.avatar_url) : null,
    phone: profileRow.phone ? String(profileRow.phone) : null,
    role: profileRow.role === 'admin' ? 'admin' : 'owner',
    status: profileRow.status === 'suspended' ? 'suspended' : 'active',
    plan: profileRow.plan === 'pro' ? 'pro' : 'free',
    planExpiresAt: profileRow.plan_expires_at ? String(profileRow.plan_expires_at) : null,
    suspendedReason: profileRow.suspended_reason ? String(profileRow.suspended_reason) : null,
    suspendedAt: profileRow.suspended_at ? String(profileRow.suspended_at) : null,
    createdAt: String(profileRow.created_at || ''),
    updatedAt: profileRow.updated_at ? String(profileRow.updated_at) : null,
    storeName: String(settingsRes.data?.store_name || profileRow.business_name || 'Gestão de Negócio'),
    currency: String(settingsRes.data?.currency || 'MT (Meticais)'),
    taxRate: Number(settingsRes.data?.tax_rate ?? 0),
    aiUsage30d: usage30dRes.count ?? 0,
    lastActivityAt: profileRow.updated_at ? String(profileRow.updated_at) : String(profileRow.created_at || ''),
    metrics: {
      products: prodCount.count ?? 0,
      transactions: txCount.count ?? 0,
      debts: debtCount.count ?? 0,
      aiMessages: msgCount.count ?? 0,
      aiReports: reportCount.count ?? 0,
    },
  };

  return NextResponse.json({ user: detail });
}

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
    return NextResponse.json({ error: 'ID de utilizador inválido.' }, { status: 400 });
  }

  let body: Record<string, unknown>;
  try {
    const raw = await req.json();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return NextResponse.json({ error: 'Formato JSON inválido.' }, { status: 400 });
    }
    body = raw as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Corpo JSON inválido.' }, { status: 400 });
  }

  const db = auth.adminClient;
  const targetRes = await db
    .from('profiles')
    .select('id, email, full_name, role, status')
    .eq('id', id)
    .maybeSingle();

  if (targetRes.error || !targetRes.data) {
    return NextResponse.json({ error: 'Utilizador não encontrado (ou migration pendente).' }, { status: 404 });
  }

  const currentRole: AdminRole = targetRes.data.role === 'admin' ? 'admin' : 'owner';
  const currentStatus: AccountStatus = targetRes.data.status === 'suspended' ? 'suspended' : 'active';
  const activeAdminCount = await getActiveAdminCount(db);

  const validation = validateAdminUserMutation({
    actorId: auth.profile.id,
    targetId: id,
    currentRole,
    currentStatus,
    activeAdminCount,
    patch: {
      role: body.role,
      status: body.status,
      plan: body.plan,
      planExpiresAt: body.planExpiresAt,
      suspendedReason: body.suspendedReason,
    },
  });

  if (!validation.ok || !validation.updates) {
    return NextResponse.json({ error: validation.error }, { status: validation.statusCode || 400 });
  }

  const { error: updateError } = await db
    .from('profiles')
    .update({ ...validation.updates, updated_at: new Date().toISOString() })
    .eq('id', id);

  if (updateError) {
    return NextResponse.json(
      { error: 'Não foi possível atualizar a conta. Verifique se a migration admin foi executada no Supabase.' },
      { status: 500 }
    );
  }

  const reason = sanitizeAdminText(body.reason ?? body.suspendedReason, 280) || null;
  await logAdminAudit({
    actorId: auth.profile.id,
    actorEmail: auth.profile.email,
    action: 'user.update',
    targetType: 'profile',
    targetId: id,
    targetLabel: String(targetRes.data.email || targetRes.data.full_name || id),
    reason,
    metadata: validation.updates,
  });

  return NextResponse.json({ success: true, updates: validation.updates });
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
    return NextResponse.json({ error: 'ID de utilizador inválido.' }, { status: 400 });
  }

  const db = auth.adminClient;
  const targetRes = await db
    .from('profiles')
    .select('id, email, full_name, role, status')
    .eq('id', id)
    .maybeSingle();

  if (targetRes.error || !targetRes.data) {
    return NextResponse.json({ error: 'Utilizador não encontrado.' }, { status: 404 });
  }

  const activeAdminCount = await getActiveAdminCount(db);
  const check = validateAdminUserDelete({
    actorId: auth.profile.id,
    targetId: id,
    targetRole: targetRes.data.role === 'admin' ? 'admin' : 'owner',
    targetStatus: targetRes.data.status === 'suspended' ? 'suspended' : 'active',
    activeAdminCount,
  });

  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: check.statusCode || 400 });
  }

  const { error: deleteError } = await db.auth.admin.deleteUser(id);
  if (deleteError) {
    return NextResponse.json({ error: 'Erro ao eliminar a conta no Supabase Auth.' }, { status: 500 });
  }

  await logAdminAudit({
    actorId: auth.profile.id,
    actorEmail: auth.profile.email,
    action: 'user.delete',
    targetType: 'profile',
    targetId: id,
    targetLabel: String(targetRes.data.email || targetRes.data.full_name || id),
    reason: 'Eliminação definitiva solicitada/executada pela administração.',
  });

  return NextResponse.json({ success: true });
}
