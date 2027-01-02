'use client';

import React, { useEffect, useState } from 'react';
import { supabaseService } from '@/lib/supabaseService';
import { AiReportRecord, Debt, MyDebt, Product, Transaction } from '@/types/business';
import { formatMZN, generateId, getCurrencySymbol } from '@/lib/utils';
import {
  FileText,
  Printer,
  Sparkles,
  Calendar,
  Loader2,
  ArrowLeft,
  History,
  Trash2,
  MessageSquare,
  TrendingUp,
} from 'lucide-react';

interface ReportsViewProps {
  products: Product[];
  transactions: Transaction[];
  debts?: Debt[];
  myDebts?: MyDebt[];
  storeName?: string;
  currency?: string;
  taxRate?: number;
  onBackToDashboard?: () => void;
  onOpenChatWithPrompt?: (prompt: string) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  products,
  transactions,
  debts = [],
  myDebts = [],
  storeName = 'Gestão de Negócio',
  currency,
  taxRate = 0,
  onBackToDashboard,
  onOpenChatWithPrompt,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>(() => new Date().toISOString().slice(0, 7));
  const [savedReports, setSavedReports] = useState<AiReportRecord[]>([]);
  const [aiReport, setAiReport] = useState<string | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    if (supabaseService.isReady()) {
      supabaseService.fetchAiReports().then((reports) => {
        if (reports) {
          setSavedReports(reports);
        }
      });
    }
  }, []);

  useEffect(() => {
    const matching = savedReports.find((r) => r.monthKey === selectedMonth);
    setAiReport(matching ? matching.reportText : null);
    setAiError(null);
  }, [selectedMonth, savedReports]);

  const months = Array.from(
    new Set([
      ...transactions.map((t) => t.date.slice(0, 7)),
      ...savedReports.map((r) => r.monthKey),
    ])
  ).sort((a, b) => b.localeCompare(a));

  if (!months.includes(selectedMonth)) {
    months.unshift(selectedMonth);
  }

  const monthTransactions = transactions.filter((t) => t.date.startsWith(selectedMonth));

  const totalIncome = monthTransactions
    .filter((t) => t.type === 'income')
    .reduce((acc, t) => acc + t.amount, 0);

  const totalExpense = monthTransactions
    .filter((t) => t.type === 'expense')
    .reduce((acc, t) => acc + t.amount, 0);

  const netProfit = totalIncome - totalExpense;
  const profitMargin = totalIncome > 0 ? (netProfit / totalIncome) * 100 : 0;
  const estimatedTax = taxRate > 0 ? totalIncome * (taxRate / 100) : 0;

  // Previous month calculation for comparison
  const getPreviousMonthKey = (mStr: string) => {
    const [y, m] = mStr.split('-').map(Number);
    const prevDate = new Date(y, m - 2, 1);
    return `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
  };
  const previousMonthKey = getPreviousMonthKey(selectedMonth);
  const prevTransactions = transactions.filter((t) => t.date.startsWith(previousMonthKey));
  const prevIncome = prevTransactions.filter((t) => t.type === 'income').reduce((a, t) => a + t.amount, 0);
  const prevExpense = prevTransactions.filter((t) => t.type === 'expense').reduce((a, t) => a + t.amount, 0);
  const prevNetProfit = prevIncome - prevExpense;

  const totalStockAssetValue = products.reduce((acc, p) => acc + p.quantity * p.purchasePrice, 0);
  const lowStockProducts = products.filter((p) => p.quantity <= p.minQuantity);
  const negativeMarginProducts = products.filter(
    (p) => p.salePrice <= p.purchasePrice && (p.salePrice > 0 || p.purchasePrice > 0)
  );
  const pendingReceivables = debts.filter((d) => d.status === 'pending').reduce((s, d) => s + d.amount, 0);
  const pendingPayables = myDebts.filter((d) => d.status === 'pending').reduce((s, d) => s + d.amount, 0);

  const incomeCategoriesMap: Record<string, number> = {};
  const expenseCategoriesMap: Record<string, number> = {};

  monthTransactions.forEach((t) => {
    if (t.type === 'income') {
      incomeCategoriesMap[t.category] = (incomeCategoriesMap[t.category] || 0) + t.amount;
    } else {
      expenseCategoriesMap[t.category] = (expenseCategoriesMap[t.category] || 0) + t.amount;
    }
  });

  const formatMonthLabel = (mStr: string) => {
    const [year, month] = mStr.split('-');
    const dateObj = new Date(Number(year), Number(month) - 1, 1);
    const monthName = dateObj.toLocaleString('pt-MZ', { month: 'long' });
    return `${monthName.charAt(0).toUpperCase() + monthName.slice(1)} de ${year}`;
  };

  const monthlyTrend = months
    .filter((m) => m <= selectedMonth)
    .slice(0, 6)
    .reverse()
    .map((mKey) => {
      const mTxs = transactions.filter((t) => t.date.startsWith(mKey));
      const inc = mTxs.filter((t) => t.type === 'income').reduce((a, t) => a + t.amount, 0);
      const exp = mTxs.filter((t) => t.type === 'expense').reduce((a, t) => a + t.amount, 0);
      return {
        monthKey: mKey,
        monthLabel: formatMonthLabel(mKey),
        revenue: Number(inc.toFixed(2)),
        expenses: Number(exp.toFixed(2)),
        netProfit: Number((inc - exp).toFixed(2)),
        txCount: mTxs.length,
      };
    })
    .filter((item) => item.txCount > 0 || item.monthKey === selectedMonth);

  const handleOpenInAiChat = () => {
    if (!onOpenChatWithPrompt) return;
    const monthLabel = formatMonthLabel(selectedMonth);
    const reportSnippet = aiReport
      ? `\n\nResumo do parecer gerado:\n${aiReport.slice(0, 800)}`
      : '';
    const prompt = `Analise em detalhe o desempenho de ${monthLabel} da loja "${storeName || 'Gestão de Negócio'}": Receita ${formatMZN(totalIncome, currency)}, Despesas ${formatMZN(totalExpense, currency)}, Lucro líquido ${formatMZN(netProfit, currency)} (margem ${profitMargin.toFixed(1)}%), ${lowStockProducts.length} produtos com estoque crítico, a receber ${formatMZN(pendingReceivables, currency)} e a pagar ${formatMZN(pendingPayables, currency)}. Quais são os 3 ajustes práticos de maior impacto para o próximo mês?${reportSnippet}`;
    onOpenChatWithPrompt(prompt);
  };

  const handleGenerateAiReport = async () => {
    setLoadingAi(true);
    setAiError(null);
    try {
      const topCatString = Object.keys(incomeCategoriesMap).join(', ') || 'Vendas em Geral';
      const accessToken = await supabaseService.getAccessToken();
      if (!accessToken) {
        throw new Error('Sessão expirada ou utilizador não autenticado. Faça login novamente para gerar análises por IA.');
      }

      const monthLabel = formatMonthLabel(selectedMonth);
      const response = await fetch('/api/report', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          month: monthLabel,
          revenue: totalIncome.toFixed(2),
          expenses: totalExpense.toFixed(2),
          netProfit: netProfit.toFixed(2),
          lowStockItems: lowStockProducts.length,
          totalAssetValue: totalStockAssetValue.toFixed(2),
          topCategories: topCatString,
          currency: getCurrencySymbol(currency),
          storeName: storeName || 'Gestão de Negócio',
          taxRate,
          previousMonth: formatMonthLabel(previousMonthKey),
          previousRevenue: prevTransactions.length > 0 ? prevIncome.toFixed(2) : undefined,
          previousExpenses: prevTransactions.length > 0 ? prevExpense.toFixed(2) : undefined,
          previousNetProfit: prevTransactions.length > 0 ? prevNetProfit.toFixed(2) : undefined,
          pendingReceivables: pendingReceivables.toFixed(2),
          pendingPayables: pendingPayables.toFixed(2),
          lowStockNames: lowStockProducts.slice(0, 8).map((p) => `${p.name} (${p.quantity})`).join(', '),
          negativeMarginProducts: negativeMarginProducts.slice(0, 8).map((p) => p.name).join(', '),
          monthlyTrend: monthlyTrend.map((m) => ({
            monthLabel: m.monthLabel,
            revenue: m.revenue.toFixed(2),
            expenses: m.expenses.toFixed(2),
            netProfit: m.netProfit.toFixed(2),
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Erro ao gerar relatório');
      }

      const reportText = String(data.reportText || '');
      setAiReport(reportText);

      const newRecord: AiReportRecord = {
        id: generateId('rep'),
        monthKey: selectedMonth,
        monthLabel,
        revenue: Number(totalIncome.toFixed(2)),
        expenses: Number(totalExpense.toFixed(2)),
        netProfit: Number(netProfit.toFixed(2)),
        reportText,
        createdAt: new Date().toISOString(),
      };

      if (supabaseService.isReady()) {
        await supabaseService.saveAiReport(newRecord);
      }
      setSavedReports((prev) => [newRecord, ...prev]);
    } catch (err: unknown) {
      if (err instanceof Error) {
        setAiError(err.message || 'Falha na comunicação com a IA');
      } else {
        setAiError('Falha na comunicação com a IA');
      }
    } finally {
      setLoadingAi(false);
    }
  };

  const handleDeleteSavedReport = async (reportId: string) => {
    setSavedReports((prev) => prev.filter((r) => r.id !== reportId));
    if (supabaseService.isReady()) {
      await supabaseService.deleteAiReport(reportId);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="flex flex-col gap-2 pb-20 w-full max-w-5xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-zinc-800 p-3 rounded-md border border-gray-200 dark:border-zinc-700 shadow-sm print:hidden">
        <div className="flex items-center gap-3">
          {onBackToDashboard && (
            <button
              onClick={onBackToDashboard}
              className="p-1.5 bg-gray-100 dark:bg-zinc-700 hover:bg-gray-200 dark:hover:bg-zinc-600 text-gray-800 dark:text-white rounded-lg transition-colors"
              title="Voltar ao Painel"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div>
            <h1 className="text-xl font-black text-gray-900 dark:text-white tracking-tight flex items-center gap-2">
              <FileText className="w-5 h-5 text-blue-600" />
              Relatórios e Fechamento de Contas
            </h1>
            <p className="text-xs font-semibold text-gray-600 dark:text-gray-400">
              Análise financeira mensal, margem de lucro e balanço de estoque
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 bg-gray-50 dark:bg-zinc-700 border border-gray-200 dark:border-zinc-600 px-2.5 py-1.5 rounded-md">
            <Calendar className="w-4 h-4 text-blue-600" />
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-transparent text-gray-900 dark:text-white text-xs sm:text-sm font-bold focus:outline-none cursor-pointer"
            >
              {months.map((m) => (
                <option key={m} value={m} className="dark:bg-zinc-800">
                  {formatMonthLabel(m)}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={handlePrint}
            className="flex items-center gap-1.5 bg-gray-900 dark:bg-zinc-700 hover:bg-gray-800 dark:hover:bg-zinc-600 text-white font-bold py-2 px-3 rounded-md text-xs sm:text-sm transition-colors shadow-sm"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimir</span>
          </button>
        </div>
      </div>

      {/* Report Document Sheet */}
      <div className="bg-white dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 rounded-md p-6 shadow-sm flex flex-col gap-6 print:border-none print:shadow-none print:p-0">
        {/* Document Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-gray-200 dark:border-zinc-700 pb-4 gap-2">
          <div>
            <h2 className="text-xl font-black text-gray-900 dark:text-white">Balanço Financeiro Mensal</h2>
            <p className="text-sm font-bold text-blue-600 dark:text-blue-400">{formatMonthLabel(selectedMonth)}</p>
          </div>
          <div className="text-left sm:text-right text-xs text-gray-500 dark:text-gray-400 font-medium">
            <p>{storeName || 'Gestão de Negócio'}</p>
            <p>Data: {new Date().toLocaleDateString('pt-MZ')}</p>
          </div>
        </div>

        {/* Financial Highlights Grid */}
        <div className={`grid grid-cols-2 ${taxRate > 0 ? 'sm:grid-cols-5' : 'sm:grid-cols-4'} gap-3`}>
          <div className="bg-gray-50 dark:bg-zinc-700/60 p-3 rounded-md border border-gray-200 dark:border-zinc-700">
            <p className="text-xs font-bold text-gray-600 dark:text-gray-400">Total Entradas (Vendas)</p>
            <p className="text-lg sm:text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{formatMZN(totalIncome, currency)}</p>
          </div>
          <div className="bg-gray-50 dark:bg-zinc-700/60 p-3 rounded-md border border-gray-200 dark:border-zinc-700">
            <p className="text-xs font-bold text-gray-600 dark:text-gray-400">Total Despesas / Custos</p>
            <p className="text-lg sm:text-xl font-black text-rose-600 dark:text-rose-400 mt-1">{formatMZN(totalExpense, currency)}</p>
          </div>
          <div className="bg-gray-50 dark:bg-zinc-700/60 p-3 rounded-md border border-gray-200 dark:border-zinc-700">
            <p className="text-xs font-bold text-gray-600 dark:text-gray-400">Lucro Líquido</p>
            <p className={`text-lg sm:text-xl font-black mt-1 ${netProfit >= 0 ? 'text-blue-600 dark:text-blue-400' : 'text-rose-600 dark:text-rose-400'}`}>
              {formatMZN(netProfit, currency)}
            </p>
          </div>
          <div className="bg-gray-50 dark:bg-zinc-700/60 p-3 rounded-md border border-gray-200 dark:border-zinc-700">
            <p className="text-xs font-bold text-gray-600 dark:text-gray-400">Margem de Lucro</p>
            <p className="text-lg sm:text-xl font-black text-gray-900 dark:text-white mt-1">{profitMargin.toFixed(1)}%</p>
          </div>
          {taxRate > 0 && (
            <div className="bg-amber-50 dark:bg-amber-950/30 p-3 rounded-md border border-amber-200 dark:border-amber-900 col-span-2 sm:col-span-1">
              <p className="text-xs font-bold text-amber-800 dark:text-amber-300">IVA Estimado ({taxRate}%)</p>
              <p className="text-lg sm:text-xl font-black text-amber-700 dark:text-amber-400 mt-1">{formatMZN(estimatedTax, currency)}</p>
            </div>
          )}
        </div>

        {/* Categories Breakdown */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="border border-gray-200 dark:border-zinc-700 rounded-md p-3">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-2 pb-1 border-b border-gray-100 dark:border-zinc-700">Entradas por Categoria</h3>
            {Object.keys(incomeCategoriesMap).length > 0 ? (
              <div className="flex flex-col gap-1.5">
                {Object.entries(incomeCategoriesMap).map(([cat, val]) => (
                  <div key={cat} className="flex justify-between items-center text-xs sm:text-sm">
                    <span className="font-semibold text-gray-700 dark:text-gray-300">{cat}</span>
                    <span className="font-black text-gray-900 dark:text-white">{formatMZN(val, currency)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-gray-500 dark:text-gray-400">Nenhum registro de entrada neste mês.</p>
            )}
          </div>

          <div className="border border-gray-200 dark:border-zinc-700 rounded-md p-3">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-2 pb-1 border-b border-gray-100 dark:border-zinc-700">Despesas por Categoria</h3>
            {Object.keys(expenseCategoriesMap).length > 0 ? (
              <div className="flex flex-col gap-1.5">
                {Object.entries(expenseCategoriesMap).map(([cat, val]) => (
                  <div key={cat} className="flex justify-between items-center text-xs sm:text-sm">
                    <span className="font-semibold text-gray-700 dark:text-gray-300">{cat}</span>
                    <span className="font-black text-rose-600 dark:text-rose-400">{formatMZN(val, currency)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-gray-500 dark:text-gray-400">Nenhum registro de despesa neste mês.</p>
            )}
          </div>
        </div>

        {/* Inventory Status summary */}
        <div className="border border-gray-200 dark:border-zinc-700 rounded-md p-3">
          <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-2 pb-1 border-b border-gray-100 dark:border-zinc-700 flex items-center justify-between">
            <span>Balanço Patrimonial do Estoque</span>
            <span className="text-xs font-normal text-gray-500 dark:text-gray-400">{products.length} itens cadastrados</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="flex justify-between items-center p-2 bg-gray-50 dark:bg-zinc-700/60 rounded">
              <span className="font-semibold text-gray-700 dark:text-gray-300">Valor Total Investido em Estoque:</span>
              <strong className="text-gray-900 dark:text-white font-black">{formatMZN(totalStockAssetValue, currency)}</strong>
            </div>
            <div className="flex justify-between items-center p-2 bg-amber-50 dark:bg-amber-950/60 rounded border border-amber-200 dark:border-amber-800">
              <span className="font-semibold text-amber-900 dark:text-amber-300">Produtos com Estoque Crítico:</span>
              <strong className="text-amber-700 dark:text-amber-400 font-black">{lowStockProducts.length} itens</strong>
            </div>
          </div>
        </div>

        {/* Multi-month Trend Strip */}
        {monthlyTrend.length >= 2 && (
          <div className="border border-gray-200 dark:border-zinc-700 rounded-md p-3">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-2.5 pb-1 border-b border-gray-100 dark:border-zinc-700 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-blue-600" />
              <span>Tendência dos Últimos {monthlyTrend.length} Meses</span>
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {monthlyTrend.map((m) => (
                <button
                  key={m.monthKey}
                  type="button"
                  onClick={() => setSelectedMonth(m.monthKey)}
                  className={`text-left p-2.5 rounded-lg border transition-colors ${
                    m.monthKey === selectedMonth
                      ? 'bg-blue-50/70 dark:bg-blue-950/40 border-blue-300 dark:border-blue-800'
                      : 'bg-gray-50 dark:bg-zinc-700/50 border-gray-200 dark:border-zinc-700 hover:border-blue-300'
                  }`}
                >
                  <p className="text-[11px] font-bold text-gray-500 dark:text-gray-400 truncate">
                    {m.monthLabel}
                  </p>
                  <p className="text-xs font-black text-emerald-600 dark:text-emerald-400 mt-1">
                    +{formatMZN(m.revenue, currency)}
                  </p>
                  <p className={`text-[11px] font-bold ${m.netProfit >= 0 ? 'text-blue-600 dark:text-blue-400' : 'text-rose-600 dark:text-rose-400'}`}>
                    Lucro: {formatMZN(m.netProfit, currency)}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* AI Executive Assistant Review */}
        <div className="border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/30 rounded-md p-4 flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-2 border-b border-blue-100 dark:border-blue-900">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-blue-600 text-white rounded-lg">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-black text-gray-900 dark:text-white">Parecer Executivo & Análise Inteligente (IA)</h3>
                <p className="text-xs text-gray-600 dark:text-gray-300 font-medium">
                  Análise comparativa mensal, margens, dívidas e sugestões de reposição
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 print:hidden">
              {onOpenChatWithPrompt && (
                <button
                  type="button"
                  onClick={handleOpenInAiChat}
                  className="flex items-center gap-1.5 bg-white dark:bg-zinc-800 hover:bg-gray-50 dark:hover:bg-zinc-700 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800 text-xs font-bold py-2 px-3 rounded-lg transition-colors"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Aprofundar na IA</span>
                </button>
              )}
              <button
                onClick={handleGenerateAiReport}
                disabled={loadingAi}
                className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold py-2 px-3 rounded-lg shadow-sm transition-colors"
              >
                {loadingAi ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>{aiReport ? 'Atualizar Análise IA' : 'Gerar Análise com IA'}</span>
              </button>
            </div>
          </div>

          {aiError && (
            <div className="bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 p-2.5 rounded-lg text-xs font-bold">
              {aiError}
            </div>
          )}

          {aiReport ? (
            <div className="bg-white dark:bg-zinc-800 p-4 rounded-lg border border-blue-100 dark:border-blue-900 text-sm text-gray-800 dark:text-gray-200 leading-relaxed whitespace-pre-line shadow-xs">
              {aiReport}
            </div>
          ) : (
            <p className="text-xs text-gray-600 dark:text-gray-400 italic">
              Clique em &quot;Gerar Análise com IA&quot; para obter recomendações estratégicas baseadas nas vendas, margens e dívidas deste mês.
            </p>
          )}
        </div>

        {/* Saved AI Report History */}
        {savedReports.length > 0 && (
          <div className="border border-gray-200 dark:border-zinc-700 rounded-md p-3 print:hidden">
            <div className="flex items-center gap-2 pb-2 mb-2 border-b border-gray-100 dark:border-zinc-700">
              <History className="w-4 h-4 text-blue-600" />
              <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                Histórico de Pareceres Salvos ({savedReports.length})
              </h3>
            </div>
            <div className="flex flex-col gap-1.5 max-h-56 overflow-y-auto">
              {savedReports.map((rep) => (
                <div
                  key={rep.id}
                  onClick={() => {
                    setSelectedMonth(rep.monthKey);
                    setAiReport(rep.reportText);
                  }}
                  className={`flex items-center justify-between gap-3 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                    rep.monthKey === selectedMonth && aiReport === rep.reportText
                      ? 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-300 dark:border-blue-800'
                      : 'bg-gray-50 dark:bg-zinc-700/40 border-gray-200 dark:border-zinc-700 hover:border-blue-400'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs sm:text-sm font-bold text-gray-900 dark:text-white">
                        {rep.monthLabel}
                      </span>
                      <span className="text-[11px] text-gray-500 dark:text-gray-400">
                        {new Date(rep.createdAt).toLocaleDateString('pt-MZ')}
                      </span>
                    </div>
                    <p className="text-xs text-gray-600 dark:text-gray-300 truncate">
                      Receita: {formatMZN(rep.revenue, currency)} • Lucro: {formatMZN(rep.netProfit, currency)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteSavedReport(rep.id);
                    }}
                    className="p-1.5 text-gray-400 hover:text-rose-600 rounded-md transition-colors"
                    title="Apagar parecer salvo"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
