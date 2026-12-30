'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  MessageSquare,
  Sparkles,
  FileText,
  Server,
  Search,
  Moon,
  Sun,
  Menu,
  X,
  ArrowLeft,
  ShieldAlert,
  ShieldCheck,
  KeyRound,
  RefreshCw,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { SplashScreen } from '@/components/SplashScreen';
import { FeedbackHost, notify } from '@/components/Feedback';
import { supabaseService } from '@/lib/supabaseService';
import { ROUTES } from '@/lib/routes';
import type { AdminOverviewData } from '@/lib/adminTypes';
import { adminFetch, setCloudflareClearanceToken } from './adminApiClient';
import { CloudflareGate } from './CloudflareGate';
import { AdminOverviewTab } from './AdminOverviewTab';
import { AdminUsersTab } from './AdminUsersTab';
import { AdminFeedbacksTab } from './AdminFeedbacksTab';
import { AdminAiUsageTab } from './AdminAiUsageTab';
import { AdminAuditTab } from './AdminAuditTab';
import { AdminSystemTab } from './AdminSystemTab';

type AdminTab = 'overview' | 'users' | 'feedbacks' | 'ai' | 'audit' | 'system';

const NAV_ITEMS: Array<{ id: AdminTab; label: string; icon: React.ElementType }> = [
  { id: 'overview', label: 'Visão Geral', icon: LayoutDashboard },
  { id: 'users', label: 'Utilizadores', icon: Users },
  { id: 'feedbacks', label: 'Feedbacks', icon: MessageSquare },
  { id: 'ai', label: 'Uso de IA', icon: Sparkles },
  { id: 'audit', label: 'Auditoria', icon: FileText },
  { id: 'system', label: 'Sistema', icon: Server },
];

