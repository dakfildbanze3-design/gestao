import type {
  AccountPlan,
  AccountStatus,
  AdminRole,
  AnnouncementSeverity,
  FeedbackStatus,
} from './adminTypes';

const VALID_ROLES = new Set<AdminRole>(['owner', 'admin']);
const VALID_STATUSES = new Set<AccountStatus>(['active', 'suspended']);
const VALID_PLANS = new Set<AccountPlan>(['free', 'pro']);
const VALID_FEEDBACK_STATUSES = new Set<FeedbackStatus>(['published', 'hidden']);
const VALID_SEVERITIES = new Set<AnnouncementSeverity>(['info', 'warning', 'success']);

const CSV_FORMULA_PREFIX = /^[=+\-@\t\r]/;

/**
 * Strips control characters and caps string length for safe server-side handling.
 */
export function sanitizeAdminText(value: unknown, maxLen: number, keepNewlines = false): string {
  if (typeof value !== 'string') return '';
  const cleaned = keepNewlines
    ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim()
    : value.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned.slice(0, maxLen);
}

/**
 * Prevents spreadsheet CSV formula injection by prefixing risky leading characters with a single quote.
 */
export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = CSV_FORMULA_PREFIX.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildUsersCsv(
  rows: Array<{
    fullName: string;
    email: string;
    businessName: string;
    role: string;
    plan: string;
    status: string;
    createdAt: string;
    metrics: { products: number; transactions: number; aiMessages: number };
  }>
): string {
  const headers = [
    'Nome',
    'Email',
    'Loja',
    'Função',
    'Plano',
    'Estado',
    'Produtos',
    'Transações',
    'Mensagens IA',
    'Criado em',
  ];
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(
      [
        row.fullName,
        row.email,
        row.businessName,
        row.role,
        row.plan,
        row.status,
        row.metrics.products,
        row.metrics.transactions,
        row.metrics.aiMessages,
        row.createdAt,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

export interface UserMutationValidationInput {
  actorId: string;
  targetId: string;
  currentRole: AdminRole;
  currentStatus: AccountStatus;
  activeAdminCount: number;
  patch: {
    role?: unknown;
    status?: unknown;
    plan?: unknown;
    planExpiresAt?: unknown;
    suspendedReason?: unknown;
  };
}

export interface UserMutationValidationResult {
  ok: boolean;
  error?: string;
  statusCode?: number;
  updates?: {
    role?: AdminRole;
    status?: AccountStatus;
    plan?: AccountPlan;
    plan_expires_at?: string | null;
    suspended_reason?: string | null;
    suspended_at?: string | null;
  };
}

export function validateAdminUserMutation(
  input: UserMutationValidationInput
): UserMutationValidationResult {
  const { actorId, targetId, currentRole, currentStatus, activeAdminCount, patch } = input;
  const updates: NonNullable<UserMutationValidationResult['updates']> = {};

  if (patch.role !== undefined) {
    if (typeof patch.role !== 'string' || !VALID_ROLES.has(patch.role as AdminRole)) {
      return { ok: false, statusCode: 400, error: 'Função inválida. Use owner ou admin.' };
    }
    const nextRole = patch.role as AdminRole;
    if (actorId === targetId && nextRole !== 'admin') {
      return { ok: false, statusCode: 400, error: 'Não pode remover o seu próprio acesso de administrador.' };
    }
    if (currentRole === 'admin' && currentStatus === 'active' && nextRole !== 'admin' && activeAdminCount <= 1) {
      return { ok: false, statusCode: 400, error: 'Deve existir pelo menos um administrador ativo no sistema.' };
    }
    updates.role = nextRole;
  }

  if (patch.status !== undefined) {
    if (typeof patch.status !== 'string' || !VALID_STATUSES.has(patch.status as AccountStatus)) {
      return { ok: false, statusCode: 400, error: 'Estado inválido. Use active ou suspended.' };
    }
    const nextStatus = patch.status as AccountStatus;
    if (actorId === targetId && nextStatus === 'suspended') {
      return { ok: false, statusCode: 400, error: 'Não pode suspender a sua própria conta de administrador.' };
    }
    if (currentRole === 'admin' && currentStatus === 'active' && nextStatus === 'suspended' && activeAdminCount <= 1) {
      return { ok: false, statusCode: 400, error: 'Não pode suspender o último administrador ativo.' };
    }
    updates.status = nextStatus;
    if (nextStatus === 'suspended') {
      updates.suspended_reason = sanitizeAdminText(patch.suspendedReason, 280) || 'Suspenso pela administração.';
      updates.suspended_at = new Date().toISOString();
    } else {
      updates.suspended_reason = null;
      updates.suspended_at = null;
    }
  }

  if (patch.plan !== undefined) {
    if (typeof patch.plan !== 'string' || !VALID_PLANS.has(patch.plan as AccountPlan)) {
      return { ok: false, statusCode: 400, error: 'Plano inválido. Use free ou pro.' };
    }
    updates.plan = patch.plan as AccountPlan;
  }

  if (patch.planExpiresAt !== undefined) {
    if (patch.planExpiresAt === null || patch.planExpiresAt === '') {
      updates.plan_expires_at = null;
    } else if (typeof patch.planExpiresAt === 'string') {
      const parsed = Date.parse(patch.planExpiresAt);
      if (Number.isNaN(parsed)) {
        return { ok: false, statusCode: 400, error: 'Data de expiração do plano inválida.' };
      }
      updates.plan_expires_at = new Date(parsed).toISOString();
    } else {
      return { ok: false, statusCode: 400, error: 'Data de expiração do plano inválida.' };
    }
  }

  if (Object.keys(updates).length === 0) {
    return { ok: false, statusCode: 400, error: 'Nenhuma alteração válida fornecida.' };
  }

  return { ok: true, updates };
}

export function validateAdminUserDelete(params: {
  actorId: string;
  targetId: string;
  targetRole: AdminRole;
  targetStatus: AccountStatus;
  activeAdminCount: number;
}): { ok: boolean; error?: string; statusCode?: number } {
  if (params.actorId === params.targetId) {
    return { ok: false, statusCode: 400, error: 'Não pode eliminar a sua própria conta pelo painel admin.' };
  }
  if (params.targetRole === 'admin' && params.targetStatus === 'active' && params.activeAdminCount <= 1) {
    return { ok: false, statusCode: 400, error: 'Não pode eliminar o último administrador ativo.' };
  }
  return { ok: true };
}

export function validateFeedbackStatus(raw: unknown): FeedbackStatus | null {
  if (typeof raw !== 'string') return null;
  return VALID_FEEDBACK_STATUSES.has(raw as FeedbackStatus) ? (raw as FeedbackStatus) : null;
}

export function validateAnnouncementPayload(body: Record<string, unknown>): {
  ok: boolean;
  error?: string;
  data?: {
    title: string;
    message: string;
    severity: AnnouncementSeverity;
    is_active: boolean;
    expires_at: string | null;
  };
} {
  const title = sanitizeAdminText(body.title, 100);
  const message = sanitizeAdminText(body.message, 400, true);
  const rawSeverity = typeof body.severity === 'string' ? body.severity : 'info';
  const severity = VALID_SEVERITIES.has(rawSeverity as AnnouncementSeverity)
    ? (rawSeverity as AnnouncementSeverity)
    : 'info';
  const isActive = body.isActive === undefined ? true : Boolean(body.isActive);

  if (!title || !message) {
    return { ok: false, error: 'Título e mensagem do aviso são obrigatórios.' };
  }

  let expiresAt: string | null = null;
  if (typeof body.expiresAt === 'string' && body.expiresAt.trim()) {
    const parsed = Date.parse(body.expiresAt);
    if (Number.isNaN(parsed)) {
      return { ok: false, error: 'Data de validade do aviso inválida.' };
    }
    expiresAt = new Date(parsed).toISOString();
  }

  return {
    ok: true,
    data: { title, message, severity, is_active: isActive, expires_at: expiresAt },
  };
}

export function parsePagination(searchParams: URLSearchParams, defaultLimit = 20, maxLimit = 100) {
  const rawPage = Number(searchParams.get('page') ?? '1');
  const rawLimit = Number(searchParams.get('limit') ?? String(defaultLimit));
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(maxLimit, Math.floor(rawLimit))
      : defaultLimit;
  const from = (page - 1) * limit;
  const to = from + limit - 1;
  return { page, limit, from, to };
}

export function isUuidLike(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim());
}

export function buildLastSixMonthKeys(now = new Date()): Array<{ key: string; label: string }> {
  const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const result: Array<{ key: string; label: string }> = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    result.push({ key, label: months[d.getUTCMonth()] });
  }
  return result;
}
