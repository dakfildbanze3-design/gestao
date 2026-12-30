import { createClient, SupabaseClient, User } from '@supabase/supabase-js';
import { NextRequest } from 'next/server';
import { getSupabaseAdminClient } from './supabaseAdmin';
import {
  checkAdminCloudflareProtection,
  type CloudflareProtectionStatus,
} from './cloudflareProtection';
import type { AccountStatus, AdminRole } from './adminTypes';

export interface AuthVerificationResult {
  user: User | null;
  supabase: SupabaseClient | null;
  error?: string;
  status?: number;
}

/**
 * Extracts and verifies the Supabase Bearer JWT from the Authorization header.
 * Returns a user-scoped Supabase client so Row Level Security (RLS) is enforced automatically.
 */
export async function verifyAuthenticatedRequest(
  req: NextRequest
): Promise<AuthVerificationResult> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (
    !supabaseUrl ||
    !supabaseAnonKey ||
    supabaseUrl.includes('your-project') ||
    supabaseAnonKey.includes('your-anon-key')
  ) {
    return {
      user: null,
      supabase: null,
      error: 'Configuração do Supabase ausente no servidor.',
      status: 500,
    };
  }

  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      user: null,
      supabase: null,
      error: 'Autenticação necessária. Envie o token de sessão no cabeçalho Authorization.',
      status: 401,
    };
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return {
      user: null,
      supabase: null,
      error: 'Token de autenticação vazio ou inválido.',
      status: 401,
    };
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    return {
      user: null,
      supabase: null,
      error: 'Sessão inválida ou expirada. Faça login novamente.',
      status: 401,
    };
  }

  return {
    user: data.user,
    supabase,
  };
}

export interface AdminAuthResult {
  user: User | null;
  profile: {
    id: string;
    email: string;
    fullName: string;
    role: AdminRole;
    status: AccountStatus;
  } | null;
  adminClient: SupabaseClient | null;
  error?: string;
  status?: number;
  serviceRoleMissing?: boolean;
  cloudflare?: CloudflareProtectionStatus;
  cloudflareRequired?: boolean;
  cloudflareSetupNeeded?: boolean;
}

/**
 * Verifies a valid Supabase Bearer JWT, public.profiles.role === 'admin'
 * with status !== 'suspended', and Cloudflare protection (Access JWT and/or Turnstile clearance).
 * Never trusts client-supplied roles or localStorage.
 */
export async function verifyAdminRequest(
  req: NextRequest,
  options: { requireServiceRole?: boolean; skipCloudflare?: boolean } = {}
): Promise<AdminAuthResult> {
  const baseAuth = await verifyAuthenticatedRequest(req);
  if (!baseAuth.user || !baseAuth.supabase) {
    return {
      user: null,
      profile: null,
      adminClient: null,
      error: baseAuth.error || 'Autenticação necessária.',
      status: baseAuth.status || 401,
    };
  }

  const adminClient = getSupabaseAdminClient();
  const db = adminClient || baseAuth.supabase;

  // Query role and optional status gracefully (works before and after admin migration)
  const { data: fullProfile, error: fullError } = await db
    .from('profiles')
    .select('id, email, full_name, role, status')
    .eq('id', baseAuth.user.id)
    .maybeSingle();

  let profileRow = fullProfile as {
    id?: string;
    email?: string | null;
    full_name?: string | null;
    role?: string | null;
    status?: string | null;
  } | null;

  if (fullError) {
    const { data: fallbackProfile } = await db
      .from('profiles')
      .select('id, email, full_name, role')
      .eq('id', baseAuth.user.id)
      .maybeSingle();
    profileRow = fallbackProfile as typeof profileRow;
  }

  const role: AdminRole = profileRow?.role === 'admin' ? 'admin' : 'owner';
  const accountStatus: AccountStatus =
    profileRow?.status === 'suspended' ? 'suspended' : 'active';

  if (role !== 'admin') {
    return {
      user: baseAuth.user,
      profile: null,
      adminClient: null,
      error: 'Acesso restrito a administradores.',
      status: 403,
    };
  }

  if (accountStatus === 'suspended') {
    return {
      user: baseAuth.user,
      profile: null,
      adminClient: null,
      error: 'Esta conta de administrador está suspensa.',
      status: 403,
    };
  }

  const resolvedProfile = {
    id: baseAuth.user.id,
    email: profileRow?.email || baseAuth.user.email || '',
    fullName: profileRow?.full_name || baseAuth.user.email || 'Administrador',
    role,
    status: accountStatus,
  };

  const cloudflare = await checkAdminCloudflareProtection(req, baseAuth.user.id);

  if (!options.skipCloudflare && !cloudflare.ok) {
    return {
      user: baseAuth.user,
      profile: resolvedProfile,
      adminClient: null,
      serviceRoleMissing: !adminClient,
      cloudflare,
      cloudflareRequired: !cloudflare.setupNeeded,
      cloudflareSetupNeeded: cloudflare.setupNeeded,
      error: cloudflare.error || 'Verificação Cloudflare necessária.',
      status: cloudflare.status || 403,
    };
  }

  if (options.requireServiceRole !== false && !adminClient) {
    return {
      user: baseAuth.user,
      profile: resolvedProfile,
      adminClient: null,
      serviceRoleMissing: true,
      cloudflare,
      error: 'Configure SUPABASE_SERVICE_ROLE_KEY no servidor para gerir dados administrativos.',
      status: 503,
    };
  }

  return {
    user: baseAuth.user,
    profile: resolvedProfile,
    adminClient,
    serviceRoleMissing: !adminClient,
    cloudflare,
  };
}

/**
 * Checks whether an authenticated user has been suspended by an administrator.
 * Fails open only if the `status` column hasn't been migrated yet.
 */
export async function checkUserSuspended(
  userClient: SupabaseClient,
  userId: string
): Promise<{ suspended: boolean; reason?: string }> {
  try {
    const db = getSupabaseAdminClient() || userClient;
    const { data, error } = await db
      .from('profiles')
      .select('status, suspended_reason')
      .eq('id', userId)
      .maybeSingle();

    if (error || !data) return { suspended: false };
    if ((data as { status?: string }).status === 'suspended') {
      return {
        suspended: true,
        reason: (data as { suspended_reason?: string | null }).suspended_reason || undefined,
      };
    }
    return { suspended: false };
  } catch {
    return { suspended: false };
  }
}

export async function logAdminAudit(params: {
  actorId: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  targetLabel?: string | null;
  reason?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const adminClient = getSupabaseAdminClient();
  if (!adminClient) return;
  try {
    await adminClient.from('admin_audit_logs').insert([
      {
        actor_id: params.actorId,
        actor_email: params.actorEmail,
        action: params.action,
        target_type: params.targetType,
        target_id: params.targetId || null,
        target_label: params.targetLabel || null,
        reason: params.reason || null,
        metadata: params.metadata || {},
      },
    ]);
  } catch {
    // Do not break primary admin flow if audit table hasn't been migrated yet
  }
}

export async function logAiUsage(params: {
  userId: string;
  scope: 'chat' | 'report' | 'sheets_ai_map';
  model?: string | null;
  status?: 'ok' | 'error' | 'blocked';
}): Promise<void> {
  const adminClient = getSupabaseAdminClient();
  if (!adminClient) return;
  try {
    await adminClient.from('ai_usage_logs').insert([
      {
        user_id: params.userId,
        scope: params.scope,
        model: params.model || null,
        status: params.status || 'ok',
      },
    ]);
  } catch {
    // Non-blocking: AI usage table may not be migrated yet
  }
}
