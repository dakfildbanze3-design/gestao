import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/serverAuth';

export async function GET(req: NextRequest) {
  const auth = await verifyAdminRequest(req, {
    requireServiceRole: false,
    skipCloudflare: true,
  });

  if (!auth.user) {
    return NextResponse.json(
      { isAdmin: false, error: auth.error || 'Autenticação necessária.' },
      { status: auth.status || 401 }
    );
  }

  if (!auth.profile || auth.profile.role !== 'admin') {
    return NextResponse.json(
      { isAdmin: false, error: auth.error || 'Acesso restrito a administradores.' },
      { status: 403 }
    );
  }

  return NextResponse.json({
    isAdmin: true,
    profile: auth.profile,
    serviceRoleConfigured: !auth.serviceRoleMissing,
    pinRequired: Boolean(auth.pinRequired),
  });
}
