import type { SupabaseClient } from "@supabase/supabase-js";
import type { GeneratedSpreadsheetFile, StagedAIAction } from "@/types/business";
import { fetchAndParseExternalSpreadsheet } from "@/lib/spreadsheetParser";
import { fetchAllRangePages } from "@/lib/paginationHelpers";

export const DESTRUCTIVE_ACTIONS = new Set([
  "DELETE_PRODUCT",
  "DELETE_TRANSACTION",
  "DELETE_DEBT",
  "DELETE_MY_DEBT",
]);

export const CONFIRM_REQUIRED_ACTIONS = new Set([
  "DELETE_PRODUCT",
  "DELETE_TRANSACTION",
  "DELETE_DEBT",
  "DELETE_MY_DEBT",
  "UPDATE_PRODUCT",
  "CORRECT_PRODUCT",
  "EDIT_PRODUCT",
  "UPDATE_TRANSACTION",
]);

export interface ToolMemoryUpdate {
  preferences?: string[];
  newFacts?: string[];
  goals?: string[];
}

export interface StagedActionsBundle {
  actions: StagedAIAction[];
  requiresConfirmation: boolean;
  confirmationReason?: string;
}

export function getAiFunctionTools() {
  return [
    {
      type: "function" as const,
      name: "search_products",
      description:
        "Consulta o catálogo completo de produtos no Supabase (sem limite de 50 itens). Use para verificar preços, quantidades em estoque, margem de lucro ou buscar um produto pelo nome/categoria.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "Texto opcional para filtrar pelo nome, SKU ou categoria do produto.",
          },
          category: {
            type: "string",
            description: "Categoria exata ou parcial opcional.",
          },
          low_stock_only: {
            type: "boolean",
            description: "Se true, retorna apenas produtos com estoque menor ou igual ao mínimo.",
          },
          negative_margin_only: {
            type: "boolean",
            description: "Se true, retorna apenas produtos com preço de venda menor ou igual ao preço de custo.",
          },
          limit: {
            type: "integer",
            description: "Quantidade máxima de itens retornados (padrão 50, máximo 200).",
          },
        },
      },
    },
    {
      type: "function" as const,
      name: "query_transactions",
      description:
        "Consulta o histórico completo de entradas/vendas e despesas no Supabase por período, categoria, forma de pagamento ou descrição, e devolve totais calculados com exatidão.",
      parameters: {
        type: "object",
        properties: {
          start_date: {
            type: "string",
            description: "Data inicial ISO (YYYY-MM-DD).",
          },
          end_date: {
            type: "string",
            description: "Data final ISO (YYYY-MM-DD).",
          },
          type: {
            type: "string",
            description: "Filtrar por 'income', 'expense' ou 'all'.",
          },
          payment_method: {
            type: "string",
            description: "Ex: M-Pesa, Numerário, e-Mola, POS, Transferência Bancária.",
          },
          category: {
            type: "string",
            description: "Categoria opcional.",
          },
          search: {
            type: "string",
            description: "Texto na descrição da transação.",
          },
          limit: {
            type: "integer",
            description: "Número máximo de transações detalhadas (padrão 30, máximo 100).",
          },
        },
      },
    },
    {
      type: "function" as const,
      name: "query_debts",
      description:
        "Consulta todas as dívidas de clientes (a receber) e contas a pagar a fornecedores no Supabase, incluindo datas de vencimento e atrasos.",
      parameters: {
        type: "object",
        properties: {
          target: {
            type: "string",
            description: "'client_debts', 'my_debts' ou 'both' (padrão 'both').",
          },
          status: {
            type: "string",
            description: "'pending', 'paid' ou 'all' (padrão 'pending').",
          },
          overdue_only: {
            type: "boolean",
            description: "Se true, filtra apenas dívidas pendentes com due_date anterior a hoje.",
          },
          search_name: {
            type: "string",
            description: "Filtrar pelo nome do cliente ou fornecedor.",
          },
        },
      },
    },
    {
      type: "function" as const,
      name: "get_business_alerts",
      description:
        "Executa auditoria completa do negócio no Supabase: produtos sem estoque ou críticos, margem negativa/zero, produtos parados sem vendas nos últimos 30 dias, dívidas vencidas e estimativa de reposição.",
      parameters: {
        type: "object",
        properties: {
          include_dead_stock: {
            type: "boolean",
            description: "Incluir análise de produtos sem vendas nos últimos 30 dias (padrão true).",
          },
        },
      },
    },
    {
      type: "function" as const,
      name: "fetch_external_spreadsheet",
      description:
        "Descarrega e lê uma planilha externa a partir de um link web (Google Sheets público, CSV direto ou ficheiro Excel online .xlsx/.xls). Use sempre que o utilizador enviar ou colar um URL de planilha.",
      parameters: {
        type: "object",
        properties: {
          url: {
            type: "string",
            description: "Link completo (https://...) da planilha Google Sheets, Excel ou CSV.",
          },
        },
        required: ["url"],
      },
    },
    {
      type: "function" as const,
      name: "generate_spreadsheet_export",
      description:
        "Cria e prepara uma planilha Excel (.xlsx / .csv) pronta para o utilizador descarregar com 1 clique. Use sempre que o utilizador pedir (por texto ou voz) para criar, gerar, montar ou exportar uma planilha de produtos, vendas, despesas, fluxo de caixa, dívidas ou tabela personalizada.",
      parameters: {
        type: "object",
        properties: {
          title: {
            type: "string",
            description: "Título legível da planilha (ex: 'Planilha de Estoque e Margem').",
          },
          file_name: {
            type: "string",
            description: "Nome base do ficheiro sem extensão (ex: 'estoque_produtos').",
          },
          source: {
            type: "string",
            description:
              "Origem dos dados: 'products' (produtos/estoque), 'sales' (vendas/entradas), 'expenses' (despesas), 'cashflow' (entradas+saídas), 'client_debts' (dívidas a receber), 'my_debts' (contas a pagar), ou 'custom' (tabela personalizada criada com custom_headers e custom_rows).",
          },
          start_date: {
            type: "string",
            description: "Data inicial opcional (YYYY-MM-DD) para filtrar vendas/despesas/caixa.",
          },
          end_date: {
            type: "string",
            description: "Data final opcional (YYYY-MM-DD) para filtrar vendas/despesas/caixa.",
          },
          custom_headers: {
            type: "array",
            items: { type: "string" },
            description: "Usado quando source = 'custom'. Lista dos nomes das colunas.",
          },
          custom_rows: {
            type: "array",
            items: {
              type: "array",
              items: { type: "string" },
            },
            description: "Usado quando source = 'custom'. Linhas da tabela (array de linhas).",
          },
        },
        required: ["title", "source"],
      },
    },
    {
      type: "function" as const,
      name: "update_long_term_memory",
      description:
        "Guarda preferências do utilizador, factos importantes sobre o negócio ou metas financeiras descobertos na conversa para lembrar em sessões futuras.",
      parameters: {
        type: "object",
        properties: {
          preferences: {
            type: "array",
            items: { type: "string" },
            description: "Preferências operacionais (ex.: 'Prefere receber vendas por M-Pesa').",
          },
          new_facts: {
            type: "array",
            items: { type: "string" },
            description: "Factos sobre o negócio (ex.: 'Fornecedor principal de bebidas é Distribuidora Central').",
          },
          goals: {
            type: "array",
            items: { type: "string" },
            description: "Objetivos comerciais ou financeiros do utilizador.",
          },
        },
      },
    },
    {
      type: "function" as const,
      name: "propose_business_actions",
      description:
        "Propõe uma ou várias ações estruturadas no sistema (vendas, cadastro/edição/exclusão de produtos, despesas, receitas, reposição, dívidas, pagamento total ou parcial de dívidas, edição/exclusão de transações). Pode enviar múltiplos itens de uma fatura ou mensagem composta de uma só vez.",
      parameters: {
        type: "object",
        properties: {
          requires_confirmation: {
            type: "boolean",
            description:
              "True para exclusões, edições importantes ou lotes com várias ações para o utilizador revisar antes de gravar.",
          },
          confirmation_reason: {
            type: "string",
            description: "Resumo curto do motivo da confirmação (ex.: 'Revise os 4 itens extraídos da fatura antes de gravar').",
          },
          actions: {
            type: "array",
            description: "Lista ordenada de ações a executar.",
            items: {
              type: "object",
              properties: {
                action: {
                  type: "string",
                  description:
                    "Um dos tipos: REGISTER_PRODUCT, UPDATE_PRODUCT, REGISTER_SALE, REGISTER_EXPENSE, REGISTER_INCOME, ADJUST_STOCK, REGISTER_DEBT, REGISTER_MY_DEBT, PAY_DEBT, PAY_MY_DEBT, UPDATE_TRANSACTION, DELETE_PRODUCT, DELETE_TRANSACTION, DELETE_DEBT, DELETE_MY_DEBT.",
                },
                label: {
                  type: "string",
                  description: "Descrição curta em português desta ação para exibir ao utilizador.",
                },
                data: {
                  type: "object",
                  description:
                    "Dados da ação conforme o tipo (ex.: product_name, quantity, unit_price, sale_price, purchase_price, client_name, creditor_name, amount, description, category, payment_method, due_date, split_payments).",
                },
              },
              required: ["action", "label", "data"],
            },
          },
        },
        required: ["actions"],
      },
    },
  ];
}

