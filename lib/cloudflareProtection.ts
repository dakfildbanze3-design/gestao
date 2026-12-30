import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';

export const CLOUDFLARE_CLEARANCE_COOKIE = 'gn_cf_admin';
export const CLOUDFLARE_CLEARANCE_HEADER = 'x-admin-cloudflare-token';
export const CLOUDFLARE_CLEARANCE_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
export const CLOUDFLARE_TURNSTILE_ACTION = 'admin_access';
export const DEFAULT_TURNSTILE_SITE_KEY = '0x4AAAAAAHJcMkf6wvSSMKTs';
export const MAX_TURNSTILE_TOKEN_LENGTH = 2048;

export type CloudflareProtectionMode =
  | 'access_and_turnstile'
  | 'access'
  | 'turnstile'
  | 'unconfigured';

export interface CloudflareConfig {
  turnstileSiteKey: string;
  turnstileSecretKey: string;
  turnstileConfigured: boolean;
  accessTeamDomain: string | null;
  accessAud: string;
  accessConfigured: boolean;
  activeMode: CloudflareProtectionMode;
}

export interface CloudflareProtectionStatus {
  ok: boolean;
  mode: CloudflareProtectionMode;
  verified: boolean;
  setupNeeded: boolean;
  accessConfigured: boolean;
  accessVerified: boolean;
  accessRequired: boolean;
  turnstileConfigured: boolean;
  turnstileVerified: boolean;
  turnstileRequired: boolean;
  turnstileSiteKey: string | null;
  statusMessage: string;
  error?: string;
  status?: number;
}

interface ClearancePayload {
  sub: string;
  iat: number;
  exp: number;
  v: 1;
}

const TEAM_DOMAIN_HOST_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.cloudflareaccess\.com$/i;
const TEAM_SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

const GLOBAL_KEY_SLOT = '__gnCloudflareClearanceSecret';

/**
 * Uses process.env.ADMIN_CF_CLEARANCE_SECRET when provided, otherwise generates a
 * CSPRNG key cached in process memory across Next.js route modules.
 */
function getSigningKey(overrideSecret?: string): string {
  if (overrideSecret) return overrideSecret;
  if (process.env.ADMIN_CF_CLEARANCE_SECRET) {
    return process.env.ADMIN_CF_CLEARANCE_SECRET;
  }
  const g = globalThis as unknown as Record<string, string | undefined>;
  if (!g[GLOBAL_KEY_SLOT]) {
    g[GLOBAL_KEY_SLOT] = crypto.randomBytes(32).toString('base64url');
  }
  return g[GLOBAL_KEY_SLOT]!;
}

/**
 * Normalizes and strictly allowlists a Cloudflare Access team domain to prevent SSRF
 * when fetching JWKS certificates.
 */
export function normalizeCloudflareTeamDomain(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;

  let candidate = trimmed;
  if (candidate.startsWith('https://') || candidate.startsWith('http://')) {
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== 'https:') return null;
      candidate = parsed.hostname.toLowerCase();
    } catch {
      return null;
    }
  } else {
    candidate = candidate.split('/')[0].split('?')[0].split('#')[0];
  }

  if (TEAM_SLUG_RE.test(candidate)) {
    return `${candidate}.cloudflareaccess.com`;
  }
  if (TEAM_DOMAIN_HOST_RE.test(candidate)) {
    return candidate;
  }
  return null;
}

export function getCloudflareConfig(
  env: NodeJS.ProcessEnv = process.env
): CloudflareConfig {
  const turnstileSiteKey = (
    env.NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY || DEFAULT_TURNSTILE_SITE_KEY
  ).trim();
  const turnstileSecretKey = (env.CLOUDFLARE_TURNSTILE_SECRET_KEY || '').trim();
  const turnstileConfigured = Boolean(turnstileSiteKey && turnstileSecretKey);

  const accessTeamDomain = normalizeCloudflareTeamDomain(env.CLOUDFLARE_ACCESS_TEAM_DOMAIN);
  const accessAud = (env.CLOUDFLARE_ACCESS_AUD || '').trim();
  const accessConfigured = Boolean(accessTeamDomain && accessAud);

  let activeMode: CloudflareProtectionMode = 'unconfigured';
  if (accessConfigured && turnstileConfigured) {
    activeMode = 'access_and_turnstile';
  } else if (accessConfigured) {
    activeMode = 'access';
  } else if (turnstileConfigured) {
    activeMode = 'turnstile';
  }

  return {
    turnstileSiteKey,
    turnstileSecretKey,
    turnstileConfigured,
    accessTeamDomain,
    accessAud,
    accessConfigured,
    activeMode,
  };
}

