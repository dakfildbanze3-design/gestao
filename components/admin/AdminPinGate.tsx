'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, KeyRound, Mail, Loader2, ShieldCheck } from 'lucide-react';
import { FeedbackHost, notify } from '@/components/Feedback';
import { BrandLogo } from '@/components/BrandLogo';
import { ROUTES } from '@/lib/routes';
import { adminFetch } from './adminApiClient';

interface AdminPinGateProps {
  isDarkMode: boolean;
  onVerified: () => void;
}

export function AdminPinGate({ isDarkMode, onVerified }: AdminPinGateProps) {
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !pin.trim()) {
      setErrorText('Preencha o e-mail e o PIN de segurança.');
      return;
    }

    setLoading(true);
    setErrorText('');

    const res = await adminFetch<{ success: boolean }>('/api/admin/pin/verify', {
      method: 'POST',
      body: JSON.stringify({ email: email.trim(), pin: pin.trim() }),
    });

    setLoading(false);
    if (res.ok) {
      notify('Autenticação de administrador bem-sucedida.');
      onVerified();
    } else {
      setErrorText(res.error || 'E-mail ou PIN incorreto.');
    }
  };

  const wrapperClass = `min-h-[100dvh] flex items-center justify-center p-6 ${
    isDarkMode ? 'dark bg-[#09090B] text-white' : 'bg-[#F8FAFC] text-slate-900'
  }`;

  return (
    <div className={wrapperClass}>
      <FeedbackHost />
      <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] p-7 flex flex-col items-center text-center gap-6">
        <BrandLogo size="md" variant={isDarkMode ? 'dark' : 'light'} />

        <div className="space-y-1.5">
          <div className="inline-flex items-center justify-center p-2.5 rounded-xl bg-sky-500/10 text-[#0EA5E9] mb-2">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold tracking-[-0.02em]">
            Confirmação de Administrador
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            Para aceder ao painel administrativo <code className="font-mono text-xs text-sky-500">/558</code>, introduza o seu e-mail de admin e o PIN de segurança.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="w-full flex flex-col gap-4 text-left">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-slate-400" />
              <span>E-mail do Administrador</span>
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ex.: dakfildbanze3@gmail.com"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm text-slate-900 dark:text-white outline-none focus:border-[#0EA5E9]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-slate-400" />
              <span>PIN de Segurança (6 dígitos)</span>
            </label>
            <input
              type="password"
              required
              maxLength={12}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="••••••"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm text-slate-900 dark:text-white outline-none focus:border-[#0EA5E9] tracking-widest font-mono"
            />
          </div>

          {errorText && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200">
              {errorText}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="mt-2 w-full py-2.5 px-4 rounded-xl bg-[#0EA5E9] hover:bg-sky-600 text-white text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 transition-all shadow-sm"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Desbloquear Painel Admin</span>
          </button>
        </form>

        <div className="w-full pt-4 border-t border-slate-200 dark:border-zinc-800 flex items-center justify-between text-xs">
          <Link
            href={ROUTES.dashboard}
            className="inline-flex items-center gap-1.5 font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar ao painel</span>
          </Link>
          <span className="text-[11px] font-mono text-slate-400">
            PIN padrão: <code>558558</code>
          </span>
        </div>
      </div>
    </div>
  );
}
