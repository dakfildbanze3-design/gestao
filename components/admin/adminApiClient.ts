import { supabaseService } from '@/lib/supabaseService';

// Kept strictly in JS memory (never written to localStorage or sessionStorage)
let cloudflareClearanceToken: string | null = null;

export function setCloudflareClearanceToken(token: string | null): void {
  cloudflareClearanceToken = token;
}

export function getCloudflareClearanceToken(): string | null {
  return cloudflareClearanceToken;
}

export async function adminFetch<T>(
  url: string,
  init: RequestInit = {}
): Promise<{
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
  serviceRoleMissing?: boolean;
  cloudflareRequired?: boolean;
  cloudflareSetupNeeded?: boolean;
  pinRequired?: boolean;
}> {
  const token = await supabaseService.getAccessToken();
  if (!token) {
    return {
      ok: false,
      status: 401,
      error: 'Sessão expirada. Inicie sessão novamente.',
    };
  }

  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (cloudflareClearanceToken) {
    headers.set('X-Admin-Cloudflare-Token', cloudflareClearanceToken);
  }
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...init,
    headers,
    cache: 'no-store',
    credentials: 'include',
  });

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: typeof json.error === 'string' ? json.error : 'Não foi possível concluir a operação.',
        serviceRoleMissing: Boolean(json.serviceRoleMissing),
        cloudflareRequired: Boolean(json.cloudflareRequired),
        cloudflareSetupNeeded: Boolean(json.cloudflareSetupNeeded),
      };
    }
    return { ok: true, status: res.status, data: json as T };
  }

  if (!res.ok) {
    return { ok: false, status: res.status, error: 'Erro ao comunicar com o servidor.' };
  }
  return { ok: true, status: res.status };
}

export async function downloadAdminUsersCsv(queryString: string): Promise<boolean> {
  const token = await supabaseService.getAccessToken();
  if (!token) return false;
  const headers = new Headers({
    Authorization: `Bearer ${token}`,
    'X-Requested-With': 'XMLHttpRequest',
  });
  if (cloudflareClearanceToken) {
    headers.set('X-Admin-Cloudflare-Token', cloudflareClearanceToken);
  }
  const res = await fetch(`/api/admin/users?${queryString}&format=csv`, {
    headers,
    cache: 'no-store',
    credentials: 'include',
  });
  if (!res.ok) return false;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `utilizadores-gestao-negocio-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return true;
}

export function formatShortDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-MZ', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('pt-MZ', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}