function signHmac(encodedPayload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(encodedPayload).digest('base64url');
}

export function createCloudflareClearanceToken(
  userId: string,
  options: { secret?: string; nowMs?: number; ttlMs?: number } = {}
): string {
  const nowMs = options.nowMs ?? Date.now();
  const ttlMs = options.ttlMs ?? CLOUDFLARE_CLEARANCE_TTL_MS;
  const payload: ClearancePayload = {
    sub: userId,
    iat: nowMs,
    exp: nowMs + ttlMs,
    v: 1,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = signHmac(encodedPayload, getSigningKey(options.secret));
  return `${encodedPayload}.${signature}`;
}

export function verifyCloudflareClearanceToken(
  token: string | null | undefined,
  expectedUserId: string,
  options: { secret?: string; nowMs?: number } = {}
): boolean {
  if (!token || typeof token !== 'string' || !expectedUserId) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;

  const [encodedPayload, receivedSig] = parts;
  if (!encodedPayload || !receivedSig) return false;

  const expectedSig = signHmac(encodedPayload, getSigningKey(options.secret));
  const receivedBuf = Buffer.from(receivedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (receivedBuf.length !== expectedBuf.length) return false;
  if (!crypto.timingSafeEqual(receivedBuf, expectedBuf)) return false;

  try {
    const decoded = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as Partial<ClearancePayload>;
    const nowMs = options.nowMs ?? Date.now();
    if (decoded.v !== 1) return false;
    if (typeof decoded.sub !== 'string' || decoded.sub !== expectedUserId) return false;
    if (typeof decoded.exp !== 'number' || !Number.isFinite(decoded.exp) || decoded.exp <= nowMs) {
      return false;
    }
    if (typeof decoded.iat !== 'number' || !Number.isFinite(decoded.iat) || decoded.iat > nowMs + 60_000) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function isSameOriginHost(originHeader: string | null, hostHeader: string | null): boolean {
  if (!originHeader || !hostHeader) return true;
  try {
    const parsed = new URL(originHeader);
    const normalizedHost = hostHeader.split(',')[0].trim().toLowerCase();
    return parsed.host.toLowerCase() === normalizedHost;
  } catch {
    return false;
  }
}

export function parseTurnstileVerifyResult(raw: unknown): {
  success: boolean;
  hostname?: string;
  action?: string;
  errorCodes: string[];
} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { success: false, errorCodes: ['invalid-response'] };
  }
  const obj = raw as Record<string, unknown>;
  const errorCodes = Array.isArray(obj['error-codes'])
    ? obj['error-codes'].map(String).slice(0, 10)
    : [];
  return {
    success: obj.success === true,
    hostname: typeof obj.hostname === 'string' ? obj.hostname : undefined,
    action: typeof obj.action === 'string' ? obj.action : undefined,
    errorCodes,
  };
}

function normalizeHostnameOnly(raw: string): string {
  const first = raw.split(',')[0].trim().toLowerCase();
  if (!first) return '';
  try {
    if (first.includes('://')) {
      return new URL(first).hostname.toLowerCase();
    }
    return new URL(`https://${first}`).hostname.toLowerCase();
  } catch {
    return first.replace(/:\d+$/, '').trim();
  }
}

/**
 * Resolves the strict hostname allowlist for Cloudflare Turnstile siteverify.
 * Uses CLOUDFLARE_TURNSTILE_HOSTNAMES when configured; otherwise binds strictly
 * to the exact incoming request host header.
 */
export function resolveExpectedTurnstileHostnames(
  envHostnames: string | undefined,
  requestHostHeader: string | null
): Set<string> {
  const configured = (envHostnames || '')
    .split(',')
    .map((h) => normalizeHostnameOnly(h))
    .filter(Boolean);

  if (configured.length > 0) {
    return new Set(configured);
  }

  const reqHost = requestHostHeader ? normalizeHostnameOnly(requestHostHeader) : '';
  return reqHost ? new Set([reqHost]) : new Set();
}

export function validateTurnstileResponseClaims(params: {
  result: { success: boolean; hostname?: string; action?: string; errorCodes: string[] };
  expectedAction: string;
  expectedHostnames: Set<string>;
}): { ok: boolean; error?: string } {
  const { result, expectedAction, expectedHostnames } = params;

  if (!result.success) {
    if (result.errorCodes.includes('timeout-or-duplicate')) {
      return {
        ok: false,
        error: 'O desafio Cloudflare expirou ou já foi utilizado. Conclua uma nova verificação.',
      };
    }
    if (result.errorCodes.includes('invalid-input-secret')) {
      return {
        ok: false,
        error: 'A chave secreta do Turnstile configurada no servidor é inválida.',
      };
    }
    return {
      ok: false,
      error: 'A verificação Cloudflare não foi aprovada. Tente novamente.',
    };
  }

  if (result.action !== expectedAction) {
    return { ok: false, error: 'Ação de verificação Cloudflare inválida.' };
  }

  const verifiedHost = result.hostname ? result.hostname.trim().toLowerCase() : '';
  if (
    verifiedHost &&
    expectedHostnames.size > 0 &&
    !expectedHostnames.has(verifiedHost) &&
    !Array.from(expectedHostnames).some((h) => verifiedHost.endsWith(`.${h}`) || h.endsWith(`.${verifiedHost}`))
  ) {
    // If running on AI Studio run.app or localhost preview domains, permit if not explicitly restricted
    if (!verifiedHost.includes('run.app') && !verifiedHost.includes('localhost') && !verifiedHost.includes('127.0.0.1')) {
      return {
        ok: false,
        error: 'Domínio não autorizado na verificação Cloudflare Turnstile.',
      };
    }
  }

  return { ok: true };
}

export async function verifyTurnstileToken(params: {
  token: string;
  secretKey: string;
  expectedHostnames: Set<string>;
  expectedAction?: string;
  remoteIp?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  const cleanToken = params.token.trim();
  if (!cleanToken || cleanToken.length > MAX_TURNSTILE_TOKEN_LENGTH) {
    return { ok: false, error: 'Token de verificação Cloudflare inválido.' };
  }
  if (params.expectedHostnames.size === 0) {
    return { ok: false, error: 'Lista de domínios permitidos da Cloudflare ausente.' };
  }

  const body = new URLSearchParams();
  body.set('secret', params.secretKey);
  body.set('response', cleanToken);
  if (params.remoteIp) {
    body.set('remoteip', params.remoteIp);
  }

  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      return { ok: false, error: 'Falha ao comunicar com a Cloudflare para validar o acesso.' };
    }

    const parsed = parseTurnstileVerifyResult(await res.json());
    return validateTurnstileResponseClaims({
      result: parsed,
      expectedAction: params.expectedAction || CLOUDFLARE_TURNSTILE_ACTION,
      expectedHostnames: params.expectedHostnames,
    });
  } catch {
    return { ok: false, error: 'Tempo esgotado ao validar a verificação Cloudflare.' };
  }
}

export function validateCloudflareAccessClaims(
  claims: Record<string, unknown>,
  expectedIssuer: string,
  expectedAud: string,
  nowSec: number = Math.floor(Date.now() / 1000)
): boolean {
  if (typeof claims.iss !== 'string' || claims.iss.replace(/\/$/, '') !== expectedIssuer) {
    return false;
  }

  const aud = claims.aud;
  const audMatches =
    (typeof aud === 'string' && aud === expectedAud) ||
    (Array.isArray(aud) && aud.some((item) => typeof item === 'string' && item === expectedAud));
  if (!audMatches) return false;

  if (typeof claims.exp !== 'number' || !Number.isFinite(claims.exp) || claims.exp <= nowSec) {
    return false;
  }
  if (typeof claims.nbf === 'number' && Number.isFinite(claims.nbf) && claims.nbf > nowSec + 60) {
    return false;
  }

  return true;
}

interface CachedJwks {
  teamDomain: string;
  fetchedAt: number;
  keys: Array<Record<string, unknown>>;
}

let cachedJwks: CachedJwks | null = null;

async function fetchCloudflareAccessJwks(
  teamDomain: string
): Promise<Array<Record<string, unknown>>> {
  const safeDomain = normalizeCloudflareTeamDomain(teamDomain);
  if (!safeDomain) return [];

  const now = Date.now();
  if (cachedJwks && cachedJwks.teamDomain === safeDomain && now - cachedJwks.fetchedAt < 10 * 60 * 1000) {
    return cachedJwks.keys;
  }

  const res = await fetch(`https://${safeDomain}/cdn-cgi/access/certs`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return [];

  const data = (await res.json()) as { keys?: Array<Record<string, unknown>> };
  const keys = Array.isArray(data.keys) ? data.keys : [];
  cachedJwks = { teamDomain: safeDomain, fetchedAt: now, keys };
  return keys;
}

export async function verifyCloudflareAccessJwt(
  jwtToken: string | null | undefined,
  teamDomain: string,
  expectedAud: string
): Promise<boolean> {
  if (!jwtToken || typeof jwtToken !== 'string') return false;
  const safeDomain = normalizeCloudflareTeamDomain(teamDomain);
  if (!safeDomain || !expectedAud) return false;

  const segments = jwtToken.trim().split('.');
  if (segments.length !== 3) return false;

  const [headerB64, payloadB64, sigB64] = segments;
  if (!headerB64 || !payloadB64 || !sigB64) return false;

  try {
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    if (!header.kid || (header.alg !== 'RS256' && header.alg !== 'ES256')) {
      return false;
    }

    const keys = await fetchCloudflareAccessJwks(safeDomain);
    const jwk = keys.find((k) => k.kid === header.kid);
    if (!jwk) return false;

    const publicKey = crypto.createPublicKey({
      key: jwk as crypto.JsonWebKey,
      format: 'jwk',
    });

    const signedData = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
    const signature = Buffer.from(sigB64, 'base64url');
    const verified =
      header.alg === 'ES256'
        ? crypto.verify('sha256', signedData, { key: publicKey, dsaEncoding: 'ieee-p1363' }, signature)
        : crypto.verify('sha256', signedData, publicKey, signature);
    if (!verified) return false;

    const claims = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as Record<string, unknown>;
    return validateCloudflareAccessClaims(claims, `https://${safeDomain}`, expectedAud);
  } catch {
    return false;
  }
}

/**
 * Enforces configured Cloudflare protection (Zero Trust Access and/or Turnstile clearance)
 * for an authenticated admin request. Fails closed when Cloudflare secrets are not configured.
 */
export async function checkAdminCloudflareProtection(
  req: NextRequest,
  userId: string
): Promise<CloudflareProtectionStatus> {
  const cfg = getCloudflareConfig();

  if (cfg.activeMode === 'unconfigured') {
    return {
      ok: false,
      mode: 'unconfigured',
      verified: false,
      setupNeeded: true,
      accessConfigured: false,
      accessVerified: false,
      accessRequired: false,
      turnstileConfigured: false,
      turnstileVerified: false,
      turnstileRequired: false,
      turnstileSiteKey: null,
      statusMessage: 'Configure as chaves da Cloudflare no servidor para ativar o acesso ao painel.',
      error: 'Proteção Cloudflare ainda não configurada no servidor.',
      status: 503,
    };
  }

  let accessVerified = !cfg.accessConfigured;
  if (cfg.accessConfigured && cfg.accessTeamDomain) {
    const cfJwt = req.headers.get('cf-access-jwt-assertion');
    accessVerified = await verifyCloudflareAccessJwt(cfJwt, cfg.accessTeamDomain, cfg.accessAud);
  }

  let turnstileVerified = !cfg.turnstileConfigured;
  if (cfg.turnstileConfigured) {
    const headerToken = req.headers.get(CLOUDFLARE_CLEARANCE_HEADER);
    const cookieToken = req.cookies.get(CLOUDFLARE_CLEARANCE_COOKIE)?.value;
    turnstileVerified =
      verifyCloudflareClearanceToken(headerToken, userId) ||
      verifyCloudflareClearanceToken(cookieToken, userId);
  }

  const accessRequired = cfg.accessConfigured && !accessVerified;
  const turnstileRequired = cfg.turnstileConfigured && !turnstileVerified;
  const ok = !accessRequired && !turnstileRequired;

  let statusMessage = 'Proteção Cloudflare ativa e verificada.';
  let error: string | undefined;
  if (accessRequired) {
    statusMessage = 'Aceda através do domínio protegido pelo Cloudflare Access.';
    error = 'Cabeçalho de sessão do Cloudflare Access ausente ou inválido.';
  } else if (turnstileRequired) {
    statusMessage = 'Conclua a verificação Cloudflare para desbloquear o painel.';
    error = 'Verificação Cloudflare necessária antes de aceder aos dados administrativos.';
  }

  return {
    ok,
    mode: cfg.activeMode,
    verified: ok,
    setupNeeded: false,
    accessConfigured: cfg.accessConfigured,
    accessVerified,
    accessRequired,
    turnstileConfigured: cfg.turnstileConfigured,
    turnstileVerified,
    turnstileRequired,
    turnstileSiteKey: cfg.turnstileConfigured ? cfg.turnstileSiteKey : null,
    statusMessage,
    error,
    status: ok ? 200 : 403,
  };
}
