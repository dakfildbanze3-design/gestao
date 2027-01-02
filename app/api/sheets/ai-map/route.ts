import { NextRequest, NextResponse } from 'next/server';
import { checkUserSuspended, logAiUsage, verifyAuthenticatedRequest } from '@/lib/serverAuth';
import { CANDIDATE_MODELS, getGeminiClient } from '@/lib/geminiServer';
import { enforceAiQuota } from '@/lib/aiQuotas';
import type { StagedAIAction } from '@/types/business';

interface IncomingSheet {
  name?: string;
  headers?: string[];
  rows?: Array<Record<string, unknown>>;
}

function buildCompactTablePreview(sheets: IncomingSheet[]): string {
  const parts: string[] = [];
  for (const sheet of sheets.slice(0, 3)) {
    const name = String(sheet.name || 'Folha 1').slice(0, 60);
    const headers = Array.isArray(sheet.headers) ? sheet.headers.map(String).slice(0, 28) : [];
    const rows = Array.isArray(sheet.rows) ? sheet.rows.slice(0, 100) : [];
    parts.push(`FOLHA: "${name}"`);
    parts.push(`COLUNAS: ${headers.join(' | ')}`);
    rows.forEach((r, idx) => {
      const vals = headers.map((h) => String(r?.[h] ?? '').slice(0, 120));
      parts.push(`L${idx + 1}: ${vals.join(' | ')}`);
    });
  }
  return parts.join('\n').slice(0, 35000);
}

