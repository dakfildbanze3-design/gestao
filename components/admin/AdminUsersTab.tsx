'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  Download,
  ChevronLeft,
  ChevronRight,
  X,
  Shield,
  Ban,
  CheckCircle2,
  Trash2,
  Loader2,
  SlidersHorizontal,
} from 'lucide-react';
import type { AdminUserDetail, AdminUserRow } from '@/lib/adminTypes';
import { adminFetch, downloadAdminUsersCsv, formatShortDate } from './adminApiClient';
import { notify } from '@/components/Feedback';

interface AdminUsersTabProps {
  currentAdminId: string;
  externalSearch: string;
}

export function AdminUsersTab({ currentAdminId, externalSearch }: AdminUsersTabProps) {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [query, setQuery] = useState(externalSearch);
  const [roleFilter, setRoleFilter] = useState('all');
  const [planFilter, setPlanFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const [selectedUser, setSelectedUser] = useState<AdminUserDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [mutating, setMutating] = useState(false);

  const [reasonDraft, setReasonDraft] = useState('');
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<AdminUserRow | null>(null);

  useEffect(() => {
    setQuery(externalSearch);
    setPage(1);
  }, [externalSearch]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      limit: '15',
      role: roleFilter,
      plan: planFilter,
      status: statusFilter,
    });
    if (query.trim()) params.set('q', query.trim());

    const res = await adminFetch<{
      users: AdminUserRow[];
      total: number;
      totalPages: number;
    }>(`/api/admin/users?${params.toString()}`);

    if (res.ok && res.data) {
      setUsers(res.data.users);
      setTotal(res.data.total);
      setTotalPages(res.data.totalPages);
    } else {
      notify(res.error || 'Erro ao carregar utilizadores.');
    }
    setLoading(false);
  }, [page, query, roleFilter, planFilter, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadUsers();
    }, 180);
    return () => clearTimeout(t);
  }, [loadUsers]);

  const handleOpenDetail = async (userRow: AdminUserRow) => {
    setDetailLoading(true);
    setReasonDraft(userRow.suspendedReason || '');
    const res = await adminFetch<{ user: AdminUserDetail }>(`/api/admin/users/${userRow.id}`);
    if (res.ok && res.data) {
      setSelectedUser(res.data.user);
    } else {
      notify(res.error || 'Não foi possível abrir detalhes da conta.');
    }
    setDetailLoading(false);
  };

  const handleUpdateUser = async (
    targetId: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) => {
    setMutating(true);
    const res = await adminFetch<{ success: boolean }>(`/api/admin/users/${targetId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    setMutating(false);

    if (res.ok) {
      notify(successMsg);
      await loadUsers();
      if (selectedUser?.id === targetId) {
        const fresh = await adminFetch<{ user: AdminUserDetail }>(`/api/admin/users/${targetId}`);
        if (fresh.ok && fresh.data) setSelectedUser(fresh.data.user);
      }
    } else {
      notify(res.error || 'Falha ao atualizar utilizador.');
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!confirmDeleteUser) return;
    setMutating(true);
    const res = await adminFetch<{ success: boolean }>(`/api/admin/users/${confirmDeleteUser.id}`, {
      method: 'DELETE',
    });
    setMutating(false);

    if (res.ok) {
      notify('Conta eliminada definitivamente.');
      if (selectedUser?.id === confirmDeleteUser.id) setSelectedUser(null);
      setConfirmDeleteUser(null);
      await loadUsers();
    } else {
      notify(res.error || 'Erro ao eliminar conta.');
    }
  };

  const handleExport = async () => {
    setExporting(true);
    const params = new URLSearchParams({
      role: roleFilter,
      plan: planFilter,
      status: statusFilter,
    });
    if (query.trim()) params.set('q', query.trim());
    const ok = await downloadAdminUsersCsv(params.toString());
    setExporting(false);
    if (!ok) notify('Erro ao exportar lista CSV.');
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Procurar por nome, e-mail ou loja..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm text-slate-900 dark:text-white focus:border-sky-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filtrar por plano"
            value={planFilter}
            onChange={(e) => {
              setPlanFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <option value="all">Todos os planos</option>
            <option value="free">Gratuito</option>
            <option value="pro">Empresarial</option>
          </select>

          <select
            aria-label="Filtrar por estado"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <option value="all">Todos os estados</option>
            <option value="active">Ativas</option>
            <option value="suspended">Suspensas</option>
          </select>

          <select
            aria-label="Filtrar por função"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <option value="all">Todas as funções</option>
            <option value="owner">Proprietário</option>
            <option value="admin">Admin</option>
          </select>

          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0EA5E9] hover:bg-sky-600 text-white text-xs font-semibold transition-colors disabled:opacity-60"
          >
            {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            <span>Exportar CSV</span>
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>{total} conta(s) encontrada(s)</span>
          <span className="hidden sm:inline">Dados operacionais privados mantêm-se isolados por loja</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-zinc-900/60 text-xs font-medium text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3">Utilizador / Loja</th>
                <th className="px-4 py-3">Plano</th>
                <th className="px-4 py-3">Função</th>
                <th className="px-4 py-3 tabular-nums">Produtos</th>
                <th className="px-4 py-3 tabular-nums">Transações</th>
                <th className="px-4 py-3 tabular-nums">IA</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-5 py-3 text-right">Gerir</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-slate-500 dark:text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
                    A carregar utilizadores...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-slate-500 dark:text-slate-400">
                    Nenhuma conta corresponde aos filtros atuais.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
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
                      {u.metrics.products}
                    </td>
                    <td className="px-4 py-3 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {u.metrics.transactions}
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
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void handleOpenDetail(u)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-sky-500 transition-colors"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>Gerir</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-5 py-3 border-t border-slate-200 dark:border-zinc-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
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

      {/* User Detail Drawer */}
      {(selectedUser || detailLoading) && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-end"
          onClick={() => !mutating && setSelectedUser(null)}
        >
          <div
            role="dialog"
            aria-label="Detalhes do utilizador"
            className="w-full max-w-md bg-white dark:bg-[#11141A] border-l border-slate-200 dark:border-zinc-800 h-full overflow-y-auto p-6 flex flex-col gap-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold tracking-[-0.02em] text-slate-900 dark:text-white">
                  {selectedUser?.businessName || 'A carregar...'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedUser?.fullName} · {selectedUser?.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                aria-label="Fechar detalhes"
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {detailLoading || !selectedUser ? (
              <div className="py-12 text-center text-sm text-slate-500">
                <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
                A carregar resumo...
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl border border-slate-200 dark:border-zinc-800 p-3">
                    <div className="text-slate-500 dark:text-slate-400">Produtos</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                      {selectedUser.metrics.products}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-zinc-800 p-3">
                    <div className="text-slate-500 dark:text-slate-400">Transações</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                      {selectedUser.metrics.transactions}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-zinc-800 p-3">
                    <div className="text-slate-500 dark:text-slate-400">Mensagens IA (30d)</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                      {selectedUser.aiUsage30d}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-zinc-800 p-3">
                    <div className="text-slate-500 dark:text-slate-400">Moeda</div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white mt-1 truncate">
                      {selectedUser.currency}
                    </div>
                  </div>
                </div>

                <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1 border-t border-b border-slate-200 dark:border-zinc-800 py-3">
                  <p>Criado em: <span className="text-slate-900 dark:text-white font-medium">{formatShortDate(selectedUser.createdAt)}</span></p>
                  <p>Última atividade: <span className="text-slate-900 dark:text-white font-medium">{formatShortDate(selectedUser.lastActivityAt)}</span></p>
                  {selectedUser.planExpiresAt && (
                    <p>Expiração do plano: <span className="text-slate-900 dark:text-white font-medium">{formatShortDate(selectedUser.planExpiresAt)}</span></p>
                  )}
                  {selectedUser.suspendedReason && (
                    <p className="text-rose-600 dark:text-rose-400">Motivo suspensão: {selectedUser.suspendedReason}</p>
                  )}
                </div>

                {/* Plan actions */}
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Plano da Conta
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={mutating || selectedUser.plan === 'free'}
                      onClick={() =>
                        void handleUpdateUser(
                          selectedUser.id,
                          { plan: 'free', planExpiresAt: null, reason: 'Alterado para plano gratuito.' },
                          'Conta alterada para Plano Gratuito.'
                        )
                      }
                      className="py-2 px-3 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-slate-800 dark:text-white disabled:opacity-40"
                    >
                      Gratuito
                    </button>
                    <button
                      type="button"
                      disabled={mutating || selectedUser.plan === 'pro'}
                      onClick={() => {
                        const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
                        void handleUpdateUser(
                          selectedUser.id,
                          { plan: 'pro', planExpiresAt: expires, reason: 'Ativação manual (30 dias).' },
                          'Plano Empresarial ativado por 30 dias.'
                        );
                      }}
                      className="py-2 px-3 rounded-xl bg-[#0EA5E9] hover:bg-sky-600 text-white text-xs font-semibold disabled:opacity-40"
                    >
                      Ativar Empresarial (30d)
                    </button>
                  </div>
                </div>

                {/* Role toggle */}
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Permissão de Administração
                  </label>
                  <button
                    type="button"
                    disabled={mutating || selectedUser.id === currentAdminId}
                    onClick={() =>
                      void handleUpdateUser(
                        selectedUser.id,
                        {
                          role: selectedUser.role === 'admin' ? 'owner' : 'admin',
                          reason: 'Alteração de função administrativa.',
                        },
                        selectedUser.role === 'admin'
                          ? 'Acesso de administrador removido.'
                          : 'Utilizador promovido a administrador.'
                      )
                    }
                    className="inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-slate-800 dark:text-white hover:border-sky-500 disabled:opacity-40"
                  >
                    <Shield className="w-4 h-4 text-sky-500" />
                    <span>
                      {selectedUser.id === currentAdminId
                        ? 'Esta é a sua conta admin atual'
                        : selectedUser.role === 'admin'
                          ? 'Remover acesso Admin'
                          : 'Promover a Admin'}
                    </span>
                  </button>
                </div>

                {/* Suspend / Reactivate */}
                <div className="flex flex-col gap-2">
                  <label htmlFor="admin-suspend-reason" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Suspensão de Acesso (opcional motivo)
                  </label>
                  <input
                    id="admin-suspend-reason"
                    type="text"
                    value={reasonDraft}
                    onChange={(e) => setReasonDraft(e.target.value)}
                    placeholder="Ex.: Uso indevido da plataforma"
                    maxLength={200}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={mutating || selectedUser.id === currentAdminId}
                    onClick={() =>
                      void handleUpdateUser(
                        selectedUser.id,
                        {
                          status: selectedUser.status === 'suspended' ? 'active' : 'suspended',
                          suspendedReason: reasonDraft.trim() || 'Suspenso pela administração.',
                        },
                        selectedUser.status === 'suspended' ? 'Conta reativada.' : 'Conta suspensa.'
                      )
                    }
                    className="inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-slate-800 dark:text-white hover:border-rose-500 disabled:opacity-40"
                  >
                    {selectedUser.status === 'suspended' ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        <span>Reativar Conta</span>
                      </>
                    ) : (
                      <>
                        <Ban className="w-4 h-4 text-rose-500" />
                        <span>Suspender Conta</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Hard delete */}
                {selectedUser.id !== currentAdminId && (
                  <div className="pt-3 border-t border-slate-200 dark:border-zinc-800">
                    <button
                      type="button"
                      disabled={mutating}
                      onClick={() => setConfirmDeleteUser(selectedUser)}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-rose-300 dark:border-rose-800/80 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Eliminar Conta Definitivamente</span>
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Explicit Delete Confirmation Modal */}
      {confirmDeleteUser && (
        <div
          className="fixed inset-0 z-[60] bg-black/70 flex items-center justify-center p-4"
          onClick={() => !mutating && setConfirmDeleteUser(null)}
        >
          <div
            role="dialog"
            aria-label="Confirmar eliminação de conta"
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#11141A] border border-slate-200 dark:border-zinc-800 p-5 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 className="text-base font-bold text-slate-900 dark:text-white">
              Eliminar conta definitivamente?
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Esta ação apaga <strong className="text-slate-900 dark:text-white">{confirmDeleteUser.email}</strong> e todos os dados associados. Não pode ser desfeita.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={mutating}
                onClick={() => setConfirmDeleteUser(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={mutating}
                onClick={() => void handleDeleteConfirmed()}
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {mutating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirmar Eliminação</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
