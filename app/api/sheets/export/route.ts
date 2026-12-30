import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { verifyAuthenticatedRequest } from '@/lib/serverAuth';
import { checkUserRateLimit } from '@/lib/geminiServer';

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyAuthenticatedRequest(req);
    if (!auth.user) {
      return NextResponse.json(
        { error: auth.error || 'Acesso não autorizado.' },
        { status: auth.status || 401 }
      );
    }

    const rateCheck = checkUserRateLimit(auth.user.id, 'sheets_export', 20, 10 * 60 * 1000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: `Muitas exportações em sequência. Aguarde ${rateCheck.retryAfterSec}s.` },
        { status: 429, headers: { 'Retry-After': String(rateCheck.retryAfterSec) } }
      );
    }

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 });
    }

    const headers = Array.isArray(body.headers)
      ? body.headers.slice(0, 30).map((h) => String(h ?? '').slice(0, 80))
      : [];
    const rows = Array.isArray(body.rows)
      ? body.rows
          .filter((r): r is unknown[] => Array.isArray(r))
          .slice(0, 600)
          .map((r) =>
            headers.map((_, idx) => {
              const cell = r[idx];
              if (typeof cell === 'number' && Number.isFinite(cell)) return cell;
              const raw = String(cell ?? '').slice(0, 200);
              const trimmed = raw.trimStart();
              const isNumeric = /^-?\d+(?:\.\d+)?$/.test(trimmed);
              return !isNumeric && /^[=+\-@\t\r]/.test(trimmed) ? `'${raw}` : raw;
            })
          )
      : [];

    if (headers.length === 0) {
      return NextResponse.json({ error: 'Cabeçalhos obrigatórios.' }, { status: 400 });
    }

    const rawSheetName = typeof body.sheetName === 'string' && body.sheetName.trim() ? body.sheetName.trim() : 'Planilha';
    const sheetName = rawSheetName.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Planilha';
    const rawFileName = typeof body.fileName === 'string' && body.fileName.trim() ? body.fileName.trim() : 'planilha_negocio.xlsx';
    const safeFileName =
      rawFileName
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, '_')
        .replace(/\.xlsx$/i, '')
        .slice(0, 60) + '.xlsx';

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    const outBuffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

    return new NextResponse(new Uint8Array(outBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${safeFileName}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro ao gerar ficheiro Excel.';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
