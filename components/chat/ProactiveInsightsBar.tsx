'use client';

import React, { useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, ArrowRight } from 'lucide-react';
import type { Product, Transaction, Debt, MyDebt } from '@/types/business';

interface ProactiveInsightsBarProps {
  products: Product[];
  transactions: Transaction[];
  debts: Debt[];
  myDebts: MyDebt[];
  isDarkMode: boolean;
  hasMessages?: boolean;
  onSelectPrompt: (prompt: string) => void;
}

export const ProactiveInsightsBar: React.FC<ProactiveInsightsBarProps> = ({
  products,
  transactions,
  debts,
  myDebts,
  isDarkMode,
  hasMessages = false,
  onSelectPrompt,
}) => {
  const [manualExpanded, setManualExpanded] = useState<boolean | null>(null);
  const collapsed = manualExpanded !== null ? !manualExpanded : hasMessages;

  const insights = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const thirtyDaysAgoIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const lowStockCount = products.filter((p) => p.quantity <= p.minQuantity).length;
    const negativeMarginCount = products.filter(
      (p) => p.salePrice <= p.purchasePrice && (p.salePrice > 0 || p.purchasePrice > 0)
    ).length;

    const recentSoldIds = new Set(
      transactions
        .filter((t) => t.type === 'income' && t.productId && String(t.date).slice(0, 10) >= thirtyDaysAgoIso)
        .map((t) => t.productId)
    );
    const deadStockCount = products.filter((p) => p.quantity > 0 && !recentSoldIds.has(p.id)).length;

    const overdueClientCount = debts.filter(
      (d) => d.status === 'pending' && d.dueDate && String(d.dueDate).slice(0, 10) < todayIso
    ).length;
    const overdueMyDebtCount = myDebts.filter(
      (d) => d.status === 'pending' && d.dueDate && String(d.dueDate).slice(0, 10) < todayIso
    ).length;

    const items: Array<{ id: string; label: string; prompt: string; tone: 'rose' | 'amber' | 'sky' }> = [];

    if (negativeMarginCount > 0) {
      items.push({
        id: 'neg-margin',
        label: `${negativeMarginCount} produto(s) sem margem`,
        prompt: 'Quais produtos têm preço de venda menor ou igual ao custo e o que devo ajustar?',
        tone: 'rose',
      });
    }
    if (overdueClientCount > 0 || overdueMyDebtCount > 0) {
      items.push({
        id: 'overdue-debts',
        label: `${overdueClientCount + overdueMyDebtCount} dívida(s) vencida(s)`,
        prompt: 'Mostre todas as dívidas vencidas a receber e contas a pagar com prioridade.',
        tone: 'rose',
      });
    }
    if (lowStockCount > 0) {
      items.push({
        id: 'low-stock',
        label: `${lowStockCount} com estoque baixo`,
        prompt: 'Analise os itens com estoque baixo e sugira um plano de reposição.',
        tone: 'amber',
      });
    }
    if (deadStockCount > 0 && products.length > 0) {
      items.push({
        id: 'dead-stock',
        label: `${deadStockCount} parado(s) há 30d`,
        prompt: 'Quais produtos estão parados há 30 dias e como posso girar esse estoque?',
        tone: 'sky',
      });
    }

    return items;
  }, [products, transactions, debts, myDebts]);

  if (insights.length === 0) return null;

  return (
    <div className="max-w-3xl mx-auto w-full px-3 sm:px-6 pt-1 shrink-0">
      <div
        className={`rounded-xl border px-3 py-1.5 text-xs transition-colors ${
          isDarkMode
            ? 'bg-[#2a2a2a]/60 border-white/10 text-zinc-200'
            : 'bg-zinc-50 border-zinc-200/80 text-zinc-700'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setManualExpanded(collapsed)}
            className="flex items-center gap-2 font-medium text-left min-w-0 flex-1 py-0.5 focus-visible:outline-none"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span className="truncate">
              Alertas do negócio <span className="text-zinc-400 tabular-nums">· {insights.length}</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => setManualExpanded(collapsed)}
            className="p-1 text-zinc-400 hover:text-zinc-800 dark:hover:text-white transition-colors shrink-0 focus-visible:outline-none"
            title={collapsed ? 'Expandir alertas' : 'Recolher alertas'}
            aria-label={collapsed ? 'Expandir alertas' : 'Recolher alertas'}
          >
            {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        </div>

        {!collapsed && (
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pt-1.5 pb-0.5">
            {insights.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectPrompt(item.prompt)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-medium text-xs transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none ${
                  item.tone === 'rose'
                    ? 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 dark:border-rose-800/70 dark:text-rose-200'
                    : item.tone === 'amber'
                      ? 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-800 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 dark:border-amber-800/70 dark:text-amber-200'
                      : 'bg-white hover:bg-zinc-100 border-zinc-200 text-zinc-800 dark:bg-white/5 dark:hover:bg-white/10 dark:border-white/10 dark:text-zinc-200'
                }`}
              >
                <span>{item.label}</span>
                <ArrowRight className="w-3 h-3 opacity-60 shrink-0" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