export async function POST(req: NextRequest) {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY não configurada no servidor.' },
        { status: 500 }
      );
    }

    const auth = await verifyAuthenticatedRequest(req);
    if (!auth.user || !auth.supabase) {
      return NextResponse.json(
        { error: auth.error || 'Acesso não autorizado.' },
        { status: auth.status || 401 }
      );
    }

    const suspension = await checkUserSuspended(auth.supabase, auth.user.id);
    if (suspension.suspended) {
      void logAiUsage({ userId: auth.user.id, scope: 'sheets_ai_map', status: 'blocked' });
      return NextResponse.json(
        { error: suspension.reason || 'Esta conta está temporariamente suspensa pela administração.' },
        { status: 403 }
      );
    }

    const quotaCheck = await enforceAiQuota({
      supabase: auth.supabase,
      userId: auth.user.id,
      scope: 'sheets_ai_map',
    });
    if (!quotaCheck.allowed) {
      void logAiUsage({ userId: auth.user.id, scope: 'sheets_ai_map', status: 'blocked' });
      return NextResponse.json(
        {
          error: quotaCheck.message || `Limite temporário atingido. Tente novamente em ${quotaCheck.retryAfterSec}s.`,
          quota: {
            reason: quotaCheck.reason,
            effectivePlan: quotaCheck.effectivePlan,
            dailyUsed: quotaCheck.dailyUsed,
            dailyMax: quotaCheck.dailyMax,
            monthlyUsed: quotaCheck.monthlyUsed,
            monthlyMax: quotaCheck.monthlyMax,
          },
        },
        { status: 429, headers: quotaCheck.headers }
      );
    }

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 });
    }

    const sourceName = typeof body.sourceName === 'string' ? body.sourceName.slice(0, 120) : 'Planilha externa';
    const currency = typeof body.currency === 'string' ? body.currency.slice(0, 32) : 'MT (Meticais)';
    const userHint = typeof body.userHint === 'string' ? body.userHint.slice(0, 300) : '';
    const sheets = Array.isArray(body.sheets) ? (body.sheets as IncomingSheet[]) : [];

    if (sheets.length === 0) {
      return NextResponse.json({ error: 'Nenhuma folha ou linha encontrada para mapear.' }, { status: 400 });
    }

    const { data: existingProducts } = await auth.supabase
      .from('products')
      .select('name, sku, category, sale_price, purchase_price, quantity')
      .eq('user_id', auth.user.id)
      .limit(120);

    const existingNames = (existingProducts || []).map((p) => p.name);
    const tableContent = buildCompactTablePreview(sheets);

    const prompt = `Analise esta planilha externa importada pelo utilizador e converta cada linha válida em ações estruturadas para o sistema Gestão de Negócio.

NOME DA PLANILHA: ${sourceName}
MOEDA DA LOJA: ${currency}
PRODUTOS JÁ EXISTENTES NO SISTEMA: ${JSON.stringify(existingNames.slice(0, 60))}
${userHint ? `INSTRUÇÃO EXTRA DO UTILIZADOR: ${userHint}` : ''}

CONTEÚDO DA PLANILHA:
${tableContent}

REGRAS ESTRITAS DE MAPEAMENTO:
1. Identifique automaticamente o tipo de dados de cada linha ou folha:
   - Produtos/Estoque -> \`REGISTER_PRODUCT\` { product_name, quantity, sale_price, purchase_price, category, description, unit, min_quantity } (ou \`UPDATE_PRODUCT\` se o nome já existir exatamente na lista de produtos existentes e a planilha parecer atualização de estoque/preço; se for novo, use \`REGISTER_PRODUCT\`).
   - Vendas/Entradas -> \`REGISTER_SALE\` (se mencionar produto vendido e quantidade) ou \`REGISTER_INCOME\` { description, amount, category, payment_method, date }.
   - Despesas/Custos -> \`REGISTER_EXPENSE\` { description, amount, category, payment_method, date }.
   - Dívidas de clientes (a receber) -> \`REGISTER_DEBT\` { client_name, phone, amount, description, due_date }.
   - Contas a pagar a fornecedores -> \`REGISTER_MY_DEBT\` { creditor_name, phone, amount, description, due_date }.
2. Ignore linhas de totais/rodapés ("Total", "Soma", linhas vazias).
3. Converta valores com símbolos monetários ou vírgula decimal ("1.250,00 MT" -> 1250.00) em números puros.
4. Normalize datas para YYYY-MM-DD quando existirem.

RESPONDA EXCLUSIVAMENTE COM UM OBJETO JSON VÁLIDO NO FORMATO:
{
  "summary": "Resumo claro em português explicando o que foi detetado na planilha.",
  "detectedKind": "Produtos | Vendas | Despesas | Dívidas | Misto",
  "columnMapping": [
    { "sourceColumn": "nome da coluna original", "mappedField": "campo correspondente no sistema" }
  ],
  "warnings": ["aviso opcional se alguma coluna estava ambígua ou incompleta"],
  "actions": [
    {
      "action": "REGISTER_PRODUCT",
      "label": "Descrição curta legível para o utilizador",
      "data": { ... }
    }
  ]
}`;

    let parsedJson: Record<string, unknown> | null = null;
    let usedModel: string = CANDIDATE_MODELS[0];
    let lastError: unknown = null;

    for (const modelName of CANDIDATE_MODELS) {
      try {
        const result = await ai.interactions.create({
          model: modelName,
          input: prompt,
          generation_config: { thinking_level: 'low' },
          response_mime_type: 'application/json',
          store: false,
        });

        const rawText = result.output_text || '';
        const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
        if (!cleaned) continue;
        const candidate = JSON.parse(cleaned) as Record<string, unknown>;
        if (candidate && Array.isArray(candidate.actions)) {
          parsedJson = candidate;
          usedModel = modelName;
          break;
        }
      } catch (err) {
        lastError = err;
      }
    }

    if (!parsedJson) {
      void logAiUsage({ userId: auth.user.id, scope: 'sheets_ai_map', model: usedModel, status: 'error' });
      const msg = lastError instanceof Error ? lastError.message : 'Não foi possível mapear as colunas automaticamente.';
      return NextResponse.json({ error: msg }, { status: 500 });
    }

    void logAiUsage({ userId: auth.user.id, scope: 'sheets_ai_map', model: usedModel, status: 'ok' });

    const rawActions = Array.isArray(parsedJson.actions) ? parsedJson.actions : [];
    const normalizedActions: StagedAIAction[] = rawActions
      .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
      .slice(0, 120)
      .map((entry, idx) => {
        const actionType = String(entry.action || '').toUpperCase().trim() || 'REGISTER_PRODUCT';
        const data =
          entry.data && typeof entry.data === 'object' && !Array.isArray(entry.data)
            ? (entry.data as Record<string, unknown>)
            : {};
        const label =
          typeof entry.label === 'string' && entry.label.trim()
            ? entry.label.trim()
            : `${actionType} (#${idx + 1})`;
        return {
          id: `sheet-act-${Date.now()}-${idx}`,
          action: actionType,
          label,
          destructive: false,
          data,
        };
      });

    return NextResponse.json(
      {
        summary:
          typeof parsedJson.summary === 'string' && parsedJson.summary.trim()
            ? parsedJson.summary.trim()
            : `Foram preparados ${normalizedActions.length} registos a partir da planilha.`,
        detectedKind:
          typeof parsedJson.detectedKind === 'string' ? parsedJson.detectedKind : 'Planilha',
        columnMapping: Array.isArray(parsedJson.columnMapping) ? parsedJson.columnMapping.slice(0, 20) : [],
        warnings: Array.isArray(parsedJson.warnings) ? parsedJson.warnings.map(String).slice(0, 10) : [],
        actions: normalizedActions,
      },
      { headers: quotaCheck.headers }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro interno ao analisar planilha.';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
