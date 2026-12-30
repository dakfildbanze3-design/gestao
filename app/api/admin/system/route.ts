import { NextRequest, NextResponse } from 'next/server';
import { logAdminAudit, verifyAdminRequest } from '@/lib/serverAuth';
import { getGeminiClient } from '@/lib/geminiServer';
import { validateAnnouncementPayload } from '@/lib/adminHelpers';
import type { AdminSystemData, SystemAnnouncementRow } from '@/lib/adminTypes';

const TRACKED_TABLES: Array<{ name: string; label: string; legacy?: boolean }> = [
  { name: 'profiles', label: 'Perfis / Contas' },
  { name: 'settings', label: 'Configurações de Loja' },
  { name: 'products', label: 'Produtos / Estoque' },
  { name: 'transactions', label: 'Transações (Ativa)' },
  { name: 'debts', label: 'Dívidas (A Receber)' },
  { name: 'my_debts', label: 'Minhas Dívidas (A Pagar)' },
  { name: 'chat_sessions', label: 'Sessões de Chat IA' },
  { name: 'ai_messages', label: 'Mensagens IA' },
  { name: 'ai_reports', label: 'Relatórios Executivos IA' },
  { name: 'ai_long_term_memory', label: 'Memória de Longo Prazo IA' },
  { name: 'feedbacks', label: 'Feedbacks & Avaliações' },
  { name: 'admin_audit_logs', label: 'Logs de Auditoria Admin' },
  { name: 'ai_usage_logs', label: 'Registo Persistente de IA' },
  { name: 'system_announcements', label: 'Avisos Globais' },
  { name: 'sales', label: 'Vendas (Legado)', legacy: true },
  { name: 'expenses', label: 'Despesas (Legado)', legacy: true },
];

export async function GET(req: NextRequest) {
  const auth = await verifyAdminRequest(req);
  if (!auth.adminClient || !auth.profile) {
    return NextResponse.json({ error: auth.error || 'Acesso negado.' }, { status: auth.status || 403 });
  }

  const db = auth.adminClient;
  const tableCounts = await Promise.all(
    TRACKED_TABLES.map(async (t) => {
      const res = await db.from(t.name).select('*', { count: 'exact', head: true });
      return {
        ...t,
        rows: res.error ? null : (res.count ?? 0),
      };
    })
  );

  const bucketsRes = await db.storage.listBuckets();
  const hasAvatarsBucket = Boolean(
    !bucketsRes.error && (bucketsRes.data || []).some((b) => b.name === 'avatars')
  );

  const annRes = await db
    .from('system_announcements')
    .select('id, title, message, severity, is_active, expires_at, created_at')
    .order('created_at', { ascending: false })
    .limit(20);

  const announcements: SystemAnnouncementRow[] = !annRes.error
    ? (annRes.data || []).map((row) => ({
        id: String(row.id),
        title: String(row.title || ''),
        message: String(row.message || ''),
        severity: row.severity === 'warning' || row.severity === 'success' ? row.severity : 'info',
        isActive: Boolean(row.is_active),
        expiresAt: row.expires_at ? String(row.expires_at) : null,
        createdAt: String(row.created_at || ''),
      }))
    : [];

  const migrationReady =
    tableCounts.find((t) => t.name === 'admin_audit_logs')?.rows !== null &&
    tableCounts.find((t) => t.name === 'ai_usage_logs')?.rows !== null &&
    tableCounts.find((t) => t.name === 'system_announcements')?.rows !== null;

  const data: AdminSystemData = {
    services: [
      {
        name: 'Supabase Database',
        status: tableCounts[0].rows !== null ? 'ok' : 'missing',
        detail: tableCounts[0].rows !== null ? 'Conectado e a responder normalmente.' : 'Sem resposta da tabela profiles.',
      },
      {
        name: 'Chave Administrativa (Service Role)',
        status: 'ok',
        detail: 'Ativa exclusivamente no servidor.',
      },
      {
        name: 'Gemini AI API',
        status: getGeminiClient() ? 'ok' : 'missing',
        detail: getGeminiClient() ? 'Chave configurada no servidor.' : 'Configure GEMINI_API_KEY nas variáveis do servidor.',
      },
      {
        name: 'Storage (avatars)',
        status: hasAvatarsBucket ? 'ok' : 'warning',
        detail: hasAvatarsBucket ? 'Bucket público de avatares encontrado.' : 'Bucket avatars não detetado no Storage.',
      },
      {
        name: 'Proteção Cloudflare',
        status: auth.cloudflare?.ok ? 'ok' : auth.cloudflare?.setupNeeded ? 'missing' : 'warning',
        detail: auth.cloudflare?.statusMessage || 'Proteção Cloudflare verificada no servidor.',
      },
      {
        name: 'Migration Admin (RBAC/Auditoria)',
        status: migrationReady ? 'ok' : 'warning',
        detail: migrationReady
          ? 'Tabelas de auditoria, uso de IA e avisos ativas.'
          : 'Execute a migration SQL mais recente no Supabase.',
      },
    ],
    tables: tableCounts,
    announcements,
    migrationReady,
  };

  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  const auth = await verifyAdminRequest(req);
  if (!auth.adminClient || !auth.profile) {
    return NextResponse.json({ error: auth.error || 'Acesso negado.' }, { status: auth.status || 403 });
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

  const validation = validateAnnouncementPayload(body);
  if (!validation.ok || !validation.data) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const db = auth.adminClient;
  const { data: inserted, error } = await db
    .from('system_announcements')
    .insert([{ ...validation.data, created_by: auth.profile.id }])
    .select('id, title, message, severity, is_active, expires_at, created_at')
    .single();

  if (error || !inserted) {
    return NextResponse.json(
      { error: 'Não foi possível criar o aviso. Execute a migration SQL no Supabase primeiro.' },
      { status: 500 }
    );
  }

  await logAdminAudit({
    actorId: auth.profile.id,
    actorEmail: auth.profile.email,
    action: 'announcement.create',
    targetType: 'announcement',
    targetId: String(inserted.id),
    targetLabel: String(inserted.title),
  });

  return NextResponse.json(
    {
      success: true,
      announcement: {
        id: String(inserted.id),
        title: String(inserted.title),
        message: String(inserted.message),
        severity: inserted.severity,
        isActive: Boolean(inserted.is_active),
        expiresAt: inserted.expires_at ? String(inserted.expires_at) : null,
        createdAt: String(inserted.created_at),
      },
    },
    { status: 201 }
  );
}
