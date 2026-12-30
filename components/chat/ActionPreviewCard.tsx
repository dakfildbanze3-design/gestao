'use client';

import React, { useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, Clock, Loader2, X, XCircle } from 'lucide-react';
import type { ItemExecutionStatus, StagedAIAction } from '@/types/business';

interface ActionPreviewCardProps {
  actions: StagedAIAction[];
  status?: 'pending' | 'executing' | 'executed' | 'partial' | 'failed' | 'cancelled';
  itemStatuses?: Record<string, ItemExecutionStatus>;
  reason?: string;
  isDarkMode: boolean;
  onConfirm: (selectedActions: StagedAIAction[]) => Promise<void> | void;
  onCancel: () => void;
}

export const ActionPreviewCard: React.FC<ActionPreviewCardProps> = ({
  actions,
  status = 'pending',
  itemStatuses,
  reason,
  isDarkMode,
  onConfirm,
  onCancel,
}) => {
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    actions.forEach((a) => {
      initial[a.id] = true;
    });
    return initial;
  });
  const [isLocalExecuting, setIsLocalExecuting] = useState(false);

  const isRunning = status === 'executing' || isLocalExecuting;
  const hasDestructive = actions.some((a) => a.destructive);
  const selectedList = actions.filter((a) => selectedIds[a.id] !== false);

  const totalTracked = itemStatuses ? Object.keys(itemStatuses).length : 0;
  const completedTracked = itemStatuses
    ? Object.values(itemStatuses).filter((s) => s.status === 'success' || s.status === 'error').length
    : 0;
  const succeededTracked = itemStatuses
    ? Object.values(itemStatuses).filter((s) => s.status === 'success').length
    : 0;

  const toggleItem = (id: string) => {
    if (status !== 'pending' || isRunning) return;
    setSelectedIds((prev) => ({
      ...prev,
      [id]: prev[id] === false,
    }));
  };

  const handleConfirmClick = async () => {
    if (selectedList.length === 0 || isRunning || status !== 'pending') return;
    setIsLocalExecuting(true);
    try {
      await onConfirm(selectedList);
    } finally {
      setIsLocalExecuting(false);
    }
  };

  return (
    <div
      className={`mt-1 rounded-2xl border overflow-hidden ${
        hasDestructive
          ? isDarkMode
            ? 'bg-[#2a2124] border-rose-800/60'
            : 'bg-rose-50/50 border-rose-200'
          : isDarkMode
            ? 'bg-[#2a2a2a] border-white/10'
            : 'bg-[#f9f9f9] border-zinc-200'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-black/5 dark:border-white/10">
        <div className="flex items-center gap-2 min-w-0">
          {hasDestructive ? (
            <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#2563eb] shrink-0" />
          )}
          <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            {reason || 'Revise as ações antes de confirmar'}
          </span>
        </div>

        {status === 'executing' && (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563eb] dark:text-[#60a5fa] shrink-0 tabular-nums">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            {totalTracked > 0 ? `Gravando ${Math.min(completedTracked + 1, totalTracked)}/${totalTracked}` : 'Gravando...'}
          </span>
        )}
        {status === 'executed' && (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 shrink-0">
            <Check className="w-3.5 h-3.5" />
            Executado
          </span>
        )}
        {status === 'partial' && (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400 shrink-0 tabular-nums">
            <AlertTriangle className="w-3.5 h-3.5" />
            {totalTracked > 0 ? `Parcial (${succeededTracked}/${totalTracked})` : 'Parcial'}
          </span>
        )}
        {status === 'failed' && (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400 shrink-0">
            <XCircle className="w-3.5 h-3.5" />
            Falhou
          </span>
        )}
        {status === 'cancelled' && (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 dark:text-zinc-400 shrink-0">
            <XCircle className="w-3.5 h-3.5" />
            Cancelado
          </span>
        )}
      </div>

      {/* Hairline-divided rows */}
      <div className="divide-y divide-black/5 dark:divide-white/10">
        {actions.map((act) => {
          const checked = selectedIds[act.id] !== false;
          const itemState = itemStatuses?.[act.id];

          return (
            <label
              key={act.id}
              className={`flex flex-col gap-1 px-4 py-2.5 text-sm transition-colors ${
                status === 'pending' && !isRunning ? 'cursor-pointer hover:bg-black/[0.02] dark:hover:bg-white/[0.03]' : 'cursor-default'
              }`}
            >
              <div className="flex items-center gap-3">
                {actions.length > 1 && status === 'pending' && (
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={isRunning}
                    onChange={() => toggleItem(act.id)}
                    className="w-4 h-4 rounded accent-[#2563eb] shrink-0"
                  />
                )}
                <span className="flex-1 text-sm font-medium text-zinc-800 dark:text-zinc-100">
                  {act.label}
                </span>

                {itemState ? (
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-medium shrink-0 ${
                      itemState.status === 'running'
                        ? 'text-[#2563eb] dark:text-[#60a5fa]'
                        : itemState.status === 'success'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : itemState.status === 'error'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-zinc-400 dark:text-zinc-500'
                    }`}
                  >
                    {itemState.status === 'running' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {itemState.status === 'success' && <Check className="w-3.5 h-3.5" />}
                    {itemState.status === 'error' && <XCircle className="w-3.5 h-3.5" />}
                    {itemState.status === 'pending' && <Clock className="w-3.5 h-3.5" />}
                    <span>
                      {itemState.status === 'running'
                        ? 'Gravando...'
                        : itemState.status === 'success'
                          ? 'Gravado'
                          : itemState.status === 'error'
                            ? 'Falhou'
                            : 'Aguardando'}
                    </span>
                  </span>
                ) : (
                  <span className="text-xs font-normal text-zinc-400 dark:text-zinc-500 shrink-0">
                    {act.destructive ? 'Exclusão' : 'Registo'}
                  </span>
                )}
              </div>

              {itemState?.status === 'error' && itemState.error && (
                <p className="text-xs text-rose-600 dark:text-rose-400 leading-snug">
                  {itemState.error}
                </p>
              )}
            </label>
          );
        })}
      </div>

      {status === 'pending' && (
        <div className="flex items-center justify-end gap-2 px-4 py-2.5 border-t border-black/5 dark:border-white/10">
          <button
            type="button"
            disabled={isRunning}
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-white/15 bg-white dark:bg-[#212121] text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors disabled:opacity-50"
          >
            <X className="w-3.5 h-3.5" />
            <span>Cancelar</span>
          </button>

          <button
            type="button"
            disabled={isRunning || selectedList.length === 0}
            onClick={handleConfirmClick}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium text-white transition-colors disabled:opacity-50 ${
              hasDestructive
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-[#2563eb] hover:bg-[#1d4ed8]'
            }`}
          >
            {isRunning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Check className="w-3.5 h-3.5" />
            )}
            <span>
              {actions.length > 1
                ? `Confirmar (${selectedList.length})`
                : hasDestructive
                  ? 'Confirmar exclusão'
                  : 'Confirmar'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
