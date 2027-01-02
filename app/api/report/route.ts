import { NextRequest, NextResponse } from "next/server";
import { checkUserSuspended, logAiUsage, verifyAuthenticatedRequest } from "@/lib/serverAuth";
import { CANDIDATE_MODELS, getGeminiClient } from "@/lib/geminiServer";
import { enforceAiQuota } from "@/lib/aiQuotas";

function sanitizeSingleLine(value: unknown, maxLen: number, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const cleaned = value.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
  return cleaned ? cleaned.slice(0, maxLen) : fallback;
}

function parseFiniteMetric(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? Number(n.toFixed(2)) : null;
}

export async function POST(req: NextRequest) {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      return NextResponse.json(
        {
          error: "A chave GEMINI_API_KEY não está configurada no servidor.",
          reportText: "• **Configuração de IA Necessária**: A chave `GEMINI_API_KEY` não está configurada no servidor.",
        },
        { status: 500 }
      );
    }

    const auth = await verifyAuthenticatedRequest(req);
    if (!auth.user || !auth.supabase) {
      return NextResponse.json(
        { error: auth.error || "Acesso não autorizado. Faça login para gerar relatórios." },
        { status: auth.status || 401 }
      );
    }

    const suspension = await checkUserSuspended(auth.supabase, auth.user.id);
    if (suspension.suspended) {
      void logAiUsage({ userId: auth.user.id, scope: "report", status: "blocked" });
      return NextResponse.json(
        { error: suspension.reason || "Esta conta está temporariamente suspensa pela administração." },
        { status: 403 }
      );
    }

    const quotaCheck = await enforceAiQuota({
      supabase: auth.supabase,
      userId: auth.user.id,
      scope: "report",
    });
    if (!quotaCheck.allowed) {
      void logAiUsage({ userId: auth.user.id, scope: "report", status: "blocked" });
      return NextResponse.json(
        {
          error: quotaCheck.message || `Limite de relatórios atingido. Aguarde ${quotaCheck.retryAfterSec}s.`,
          quota: {
            reason: quotaCheck.reason,
            effectivePlan: quotaCheck.effectivePlan,
            dailyUsed: quotaCheck.dailyUsed,
            dailyMax: quotaCheck.dailyMax,
            monthlyUsed: quotaCheck.monthlyUsed,
            monthlyMax: quotaCheck.monthlyMax,
          },
        },
        {
          status: 429,
          headers: quotaCheck.headers,
        }
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json({ error: "Corpo da requisição JSON inválido." }, { status: 400 });
    }

    if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
      return NextResponse.json({ error: "Formato de dados inválido." }, { status: 400 });
    }

    const body = rawBody as Record<string, unknown>;
    const revenue = parseFiniteMetric(body.revenue);
    const expenses = parseFiniteMetric(body.expenses);
    const netProfit = parseFiniteMetric(body.netProfit);
    const lowStockItems = parseFiniteMetric(body.lowStockItems);
    const totalAssetValue = parseFiniteMetric(body.totalAssetValue);

    if (
      revenue === null ||
      expenses === null ||
      netProfit === null ||
      lowStockItems === null ||
      totalAssetValue === null
    ) {
      return NextResponse.json(
        { error: "Métricas financeiras inválidas ou incompletas." },
        { status: 400 }
      );
    }

    const rawTaxRate = parseFiniteMetric(body.taxRate ?? 0);
    const parsedTaxRate = rawTaxRate !== null ? Math.max(0, Math.min(100, rawTaxRate)) : 0;

    const prevRevenue = body.previousRevenue !== undefined ? parseFiniteMetric(body.previousRevenue) : null;
    const prevExpenses = body.previousExpenses !== undefined ? parseFiniteMetric(body.previousExpenses) : null;
    const prevNetProfit = body.previousNetProfit !== undefined ? parseFiniteMetric(body.previousNetProfit) : null;
    const pendingReceivables = body.pendingReceivables !== undefined ? parseFiniteMetric(body.pendingReceivables) : null;
    const pendingPayables = body.pendingPayables !== undefined ? parseFiniteMetric(body.pendingPayables) : null;

    const currencySymbol = sanitizeSingleLine(body.currency, 24, "MT").split(" ")[0] || "MT";
    const resolvedStoreName = sanitizeSingleLine(body.storeName, 100, "a loja");
    const safeMonth = sanitizeSingleLine(body.month, 60, "mês atual");
    const safePrevMonth = sanitizeSingleLine(body.previousMonth, 60, "mês anterior");
    const safeTopCategories = sanitizeSingleLine(body.topCategories, 200, "Geral");
    const safeNegativeMargin = sanitizeSingleLine(body.negativeMarginProducts, 300, "");
    const safeLowStockNames = sanitizeSingleLine(body.lowStockNames, 300, "");

    const rawTrend = Array.isArray(body.monthlyTrend) ? body.monthlyTrend.slice(0, 6) : [];
    const trendLines = rawTrend
      .map((item) => {
        if (!item || typeof item !== "object") return null;
        const entry = item as Record<string, unknown>;
        const label = sanitizeSingleLine(entry.monthLabel, 40, "");
        const rev = parseFiniteMetric(entry.revenue);
        const exp = parseFiniteMetric(entry.expenses);
        const prof = parseFiniteMetric(entry.netProfit);
        if (!label || rev === null || exp === null || prof === null) return null;
        return `- ${label}: Receita ${currencySymbol} ${rev} | Despesas ${currencySymbol} ${exp} | Lucro ${currencySymbol} ${prof}`;
      })
      .filter((line): line is string => Boolean(line));

    const trendBlock =
      trendLines.length > 1
        ? `\n\nEvolução dos Últimos Meses:\n${trendLines.join("\n")}`
        : "";

    const comparisonBlock =
      prevRevenue !== null && prevExpenses !== null && prevNetProfit !== null
        ? `\nComparativo com ${safePrevMonth}:
- Faturamento anterior: ${currencySymbol} ${prevRevenue}
- Despesas anteriores: ${currencySymbol} ${prevExpenses}
- Lucro líquido anterior: ${currencySymbol} ${prevNetProfit}`
        : "";

    const riskBlock = [
      pendingReceivables !== null ? `- Contas de clientes a receber em aberto: ${currencySymbol} ${pendingReceivables}` : "",
      pendingPayables !== null ? `- Contas a pagar a fornecedores em aberto: ${currencySymbol} ${pendingPayables}` : "",
      safeLowStockNames ? `- Produtos com estoque crítico: ${safeLowStockNames}` : "",
      safeNegativeMargin ? `- Alerta de margem nula/negativa: ${safeNegativeMargin}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const prompt = `Analise os dados financeiros e de estoque de ${resolvedStoreName} no mês de ${safeMonth} e elabore um parecer executivo claro, prático e estratégico:

Métricas do Mês (em ${currencySymbol}):
- Faturamento Bruto (Entradas): ${currencySymbol} ${revenue}
- Despesas Totais: ${currencySymbol} ${expenses}
- Lucro Líquido: ${currencySymbol} ${netProfit}
- Patrimônio em Estoque Ativo: ${currencySymbol} ${totalAssetValue}
- Itens Necessitando Reposição Urgente: ${Math.max(0, Math.round(lowStockItems))} item(ns)
- Categorias principais: ${safeTopCategories}
${parsedTaxRate > 0 ? `- Taxa de IVA configurada: ${parsedTaxRate}%` : ""}${comparisonBlock}${trendBlock}${riskBlock ? `\n\nIndicadores de Risco e Caixa:\n${riskBlock}` : ""}

Forneça uma análise organizada exatamente em 3 seções numeradas (sem emojis):
1. Diagnóstico da Saúde Financeira do Mês (incluindo tendência dos últimos meses e comparação mensal se houver dados)
2. Alertas de Reposição, Margens e Cobranças
3. Plano Prático para o Próximo Mês`;

    let responseText = "";
    let usedModel: string = CANDIDATE_MODELS[0];
    let lastError: unknown = null;

    for (const modelName of CANDIDATE_MODELS) {
      try {
        const interaction = await ai.interactions.create({
          model: modelName,
          input: prompt,
          system_instruction:
            "Você é um empresário sénior com 50 anos de experiência prática em gestão comercial e financeira em Moçambique. Responda com rigor numérico, postura executiva firme, visão de proteção de caixa e margem, e recomendações práticas diretas.",
          store: false,
        });
        if (interaction.output_text) {
          responseText = interaction.output_text;
          usedModel = modelName;
          break;
        }
      } catch (err: unknown) {
        lastError = err;
        console.warn(`Model ${modelName} failed for report:`, err);
      }
    }

    if (!responseText) {
      void logAiUsage({ userId: auth.user.id, scope: "report", model: usedModel, status: "error" });
      const errStr = String(lastError instanceof Error ? lastError.message : lastError || "");
      if (errStr.includes("PERMISSION_DENIED") || errStr.includes("API_KEY_INVALID") || errStr.includes("403")) {
        return NextResponse.json(
          { error: "Chave de API do Gemini inválida ou sem permissão." },
          { status: 403 }
        );
      }
      if (errStr.includes("429") || errStr.includes("RESOURCE_EXHAUSTED") || errStr.includes("Quota exceeded")) {
        return NextResponse.json(
          { error: "Cota de requisições da API do Gemini atingida." },
          { status: 429 }
        );
      }
      return NextResponse.json(
        { error: "Análise temporariamente indisponível. Tente novamente em instantes." },
        { status: 503 }
      );
    }

    void logAiUsage({ userId: auth.user.id, scope: "report", model: usedModel, status: "ok" });
    return NextResponse.json({ reportText: responseText }, { headers: quotaCheck.headers });
  } catch (error: unknown) {
    console.error("Erro na API de relatório:", error);
    return NextResponse.json(
      { error: "Não foi possível gerar a análise por IA no momento." },
      { status: 500 }
    );
  }
}
