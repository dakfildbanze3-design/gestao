'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Gauge,
  Brain,
  Plus,
  Trash2,
  Loader2,
  RefreshCw,
  ArrowUpRight,
  CheckCircle2,
} from 'lucide-react';
import type { LongTermMemory } from '@/lib/memoryService';
import type { UserAiUsageSummary, AiScope } from '@/lib/aiQuotas';

interface AiMemoryQuotaModalProps {
  isOpen: boolean;
  onClose: () => void;
  usage: UserAiUsageSummary | null;
  usageLoading: boolean;
  onRefreshUsage: () => void;
  longTermMemory: LongTermMemory;
  onSaveLongTermMemory: (next: LongTermMemory) => Promise<void> | void;
  onOpenPlans?: () => void;
}

const SCOPE_INFO: Array<{ key: AiScope; label: string; description: string }> = [
  {
    key: 'chat',
    label: 'Assistente IA (Mensagens)',
    description: 'Consultas, vendas por voz, análise de recibos e ações no sistema',
  },
  {
    key: 'web_search',
    label: 'Pesquisa Web em Tempo Real',
    description: 'Preços atuais de mercado, fornecedores, tendências e legislação comercial',
  },
  {
    key: 'report',
    label: 'Relatórios Executivos',
    description: 'Pareceres mensais automáticos na aba Relatórios',
  },
  {
    key: 'sheets_ai_map',
    label: 'Mapeamento de Planilhas',
    description: 'Importação inteligente de Excel, CSV e Google Sheets',
  },
];

type MemorySectionKey = 'preferences' | 'keyFacts' | 'goals';

const MEMORY_SECTIONS: Array<{ key: MemorySectionKey; title: string; placeholder: string }> = [
  {
    key: 'preferences',
    title: 'Preferências Operacionais',
    placeholder: 'Ex.: Preferência por vendas via M-Pesa',
  },
  {
    key: 'keyFacts',
    title: 'Factos do Negócio',
    placeholder: 'Ex.: Fornecedor principal de bebidas entrega às terças',
  },
  {
    key: 'goals',
    title: 'Metas Financeiras',
    placeholder: 'Ex.: Reduzir stock parado em 20% neste trimestre',
  },
];

function pct(used: number, max: number): number {
  if (max <= 0) return 0;
  return Math.min(100, Math.round((used / max) * 100));
}

