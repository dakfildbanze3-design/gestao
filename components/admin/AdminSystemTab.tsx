'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Loader2, Megaphone, Trash2, Power, Database, RefreshCw } from 'lucide-react';
import type { AdminSystemData, AnnouncementSeverity } from '@/lib/adminTypes';
import { adminFetch, formatDateTime } from './adminApiClient';
import { notify } from '@/components/Feedback';

export function AdminSystemTab() {
  const [data, setData] = useState<AdminSystemData | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [severity, setSeverity] = useState<AnnouncementSeverity>('info');
  const [expiresAt, setExpiresAt] = useState('');

  const loadSystem = useCallback(async () => {
    setLoading(true);
    const res = await adminFetch<AdminSystemData>('/api/admin/system');
    if (res.ok && res.data) {
      setData(res.data);
    } else {
      notify(res.error || 'Erro ao carregar estado do sistema.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadSystem();
  }, [loadSystem]);

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setCreating(true);
    const res = await adminFetch<{ success: boolean }>('/api/admin/system', {
      method: 'POST',
      body: JSON.stringify({
        title: title.trim(),
        message: message.trim(),
        severity,
        isActive: true,
        expiresAt: expiresAt || null,
      }),
    });
    setCreating(false);
    if (res.ok) {
      notify('Aviso global publicado.');
      setTitle('');
      setMessage('');
      setExpiresAt('');
      await loadSystem();
    } else {
      notify(res.error || 'Não foi possível criar o aviso.');
    }
  };

  const handleToggle = async (id: string, isActive: boolean) => {
    const res = await adminFetch<{ success: boolean }>(`/api/admin/announcements/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    });
    if (res.ok) {
      notify(isActive ? 'Aviso reativado.' : 'Aviso desativado.');
      await loadSystem();
    } else {
      notify(res.error || 'Erro ao atualizar aviso.');
    }
  };

  const handleDelete = async (id: string) => {
    const res = await adminFetch<{ success: boolean }>(`/api/admin/announcements/${id}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      notify('Aviso eliminado.');
      await loadSystem();
    } else {
      notify(res.error || 'Erro ao eliminar aviso.');
    }
  };

  if (loading && !data) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] py-16 text-center text-sm text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
        A verificar serviços...
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Services Health */}
      <section className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Saúde dos Serviços
          </h2>
          <button
            type="button"
            onClick={() => void loadSystem()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {data?.services.map((svc) => (
            <div
              key={svc.name}
              className="rounded-xl border border-slate-200 dark:border-zinc-800 p-3.5 flex items-start gap-3"
            >
              <span
                className={`w-2.5 h-2.5 rounded-full mt-1 shrink-0 ${
                  svc.status === 'ok'
                    ? 'bg-emerald-500'
                    : svc.status === 'warning'
                      ? 'bg-amber-500'
                      : 'bg-rose-500'
                }`}
              />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 dark:text-white">{svc.name}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{svc.detail}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Global Announcements Manager */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <section className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] p-5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-4">
            <Megaphone className="w-4 h-4 text-sky-500" />
            Publicar Aviso Global
          </h3>
          <form onSubmit={handleCreateAnnouncement} className="flex flex-col gap-3">
            <input
              type="text"
              required
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Título do aviso (ex.: Manutenção programada)"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm text-slate-900 dark:text-white"
            />
            <textarea
              required
              maxLength={400}
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Mensagem curta exibida no topo do painel das lojas..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm text-slate-900 dark:text-white resize-none"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                aria-label="Tipo de aviso"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as AnnouncementSeverity)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <option value="info">Informativo</option>
                <option value="warning">Alerta / Manutenção</option>
                <option value="success">Novidade</option>
              </select>
              <input
                type="date"
                aria-label="Data de expiração opcional"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-xs text-slate-700 dark:text-slate-200"
              />
            </div>
            <button
              type="submit"
              disabled={creating || !data?.migrationReady}
              className="mt-1 py-2.5 px-4 rounded-xl bg-[#0EA5E9] hover:bg-sky-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {creating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Publicar Aviso</span>
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-200 dark:border-zinc-800 space-y-2.5">
            {(data?.announcements || []).length === 0 ? (
              <p className="text-xs text-slate-500">Nenhum aviso publicado.</p>
            ) : (
              data?.announcements.map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl border border-slate-200 dark:border-zinc-800 p-3 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                      <span className={`w-1.5 h-1.5 rounded-full ${a.isActive ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                      <span className="truncate">{a.title}</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                      {a.message}
                    </p>
                    <p className="text-[10px] font-mono text-slate-400 mt-1">
                      {formatDateTime(a.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleToggle(a.id, !a.isActive)}
                      aria-label={a.isActive ? 'Desativar aviso' : 'Ativar aviso'}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 text-slate-500 hover:text-sky-500"
                    >
                      <Power className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(a.id)}
                      aria-label="Eliminar aviso"
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Table Row Counts */}
        <section className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] p-5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-4">
            <Database className="w-4 h-4 text-sky-500" />
            Contagem de Tabelas no Supabase
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-zinc-800/80 text-xs">
            {data?.tables.map((t) => (
              <div key={t.name} className="py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-medium text-slate-800 dark:text-slate-200">{t.label}</span>
                  <span className="ml-2 font-mono text-[11px] text-slate-400">{t.name}</span>
                  {t.legacy && (
                    <span className="ml-2 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                      legado
                    </span>
                  )}
                </div>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {t.rows === null ? '—' : t.rows.toLocaleString('pt-MZ')}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
