'use client';

import React from 'react';
import { X, Sparkles, CheckCircle2, Zap, BrainCircuit } from 'lucide-react';

interface UpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDarkMode: boolean;
}

export const UpgradeModal: React.FC<UpgradeModalProps> = ({ isOpen, onClose, isDarkMode }) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 modal-backdrop-enter"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-4xl rounded-2xl shadow-2xl flex flex-col overflow-hidden max-h-[90dvh] modal-surface-enter ${isDarkMode ? 'bg-zinc-800 border border-zinc-700' : 'bg-white'}`}
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-100 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-750 shrink-0">
          <div className="flex items-center gap-2">
            <div className="bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/30 p-2 rounded-xl shrink-0">
              <Sparkles className="w-5 h-5 text-[#0EA5E9]" />
            </div>
            <div>
              <h2 className="text-lg font-black tracking-[-0.02em] text-gray-900 dark:text-white">Desbloqueie Todo o Potencial</h2>
              <p className="text-xs font-semibold text-gray-500 dark:text-gray-400">Escolha o plano ideal para o seu negócio</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-700 dark:hover:text-white hover:bg-gray-200 dark:hover:bg-zinc-700 rounded-xl transition-colors pressable shrink-0"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-6 overflow-y-auto overscroll-contain">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            
            {/* Plan 1: Grátis */}
            <div className="relative flex flex-col bg-gray-50 dark:bg-zinc-750 rounded-2xl p-5 border border-gray-200 dark:border-zinc-700 transition-colors hover:border-blue-400 dark:hover:border-blue-500">
              <div className="flex-1">
                <h3 className="text-xl font-black tracking-[-0.02em] text-gray-900 dark:text-white mb-1">Plano Atual (Gratuito)</h3>
                <p className="text-sm text-gray-500 dark:text-gray-400 font-medium mb-4">Todas as ferramentas essenciais para gerir a sua loja hoje.</p>
                <div className="flex items-baseline gap-1 mb-6 tabular-nums">
                  <span className="text-3xl font-black text-gray-900 dark:text-white">0</span>
                  <span className="text-sm font-bold text-gray-500 dark:text-gray-400">MT / mês</span>
                </div>

                <ul className="space-y-3 mb-6">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                    <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">Controle de estoque, caixa, despesas e dívidas</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                    <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">Relatórios mensais e exportação CSV/JSON</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                    <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">Assistente com IA para comandos do dia a dia</span>
                  </li>
                  <li className="flex items-start gap-2 opacity-60">
                    <X className="w-4 h-4 text-gray-400 mt-0.5 shrink-0" />
                    <span className="text-sm font-semibold text-gray-500">Multiloja e equipa colaborativa (em breve)</span>
                  </li>
                </ul>
              </div>
              
              <button
                type="button"
                onClick={onClose}
                className="w-full py-3 px-4 bg-white dark:bg-zinc-700 border-2 border-gray-200 dark:border-zinc-600 text-gray-900 dark:text-white rounded-xl font-bold transition-colors"
              >
                Plano Ativo
              </button>
            </div>

            {/* Plan 2: Pro */}
            <div className="relative flex flex-col rounded-2xl p-5 border-2 border-[#0EA5E9] bg-white dark:bg-[#11141A]">
              <div className="absolute -top-3 inset-x-0 flex justify-center z-10">
                <span className="bg-[#0EA5E9] text-white text-xs uppercase tracking-widest font-bold py-1 px-3 rounded-full">
                  Em Breve
                </span>
              </div>

              <div className="flex-1 mt-2">
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white">Plano Empresarial</h3>
                  <Zap className="w-4 h-4 text-[#0EA5E9] fill-[#0EA5E9]" />
                </div>
                <p className="text-sm text-slate-500 dark:text-slate-400 font-medium mb-4">Recursos avançados para equipas e múltiplas filiais.</p>
                <div className="flex items-baseline gap-1 mb-6 tabular-nums">
                  <span className="text-3xl font-bold text-[#0EA5E9]">200</span>
                  <span className="text-sm font-bold text-slate-500 dark:text-slate-400">MT / mês</span>
                </div>

                <ul className="space-y-3 mb-6">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                    <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">Tudo o que está incluído no Plano Gratuito</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <BrainCircuit className="w-4 h-4 text-[#0EA5E9] mt-0.5 shrink-0" />
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">Múltiplos utilizadores com permissões por função</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Sparkles className="w-4 h-4 text-[#0EA5E9] mt-0.5 shrink-0" />
                    <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">Gestão unificada de múltiplas filiais</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                    <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">Suporte prioritário dedicado</span>
                  </li>
                </ul>
              </div>
              
              <button
                type="button"
                disabled
                aria-disabled="true"
                className="w-full py-3 px-4 bg-gray-200 dark:bg-zinc-700 text-gray-500 dark:text-zinc-400 rounded-xl font-black cursor-not-allowed"
              >
                Disponível em breve
              </button>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
};
