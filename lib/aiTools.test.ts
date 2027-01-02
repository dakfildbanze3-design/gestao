import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import { NextRequest } from 'next/server';
import { executeServerToolCall, type StagedActionsBundle, type ToolMemoryUpdate } from './aiTools';
import { verifyAuthenticatedRequest } from './serverAuth';

type TableName = 'products' | 'transactions' | 'debts' | 'my_debts' | 'ai_reports' | 'ai_long_term_memory';

interface MockDataset {
  products: Array<Record<string, unknown>>;
  transactions: Array<Record<string, unknown>>;
  debts: Array<Record<string, unknown>>;
  my_debts: Array<Record<string, unknown>>;
  ai_reports: Array<Record<string, unknown>>;
  ai_long_term_memory: Array<Record<string, unknown>>;
}

/**
 * Simulates user-scoped Supabase with strict Row Level Security (`user_id = scopedUserId`).
 * Both `.eq('user_id', ...)` AND RLS boundary filter ensure tenant isolation.
 */
function createTenantScopedMockSupabase(scopedUserId: string, db: MockDataset): SupabaseClient {
  const buildQuery = (table: TableName) => {
    const filters: Array<(row: Record<string, unknown>) => boolean> = [
      (row) => row.user_id === scopedUserId,
    ];
    let rangeStart = 0;
    let rangeEnd = 9999;
    let limitCount: number | null = null;
    const orderCols: Array<{ col: string; ascending: boolean }> = [];

    const executeSelect = () => {
      const source = [...(db[table] || [])];
      const filtered = source.filter((r) => filters.every((fn) => fn(r)));
      if (orderCols.length > 0) {
        filtered.sort((a, b) => {
          for (const ord of orderCols) {
            const va = String(a[ord.col] ?? '');
            const vb = String(b[ord.col] ?? '');
            if (va < vb) return ord.ascending ? -1 : 1;
            if (va > vb) return ord.ascending ? 1 : -1;
          }
          return 0;
        });
      }
      const sliced = filtered.slice(rangeStart, rangeEnd + 1);
      return limitCount !== null ? sliced.slice(0, limitCount) : sliced;
    };

    const chain = {
      select: () => chain,
      eq: (col: string, val: unknown) => {
        filters.push((row) => row[col] === val);
        return chain;
      },
      gte: (col: string, val: unknown) => {
        filters.push((row) => String(row[col] ?? '') >= String(val));
        return chain;
      },
      lte: (col: string, val: unknown) => {
        filters.push((row) => String(row[col] ?? '') <= String(val));
        return chain;
      },
      order: (col: string, opts?: { ascending?: boolean }) => {
        orderCols.push({ col, ascending: opts?.ascending !== false });
        return chain;
      },
      range: (from: number, to: number) => {
        rangeStart = from;
        rangeEnd = to;
        return chain;
      },
      limit: (n: number) => {
        limitCount = n;
        return chain;
      },
      maybeSingle: async () => {
        const rows = executeSelect();
        return { data: rows[0] ?? null, error: null };
      },
      upsert: async () => ({ data: null, error: null }),
      then: (
        onFulfilled?: (val: { data: Array<Record<string, unknown>>; error: null }) => unknown,
        onRejected?: (err: unknown) => unknown
      ) => Promise.resolve({ data: executeSelect(), error: null }).then(onFulfilled, onRejected),
    };
    return chain;
  };

  return {
    from: (table: string) => buildQuery(table as TableName),
  } as unknown as SupabaseClient;
}

const todayIso = new Date().toISOString().slice(0, 10);
const currentMonthPrefix = todayIso.slice(0, 7);

