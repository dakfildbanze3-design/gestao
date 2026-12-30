import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/serverAuth';
import {
  CLOUDFLARE_CLEARANCE_COOKIE,
  CLOUDFLARE_CLEARANCE_TTL_MS,
  createCloudflareClearanceToken,
  getCloudflareConfig,
  isSameOriginHost,
  resolveExpectedTurnstileHostnames,
  verifyTurnstileToken,
} from '@/lib/cloudflareProtection';

export async function POST(req: NextRequest) {
  const origin = req.headers.get('origin');
  const forwardedHost = req.headers.get('x-forwarded-host') || req.headers.get('host');
  if (!isSameOriginHost(origin, forwardedHost) && req.headers.get('x-requested-with') !== 'XMLHttpRequest') {
    return NextResponse.json({ error: 'Origem da requisição não permitida.' }, { status: 403 });
  }

  const auth = await verifyAdminRequest(req, {
    requireServiceRole: false,
    skipCloudflare: true,
  });

  if (!auth.user) {
    return NextResponse.json({ error: auth.error || 'Autenticação necessária.' }, { status: auth.status || 401 });
  }

  if (!auth.profile || auth.profile.role !== 'admin') {
    return NextResponse.json({ error: auth.error || 'Acesso restrito a administradores.' }, { status: 403 });
  }

  const cfg = getCloudflareConfig();
  if (!cfg.turnstileConfigured) {
    return NextResponse.json(
      { error: 'Cloudflare Turnstile não está configurado no servidor.' },
      { status: 503 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ error: 'Corpo JSON inválido.' }, { status: 400 });
  }

  const bodyObj =
    rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)
      ? (rawBody as Record<string, unknown>)
      : {};
  const token = String(bodyObj['cf-turnstile-response'] ?? bodyObj.token ?? '');

  if (!token) {
    return NextResponse.json({ error: 'Token Cloudflare ausente.' }, { status: 400 });
  }

  const remoteIp =
    req.headers.get('cf-connecting-ip') ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    null;

  const expectedHostnames = resolveExpectedTurnstileHostnames(
    process.env.CLOUDFLARE_TURNSTILE_HOSTNAMES,
    forwardedHost
  );

  const verify = await verifyTurnstileToken({
    token,
    secretKey: cfg.turnstileSecretKey,
    expectedHostnames,
    remoteIp,
  });

  if (!verify.ok) {
    return NextResponse.json(
      { error: verify.error || 'Falha na verificação Cloudflare.' },
      { status: 403 }
    );
  }

  const clearanceToken = createCloudflareClearanceToken(auth.user.id);
  const res = NextResponse.json({
    ok: true,
    clearanceToken,
    expiresInMs: CLOUDFLARE_CLEARANCE_TTL_MS,
  });

  res.cookies.set(CLOUDFLARE_CLEARANCE_COOKIE, clearanceToken, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/api/admin',
    maxAge: Math.floor(CLOUDFLARE_CLEARANCE_TTL_MS / 1000),
  });

  return res;
}
