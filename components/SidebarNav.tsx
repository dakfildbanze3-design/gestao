'use client';

import Image from 'next/image';
import Link from 'next/link';
import React from 'react';
import type { User } from '@supabase/supabase-js';
import { ViewTab } from '@/types/business';
import { ROUTE_BY_TAB, ROUTES } from '@/lib/routes';
import { supabaseService, UserProfile } from '@/lib/supabaseService';
import { BrandLogo } from '@/components/BrandLogo';
import {
  Package,
  DollarSign,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  Boxes,
  Menu,
  Bot,
  Sparkles,
} from 'lucide-react';

interface SidebarNavProps {
  activeTab: ViewTab;
  setActiveTab: (tab: ViewTab) => void;
  lowStockCount: number;
  onOpenQuickSale: () => void;
  onOpenMenuDrawer: () => void;
  user?: User | null;
  onOpenAuth?: (initialMode?: 'login' | 'register') => void;
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  activeTab,
  setActiveTab,
  lowStockCount,
  onOpenMenuDrawer,
  user,
  onOpenAuth,
}) => {
  const [profile, setProfile] = React.useState<UserProfile | null>(null);

  React.useEffect(() => {
    if (user?.id) {
      supabaseService.getProfile(user.id).then(setProfile);
    }
  }, [user?.id]);

  const handleTabClick = (tab: ViewTab) => {
    setActiveTab(tab);
  };

  const isChat = (activeTab as string) === 'chat';

  const registeredUserName =
    profile?.full_name ||
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email ||
    'Minha Conta';

  const avatarUrl =
    profile?.avatar_url ||
    user?.user_metadata?.avatar_url ||
    user?.user_metadata?.picture ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(
      registeredUserName
    )}&background=2563eb&color=fff&bold=true`;

  return (
    <>
      {/* Mobile Header / Top Bar (Only visible on mobile/tablet) - Hidden on Chat */}
      {!isChat && (
        <div className="lg:hidden sticky top-0 z-30 w-full bg-white dark:bg-black p-0 pt-[env(safe-area-inset-top)] flex flex-col shrink-0 border-b border-gray-200 dark:border-zinc-800">
          <div className="bg-white dark:bg-black py-1 px-2.5 flex items-center justify-between w-full">
            <div className="flex items-center gap-1.5 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <BrandLogo size="xs" />
                <h1 className="text-lg font-bold text-gray-900 dark:text-white tracking-[-0.02em] truncate">
                  Gestão
                </h1>
              </div>

              {lowStockCount > 0 && (
                <div className="flex items-center justify-center relative bg-amber-50 dark:bg-amber-950/60 p-1 rounded-full border border-amber-200 dark:border-amber-800 shrink-0">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                  <span className="absolute -top-1 -right-1 bg-amber-500 text-white min-w-3.5 h-3.5 px-0.5 flex items-center justify-center text-[10px] rounded-full font-bold tabular-nums border border-white dark:border-black">
                    {lowStockCount}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {user ? (
                <Link
                  href={ROUTE_BY_TAB.settings}
                  onClick={() => handleTabClick('settings')}
                  className="p-0.5 rounded-full border border-blue-500 hover:opacity-90 transition-opacity shrink-0"
                  title={registeredUserName}
                >
                  <Image
                    src={avatarUrl}
                    alt="Avatar"
                    width={26}
                    height={26}
                    referrerPolicy="no-referrer"
                    className="rounded-full object-cover"
                  />
                </Link>
              ) : (
                <Link
                  href={ROUTES.login}
                  onClick={() => onOpenAuth?.('login')}
                  className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-xs font-bold text-gray-800 transition-colors"
                >
                  Entrar
                </Link>
              )}

              <button
                onClick={onOpenMenuDrawer}
                className="text-black dark:text-white hover:bg-gray-100 dark:hover:bg-zinc-900 p-1.5 rounded-lg transition-colors pressable flex items-center justify-center shrink-0"
                aria-label="Menu de Opções"
                title="Abrir Menu"
              >
                <Menu className="w-5 h-5 text-black dark:text-white" />
              </button>
            </div>
          </div>

          {/* Mobile Horizontal Navigation Bar (Categories) - Compact & Legible */}
          <div className="flex items-stretch gap-1.5 overflow-x-auto pb-1.5 pt-1 scrollbar-none w-full px-2 bg-white dark:bg-black">
              <Link
                href={ROUTE_BY_TAB.dashboard}
                onClick={() => handleTabClick('dashboard')}
                className="flex flex-col items-center gap-0.5 min-w-[54px] flex-1 shrink-0"
              >
                <div className={`h-8 w-full rounded-lg transition-colors flex items-center justify-center ${
                  activeTab === 'dashboard'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-50 dark:bg-zinc-900 text-gray-600 dark:text-gray-300 border border-gray-200/80 dark:border-zinc-800'
                }`}>
                  <Package className="w-4 h-4" />
                </div>
                <span className={`text-[11px] font-semibold text-center leading-tight whitespace-nowrap ${activeTab === 'dashboard' ? 'text-blue-700 dark:text-blue-400' : 'text-gray-700 dark:text-gray-300'}`}>
                  Painel
                </span>
              </Link>

              <Link
                href={ROUTE_BY_TAB.inventory}
                onClick={() => handleTabClick('inventory')}
                className="flex flex-col items-center gap-0.5 min-w-[54px] flex-1 shrink-0"
              >
                <div className={`h-8 w-full rounded-lg transition-colors flex items-center justify-center ${
                  activeTab === 'inventory'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-50 dark:bg-zinc-900 text-gray-600 dark:text-gray-300 border border-gray-200/80 dark:border-zinc-800'
                }`}>
                  <Boxes className="w-4 h-4" />
                </div>
                <span className={`text-[11px] font-semibold text-center leading-tight whitespace-nowrap ${activeTab === 'inventory' ? 'text-blue-700 dark:text-blue-400' : 'text-gray-700 dark:text-gray-300'}`}>
                  Estoque
                </span>
              </Link>

              <Link
                href={ROUTE_BY_TAB.cashflow}
                onClick={() => handleTabClick('cashflow')}
                className="flex flex-col items-center gap-0.5 min-w-[54px] flex-1 shrink-0"
              >
                <div className={`h-8 w-full rounded-lg transition-colors flex items-center justify-center ${
                  activeTab === 'cashflow'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-50 dark:bg-zinc-900 text-gray-600 dark:text-gray-300 border border-gray-200/80 dark:border-zinc-800'
                }`}>
                  <DollarSign className="w-4 h-4" />
                </div>
                <span className={`text-[11px] font-semibold text-center leading-tight whitespace-nowrap ${activeTab === 'cashflow' ? 'text-blue-700 dark:text-blue-400' : 'text-gray-700 dark:text-gray-300'}`}>
                  Vendas
                </span>
              </Link>

              <Link
                href={ROUTE_BY_TAB.expenses}
                onClick={() => handleTabClick('expenses')}
                className="flex flex-col items-center gap-0.5 min-w-[56px] flex-1 shrink-0"
              >
                <div className={`h-8 w-full rounded-lg transition-colors flex items-center justify-center ${
                  activeTab === 'expenses'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-50 dark:bg-zinc-900 text-rose-500 dark:text-rose-400 border border-gray-200/80 dark:border-zinc-800'
                }`}>
                  <TrendingDown className="w-4 h-4" />
                </div>
                <span className={`text-[11px] font-semibold text-center leading-tight whitespace-nowrap ${activeTab === 'expenses' ? 'text-blue-700 dark:text-blue-400' : 'text-gray-700 dark:text-gray-300'}`}>
                  Despesas
                </span>
              </Link>

              <Link
                href={ROUTE_BY_TAB.reports}
                onClick={() => handleTabClick('reports')}
                className="flex flex-col items-center gap-0.5 min-w-[58px] flex-1 shrink-0"
              >
                <div className={`h-8 w-full rounded-lg transition-colors flex items-center justify-center ${
                  activeTab === 'reports'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-50 dark:bg-zinc-900 text-gray-600 dark:text-gray-300 border border-gray-200/80 dark:border-zinc-800'
                }`}>
                  <TrendingUp className="w-4 h-4" />
                </div>
                <span className={`text-[11px] font-semibold text-center leading-tight whitespace-nowrap ${activeTab === 'reports' ? 'text-blue-700 dark:text-blue-400' : 'text-gray-700 dark:text-gray-300'}`}>
                  Relatórios
                </span>
              </Link>

              <Link
                href={ROUTE_BY_TAB.chat}
                onClick={() => handleTabClick('chat')}
                className="flex flex-col items-center gap-0.5 min-w-[50px] flex-1 shrink-0"
              >
                <div className={`h-8 w-full rounded-lg transition-colors flex items-center justify-center relative ${
                  activeTab === 'chat'
                    ? 'bg-gradient-to-r from-blue-600 to-pink-600 text-white'
                    : 'bg-gray-50 dark:bg-zinc-900 text-pink-600 dark:text-pink-400 border border-gray-200/80 dark:border-zinc-800'
                }`}>
                  <Bot className="w-4 h-4" />
                  <Sparkles className="w-2.5 h-2.5 text-amber-300 absolute top-0.5 right-0.5 animate-pulse" />
                </div>
                <span className={`text-[11px] font-semibold text-center leading-tight whitespace-nowrap ${activeTab === 'chat' ? 'text-pink-600 dark:text-pink-400 font-bold' : 'text-gray-700 dark:text-gray-300'}`}>
                  IA
                </span>
              </Link>
            </div>
        </div>
      )}

      {/* Desktop Vertical Sidebar - Hidden on Chat */}
      {!isChat && (
        <aside className="hidden lg:flex sticky top-0 z-30 h-[100dvh] w-[72px] bg-white dark:bg-black border-r border-gray-200 dark:border-zinc-800 flex-col items-center justify-between py-[5px] shrink-0 shadow-sm">
          <div className="flex flex-col items-center gap-2.5 w-full px-[5px] overflow-y-auto scrollbar-none">
            {/* App Logo Header for Desktop Sidebar */}
            <div className="py-1.5 flex flex-col items-center justify-center shrink-0">
              <BrandLogo size="lg" />
            </div>

            {/* Dashboard Tab */}
            <Link
              href={ROUTE_BY_TAB.dashboard}
              onClick={() => handleTabClick('dashboard')}
              className="flex flex-col items-center gap-1 w-full group py-1 pressable"
              title="Painel"
            >
              <div className={`w-[42px] h-[42px] rounded-xl transition-[background-color,color,border-color,box-shadow] duration-150 flex items-center justify-center ${
                activeTab === 'dashboard'
                  ? 'bg-blue-600 text-white shadow-md'
                  : 'bg-white dark:bg-black text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-zinc-800'
              }`}>
                <Package className="w-5 h-5" />
              </div>
              <span className={`text-xs font-bold text-center leading-tight truncate w-full ${activeTab === 'dashboard' ? 'text-blue-600 dark:text-blue-400 font-black' : 'text-gray-700 dark:text-gray-300'}`}>
                Painel
              </span>
            </Link>

            {/* Inventory Tab */}
            <Link
              href={ROUTE_BY_TAB.inventory}
              onClick={() => handleTabClick('inventory')}
              className="flex flex-col items-center gap-1 w-full group py-1 pressable"
              title="Estoque"
            >
              <div className={`w-[42px] h-[42px] rounded-xl transition-[background-color,color,border-color,box-shadow] duration-150 flex items-center justify-center ${
                activeTab === 'inventory'
                  ? 'bg-blue-600 text-white shadow-md'
                  : 'bg-white dark:bg-black text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-zinc-800'
              }`}>
                <Boxes className="w-5 h-5" />
              </div>
              <span className={`text-xs font-bold text-center leading-tight truncate w-full ${activeTab === 'inventory' ? 'text-blue-600 dark:text-blue-400 font-black' : 'text-gray-700 dark:text-gray-300'}`}>
                Estoque
              </span>
            </Link>

            {/* Cashflow / Sales Tab */}
            <Link
              href={ROUTE_BY_TAB.cashflow}
              onClick={() => handleTabClick('cashflow')}
              className="flex flex-col items-center gap-1 w-full group py-1 pressable"
              title="Vendas"
            >
              <div className={`w-[42px] h-[42px] rounded-xl transition-[background-color,color,border-color,box-shadow] duration-150 flex items-center justify-center ${
                activeTab === 'cashflow'
                  ? 'bg-blue-600 text-white shadow-md'
                  : 'bg-white dark:bg-black text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-zinc-800'
              }`}>
                <DollarSign className="w-5 h-5" />
              </div>
              <span className={`text-xs font-bold text-center leading-tight truncate w-full ${activeTab === 'cashflow' ? 'text-blue-600 dark:text-blue-400 font-black' : 'text-gray-700 dark:text-gray-300'}`}>
                Vendas
              </span>
            </Link>

            {/* Expenses Tab */}
            <Link
              href={ROUTE_BY_TAB.expenses}
              onClick={() => handleTabClick('expenses')}
              className="flex flex-col items-center gap-1 w-full group py-1 pressable"
              title="Despesas"
            >
              <div className={`w-[42px] h-[42px] rounded-xl transition-[background-color,color,border-color,box-shadow] duration-150 flex items-center justify-center ${
                activeTab === 'expenses'
                  ? 'bg-blue-600 text-white shadow-md'
                  : 'bg-white dark:bg-black text-rose-500 dark:text-rose-400 border border-gray-200 dark:border-zinc-800'
              }`}>
                <TrendingDown className="w-5 h-5" />
              </div>
              <span className={`text-xs font-bold text-center leading-tight truncate w-full ${activeTab === 'expenses' ? 'text-blue-600 dark:text-blue-400 font-black' : 'text-gray-700 dark:text-gray-300'}`}>
                Despesas
              </span>
            </Link>

            {/* Reports Tab */}
            <Link
              href={ROUTE_BY_TAB.reports}
              onClick={() => handleTabClick('reports')}
              className="flex flex-col items-center gap-1 w-full group py-1 pressable"
              title="Relatórios"
            >
              <div className={`w-[42px] h-[42px] rounded-xl transition-[background-color,color,border-color,box-shadow] duration-150 flex items-center justify-center ${
                activeTab === 'reports'
                  ? 'bg-blue-600 text-white shadow-md'
                  : 'bg-white dark:bg-black text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-zinc-800'
              }`}>
                <TrendingUp className="w-5 h-5" />
              </div>
              <span className={`text-xs font-bold text-center leading-tight truncate w-full ${activeTab === 'reports' ? 'text-blue-600 dark:text-blue-400 font-black' : 'text-gray-700 dark:text-gray-300'}`}>
                Relatórios
              </span>
            </Link>

            {/* Chat / AI Assistant Tab */}
            <Link
              href={ROUTE_BY_TAB.chat}
              onClick={() => handleTabClick('chat')}
              className="flex flex-col items-center gap-1 w-full group py-1 pressable"
              title="IA Assistente"
            >
              <div className={`w-[42px] h-[42px] rounded-xl transition-[background-color,color,border-color,box-shadow] duration-150 flex items-center justify-center relative ${
                activeTab === 'chat'
                  ? 'bg-gradient-to-r from-blue-600 to-pink-600 text-white shadow-md'
                  : 'bg-white dark:bg-black text-pink-600 dark:text-pink-400 border border-gray-200 dark:border-zinc-800'
              }`}>
                <Bot className="w-5 h-5" />
                <Sparkles className="w-2.5 h-2.5 text-amber-300 absolute top-0.5 right-0.5 animate-pulse" />
              </div>
              <span className={`text-xs font-bold text-center leading-tight truncate w-full ${activeTab === 'chat' ? 'text-pink-600 dark:text-pink-400 font-black' : 'text-gray-700 dark:text-gray-300'}`}>
                IA
              </span>
            </Link>
          </div>

          {/* Desktop Sidebar Footer: User Avatar below AI icon */}
          <div className="mt-auto pt-2 pb-1.5 w-full px-[5px] flex flex-col items-center justify-center shrink-0 border-t border-gray-100 dark:border-zinc-900">
            {user ? (
              <Link
                href={ROUTE_BY_TAB.settings}
                onClick={() => handleTabClick('settings')}
                className={`p-0.5 rounded-full border-2 transition-opacity hover:opacity-90 pressable ${
                  activeTab === 'settings'
                    ? 'border-blue-600 ring-2 ring-blue-500/30'
                    : 'border-blue-500'
                }`}
                title={registeredUserName}
                aria-label={`Conta: ${registeredUserName}`}
              >
                <Image
                  src={avatarUrl}
                  alt={registeredUserName}
                  width={36}
                  height={36}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full object-cover block"
                />
              </Link>
            ) : (
              <Link
                href={ROUTES.login}
                onClick={() => onOpenAuth?.('login')}
                className="w-full py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-[11px] font-bold text-gray-800 dark:text-gray-200 text-center transition-colors"
              >
                Entrar
              </Link>
            )}
          </div>
        </aside>
      )}
    </>
  );
};