const MULTI_TENANT_DB: MockDataset = {
  products: [
    {
      id: 'prod-a1',
      user_id: 'empresa-a',
      sku: 'ARR-25',
      name: 'Arroz 25kg',
      category: 'Mercearia',
      quantity: 12,
      min_quantity: 5,
      purchase_price: 900,
      sale_price: 1250,
      unit: 'saco',
    },
    {
      id: 'prod-a2',
      user_id: 'empresa-a',
      sku: 'OLE-5L',
      name: 'Óleo 5L',
      category: 'Mercearia',
      quantity: 2,
      min_quantity: 6,
      purchase_price: 450,
      sale_price: 620,
      unit: 'bidão',
    },
    {
      id: 'prod-b1',
      user_id: 'empresa-b',
      sku: 'SEC-99',
      name: 'Produto Confidencial Empresa B',
      category: 'Eletrónica',
      quantity: 50,
      min_quantity: 5,
      purchase_price: 10000,
      sale_price: 15000,
      unit: 'un',
    },
  ],
  transactions: [
    {
      id: 'tx-a1',
      user_id: 'empresa-a',
      date: `${currentMonthPrefix}-05`,
      type: 'income',
      category: 'Vendas',
      description: 'Venda Arroz 25kg',
      amount: 5000,
      payment_method: 'M-Pesa',
      product_id: 'prod-a1',
      quantity: 4,
    },
    {
      id: 'tx-a2',
      user_id: 'empresa-a',
      date: `${currentMonthPrefix}-06`,
      type: 'expense',
      category: 'Energia',
      description: 'Pagamento Credelec Loja',
      amount: 1200,
      payment_method: 'Numerário',
      product_id: null,
      quantity: null,
    },
    {
      id: 'tx-b1',
      user_id: 'empresa-b',
      date: `${currentMonthPrefix}-05`,
      type: 'income',
      category: 'Vendas',
      description: 'Venda Confidencial B',
      amount: 999000,
      payment_method: 'Transferência Bancária',
      product_id: 'prod-b1',
      quantity: 10,
    },
  ],
  debts: [
    {
      id: 'debt-a1',
      user_id: 'empresa-a',
      client_name: 'Restaurante Sol',
      phone: '841112222',
      amount: 1800,
      description: 'Fornecimento semanal',
      date: `${currentMonthPrefix}-01`,
      due_date: '2025-01-01',
      status: 'pending',
    },
    {
      id: 'debt-b1',
      user_id: 'empresa-b',
      client_name: 'Cliente Secreto B',
      phone: '820000000',
      amount: 75000,
      description: 'Contrato B',
      date: `${currentMonthPrefix}-01`,
      due_date: '2025-01-01',
      status: 'pending',
    },
  ],
  my_debts: [
    {
      id: 'mdebt-a1',
      user_id: 'empresa-a',
      creditor_name: 'Distribuidora Maputo Sul',
      phone: '849998888',
      amount: 3200,
      description: 'Compra de arroz',
      date: `${currentMonthPrefix}-02`,
      due_date: `${currentMonthPrefix}-28`,
      status: 'pending',
    },
  ],
  ai_reports: [
    {
      id: 'rep-a1',
      user_id: 'empresa-a',
      title: 'Relatório Mensal A',
      period: currentMonthPrefix,
      summary: 'Receita estável em mercearia.',
      created_at: new Date().toISOString(),
    },
    {
      id: 'rep-b1',
      user_id: 'empresa-b',
      title: 'Relatório Confidencial B',
      period: currentMonthPrefix,
      summary: 'Dados secretos B',
      created_at: new Date().toISOString(),
    },
  ],
  ai_long_term_memory: [],
};

