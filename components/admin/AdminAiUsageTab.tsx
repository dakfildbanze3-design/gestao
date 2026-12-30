'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, Sparkles, AlertTriangle, ShieldCheck } from 'lucide-react';
import type { AdminAiUsageData } from '@/lib/adminTypes';
import { adminFetch } from './adminApiClient';
import { notify } from '@/components/Feedback';

const SCOPE_LABELS: Record<string, string> = {
  chat: 'Assistente (Chat)',
  report: 'Relatórios Executivos',
  sheets_ai_map: 'Mapeamento Planilhas',
};

export function AdminAiUsageTab() {
  const [data, setData] = useState<AdminAiUsageData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    adminFetch<AdminAiUsageData>('/api/admin/ai-usage').then((res) => {
      if (cancelled) return;
      if (res.ok && res.data) {
        setData(res.data);
      } else {
        notify(res.error || 'Erro ao carregar uso de IA.');
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] py-16 text-center text-sm text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
        A carregar consumo de IA...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] py-12 text-center text-sm text-slate-500">
        Não foi possível carregar os dados de IA.
      </div>
    );
  }

  const maxDaily = Math.max(4, ...data.daily.map((d) => d.count));

  return (
    <div className="flex flex-col gap-5">
      {data.source === 'fallback_counts' && (
        <div className="rounded-xl border border-amber-300/70 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-950 dark:text-amber-100">
          Exibindo contagem a partir das tabelas <code>ai_messages</code> e <code>ai_reports</code>. Assim que a tabela <code>ai_usage_logs</code> tiver registos, o detalhe por modelo aparecerá aqui.
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Últimos 30 dias</div>
          <div className="text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-2">
            {data.total30d.toLocaleString('pt-MZ')}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {data.total7d.toLocaleString('pt-MZ')} nos últimos 7 dias
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Erros registados (30d)</div>
          <div className="text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-2">
            {data.errors30d.toLocaleString('pt-MZ')}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Monitorização de estabilidade
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>API Gemini</span>
            {data.geminiConfigured ? (
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-500" />
            )}
          </div>
          <div className="text-lg font-bold text-slate-900 dark:text-white mt-3">
            {data.geminiConfigured ? 'Configurada' : 'Chave ausente'}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Chave protegida no servidor
          </div>
        </div>
      </div>

      {/* 14-day chart */}
      <section className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] p-5">
        <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">
          Consumo diário (últimos 14 dias)
        </h2>
        <div className="overflow-x-auto">
          <div className="min-w-[420px] h-[180px] flex items-end gap-2 border-b border-slate-200 dark:border-zinc-800 pb-2">
            {data.daily.map((d) => {
              const h = Math.max(4, Math.round((d.count / maxDaily) * 145));
              return (
                <div key={d.date} className="flex-1 flex flex-col items-center gap-1.5">
                  <div
                    title={`${d.date}: ${d.count}`}
                    style={{ height: `${h}px` }}
                    className="w-full max-w-[22px] rounded-t-md bg-[#0EA5E9]"
                  />
                  <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                    {d.date.slice(8, 10)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Breakdown by scope & rate limits */}
        <section className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] p-5 flex flex-col gap-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-sky-500" />
            Consumo por área &amp; limites
          </h3>
          <div className="space-y-2.5 text-sm">
            {data.byScope.length === 0 ? (
              <p className="text-xs text-slate-500">Sem atividade nos últimos 30 dias.</p>
            ) : (
              data.byScope.map((item) => (
                <div key={item.scope} className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800/80 pb-2 last:border-0">
                  <span className="text-slate-700 dark:text-slate-300">{SCOPE_LABELS[item.scope] || item.scope}</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">{item.count}</span>
                </div>
              ))
            )}
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-zinc-800">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
              Limites ativos (por utilizador)
            </p>
            <div className="space-y-1.5 text-xs">
              {data.rateLimits.map((rl) => (
                <div key={rl.scope} className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>{rl.scope}</span>
                  <span className="font-mono text-slate-500 dark:text-slate-400">{rl.limit}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Top consumers */}
        <section className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] p-5 flex flex-col gap-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Maiores consumidores (30d)
          </h3>
          {data.topUsers.length === 0 ? (
            <p className="text-xs text-slate-500">Sem consumo registado.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-zinc-800/80 text-sm">
              {data.topUsers.map((u) => (
                <div key={u.userId} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">{u.businessName}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{u.name} · {u.email}</div>
                  </div>
                  <span className="font-mono font-bold tabular-nums text-sky-600 dark:text-sky-400 shrink-0">
                    {u.count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
