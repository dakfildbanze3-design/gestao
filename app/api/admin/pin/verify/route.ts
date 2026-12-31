import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthenticatedRequest } from '@/lib/serverAuth';
import { getSupabaseAdminClient } from '@/lib/supabaseAdmin';
import { ADMIN_PIN_COOKIE, createPinSessionToken } from '@/lib/adminPinAuth';

export async function POST(req: NextRequest) {
  const baseAuth = await verifyAuthenticatedRequest(req);
  if (!baseAuth.user || !baseAuth.supabase) {
    return NextResponse.json({ error: 'Sessão necessária.' }, { status: 401 });
  }

  const adminClient = getSupabaseAdminClient();
  const db = adminClient || baseAuth.supabase;

  const { data: profile } = await db
    .from('profiles')
    .select('id, email, role')
    .eq('id', baseAuth.user.id)
    .maybeSingle();

  if (!profile || profile.role !== 'admin') {
    return NextResponse.json({ error: 'Acesso restrito a administradores.' }, { status: 403 });
  }

  let body: { email?: string; pin?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 });
  }

  const inputEmail = (body.email || '').trim().toLowerCase();
  const inputPin = (body.pin || '').trim();

  const profileEmail = (profile.email || baseAuth.user.email || '').trim().toLowerCase();
  if (inputEmail !== profileEmail) {
    return NextResponse.json({ error: 'E-mail de administrador incorreto.' }, { status: 401 });
  }

  // Configured PIN from server environment, with fallback to '558558' if not set
  const expectedPin = (process.env.ADMIN_SECRET_PIN || '558558').trim();
  if (inputPin !== expectedPin) {
    return NextResponse.json({ error: 'PIN de segurança incorreto.' }, { status: 401 });
  }

  const sessionToken = createPinSessionToken(profileEmail);
  const res = NextResponse.json({ success: true });
  res.cookies.set(ADMIN_PIN_COOKIE, sessionToken, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/api/admin',
    maxAge: 2 * 60 * 60,
  });

  return res;
}
