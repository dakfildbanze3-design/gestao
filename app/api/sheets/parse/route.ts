import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthenticatedRequest } from '@/lib/serverAuth';
import { checkUserRateLimit } from '@/lib/geminiServer';
import {
  fetchAndParseExternalSpreadsheet,
  parseSpreadsheetBuffer,
  parseSpreadsheetText,
} from '@/lib/spreadsheetParser';

const MAX_BASE64_LEN = 7_500_000;

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyAuthenticatedRequest(req);
    if (!auth.user) {
      return NextResponse.json(
        { error: auth.error || 'Acesso não autorizado.' },
        { status: auth.status || 401 }
      );
    }

    const rateCheck = checkUserRateLimit(auth.user.id, 'sheets_parse', 25, 10 * 60 * 1000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: `Muitas solicitações. Aguarde ${rateCheck.retryAfterSec}s.` },
        { status: 429, headers: { 'Retry-After': String(rateCheck.retryAfterSec) } }
      );
    }

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Corpo da requisição inválido.' }, { status: 400 });
    }

    const mode = body.mode;

    if (mode === 'url') {
      const url = typeof body.url === 'string' ? body.url.trim() : '';
      if (!url || url.length > 2048) {
        return NextResponse.json({ error: 'Informe um link válido de planilha.' }, { status: 400 });
      }
      const parsed = await fetchAndParseExternalSpreadsheet(url);
      return NextResponse.json(parsed);
    }

    if (mode === 'text') {
      const rawText = typeof body.rawText === 'string' ? body.rawText : '';
      const fileName = typeof body.fileName === 'string' && body.fileName.trim() ? body.fileName.trim().slice(0, 120) : 'tabela-colada.csv';
      if (!rawText.trim() || rawText.length > 600_000) {
        return NextResponse.json({ error: 'Cole os dados da tabela (máx. 600 KB).' }, { status: 400 });
      }
      const parsed = parseSpreadsheetText(rawText, fileName);
      return NextResponse.json(parsed);
    }

    if (mode === 'file') {
      const base64Data = typeof body.base64Data === 'string' ? body.base64Data.trim() : '';
      const fileName = typeof body.fileName === 'string' && body.fileName.trim() ? body.fileName.trim().slice(0, 120) : 'planilha.xlsx';
      if (!base64Data || base64Data.length > MAX_BASE64_LEN) {
        return NextResponse.json({ error: 'O ficheiro excede o tamanho máximo permitido (5 MB).' }, { status: 413 });
      }
      if (!/^[A-Za-z0-9+/=\s]+$/.test(base64Data)) {
        return NextResponse.json({ error: 'Conteúdo do ficheiro inválido.' }, { status: 400 });
      }
      const buffer = Buffer.from(base64Data, 'base64');
      const parsed = parseSpreadsheetBuffer(buffer, fileName);
      return NextResponse.json(parsed);
    }

    return NextResponse.json({ error: 'Modo de importação inválido.' }, { status: 400 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro ao ler a planilha.';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
