import { ROUTES, resolveRoute } from './routes';

export const AUTH_FALLBACK_TIMEOUT_MS = 2000;

/**
 * Pure static script executed synchronously in <head> before first paint.
 * Applies the saved dark/light preference (or OS preference fallback)
 * without touching any user-controlled or untrusted data.
 */
export const DARK_MODE_INIT_SCRIPT = `(function(){try{var s=localStorage.getItem('business_dark_mode');var d=s===null?(typeof window.matchMedia==='function'&&window.matchMedia('(prefers-color-scheme: dark)').matches):s==='true';var r=document.documentElement;if(d){r.classList.add('dark');r.dataset.theme='dark';}else{r.classList.remove('dark');r.dataset.theme='light';}}catch(e){}})();`;

export function sanitizeNextRoute(nextParam: string | null): string {
  if (!nextParam || typeof nextParam !== 'string') return ROUTES.dashboard;
  const trimmed = nextParam.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return ROUTES.dashboard;
  }

  const pathnameOnly = trimmed.split('?')[0].split('#')[0];
  if (pathnameOnly === ROUTES.admin) {
    return trimmed;
  }

  const resolved = resolveRoute(pathnameOnly);
  if (resolved && (resolved.type === 'workspace' || resolved.type === 'plans')) {
    return trimmed;
  }

  return ROUTES.dashboard;
}

export function shouldRedirectAuthenticatedFromAuth(params: {
  routeType?: string;
  isAuthenticated: boolean;
  authLoading: boolean;
  isRecoveryFlow: boolean;
}): boolean {
  return (
    params.routeType === 'auth' &&
    !params.authLoading &&
    params.isAuthenticated &&
    !params.isRecoveryFlow
  );
}

export type CloudDataStatus = 'idle' | 'loading' | 'ready' | 'error';

export function evaluateCloudHydrationOutcome(results: {
  productsOk: boolean;
  transactionsOk: boolean;
  debtsOk: boolean;
  myDebtsOk: boolean;
  settingsOk?: boolean;
}): 'ready' | 'error' {
  // Operational tables return [] (not null) when a valid account simply has 0 rows.
  // Any null here means a network/query failure; surface retry instead of a fake 0,00 MT state.
  if (results.productsOk && results.transactionsOk && results.debtsOk && results.myDebtsOk) {
    return 'ready';
  }
  return 'error';
}
