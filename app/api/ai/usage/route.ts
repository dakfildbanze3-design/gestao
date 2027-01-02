import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthenticatedRequest } from '@/lib/serverAuth';
import { getUserAiUsageSummary } from '@/lib/aiQuotas';

export async function GET(req: NextRequest) {
  const auth = await verifyAuthenticatedRequest(req);
  if (!auth.user || !auth.supabase) {
    return NextResponse.json(
      { error: auth.error || 'Acesso não autorizado.' },
      { status: auth.status || 401 }
    );
  }

  try {
    const summary = await getUserAiUsageSummary(auth.supabase, auth.user.id);
    return NextResponse.json(summary, {
      headers: {
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('Erro ao consultar cotas de IA:', err);
    return NextResponse.json(
      { error: 'Não foi possível consultar o consumo de IA.' },
      { status: 500 }
    );
  }
}
