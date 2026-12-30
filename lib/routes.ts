import { ViewTab } from '@/types/business';

export type AppScreenKind =
  | { type: 'onboarding' }
  | { type: 'auth'; mode: 'login' | 'register' }
  | { type: 'legal'; doc: 'terms' | 'privacy' }
  | { type: 'workspace'; tab: ViewTab }
  | { type: 'plans' };

export const ROUTES = {
  home: '/',
  onboarding: '/onboarding',
  login: '/entrar',
  register: '/cadastro',
  dashboard: '/painel',
  inventory: '/estoque',
  cashflow: '/vendas',
  cashflowAlias: '/caixa',
  expenses: '/despesas',
  reports: '/relatorios',
  debts: '/dividas',
  mydebts: '/minhas-dividas',
  settings: '/configuracoes',
  chat: '/assistente',
  quicksale: '/venda-rapida',
  plans: '/planos',
  terms: '/termos',
  privacy: '/privacidade',
  admin: '/558',
} as const;

export const ROUTE_BY_TAB: Record<ViewTab, string> = {
  dashboard: ROUTES.dashboard,
  inventory: ROUTES.inventory,
  cashflow: ROUTES.cashflow,
  expenses: ROUTES.expenses,
  reports: ROUTES.reports,
  debts: ROUTES.debts,
  mydebts: ROUTES.mydebts,
  settings: ROUTES.settings,
  quicksale: ROUTES.quicksale,
  chat: ROUTES.chat,
};

export function normalizePathname(pathname: string | null | undefined): string {
  if (!pathname) return '/';
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

export function resolveRoute(pathname: string | null | undefined): AppScreenKind | null {
  const path = normalizePathname(pathname).toLowerCase();

  switch (path) {
    case ROUTES.home:
    case ROUTES.onboarding:
      return { type: 'onboarding' };
    case ROUTES.login:
    case '/login':
      return { type: 'auth', mode: 'login' };
    case ROUTES.register:
    case '/registar':
      return { type: 'auth', mode: 'register' };
    case ROUTES.terms:
      return { type: 'legal', doc: 'terms' };
    case ROUTES.privacy:
      return { type: 'legal', doc: 'privacy' };
    case ROUTES.dashboard:
    case '/dashboard':
      return { type: 'workspace', tab: 'dashboard' };
    case ROUTES.inventory:
      return { type: 'workspace', tab: 'inventory' };
    case ROUTES.cashflow:
    case ROUTES.cashflowAlias:
      return { type: 'workspace', tab: 'cashflow' };
    case ROUTES.expenses:
      return { type: 'workspace', tab: 'expenses' };
    case ROUTES.reports:
      return { type: 'workspace', tab: 'reports' };
    case ROUTES.debts:
      return { type: 'workspace', tab: 'debts' };
    case ROUTES.mydebts:
      return { type: 'workspace', tab: 'mydebts' };
    case ROUTES.settings:
      return { type: 'workspace', tab: 'settings' };
    case ROUTES.chat:
    case '/ia':
    case '/chat':
      return { type: 'workspace', tab: 'chat' };
    case ROUTES.quicksale:
      return { type: 'workspace', tab: 'quicksale' };
    case ROUTES.plans:
      return { type: 'plans' };
    default:
      return null;
  }
}

export function getRouteForTab(tab: ViewTab): string {
  return ROUTE_BY_TAB[tab] || ROUTES.dashboard;
}