export function AdminDashboard() {
  const router = useRouter();
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [hasLoadedTheme, setHasLoadedTheme] = useState(false);

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [adminProfile, setAdminProfile] = useState<{ id: string; email: string; fullName: string } | null>(null);
  const [accessState, setAccessState] = useState<
    | 'loading'
    | 'ok'
    | 'forbidden'
    | 'unauthenticated'
    | 'setup_needed'
    | 'cloudflare_setup_needed'
    | 'cloudflare_access_blocked'
    | 'cloudflare_challenge'
  >('loading');
  const [accessMessage, setAccessMessage] = useState('');
  const [turnstileSiteKey, setTurnstileSiteKey] = useState<string | null>(null);
  const [cloudflareMode, setCloudflareMode] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [headerSearch, setHeaderSearch] = useState('');

  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem('business_dark_mode');
    const prefersDark =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    const nextDark = saved === null ? prefersDark : saved === 'true';
    setIsDarkMode(nextDark);
    setHasLoadedTheme(true);
  }, []);

  useEffect(() => {
    if (!hasLoadedTheme) return;
    document.documentElement.classList.toggle('dark', isDarkMode);
    document.documentElement.dataset.theme = isDarkMode ? 'dark' : 'light';
  }, [hasLoadedTheme, isDarkMode]);

  const toggleDarkMode = () => {
    const next = !isDarkMode;
    setIsDarkMode(next);
    try {
      localStorage.setItem('business_dark_mode', String(next));
    } catch {
      // ignore storage errors
    }
  };

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    const res = await adminFetch<AdminOverviewData>('/api/admin/overview');
    if (res.ok && res.data) {
      setOverview(res.data);
      setAccessState('ok');
    } else if (res.cloudflareSetupNeeded) {
      setAccessState('cloudflare_setup_needed');
      setAccessMessage(res.error || 'Configure a Cloudflare no servidor.');
    } else if (res.cloudflareRequired) {
      setCloudflareClearanceToken(null);
      setAccessState('cloudflare_challenge');
      setAccessMessage(res.error || 'Conclua novamente a verificação Cloudflare.');
    } else if (res.serviceRoleMissing || res.status === 503) {
      setAccessState('setup_needed');
      setAccessMessage(res.error || 'Configure SUPABASE_SERVICE_ROLE_KEY no servidor.');
    } else if (res.status === 401) {
      setAccessState('unauthenticated');
    } else if (res.status === 403) {
      setAccessState('forbidden');
      setAccessMessage(res.error || 'Acesso restrito a administradores.');
    } else {
      notify(res.error || 'Erro ao carregar resumo.');
    }
    setOverviewLoading(false);
  }, []);

  const verifyAccess = useCallback(async () => {
    setCheckingAuth(true);
    const token = await supabaseService.getAccessToken();
    if (!token) {
      setAccessState('unauthenticated');
      setCheckingAuth(false);
      router.replace(`${ROUTES.login}?next=${encodeURIComponent(ROUTES.admin)}`);
      return;
    }

    const me = await adminFetch<{
      isAdmin: boolean;
      profile: { id: string; email: string; fullName: string };
      serviceRoleConfigured: boolean;
      cloudflare?: {
        ok: boolean;
        mode: string;
        setupNeeded: boolean;
        accessRequired: boolean;
        turnstileRequired: boolean;
        turnstileSiteKey: string | null;
        statusMessage: string;
      };
    }>('/api/admin/me');

    if (me.ok && me.data?.isAdmin) {
      setAdminProfile(me.data.profile);
      const cf = me.data.cloudflare;
      setCloudflareMode(cf?.mode || null);
      setTurnstileSiteKey(cf?.turnstileSiteKey || null);

      if (cf?.setupNeeded) {
        setAccessState('cloudflare_setup_needed');
        setAccessMessage(cf.statusMessage);
      } else if (cf?.accessRequired) {
        setAccessState('cloudflare_access_blocked');
        setAccessMessage(cf.statusMessage);
      } else if (cf?.turnstileRequired) {
        setAccessState('cloudflare_challenge');
        setAccessMessage(cf.statusMessage);
      } else if (!me.data.serviceRoleConfigured) {
        setAccessState('setup_needed');
        setAccessMessage('Defina SUPABASE_SERVICE_ROLE_KEY nas variáveis do servidor e execute a migration SQL.');
      } else {
        await loadOverview();
      }
    } else if (me.status === 401) {
      setAccessState('unauthenticated');
      router.replace(`${ROUTES.login}?next=${encodeURIComponent(ROUTES.admin)}`);
    } else {
      setAccessState('forbidden');
      setAccessMessage(me.error || 'Esta conta não tem permissão de administrador.');
    }
    setCheckingAuth(false);
  }, [loadOverview, router]);

  useEffect(() => {
    void verifyAccess();
  }, [verifyAccess]);

  const handleQuickModerateFeedback = async (id: string, nextStatus: 'published' | 'hidden') => {
    const res = await adminFetch<{ success: boolean }>(`/api/admin/feedbacks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      notify(nextStatus === 'hidden' ? 'Feedback ocultado.' : 'Feedback publicado.');
      await loadOverview();
    } else {
      notify(res.error || 'Erro ao atualizar feedback.');
    }
  };

  if (checkingAuth || accessState === 'unauthenticated') {
    return (
      <SplashScreen
        isDarkMode={hasLoadedTheme ? isDarkMode : undefined}
        subtitle="Administração da plataforma"
        label="A validar permissões..."
      >
        <FeedbackHost />
      </SplashScreen>
    );
  }

  if (accessState === 'forbidden') {
    return (
      <div className={`min-h-[100dvh] flex items-center justify-center p-6 ${isDarkMode ? 'dark bg-[#09090B] text-white' : 'bg-[#F8FAFC] text-slate-900'}`}>
        <FeedbackHost />
        <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] p-7 text-center flex flex-col items-center gap-4">
          <div className="p-3 rounded-xl bg-rose-500/10 text-rose-500">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold tracking-[-0.02em]">Acesso Restrito</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            {accessMessage || 'Apenas administradores autorizados podem aceder a este painel.'}
          </p>
          <Link
            href={ROUTES.dashboard}
            className="mt-2 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0EA5E9] hover:bg-sky-600 text-white text-sm font-semibold"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar ao meu painel</span>
          </Link>
        </div>
      </div>
    );
  }

  if (accessState === 'cloudflare_setup_needed') {
    return (
      <CloudflareGate
        mode="setup_needed"
        isDarkMode={isDarkMode}
        message={accessMessage}
        onVerified={() => void verifyAccess()}
        onRetry={() => void verifyAccess()}
      />
    );
  }

  if (accessState === 'cloudflare_access_blocked') {
    return (
      <CloudflareGate
        mode="access_blocked"
        isDarkMode={isDarkMode}
        message={accessMessage}
        onVerified={() => void verifyAccess()}
        onRetry={() => void verifyAccess()}
      />
    );
  }

  if (accessState === 'cloudflare_challenge') {
    return (
      <CloudflareGate
        mode="challenge"
        isDarkMode={isDarkMode}
        siteKey={turnstileSiteKey}
        message={accessMessage}
        onVerified={() => void loadOverview()}
        onRetry={() => void verifyAccess()}
      />
    );
  }

  if (accessState === 'setup_needed') {
    return (
      <div className={`min-h-[100dvh] flex items-center justify-center p-6 ${isDarkMode ? 'dark bg-[#09090B] text-white' : 'bg-[#F8FAFC] text-slate-900'}`}>
        <FeedbackHost />
        <div className="max-w-lg w-full rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#11141A] p-7 flex flex-col gap-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-sky-500/10 text-sky-500">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-[-0.02em]">Configuração do Painel Admin</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                A sua conta admin foi reconhecida com sucesso.
              </p>
            </div>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Para listar utilizadores, moderar avaliações e consultar auditoria com segurança no servidor, finalize estes 2 passos:
          </p>

          <ol className="text-xs sm:text-sm space-y-2.5 list-decimal list-inside text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl p-4">
            <li>
              Adicione <code className="font-mono text-sky-600 dark:text-sky-400">SUPABASE_SERVICE_ROLE_KEY</code> nas variáveis do servidor (sem prefixo <code>NEXT_PUBLIC_</code>).
            </li>
            <li>
              Execute o ficheiro <code className="font-mono text-sky-600 dark:text-sky-400">supabase/migrations/20261230000000_admin_rbac_audit_and_usage.sql</code> no SQL Editor do Supabase.
            </li>
          </ol>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link
              href={ROUTES.dashboard}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar ao painel</span>
            </Link>
            <button
              type="button"
              onClick={() => void verifyAccess()}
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

  const currentTitle = NAV_ITEMS.find((n) => n.id === activeTab)?.label || 'Visão Geral';

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between p-4">
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo size="sm" variant={isDarkMode ? 'dark' : 'light'} />
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-[-0.02em] text-slate-900 dark:text-white truncate">
                Gestão Admin
              </div>
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                Controlo global
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Fechar menu admin"
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex flex-col gap-1" aria-label="Navegação administrativa">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setDrawerOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors text-left ${
                  active
                    ? 'bg-sky-500/12 text-sky-600 dark:text-sky-400 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-900 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="pt-4 border-t border-slate-200 dark:border-zinc-800 flex flex-col gap-2">
        <Link
          href={ROUTES.dashboard}
          className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-900 hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar ao painel da loja</span>
        </Link>
      </div>
    </div>
  );

  return (
    <div className={`min-h-[100dvh] flex ${isDarkMode ? 'dark bg-[#09090B] text-white' : 'bg-[#F8FAFC] text-slate-900'}`}>
      <FeedbackHost />

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-[236px] shrink-0 sticky top-0 h-[100dvh] border-r border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#0D1015] flex-col">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-black/60 backdrop-blur-xs flex"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            className="w-[260px] max-w-[85vw] h-full bg-white dark:bg-[#0D1015] border-r border-slate-200 dark:border-zinc-800"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 border-b border-slate-200 dark:border-zinc-800 bg-white/90 dark:bg-[#09090B]/90 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Abrir menu admin"
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-slate-300"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="text-lg sm:text-xl font-bold tracking-[-0.02em] truncate">
              {currentTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="relative hidden md:block w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={headerSearch}
                onChange={(e) => {
                  setHeaderSearch(e.target.value);
                  if (activeTab !== 'users' && e.target.value.trim()) {
                    setActiveTab('users');
                  }
                }}
                placeholder="Procurar utilizador ou loja..."
                className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#11141A] text-xs text-slate-900 dark:text-white"
              />
            </div>

            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={isDarkMode ? 'Ativar modo claro' : 'Ativar modo escuro'}
              className="p-2 rounded-xl border border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-zinc-900"
            >
              {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {cloudflareMode && cloudflareMode !== 'unconfigured' && (
              <div
                className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-400"
                title="Acesso verificado via Cloudflare"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span className="text-[11px] font-semibold">Cloudflare</span>
              </div>
            )}

            <div className="hidden sm:flex items-center gap-2 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#11141A]">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate max-w-[140px]">
                {adminProfile?.email || 'Admin'}
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {activeTab === 'overview' && overview && (
            <AdminOverviewTab
              data={overview}
              onNavigateTab={(tab) => setActiveTab(tab)}
              onQuickModerateFeedback={(id, nextStatus) => void handleQuickModerateFeedback(id, nextStatus)}
            />
          )}
          {activeTab === 'overview' && !overview && (
            <div className="py-16 text-center text-sm text-slate-500">
              {overviewLoading ? 'A carregar métricas...' : 'Sem dados disponíveis.'}
            </div>
          )}
          {activeTab === 'users' && adminProfile && (
            <AdminUsersTab currentAdminId={adminProfile.id} externalSearch={headerSearch} />
          )}
          {activeTab === 'feedbacks' && <AdminFeedbacksTab />}
          {activeTab === 'ai' && <AdminAiUsageTab />}
          {activeTab === 'audit' && <AdminAuditTab />}
          {activeTab === 'system' && <AdminSystemTab />}
        </main>
      </div>
    </div>
  );
}
