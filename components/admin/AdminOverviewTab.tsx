'use client';

import React from 'react';
import {
  Users,
  Activity,
  Sparkles,
  Star,
  ArrowUpRight,
  EyeOff,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import type { AdminOverviewData } from '@/lib/adminTypes';
import { formatShortDate } from './adminApiClient';

interface AdminOverviewTabProps {
  data: AdminOverviewData;
  onNavigateTab: (tab: 'users' | 'feedbacks' | 'ai' | 'system') => void;
  onQuickModerateFeedback: (id: string, nextStatus: 'published' | 'hidden') => void;
}

export function AdminOverviewTab({
  data,
  onNavigateTab,
  onQuickModerateFeedback,
}: AdminOverviewTabProps) {
  const { kpis, series, recentFeedbacks, recentUsers, setupWarnings } = data;
  const maxVal = Math.max(
    4,
    ...series.map((p) => Math.max(p.users, p.aiEvents))
  );

  const cards = [
    {
      label: 'Total de Contas',
      value: kpis.totalUsers.toLocaleString('pt-MZ'),
      meta: `${kpis.proUsers} Empresarial · ${kpis.suspendedUsers} suspensas`,
      icon: Users,
    },
    {
      label: 'Ativos (30 dias)',
      value: kpis.activeUsers30d.toLocaleString('pt-MZ'),
      meta: `${kpis.activeUsers7d} ativos nos últimos 7 dias`,
      icon: Activity,
    },
    {
      label: 'Atividade de IA',
      value: (kpis.aiMessagesTotal + kpis.aiReportsTotal).toLocaleString('pt-MZ'),
      meta: `${kpis.aiMessagesTotal} msgs · ${kpis.aiReportsTotal} relatórios`,
      icon: Sparkles,
    },
    {
      label: 'Avaliação Média',
      value: kpis.totalFeedbacks > 0 ? kpis.avgRating.toFixed(2).replace('.', ',') : '—',
      meta: `${kpis.totalFeedbacks} avaliações · ${kpis.hiddenFeedbacks} ocultas`,
      icon: Star,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {setupWarnings.length > 0 && (
        <div className="rounded-xl border border-amber-300/70 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 flex items-start gap-3">
          <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
          <div className="text-xs sm:text-sm text-amber-950 dark:text-amber-100 space-y-1">
            {setupWarnings.map((w, idx) => (
              <p key={idx}>{w}</p>
            ))}
          </div>
        </div>
      )}

      {/* Row 1: 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] p-5 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {card.label}
                </span>
                <span className="p-2 rounded-lg bg-slate-100 dark:bg-zinc-900 text-sky-600 dark:text-sky-400">
                  <Icon className="w-4 h-4" />
                </span>
              </div>
              <div className="text-3xl font-bold tracking-[-0.03em] tabular-nums text-slate-900 dark:text-white">
                {card.value}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {card.meta}
              </p>
            </div>
          );
        })}
      </div>

      {/* Row 2: Growth chart + Recent Moderation */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.45fr_1fr] gap-4">
        <section className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] p-5 flex flex-col gap-5">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-base font-bold tracking-[-0.02em] text-slate-900 dark:text-white">
                Crescimento &amp; Uso de IA
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Últimos 6 meses registados no banco
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#0EA5E9]" />
                Uso de IA
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-400 dark:bg-zinc-500" />
                Novas Contas
              </span>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <div className="min-w-[340px] h-[220px] flex items-end justify-between gap-3 px-1 pt-4 border-b border-slate-200 dark:border-zinc-800 pb-2">
              {series.map((point) => {
                const aiHeight = Math.max(4, Math.round((point.aiEvents / maxVal) * 165));
                const userHeight = Math.max(4, Math.round((point.users / maxVal) * 165));
                return (
                  <div key={point.monthKey} className="flex-1 flex flex-col items-center gap-2">
                    <div className="w-full h-[170px] flex items-end justify-center gap-1.5">
                      <div
                        title={`${point.label}: ${point.aiEvents} eventos IA`}
                        style={{ height: `${aiHeight}px` }}
                        className="w-3 sm:w-4 rounded-t-md bg-[#0EA5E9] transition-all duration-300"
                      />
                      <div
                        title={`${point.label}: ${point.users} novas contas`}
                        style={{ height: `${userHeight}px` }}
                        className="w-3 sm:w-4 rounded-t-md bg-slate-300 dark:bg-zinc-700 transition-all duration-300"
                      />
                    </div>
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {point.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold tracking-[-0.02em] text-slate-900 dark:text-white">
                Moderação Recente
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Últimas avaliações recebidas
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('feedbacks')}
              className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
            >
              Ver todos
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentFeedbacks.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
              Ainda não há avaliações registadas.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-zinc-800/80">
              {recentFeedbacks.slice(0, 4).map((fb) => (
                <div key={fb.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {fb.authorName}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                        {fb.rating}/5 ★
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                      {fb.comment}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onQuickModerateFeedback(fb.id, fb.status === 'hidden' ? 'published' : 'hidden')
                    }
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-sky-500 transition-colors"
                  >
                    {fb.status === 'hidden' ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Publicar</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                        <span>Ocultar</span>
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Row 3: Recent Accounts Table */}
      <section className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-3">
          <h2 className="text-base font-bold tracking-[-0.02em] text-slate-900 dark:text-white">
            Utilizadores Recentes
          </h2>
          <button
            type="button"
            onClick={() => onNavigateTab('users')}
            className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
          >
            Gerir utilizadores
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-zinc-900/60 text-xs font-medium text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3">Utilizador / Loja</th>
                <th className="px-4 py-3">Plano</th>
                <th className="px-4 py-3">Função</th>
                <th className="px-4 py-3 tabular-nums">Uso IA</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-5 py-3 text-right">Registo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
              {recentUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-500 dark:text-slate-400">
                    Nenhuma conta encontrada.
                  </td>
                </tr>
              ) : (
                recentUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-zinc-900/40 transition-colors">
                    <td className="px-5 py-3">
                      <div className="font-semibold text-slate-900 dark:text-white truncate max-w-[220px]">
                        {u.businessName}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                        {u.fullName} · {u.email}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700 dark:text-slate-300">
                      {u.plan === 'pro' ? 'Empresarial' : 'Gratuito'}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700 dark:text-slate-300">
                      {u.role === 'admin' ? 'Admin' : 'Proprietário'}
                    </td>
                    <td className="px-4 py-3 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {u.metrics.aiMessages + u.metrics.aiReports}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            u.status === 'suspended' ? 'bg-rose-500' : 'bg-emerald-500'
                          }`}
                        />
                        {u.status === 'suspended' ? 'Suspensa' : 'Ativa'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {formatShortDate(u.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