describe('aiTools internal business data & Zero-Trust security', () => {
  it('queries real sales and real expenses accurately for the authenticated company', async () => {
    const supabaseA = createTenantScopedMockSupabase('empresa-a', MULTI_TENANT_DB);
    const stagedBundle: StagedActionsBundle = { actions: [], requiresConfirmation: false };
    const memoryUpdate: ToolMemoryUpdate = {};

    const perf = await executeServerToolCall({
      name: 'get_business_performance',
      args: { period: 'month', start_date: `${currentMonthPrefix}-01`, end_date: `${currentMonthPrefix}-28` },
      userId: 'empresa-a',
      supabase: supabaseA,
      stagedBundle,
      memoryUpdate,
    });

    assert.equal(perf.totalRevenue, 5000);
    assert.equal(perf.totalExpenses, 1200);
    assert.equal(perf.netCashProfit, 3800);
    assert.equal((perf.topSellingProducts as Array<{ name: string }>)[0].name, 'Arroz 25kg');
    assert.equal((perf.topExpenseCategories as Array<{ category: string; total: number }>)[0].category, 'Energia');
    assert.equal((perf.topExpenseCategories as Array<{ total: number }>)[0].total, 1200);
    assert.equal((perf.inventorySummary as { lowStockCount: number }).lowStockCount, 1);
    assert.equal((perf.recentReports as Array<{ title: string }>).length, 1);
    assert.equal((perf.recentReports as Array<{ title: string }>)[0].title, 'Relatório Mensal A');
  });

  it('prevents cross-tenant data access between different companies', async () => {
    const supabaseA = createTenantScopedMockSupabase('empresa-a', MULTI_TENANT_DB);
    const stagedBundle: StagedActionsBundle = { actions: [], requiresConfirmation: false };
    const memoryUpdate: ToolMemoryUpdate = {};

    const prodSearch = await executeServerToolCall({
      name: 'search_products',
      args: { query: 'Confidencial' },
      userId: 'empresa-a',
      supabase: supabaseA,
      stagedBundle,
      memoryUpdate,
    });
    assert.equal(prodSearch.matchedCount, 0);
    assert.equal((prodSearch.products as unknown[]).length, 0);

    const txQuery = await executeServerToolCall({
      name: 'query_transactions',
      args: { type: 'all' },
      userId: 'empresa-a',
      supabase: supabaseA,
      stagedBundle,
      memoryUpdate,
    });
    assert.equal(txQuery.totalIncome, 5000);
    assert.equal(txQuery.matchedCount, 2);

    const debtQuery = await executeServerToolCall({
      name: 'query_debts',
      args: { target: 'both', status: 'all' },
      userId: 'empresa-a',
      supabase: supabaseA,
      stagedBundle,
      memoryUpdate,
    });
    assert.equal((debtQuery.clientDebts as Array<{ clientName: string }>).length, 1);
    assert.equal((debtQuery.clientDebts as Array<{ clientName: string }>)[0].clientName, 'Restaurante Sol');
  });

  it('requires explicit user confirmation before any DB mutation, especially after web search', async () => {
    const supabaseA = createTenantScopedMockSupabase('empresa-a', MULTI_TENANT_DB);
    const stagedBundle: StagedActionsBundle = { actions: [], requiresConfirmation: false };
    const memoryUpdate: ToolMemoryUpdate = {};

    const res = await executeServerToolCall({
      name: 'propose_business_actions',
      args: {
        requires_confirmation: false, // Even if model attempts false, server enforces true
        actions: [
          {
            action: 'REGISTER_EXPENSE',
            label: 'Despesa teste',
            data: { description: 'Compra externa', amount: 150, category: 'Compras' },
          },
        ],
      },
      userId: 'empresa-a',
      supabase: supabaseA,
      stagedBundle,
      memoryUpdate,
      usedWebSearch: true,
    });

    assert.equal(res.staged, true);
    assert.equal(res.requiresConfirmation, true);
    assert.match(String(res.confirmationReason || ''), /Conteúdo externo da Web/);
  });

  it('rejects unauthenticated requests (401) in verifyAuthenticatedRequest', async () => {
    const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const prevKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example-test.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-test-key';

    try {
      const req = new NextRequest('http://localhost:3000/api/chat', { method: 'POST' });
      const auth = await verifyAuthenticatedRequest(req);
      assert.equal(auth.user, null);
      assert.equal(auth.supabase, null);
      assert.equal(auth.status, 401);
    } finally {
      if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
      if (prevKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevKey;
    }
  });
});