export const AiMemoryQuotaModal: React.FC<AiMemoryQuotaModalProps> = ({
  isOpen,
  onClose,
  usage,
  usageLoading,
  onRefreshUsage,
  longTermMemory,
  onSaveLongTermMemory,
  onOpenPlans,
}) => {
  const [activeTab, setActiveTab] = useState<'quotas' | 'memory'>('quotas');
  const [draftInputs, setDraftInputs] = useState<Record<MemorySectionKey, string>>({
    preferences: '',
    keyFacts: '',
    goals: '',
  });
  const [savingMemory, setSavingMemory] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleAddMemoryItem = async (section: MemorySectionKey) => {
    const val = draftInputs[section].trim().slice(0, 180);
    if (!val) return;
    const current = longTermMemory[section] || [];
    if (current.includes(val)) {
      setDraftInputs((prev) => ({ ...prev, [section]: '' }));
      return;
    }
    setSavingMemory(true);
    try {
      const next: LongTermMemory = {
        ...longTermMemory,
        [section]: [...current, val],
        lastUpdated: new Date().toISOString(),
      };
      await onSaveLongTermMemory(next);
      setDraftInputs((prev) => ({ ...prev, [section]: '' }));
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 1800);
    } finally {
      setSavingMemory(false);
    }
  };

  const handleRemoveMemoryItem = async (section: MemorySectionKey, itemText: string) => {
    setSavingMemory(true);
    try {
      const current = longTermMemory[section] || [];
      const next: LongTermMemory = {
        ...longTermMemory,
        [section]: current.filter((x) => x !== itemText),
        lastUpdated: new Date().toISOString(),
      };
      await onSaveLongTermMemory(next);
    } finally {
      setSavingMemory(false);
    }
  };

  const handleClearMemory = async () => {
    setSavingMemory(true);
    try {
      await onSaveLongTermMemory({
        ...longTermMemory,
        preferences: [],
        keyFacts: [],
        goals: [],
        lastUpdated: new Date().toISOString(),
      });
    } finally {
      setSavingMemory(false);
    }
  };

  const totalMemoryCount =
    (longTermMemory.preferences?.length || 0) +
    (longTermMemory.keyFacts?.length || 0) +
    (longTermMemory.goals?.length || 0);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[88dvh] flex flex-col rounded-2xl bg-white dark:bg-[#1e1e1e] border border-zinc-200 dark:border-white/10 shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-zinc-200 dark:border-white/10 shrink-0">
              <div className="flex items-center gap-2">
                <Gauge className="w-5 h-5 text-[#2563eb] dark:text-[#60a5fa]" />
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-zinc-900 dark:text-white">
                    Limites de IA & Memória do Negócio
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Consumo do seu plano e instruções guardadas pelo assistente
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-1 px-4 pt-3 border-b border-zinc-200 dark:border-white/10 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('quotas')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold border-b-2 transition-colors ${
                  activeTab === 'quotas'
                    ? 'border-[#2563eb] text-[#2563eb] dark:text-[#60a5fa]'
                    : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                <Gauge className="w-4 h-4" />
                <span>Cotas & Consumo</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('memory')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold border-b-2 transition-colors ${
                  activeTab === 'memory'
                    ? 'border-[#2563eb] text-[#2563eb] dark:text-[#60a5fa]'
                    : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                <Brain className="w-4 h-4" />
                <span>Memória Permanente ({totalMemoryCount})</span>
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
              {activeTab === 'quotas' ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-zinc-50 dark:bg-[#262626] border border-zinc-200 dark:border-white/10">
                    <div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">Plano Atual</p>
                      <p className="text-sm font-bold text-zinc-900 dark:text-white">
                        {usage?.effectivePlan === 'pro' ? 'Plano Empresarial (Pro)' : 'Plano Gratuito'}
                      </p>
                      {usage?.effectivePlan === 'pro' && usage.planExpiresAt && (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Válido até {new Date(usage.planExpiresAt).toLocaleDateString('pt-MZ')}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={onRefreshUsage}
                        disabled={usageLoading}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-white/15 bg-white dark:bg-[#1e1e1e] text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/10 disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${usageLoading ? 'animate-spin' : ''}`} />
                        <span>Atualizar</span>
                      </button>
                      {usage?.effectivePlan !== 'pro' && onOpenPlans && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenPlans();
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2563eb] hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
                        >
                          <span>Ampliar Limites</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {usageLoading && !usage ? (
                    <div className="py-10 flex items-center justify-center gap-2 text-xs text-zinc-500">
                      <Loader2 className="w-4 h-4 animate-spin text-[#2563eb]" />
                      <span>A carregar consumo de IA...</span>
                    </div>
                  ) : usage ? (
                    <div className="flex flex-col gap-3">
                      {SCOPE_INFO.map((item) => {
                        const s = usage.scopes[item.key];
                        const dailyPct = pct(s.dailyUsed, s.dailyMax);
                        const monthlyPct = pct(s.monthlyUsed, s.monthlyMax);
                        return (
                          <div
                            key={item.key}
                            className="p-3.5 rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#242424] flex flex-col gap-2.5"
                          >
                            <div>
                              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                                {item.label}
                              </h3>
                              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                                {item.description}
                              </p>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <div className="flex justify-between text-xs mb-1 tabular-nums">
                                  <span className="text-zinc-600 dark:text-zinc-300">Uso hoje</span>
                                  <span className="font-semibold text-zinc-900 dark:text-white">
                                    {s.dailyUsed} / {s.dailyMax}
                                  </span>
                                </div>
                                <div className="h-2 rounded-full bg-zinc-100 dark:bg-white/10 overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all ${
                                      dailyPct >= 90
                                        ? 'bg-rose-500'
                                        : dailyPct >= 70
                                          ? 'bg-amber-500'
                                          : 'bg-[#2563eb]'
                                    }`}
                                    style={{ width: `${dailyPct}%` }}
                                  />
                                </div>
                              </div>

                              <div>
                                <div className="flex justify-between text-xs mb-1 tabular-nums">
                                  <span className="text-zinc-600 dark:text-zinc-300">Uso no mês</span>
                                  <span className="font-semibold text-zinc-900 dark:text-white">
                                    {s.monthlyUsed} / {s.monthlyMax}
                                  </span>
                                </div>
                                <div className="h-2 rounded-full bg-zinc-100 dark:bg-white/10 overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all ${
                                      monthlyPct >= 90
                                        ? 'bg-rose-500'
                                        : monthlyPct >= 70
                                          ? 'bg-amber-500'
                                          : 'bg-emerald-500'
                                    }`}
                                    style={{ width: `${monthlyPct}%` }}
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-zinc-500 text-center py-6">
                      Não foi possível obter os dados de consumo agora.
                    </p>
                  )}
                </>
              ) : (
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                    <span>
                      Estes factos são recordados pelo Assistente IA em todas as sessões futuras.
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      {savedNotice && (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Guardado
                        </span>
                      )}
                      {totalMemoryCount > 0 && (
                        <button
                          type="button"
                          onClick={handleClearMemory}
                          disabled={savingMemory}
                          className="text-rose-600 dark:text-rose-400 hover:underline font-medium disabled:opacity-50"
                        >
                          Limpar tudo
                        </button>
                      )}
                    </div>
                  </div>

                  {MEMORY_SECTIONS.map((sec) => {
                    const list = longTermMemory[sec.key] || [];
                    return (
                      <div
                        key={sec.key}
                        className="p-3 rounded-xl border border-zinc-200 dark:border-white/10 bg-zinc-50/70 dark:bg-[#242424] flex flex-col gap-2"
                      >
                        <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                          {sec.title} ({list.length})
                        </h3>

                        {list.length === 0 ? (
                          <p className="text-xs text-zinc-400 dark:text-zinc-500 italic">
                            Nenhum item registado nesta categoria.
                          </p>
                        ) : (
                          <ul className="flex flex-col gap-1.5">
                            {list.map((entry, idx) => (
                              <li
                                key={`${sec.key}-${idx}`}
                                className="flex items-start justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1a1a1a] border border-zinc-200/80 dark:border-white/10 text-xs text-zinc-800 dark:text-zinc-200"
                              >
                                <span className="flex-1 leading-relaxed">{entry}</span>
                                <button
                                  type="button"
                                  disabled={savingMemory}
                                  onClick={() => handleRemoveMemoryItem(sec.key, entry)}
                                  className="p-1 text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors shrink-0"
                                  title="Remover da memória"
                                  aria-label="Remover da memória"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}

                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void handleAddMemoryItem(sec.key);
                          }}
                          className="flex items-center gap-1.5 mt-1"
                        >
                          <input
                            type="text"
                            value={draftInputs[sec.key]}
                            onChange={(e) =>
                              setDraftInputs((prev) => ({ ...prev, [sec.key]: e.target.value }))
                            }
                            placeholder={sec.placeholder}
                            className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1a1a1a] border border-zinc-200 dark:border-white/15 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 outline-none focus:border-[#2563eb]"
                          />
                          <button
                            type="submit"
                            disabled={savingMemory || !draftInputs[sec.key].trim()}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#2563eb] hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-semibold transition-colors shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Adicionar</span>
                          </button>
                        </form>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
