'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, RefreshCw, ShieldCheck, ShieldAlert } from 'lucide-react';
import { FeedbackHost } from '@/components/Feedback';
import { BrandLogo } from '@/components/BrandLogo';
import { ROUTES } from '@/lib/routes';
import { adminFetch, setCloudflareClearanceToken } from './adminApiClient';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          action?: string;
          theme?: 'light' | 'dark' | 'auto';
          callback: (token: string) => void;
          'error-callback'?: () => void;
          'expired-callback'?: () => void;
        }
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId?: string) => void;
    };
  }
}

interface CloudflareGateProps {
  mode: 'challenge' | 'access_blocked' | 'setup_needed';
  isDarkMode: boolean;
  siteKey?: string | null;
  message?: string;
  onVerified: () => void;
  onRetry: () => void;
}

const TURNSTILE_SCRIPT_ID = 'cloudflare-turnstile-script';
const TURNSTILE_SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

export function CloudflareGate({
  mode,
  isDarkMode,
  siteKey,
  message,
  onVerified,
  onRetry,
}: CloudflareGateProps) {
  const widgetContainerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);

  const [scriptLoaded, setScriptLoaded] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [errorText, setErrorText] = useState('');

  useEffect(() => {
    if (mode !== 'challenge' || !siteKey) return;

    if (window.turnstile) {
      setScriptLoaded(true);
      return;
    }

    const existing = document.getElementById(TURNSTILE_SCRIPT_ID) as HTMLScriptElement | null;
    if (existing) {
      const handleLoad = () => setScriptLoaded(true);
      existing.addEventListener('load', handleLoad);
      return () => existing.removeEventListener('load', handleLoad);
    }

    const script = document.createElement('script');
    script.id = TURNSTILE_SCRIPT_ID;
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => setScriptLoaded(true);
    script.onerror = () => {
      setErrorText('Não foi possível carregar o desafio da Cloudflare. Verifique a ligação ou bloqueadores de anúncios.');
    };
    document.head.appendChild(script);
  }, [mode, siteKey]);

  useEffect(() => {
    if (mode !== 'challenge' || !siteKey || !scriptLoaded || !widgetContainerRef.current || !window.turnstile) {
      return;
    }

    setErrorText('');
    const container = widgetContainerRef.current;

    const handleToken = async (token: string) => {
      setVerifying(true);
      setErrorText('');
      const res = await adminFetch<{ ok: boolean; clearanceToken?: string }>(
        '/api/admin/cloudflare/verify',
        {
          method: 'POST',
          body: JSON.stringify({ 'cf-turnstile-response': token }),
        }
      );

      if (res.ok && res.data?.ok) {
        if (res.data.clearanceToken) {
          setCloudflareClearanceToken(res.data.clearanceToken);
        }
        onVerified();
      } else {
        setErrorText(res.error || 'A validação Cloudflare falhou. Tente novamente.');
        if (widgetIdRef.current && window.turnstile) {
          window.turnstile.reset(widgetIdRef.current);
        }
      }
      setVerifying(false);
    };

    const widgetId = window.turnstile.render(container, {
      sitekey: siteKey,
      action: 'admin_access',
      theme: isDarkMode ? 'dark' : 'light',
      callback: (token: string) => {
        void handleToken(token);
      },
      'error-callback': () => {
        setErrorText('Erro ao executar o desafio Cloudflare. Clique em tentar novamente.');
      },
      'expired-callback': () => {
        setErrorText('A verificação expirou. Conclua novamente para aceder.');
      },
    });
    widgetIdRef.current = widgetId;

    return () => {
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore cleanup issues
        }
        widgetIdRef.current = null;
      }
    };
  }, [isDarkMode, mode, onVerified, scriptLoaded, siteKey]);

  const wrapperClass = `min-h-[100dvh] flex items-center justify-center p-6 ${
    isDarkMode ? 'dark bg-[#09090B] text-white' : 'bg-[#F8FAFC] text-slate-900'
  }`;

  if (mode === 'setup_needed') {
    return (
      <div className={wrapperClass}>
        <FeedbackHost />
        <div className="max-w-lg w-full rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] p-7 flex flex-col gap-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-sky-500/10 text-[#0EA5E9]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-[-0.02em]">
                Ativar Proteção Cloudflare
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                A sua conta admin foi validada. Falta ligar a Cloudflare no servidor.
              </p>
            </div>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            O widget Turnstile já está integrado neste projeto com a chave pública <code className="font-mono text-sky-600 dark:text-sky-400">0x4AAAAAAHJcMkf6wvSSMKTs</code>. Falta apenas adicionar a chave secreta nas variáveis do servidor:
          </p>

          <ol className="text-xs sm:text-sm space-y-2.5 list-decimal list-inside text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl p-4">
            <li>
              <code className="font-mono text-sky-600 dark:text-sky-400">CLOUDFLARE_TURNSTILE_SECRET_KEY</code> (chave secreta do widget no servidor)
            </li>
            <li>
              <em>(Opcional em produção)</em> <code className="font-mono text-sky-600 dark:text-sky-400">CLOUDFLARE_TURNSTILE_HOSTNAMES</code> com os domínios permitidos separados por vírgula (sem <code className="font-mono">localhost</code>)
            </li>
          </ol>

          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Confirme também na Cloudflare que o domínio desta aplicação está incluído na lista de domínios autorizados do widget.
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link
              href={ROUTES.dashboard}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-zinc-900"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar ao painel</span>
            </Link>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0EA5E9] hover:bg-sky-600 text-white text-xs font-semibold"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Verificar novamente</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'access_blocked') {
    return (
      <div className={wrapperClass}>
        <FeedbackHost />
        <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] p-7 text-center flex flex-col items-center gap-4">
          <div className="p-3 rounded-xl bg-amber-500/10 text-amber-500">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold tracking-[-0.02em]">
            Cloudflare Access Obrigatório
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            {message || 'Este painel só pode ser aberto através do endereço protegido pelo Cloudflare Zero Trust Access.'}
          </p>
          <div className="flex items-center gap-2 mt-2">
            <Link
              href={ROUTES.dashboard}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar</span>
            </Link>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0EA5E9] hover:bg-sky-600 text-white text-xs font-semibold"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Tentar novamente</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={wrapperClass}>
      <FeedbackHost />
      <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] p-7 flex flex-col items-center text-center gap-5">
        <BrandLogo size="md" variant={isDarkMode ? 'dark' : 'light'} />

        <div className="space-y-1.5">
          <h1 className="text-xl font-bold tracking-[-0.02em]">
            Verificação Cloudflare
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            Confirme que é um administrador humano antes de desbloquear o painel.
          </p>
        </div>

        <div className="min-h-[68px] flex items-center justify-center w-full">
          {!scriptLoaded && !errorText && (
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin text-[#0EA5E9]" />
              <span>A carregar proteção Cloudflare...</span>
            </div>
          )}
          <div ref={widgetContainerRef} />
        </div>

        {verifying && (
          <div className="flex items-center gap-2 text-xs font-medium text-[#0EA5E9]">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>A validar assinatura no servidor...</span>
          </div>
        )}

        {errorText && (
          <div className="w-full rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200">
            {errorText}
          </div>
        )}

        <div className="w-full pt-2 border-t border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-2">
          <Link
            href={ROUTES.dashboard}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar ao painel</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              setErrorText('');
              if (widgetIdRef.current && window.turnstile) {
                window.turnstile.reset(widgetIdRef.current);
              } else {
                onRetry();
              }
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0EA5E9] hover:text-sky-400"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Recarregar</span>
          </button>
        </div>
      </div>
    </div>
  );
}
