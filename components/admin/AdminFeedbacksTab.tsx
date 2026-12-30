'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Search, EyeOff, CheckCircle2, Trash2, Loader2, Star } from 'lucide-react';
import type { AdminFeedbackRow } from '@/lib/adminTypes';
import { adminFetch, formatDateTime } from './adminApiClient';
import { notify } from '@/components/Feedback';

export function AdminFeedbacksTab() {
  const [feedbacks, setFeedbacks] = useState<AdminFeedbackRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [migrationReady, setMigrationReady] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [ratingFilter, setRatingFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AdminFeedbackRow | null>(null);

  const loadFeedbacks = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ status: statusFilter, rating: ratingFilter });
    if (query.trim()) params.set('q', query.trim());
    const res = await adminFetch<{ feedbacks: AdminFeedbackRow[]; migrationReady: boolean }>(
      `/api/admin/feedbacks?${params.toString()}`
    );
    if (res.ok && res.data) {
      setFeedbacks(res.data.feedbacks);
      setMigrationReady(res.data.migrationReady);
    } else {
      notify(res.error || 'Erro ao carregar feedbacks.');
    }
    setLoading(false);
  }, [statusFilter, ratingFilter, query]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadFeedbacks();
    }, 180);
    return () => clearTimeout(t);
  }, [loadFeedbacks]);

  const handleToggleStatus = async (fb: AdminFeedbackRow) => {
    const nextStatus = fb.status === 'hidden' ? 'published' : 'hidden';
    setBusyId(fb.id);
    const res = await adminFetch<{ success: boolean }>(`/api/admin/feedbacks/${encodeURIComponent(fb.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    setBusyId(null);
    if (res.ok) {
      notify(nextStatus === 'hidden' ? 'Feedback ocultado da vitrine pública.' : 'Feedback publicado.');
      await loadFeedbacks();
    } else {
      notify(res.error || 'Erro ao moderar feedback.');
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setBusyId(confirmDelete.id);
    const res = await adminFetch<{ success: boolean }>(`/api/admin/feedbacks/${encodeURIComponent(confirmDelete.id)}`, {
      method: 'DELETE',
    });
    setBusyId(null);
    if (res.ok) {
      notify('Feedback eliminado.');
      setConfirmDelete(null);
      await loadFeedbacks();
    } else {
      notify(res.error || 'Erro ao eliminar feedback.');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {!migrationReady && (
        <div className="rounded-xl border border-amber-300/70 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-950 dark:text-amber-100">
          Execute a migration SQL mais recente para ativar a coluna de estado (<strong>published / hidden</strong>) na tabela <code>feedbacks</code>.
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Pesquisar autor ou comentário..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm text-slate-900 dark:text-white"
          />
        </div>
        <select
          aria-label="Filtrar estado do feedback"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-xs font-medium text-slate-700 dark:text-slate-200"
        >
          <option value="all">Todos os estados</option>
          <option value="published">Publicados</option>
          <option value="hidden">Ocultos</option>
        </select>
        <select
          aria-label="Filtrar avaliação"
          value={ratingFilter}
          onChange={(e) => setRatingFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-xs font-medium text-slate-700 dark:text-slate-200"
        >
          <option value="all">Todas as notas</option>
          <option value="5">5 estrelas</option>
          <option value="4">4 estrelas</option>
          <option value="3">3 estrelas</option>
          <option value="2">2 estrelas</option>
          <option value="1">1 estrela</option>
        </select>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] divide-y divide-slate-100 dark:divide-zinc-800/80">
        {loading ? (
          <div className="py-12 text-center text-sm text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
            A carregar feedbacks...
          </div>
        ) : feedbacks.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            Nenhum feedback encontrado.
          </div>
        ) : (
          feedbacks.map((fb) => (
            <div key={fb.id} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-sm text-slate-900 dark:text-white">{fb.authorName}</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">· {fb.role}</span>
                  <span className="inline-flex items-center gap-0.5 text-xs font-mono text-amber-500">
                    {fb.rating}
                    <Star className="w-3 h-3 fill-amber-500" />
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <span className={`w-1.5 h-1.5 rounded-full ${fb.status === 'hidden' ? 'bg-amber-500' : 'bg-emerald-500'}`} />
                    {fb.status === 'hidden' ? 'Oculto' : 'Publicado'}
                  </span>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed break-words">
                  {fb.comment}
                </p>
                <p className="text-[11px] text-slate-400 font-mono">{formatDateTime(fb.createdAt)}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busyId === fb.id}
                  onClick={() => void handleToggleStatus(fb)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-sky-500 disabled:opacity-50"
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
                <button
                  type="button"
                  disabled={busyId === fb.id}
                  onClick={() => setConfirmDelete(fb)}
                  aria-label={`Eliminar feedback de ${fb.authorName}`}
                  className="p-2 rounded-lg border border-slate-200 dark:border-zinc-700 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => !busyId && setConfirmDelete(null)}
        >
          <div
            role="dialog"
            aria-label="Confirmar eliminação de feedback"
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#11141A] border border-slate-200 dark:border-zinc-800 p-5 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 className="text-base font-bold text-slate-900 dark:text-white">
              Eliminar avaliação?
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Comentário de <strong className="text-slate-900 dark:text-white">{confirmDelete.authorName}</strong> será removido permanentemente.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busyId === confirmDelete.id}
                onClick={() => void handleDelete()}
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