function normalizeText(value: unknown): string {
  return typeof value === "string"
    ? value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim()
    : "";
}

function toSafeLabel(actionType: string, data: Record<string, unknown>, fallback?: unknown): string {
  if (typeof fallback === "string" && fallback.trim()) return fallback.trim();
  const prod = String(data.product_name || data.productName || data.name || "");
  const client = String(data.client_name || data.clientName || data.customer || "");
  const creditor = String(data.creditor_name || data.creditorName || data.supplier || "");
  const desc = String(data.description || "");
  const amount = data.amount !== undefined ? `${data.amount}` : data.total !== undefined ? `${data.total}` : "";
  switch (actionType) {
    case "REGISTER_SALE":
      return `Venda: ${data.quantity || 1}x ${prod || "Produto"}${amount ? ` (${amount})` : ""}`;
    case "REGISTER_PRODUCT":
      return `Cadastrar produto: ${prod || "Novo produto"}`;
    case "UPDATE_PRODUCT":
    case "CORRECT_PRODUCT":
    case "EDIT_PRODUCT":
      return `Atualizar produto: ${prod || "Produto"}`;
    case "ADJUST_STOCK":
    case "UPDATE_STOCK":
      return `Ajustar estoque: ${prod || "Produto"} (${data.quantityToAdd ?? data.quantity ?? 0})`;
    case "REGISTER_EXPENSE":
      return `Despesa: ${desc || "Sem descrição"}${amount ? ` (${amount})` : ""}`;
    case "REGISTER_INCOME":
      return `Receita: ${desc || "Sem descrição"}${amount ? ` (${amount})` : ""}`;
    case "REGISTER_DEBT":
      return `Dívida de cliente: ${client || "Cliente"}${amount ? ` (${amount})` : ""}`;
    case "REGISTER_MY_DEBT":
      return `Conta a pagar: ${creditor || "Fornecedor"}${amount ? ` (${amount})` : ""}`;
    case "PAY_DEBT":
      return `Receber dívida: ${client || "Cliente"}${amount ? ` (${amount})` : ""}`;
    case "PAY_MY_DEBT":
      return `Pagar conta: ${creditor || "Fornecedor"}${amount ? ` (${amount})` : ""}`;
    case "UPDATE_TRANSACTION":
      return `Editar transação: ${desc || String(data.id || "")}`;
    case "DELETE_PRODUCT":
      return `Apagar produto: ${prod || String(data.id || "")}`;
    case "DELETE_TRANSACTION":
      return `Apagar transação: ${desc || String(data.id || "")}`;
    case "DELETE_DEBT":
      return `Apagar dívida de cliente: ${client || String(data.id || "")}`;
    case "DELETE_MY_DEBT":
      return `Apagar conta a pagar: ${creditor || String(data.id || "")}`;
    default:
      return actionType;
  }
}

