'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Loader2, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import type { AdminAuditLogRow } from '@/lib/adminTypes';
import { adminFetch, formatDateTime } from './adminApiClient';
import { notify } from '@/components/Feedback';

const ACTION_LABELS: Record<string, string> = {
  'user.update': 'Atualizou conta',
  'user.delete': 'Eliminou conta',
  'feedback.hide': 'Ocultou feedback',
  'feedback.publish': 'Publicou feedback',
  'feedback.delete': 'Eliminou feedback',
  'announcement.create': 'Criou aviso global',
  'announcement.activate': 'Ativou aviso global',
  'announcement.deactivate': 'Desativou aviso global',
  'announcement.delete': 'Eliminou aviso global',
};

export function AdminAuditTab() {
  const [logs, setLogs] = useState<AdminAuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [migrationReady, setMigrationReady] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [query, setQuery] = useState('');
  const [actionFilter, setActionFilter] = useState('all');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      limit: '25',
      action: actionFilter,
    });
    if (query.trim()) params.set('q', query.trim());

    const res = await adminFetch<{
      logs: AdminAuditLogRow[];
      totalPages: number;
      migrationReady: boolean;
    }>(`/api/admin/audit?${params.toString()}`);

    if (res.ok && res.data) {
      setLogs(res.data.logs);
      setTotalPages(res.data.totalPages);
      setMigrationReady(res.data.migrationReady);
    } else {
      notify(res.error || 'Erro ao carregar auditoria.');
    }
    setLoading(false);
  }, [page, actionFilter, query]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadLogs();
    }, 180);
    return () => clearTimeout(t);
  }, [loadLogs]);

  return (
    <div className="flex flex-col gap-4">
      {!migrationReady && (
        <div className="rounded-xl border border-amber-300/70 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-950 dark:text-amber-100">
          Tabela <code>admin_audit_logs</code> ainda não criada. Execute a migration SQL no Supabase para ativar o histórico de auditoria.
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Procurar admin, alvo ou motivo..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm text-slate-900 dark:text-white"
          />
        </div>
        <select
          aria-label="Filtrar ação"
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-xs font-medium text-slate-700 dark:text-slate-200"
        >
          <option value="all">Todas as ações</option>
          <option value="user.">Utilizadores</option>
          <option value="feedback.">Feedbacks</option>
          <option value="announcement.">Avisos globais</option>
        </select>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-zinc-900/60 text-xs font-medium text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3">Data</th>
                <th className="px-4 py-3">Administrador</th>
                <th className="px-4 py-3">Ação</th>
                <th className="px-4 py-3">Alvo</th>
                <th className="px-5 py-3">Motivo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                    <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
                    A carregar histórico...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                    Nenhuma ação administrativa registada ainda.
                  </td>
                </tr>
              ) : (
                logs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70 dark:hover:bg-zinc-900/40">
                    <td className="px-5 py-3 text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatDateTime(entry.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-800 dark:text-slate-200">
                      {entry.actorEmail}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-sky-600 dark:text-sky-400 whitespace-nowrap">
                      {ACTION_LABELS[entry.action] || entry.action}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300 truncate max-w-[200px]">
                      {entry.targetLabel || entry.targetId || '—'}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-500 dark:text-slate-400 max-w-[260px] truncate">
                      {entry.reason || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-3 border-t border-slate-200 dark:border-zinc-800 flex items-center justify-between text-xs text-slate-500">
          <span>
            Página {page} de {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Página anterior"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Próxima página"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
