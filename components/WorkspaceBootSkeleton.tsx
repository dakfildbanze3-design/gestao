'use client';

import React from 'react';
import { AlertTriangle, LogOut, RefreshCw, ShieldBan } from 'lucide-react';

export function WorkspaceBootSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="A carregar dados da loja"
      className="flex flex-col gap-2.5 animate-pulse"
    >
      {/* Hero balance card skeleton */}
      <div className="rounded-xl bg-blue-700/85 dark:bg-blue-900/60 p-5 flex flex-col gap-2.5">
        <div className="h-3.5 w-28 rounded bg-white/25" />
        <div className="h-9 w-52 sm:w-64 rounded bg-white/30" />
        <div className="h-3.5 w-44 rounded bg-white/20" />
      </div>

      {/* 3 KPI metric skeletons */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 flex flex-col gap-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="h-3.5 w-24 rounded bg-gray-200 dark:bg-zinc-800" />
              <div className="h-4 w-4 rounded bg-gray-200 dark:bg-zinc-800" />
            </div>
            <div className="h-6 w-32 rounded bg-gray-200 dark:bg-zinc-800" />
          </div>
        ))}
      </div>

      {/* Chart skeleton */}
      <div className="rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="h-4 w-40 rounded bg-gray-200 dark:bg-zinc-800" />
          <div className="h-4 w-24 rounded bg-gray-200 dark:bg-zinc-800" />
        </div>
        <div className="h-40 w-full rounded-lg bg-gray-100 dark:bg-zinc-800/70" />
      </div>

      {/* Activity list skeleton */}
      <div className="rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 flex flex-col gap-2.5">
        <div className="flex items-center justify-between mb-1">
          <div className="h-5 w-36 rounded bg-gray-200 dark:bg-zinc-800" />
          <div className="h-4 w-28 rounded bg-gray-200 dark:bg-zinc-800" />
        </div>
        {[0, 1, 2].map((row) => (
          <div
            key={row}
            className="rounded-lg border border-gray-100 dark:border-zinc-800 bg-gray-50 dark:bg-zinc-950/40 p-3 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded bg-gray-200 dark:bg-zinc-800 shrink-0" />
              <div className="flex flex-col gap-1.5">
                <div className="h-3.5 w-36 sm:w-48 rounded bg-gray-200 dark:bg-zinc-800" />
                <div className="h-3 w-28 rounded bg-gray-200 dark:bg-zinc-800" />
              </div>
            </div>
            <div className="h-4 w-20 rounded bg-gray-200 dark:bg-zinc-800 shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function WorkspaceLoadErrorCard({
  onRetry,
  onSignOut,
}: {
  onRetry: () => void;
  onSignOut: () => void;
}) {
  return (
    <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-white dark:bg-zinc-900 p-6 sm:p-8 flex flex-col items-center text-center gap-4 max-w-lg mx-auto my-8 shadow-sm">
      <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
        <AlertTriangle className="w-6 h-6" />
      </div>
      <div className="flex flex-col gap-1.5">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
          Não foi possível carregar os dados da sua loja
        </h2>
        <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
          Ocorreu uma falha temporária de ligação ao servidor. Para proteger os seus registos e evitar mostrar valores incorretos, tente carregar novamente.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2.5 w-full pt-1">
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Tentar novamente</span>
        </button>
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-zinc-800 text-sm font-semibold transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>Terminar sessão</span>
        </button>
      </div>
    </div>
  );
}

export function AccountSuspendedNotice({
  reason,
  onSignOut,
}: {
  reason?: string;
  onSignOut: () => void;
}) {
  return (
    <div className="min-h-[100dvh] w-full flex items-center justify-center p-4 bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">
      <div className="w-full max-w-md rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-zinc-900 p-6 sm:p-8 flex flex-col items-center text-center gap-4 shadow-sm">
        <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center">
          <ShieldBan className="w-6 h-6" />
        </div>
        <div className="flex flex-col gap-1.5">
          <h1 className="text-xl font-bold text-gray-900 dark:text-white">
            Conta temporariamente suspensa
          </h1>
          <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
            O acesso a esta conta foi restringido pela administração do sistema.
          </p>
          {reason && (
            <p className="mt-2 text-xs sm:text-sm rounded-lg border border-rose-100 dark:border-rose-900/40 bg-rose-50/70 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200 px-3 py-2">
              Motivo: {reason}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-sm font-semibold hover:opacity-90 transition-opacity"
        >
          <LogOut className="w-4 h-4" />
          <span>Terminar sessão</span>
        </button>
      </div>
    </div>
  );
}