export async function executeServerToolCall(params: {
  name: string;
  args: Record<string, unknown>;
  userId: string;
  supabase: SupabaseClient;
  stagedBundle: StagedActionsBundle;
  memoryUpdate: ToolMemoryUpdate;
  generatedSpreadsheets?: GeneratedSpreadsheetFile[];
}): Promise<Record<string, unknown>> {
  const { name, args, userId, supabase, stagedBundle, memoryUpdate, generatedSpreadsheets } = params;

  switch (name) {
    case "search_products": {
      const q = normalizeText(args.query);
      const cat = normalizeText(args.category);
      const lowOnly = Boolean(args.low_stock_only);
      const negMarginOnly = Boolean(args.negative_margin_only);
      const limit = Math.min(200, Math.max(1, Number(args.limit) || 50));

      const { data, error } = await fetchAllRangePages<{
        id: string;
        sku: string;
        name: string;
        category: string;
        quantity: number | string;
        min_quantity: number | string;
        purchase_price: number | string;
        sale_price: number | string;
        unit: string;
      }>(
        (from, to) =>
          supabase
            .from("products")
            .select("id, sku, name, category, quantity, min_quantity, purchase_price, sale_price, unit")
            .eq("user_id", userId)
            .order("name", { ascending: true })
            .order("id", { ascending: true })
            .range(from, to),
        { maxRows: 10000 }
      );

      if (error) {
        return { error: `Erro ao consultar produtos: ${error}` };
      }

      const rows = data.map((p) => {
        const purchase = Number(p.purchase_price) || 0;
        const sale = Number(p.sale_price) || 0;
        const qty = Number(p.quantity) || 0;
        const minQty = Number(p.min_quantity) || 0;
        const unitMargin = Number((sale - purchase).toFixed(2));
        const marginPct = sale > 0 ? Number(((unitMargin / sale) * 100).toFixed(1)) : 0;
        return {
          id: p.id,
          sku: p.sku,
          name: p.name,
          category: p.category,
          quantity: qty,
          minQuantity: minQty,
          purchasePrice: purchase,
          salePrice: sale,
          unit: p.unit,
          unitMargin,
          marginPct,
          isLowStock: qty <= minQty,
          hasNegativeOrZeroMargin: sale <= purchase,
        };
      });

      const filtered = rows.filter((p) => {
        if (q) {
          const hay = `${normalizeText(p.name)} ${normalizeText(p.sku)} ${normalizeText(p.category)}`;
          if (!hay.includes(q)) return false;
        }
        if (cat && !normalizeText(p.category).includes(cat)) return false;
        if (lowOnly && !p.isLowStock) return false;
        if (negMarginOnly && !p.hasNegativeOrZeroMargin) return false;
        return true;
      });

      return {
        totalCatalogCount: rows.length,
        matchedCount: filtered.length,
        products: filtered.slice(0, limit),
      };
    }

    case "query_transactions": {
      const startDate = typeof args.start_date === "string" ? args.start_date.trim().slice(0, 10) : "";
      const endDate = typeof args.end_date === "string" ? args.end_date.trim().slice(0, 10) : "";
      const txType = args.type === "income" || args.type === "expense" ? args.type : "all";
      const payFilter = normalizeText(args.payment_method);
      const catFilter = normalizeText(args.category);
      const search = normalizeText(args.search);
      const limit = Math.min(100, Math.max(1, Number(args.limit) || 30));

      const { data, error } = await fetchAllRangePages<{
        id: string;
        date: string;
        type: string;
        category: string;
        description: string;
        amount: number | string;
        payment_method: string;
        product_id: string | null;
        quantity: number | string | null;
      }>(
        (from, to) => {
          let qBuilder = supabase
            .from("transactions")
            .select("id, date, type, category, description, amount, payment_method, product_id, quantity")
            .eq("user_id", userId)
            .order("date", { ascending: false })
            .order("id", { ascending: false });
          if (txType !== "all") qBuilder = qBuilder.eq("type", txType);
          if (startDate) qBuilder = qBuilder.gte("date", startDate);
          if (endDate) qBuilder = qBuilder.lte("date", endDate);
          return qBuilder.range(from, to);
        },
        { maxRows: 10000 }
      );

      if (error) {
        return { error: `Erro ao consultar transações: ${error}` };
      }

      const filtered = data.filter((t) => {
        const dStr = String(t.date || "").slice(0, 10);
        if (startDate && dStr < startDate) return false;
        if (endDate && dStr > endDate) return false;
        if (txType !== "all" && t.type !== txType) return false;
        if (payFilter && !normalizeText(t.payment_method).includes(payFilter)) return false;
        if (catFilter && !normalizeText(t.category).includes(catFilter)) return false;
        if (search && !normalizeText(t.description).includes(search) && !normalizeText(t.category).includes(search)) {
          return false;
        }
        return true;
      });

      let totalIncome = 0;
      let totalExpense = 0;
      const byPaymentMethod: Record<string, number> = {};
      const byCategory: Record<string, number> = {};

      for (const t of filtered) {
        const amt = Number(t.amount) || 0;
        if (t.type === "income") totalIncome += amt;
        else totalExpense += amt;

        const pm = String(t.payment_method || "Outro");
        byPaymentMethod[pm] = Number(((byPaymentMethod[pm] || 0) + (t.type === "income" ? amt : -amt)).toFixed(2));

        const c = String(t.category || "Geral");
        byCategory[c] = Number(((byCategory[c] || 0) + amt).toFixed(2));
      }

      return {
        matchedCount: filtered.length,
        totalIncome: Number(totalIncome.toFixed(2)),
        totalExpense: Number(totalExpense.toFixed(2)),
        netBalance: Number((totalIncome - totalExpense).toFixed(2)),
        byPaymentMethod,
        byCategory,
        transactions: filtered.slice(0, limit).map((t) => ({
          id: t.id,
          date: t.date,
          type: t.type,
          category: t.category,
          description: t.description,
          amount: Number(t.amount) || 0,
          paymentMethod: t.payment_method,
          quantity: t.quantity ? Number(t.quantity) : undefined,
        })),
      };
    }

    case "query_debts": {
      const target = args.target === "client_debts" || args.target === "my_debts" ? args.target : "both";
      const status = args.status === "paid" || args.status === "all" ? args.status : "pending";
      const overdueOnly = Boolean(args.overdue_only);
      const searchName = normalizeText(args.search_name);
      const todayIso = new Date().toISOString().slice(0, 10);

      const response: Record<string, unknown> = { today: todayIso };

      if (target === "client_debts" || target === "both") {
        const { data, error } = await fetchAllRangePages<{
          id: string;
          client_name: string;
          phone: string | null;
          amount: number | string;
          description: string;
          date: string;
          due_date: string | null;
          status: string;
        }>(
          (from, to) =>
            supabase
              .from("debts")
              .select("id, client_name, phone, amount, description, date, due_date, status")
              .eq("user_id", userId)
              .order("created_at", { ascending: false })
              .order("id", { ascending: false })
              .range(from, to),
          { maxRows: 5000 }
        );

        if (error) {
          response.clientDebtsError = error;
        } else {
          const list = data
            .map((d) => ({
              id: d.id,
              clientName: d.client_name,
              phone: d.phone || "",
              amount: Number(d.amount) || 0,
              description: d.description,
              date: d.date,
              dueDate: d.due_date || null,
              status: d.status,
              isOverdue: Boolean(d.status === "pending" && d.due_date && String(d.due_date).slice(0, 10) < todayIso),
            }))
            .filter((d) => {
              if (status !== "all" && d.status !== status) return false;
              if (overdueOnly && !d.isOverdue) return false;
              if (searchName && !normalizeText(d.clientName).includes(searchName)) return false;
              return true;
            });
          response.clientDebts = list;
          response.clientDebtsTotal = Number(list.reduce((acc, d) => acc + d.amount, 0).toFixed(2));
        }
      }

      if (target === "my_debts" || target === "both") {
        const { data, error } = await fetchAllRangePages<{
          id: string;
          creditor_name: string;
          phone: string | null;
          amount: number | string;
          description: string;
          date: string;
          due_date: string | null;
          status: string;
        }>(
          (from, to) =>
            supabase
              .from("my_debts")
              .select("id, creditor_name, phone, amount, description, date, due_date, status")
              .eq("user_id", userId)
              .order("created_at", { ascending: false })
              .order("id", { ascending: false })
              .range(from, to),
          { maxRows: 5000 }
        );

        if (error) {
          response.myDebtsError = error;
        } else {
          const list = data
            .map((d) => ({
              id: d.id,
              creditorName: d.creditor_name,
              phone: d.phone || "",
              amount: Number(d.amount) || 0,
              description: d.description,
              date: d.date,
              dueDate: d.due_date || null,
              status: d.status,
              isOverdue: Boolean(d.status === "pending" && d.due_date && String(d.due_date).slice(0, 10) < todayIso),
            }))
            .filter((d) => {
              if (status !== "all" && d.status !== status) return false;
              if (overdueOnly && !d.isOverdue) return false;
              if (searchName && !normalizeText(d.creditorName).includes(searchName)) return false;
              return true;
            });
          response.myDebts = list;
          response.myDebtsTotal = Number(list.reduce((acc, d) => acc + d.amount, 0).toFixed(2));
        }
      }

      return response;
    }

    case "get_business_alerts": {
      const includeDeadStock = args.include_dead_stock !== false;
      const todayIso = new Date().toISOString().slice(0, 10);
      const thirtyDaysAgoIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

      const [prodRes, txRes, debtsRes, myDebtsRes] = await Promise.all([
        fetchAllRangePages<{
          id: string;
          name: string;
          quantity: number | string;
          min_quantity: number | string;
          purchase_price: number | string;
          sale_price: number | string;
          unit: string;
        }>(
          (from, to) =>
            supabase
              .from("products")
              .select("id, name, quantity, min_quantity, purchase_price, sale_price, unit")
              .eq("user_id", userId)
              .order("id", { ascending: true })
              .range(from, to),
          { maxRows: 10000 }
        ),
        fetchAllRangePages<{
          id: string;
          date: string;
          type: string;
          product_id: string | null;
          quantity: number | string | null;
          amount: number | string;
        }>(
          (from, to) =>
            supabase
              .from("transactions")
              .select("id, date, type, product_id, quantity, amount")
              .eq("user_id", userId)
              .gte("date", thirtyDaysAgoIso)
              .order("date", { ascending: false })
              .order("id", { ascending: false })
              .range(from, to),
          { maxRows: 10000 }
        ),
        fetchAllRangePages<{
          id: string;
          client_name: string;
          amount: number | string;
          due_date: string | null;
          status: string;
        }>(
          (from, to) =>
            supabase
              .from("debts")
              .select("id, client_name, amount, due_date, status")
              .eq("user_id", userId)
              .eq("status", "pending")
              .order("id", { ascending: true })
              .range(from, to),
          { maxRows: 5000 }
        ),
        fetchAllRangePages<{
          id: string;
          creditor_name: string;
          amount: number | string;
          due_date: string | null;
          status: string;
        }>(
          (from, to) =>
            supabase
              .from("my_debts")
              .select("id, creditor_name, amount, due_date, status")
              .eq("user_id", userId)
              .eq("status", "pending")
              .order("id", { ascending: true })
              .range(from, to),
          { maxRows: 5000 }
        ),
      ]);

      const products = prodRes.data;
      const recentTx = txRes.data;
      const pendingDebts = debtsRes.data;
      const pendingMyDebts = myDebtsRes.data;

      const outOfStock = products.filter((p) => Number(p.quantity) <= 0).map((p) => p.name);
      const lowStock = products
        .filter((p) => Number(p.quantity) > 0 && Number(p.quantity) <= Number(p.min_quantity))
        .map((p) => ({ name: p.name, quantity: Number(p.quantity), minQuantity: Number(p.min_quantity) }));
      const negativeOrZeroMargin = products
        .filter((p) => Number(p.sale_price) <= Number(p.purchase_price))
        .map((p) => ({
          name: p.name,
          purchasePrice: Number(p.purchase_price),
          salePrice: Number(p.sale_price),
        }));

      const soldProductIds30d = new Set(
        recentTx.filter((t) => t.type === "income" && t.product_id).map((t) => String(t.product_id))
      );
      const deadStock = includeDeadStock
        ? products
            .filter((p) => Number(p.quantity) > 0 && !soldProductIds30d.has(String(p.id)))
            .slice(0, 20)
            .map((p) => ({ name: p.name, quantity: Number(p.quantity), tiedCapital: Number(p.quantity) * Number(p.purchase_price) }))
        : [];

      const overdueClientDebts = pendingDebts
        .filter((d) => d.due_date && String(d.due_date).slice(0, 10) < todayIso)
        .map((d) => ({ clientName: d.client_name, amount: Number(d.amount), dueDate: d.due_date }));

      const overdueMyDebts = pendingMyDebts
        .filter((d) => d.due_date && String(d.due_date).slice(0, 10) < todayIso)
        .map((d) => ({ creditorName: d.creditor_name, amount: Number(d.amount), dueDate: d.due_date }));

      return {
        today: todayIso,
        totalProducts: products.length,
        outOfStock,
        lowStock,
        negativeOrZeroMargin,
        deadStock30Days: deadStock,
        overdueClientDebts,
        overdueMyDebts,
        totalPendingToReceive: Number(pendingDebts.reduce((s, d) => s + Number(d.amount || 0), 0).toFixed(2)),
        totalPendingToPay: Number(pendingMyDebts.reduce((s, d) => s + Number(d.amount || 0), 0).toFixed(2)),
      };
    }

    case "fetch_external_spreadsheet": {
      const url = typeof args.url === "string" ? args.url.trim() : "";
      if (!url) {
        return { error: "Informe o link completo da planilha externa." };
      }
      try {
        const parsed = await fetchAndParseExternalSpreadsheet(url);
        return {
          success: true,
          sourceName: parsed.sourceName,
          totalRows: parsed.totalRows,
          sheets: parsed.sheets.map((s) => ({
            name: s.name,
            headers: s.headers,
            totalRows: s.totalRows,
            truncated: s.truncated,
            rows: s.rows.slice(0, 80),
          })),
        };
      } catch (err) {
        return {
          success: false,
          error: err instanceof Error ? err.message : "Não foi possível ler a planilha externa.",
        };
      }
    }

    case "generate_spreadsheet_export": {
      const source = typeof args.source === "string" ? args.source.trim().toLowerCase() : "products";
      const title =
        typeof args.title === "string" && args.title.trim()
          ? args.title.trim().slice(0, 100)
          : "Planilha de Gestão";
      const rawFileName =
        typeof args.file_name === "string" && args.file_name.trim()
          ? args.file_name.trim()
          : title;
      const safeFileSlug =
        rawFileName
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/[^a-z0-9_-]+/g, "_")
          .replace(/^_+|_+$/g, "")
          .slice(0, 60) || "planilha_negocio";
      const fileName = `${safeFileSlug}.xlsx`;

      const startDate = typeof args.start_date === "string" ? args.start_date.slice(0, 10) : "";
      const endDate = typeof args.end_date === "string" ? args.end_date.slice(0, 10) : "";

      let sheetName = "Dados";
      let headers: string[] = [];
      let rows: Array<Array<string | number>> = [];

      if (source === "products") {
        sheetName = "Produtos";
        headers = [
          "SKU",
          "Produto",
          "Categoria",
          "Estoque Atual",
          "Estoque Mínimo",
          "Unidade",
          "Preço de Custo",
          "Preço de Venda",
          "Lucro Unitário",
          "Valor Total (Venda)",
        ];
        const { data, error } = await fetchAllRangePages<{
          id: string;
          sku: string;
          name: string;
          category: string;
          quantity: number | string;
          min_quantity: number | string;
          unit: string;
          purchase_price: number | string;
          sale_price: number | string;
        }>(
          (from, to) =>
            supabase
              .from("products")
              .select("id, sku, name, category, quantity, min_quantity, unit, purchase_price, sale_price")
              .eq("user_id", userId)
              .order("name", { ascending: true })
              .order("id", { ascending: true })
              .range(from, to),
          { maxRows: 5000 }
        );
        if (error) return { success: false, error };
        rows = data.map((p) => {
          const qty = Number(p.quantity) || 0;
          const buy = Number(p.purchase_price) || 0;
          const sell = Number(p.sale_price) || 0;
          return [
            String(p.sku || ""),
            String(p.name || ""),
            String(p.category || "Geral"),
            qty,
            Number(p.min_quantity) || 0,
            String(p.unit || "un"),
            Number(buy.toFixed(2)),
            Number(sell.toFixed(2)),
            Number((sell - buy).toFixed(2)),
            Number((qty * sell).toFixed(2)),
          ];
        });
      } else if (source === "sales" || source === "expenses" || source === "cashflow") {
        sheetName = source === "sales" ? "Vendas" : source === "expenses" ? "Despesas" : "Fluxo de Caixa";
        headers = ["Data", "Tipo", "Categoria", "Descrição", "Quantidade", "Pagamento", "Valor"];
        const { data, error } = await fetchAllRangePages<{
          id: string;
          date: string;
          type: string;
          category: string;
          description: string;
          quantity: number | string | null;
          payment_method: string;
          amount: number | string;
        }>(
          (from, to) => {
            let q = supabase
              .from("transactions")
              .select("id, date, type, category, description, quantity, payment_method, amount")
              .eq("user_id", userId)
              .order("date", { ascending: false })
              .order("id", { ascending: false });
            if (source === "sales") q = q.eq("type", "income");
            if (source === "expenses") q = q.eq("type", "expense");
            if (startDate) q = q.gte("date", startDate);
            if (endDate) q = q.lte("date", endDate);
            return q.range(from, to);
          },
          { maxRows: 5000 }
        );
        if (error) return { success: false, error };
        rows = data.map((t) => [
          String(t.date || "").slice(0, 10),
          t.type === "income" ? "Entrada" : "Despesa",
          String(t.category || "Geral"),
          String(t.description || ""),
          t.quantity !== null && t.quantity !== undefined ? Number(t.quantity) : "",
          String(t.payment_method || "Numerário"),
          Number((Number(t.amount) || 0).toFixed(2)),
        ]);
      } else if (source === "client_debts") {
        sheetName = "Dívidas a Receber";
        headers = ["Cliente", "Telefone", "Descrição", "Valor", "Estado", "Data", "Vencimento"];
        const { data, error } = await fetchAllRangePages<{
          id: string;
          client_name: string;
          phone: string | null;
          description: string;
          amount: number | string;
          status: string;
          date: string;
          due_date: string | null;
        }>(
          (from, to) =>
            supabase
              .from("debts")
              .select("id, client_name, phone, description, amount, status, date, due_date")
              .eq("user_id", userId)
              .order("date", { ascending: false })
              .order("id", { ascending: false })
              .range(from, to),
          { maxRows: 5000 }
        );
        if (error) return { success: false, error };
        rows = data.map((d) => [
          String(d.client_name || ""),
          String(d.phone || ""),
          String(d.description || ""),
          Number((Number(d.amount) || 0).toFixed(2)),
          d.status === "paid" ? "Pago" : "Pendente",
          String(d.date || "").slice(0, 10),
          String(d.due_date || "").slice(0, 10),
        ]);
      } else if (source === "my_debts") {
        sheetName = "Contas a Pagar";
        headers = ["Fornecedor", "Telefone", "Descrição", "Valor", "Estado", "Data", "Vencimento"];
        const { data, error } = await fetchAllRangePages<{
          id: string;
          creditor_name: string;
          phone: string | null;
          description: string;
          amount: number | string;
          status: string;
          date: string;
          due_date: string | null;
        }>(
          (from, to) =>
            supabase
              .from("my_debts")
              .select("id, creditor_name, phone, description, amount, status, date, due_date")
              .eq("user_id", userId)
              .order("date", { ascending: false })
              .order("id", { ascending: false })
              .range(from, to),
          { maxRows: 5000 }
        );
        if (error) return { success: false, error };
        rows = data.map((d) => [
          String(d.creditor_name || ""),
          String(d.phone || ""),
          String(d.description || ""),
          Number((Number(d.amount) || 0).toFixed(2)),
          d.status === "paid" ? "Pago" : "Pendente",
          String(d.date || "").slice(0, 10),
          String(d.due_date || "").slice(0, 10),
        ]);
      } else {
        sheetName = "Personalizada";
        headers = Array.isArray(args.custom_headers)
          ? args.custom_headers.map((h) => String(h).slice(0, 60)).slice(0, 20)
          : ["Item", "Descrição", "Valor"];
        const rawCustomRows = Array.isArray(args.custom_rows) ? args.custom_rows : [];
        rows = rawCustomRows
          .filter((r): r is unknown[] => Array.isArray(r))
          .slice(0, 250)
          .map((r) =>
            headers.map((_, idx) => {
              const cell = r[idx];
              if (typeof cell === "number" && Number.isFinite(cell)) return Number(cell.toFixed(2));
              return String(cell ?? "").slice(0, 160);
            })
          );
      }

      const sheetObj: GeneratedSpreadsheetFile = {
        id: `gen-sheet-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        fileName,
        sheetName,
        headers,
        rows,
        summary: `${rows.length} linha(s) · ${headers.length} coluna(s)`,
      };

      generatedSpreadsheets?.push(sheetObj);

      return {
        success: true,
        title: sheetObj.title,
        fileName: sheetObj.fileName,
        rowCount: rows.length,
        columnCount: headers.length,
        note: "O cartão para descarregar em Excel (.xlsx) e CSV já foi anexado à resposta.",
      };
    }

    case "update_long_term_memory": {
      const prefs = Array.isArray(args.preferences) ? args.preferences.map(String).filter(Boolean).slice(0, 10) : [];
      const facts = Array.isArray(args.new_facts) ? args.new_facts.map(String).filter(Boolean).slice(0, 10) : [];
      const goals = Array.isArray(args.goals) ? args.goals.map(String).filter(Boolean).slice(0, 10) : [];

      if (prefs.length > 0) {
        memoryUpdate.preferences = Array.from(new Set([...(memoryUpdate.preferences || []), ...prefs]));
      }
      if (facts.length > 0) {
        memoryUpdate.newFacts = Array.from(new Set([...(memoryUpdate.newFacts || []), ...facts]));
      }
      if (goals.length > 0) {
        memoryUpdate.goals = Array.from(new Set([...(memoryUpdate.goals || []), ...goals]));
      }

      const { data: existing } = await supabase
        .from("ai_long_term_memory")
        .select("preferences, key_facts, goals")
        .eq("user_id", userId)
        .maybeSingle();

      const mergedPrefs = Array.from(
        new Set([...(Array.isArray(existing?.preferences) ? existing.preferences.map(String) : []), ...prefs])
      ).slice(0, 30);
      const mergedFacts = Array.from(
        new Set([...(Array.isArray(existing?.key_facts) ? existing.key_facts.map(String) : []), ...facts])
      ).slice(0, 40);
      const mergedGoals = Array.from(
        new Set([...(Array.isArray(existing?.goals) ? existing.goals.map(String) : []), ...goals])
      ).slice(0, 20);

      const { error } = await supabase.from("ai_long_term_memory").upsert(
        {
          user_id: userId,
          preferences: mergedPrefs,
          key_facts: mergedFacts,
          goals: mergedGoals,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      );

      if (error) {
        return { saved: false, error: error.message };
      }

      return { saved: true, mergedPrefsCount: mergedPrefs.length, mergedFactsCount: mergedFacts.length, mergedGoalsCount: mergedGoals.length };
    }

    case "propose_business_actions": {
      const rawActions = Array.isArray(args.actions) ? args.actions : [];
      const normalized: StagedAIAction[] = [];

      for (let i = 0; i < rawActions.length; i++) {
        const entry = rawActions[i];
        if (!entry || typeof entry !== "object") continue;
        const item = entry as Record<string, unknown>;
        const actionType = String(item.action || "").toUpperCase().trim();
        if (!actionType) continue;
        const data =
          item.data && typeof item.data === "object" && !Array.isArray(item.data)
            ? (item.data as Record<string, unknown>)
            : {};
        normalized.push({
          id: `act-${Date.now()}-${i}`,
          action: actionType,
          label: toSafeLabel(actionType, data, item.label),
          destructive: DESTRUCTIVE_ACTIONS.has(actionType),
          data,
        });
      }

      stagedBundle.actions.push(...normalized);

      const hasConfirmAction = stagedBundle.actions.some((a) => CONFIRM_REQUIRED_ACTIONS.has(a.action));
      const isBatch = stagedBundle.actions.length > 1;
      stagedBundle.requiresConfirmation = Boolean(
        args.requires_confirmation || hasConfirmAction || isBatch
      );

      if (typeof args.confirmation_reason === "string" && args.confirmation_reason.trim()) {
        stagedBundle.confirmationReason = args.confirmation_reason.trim();
      } else if (stagedBundle.requiresConfirmation) {
        if (stagedBundle.actions.some((a) => DESTRUCTIVE_ACTIONS.has(a.action))) {
          stagedBundle.confirmationReason = "Esta operação apaga registros de forma permanente. Confirme antes de prosseguir.";
        } else if (isBatch) {
          stagedBundle.confirmationReason = `Foram preparadas ${stagedBundle.actions.length} ações. Revise e confirme o que deseja registar.`;
        } else {
          stagedBundle.confirmationReason = "Confirme os novos dados antes de gravar a alteração.";
        }
      }

      return {
        staged: true,
        count: normalized.length,
        requiresConfirmation: stagedBundle.requiresConfirmation,
        confirmationReason: stagedBundle.confirmationReason,
      };
    }

    default:
      return { error: `Ferramenta desconhecida: ${name}` };
  }
}
