'use client';

import React, { Suspense, useState, useEffect, useRef, useCallback } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { notify, FeedbackHost } from '@/components/Feedback';
import { ActionUndoPayload, Product, Transaction, Debt, MyDebt, ViewTab } from '@/types/business';
import { supabaseService } from '@/lib/supabaseService';
import { generateId } from '@/lib/utils';
import { User } from '@supabase/supabase-js';
import { SidebarNav } from '@/components/SidebarNav';
import { RestockAlertsBanner } from '@/components/RestockAlertsBanner';
import { DashboardView } from '@/components/DashboardView';
import { InventoryView } from '@/components/InventoryView';
import { CashFlowView } from '@/components/CashFlowView';
import { ExpensesView } from '@/components/ExpensesView';
import { ReportsView } from '@/components/ReportsView';
import { DebtsView } from '@/components/DebtsView';
import { MyDebtsView } from '@/components/MyDebtsView';
import { SettingsView } from '@/components/SettingsView';
import { MenuDrawer } from '@/components/MenuDrawer';
import { PwaInstallBanner } from '@/components/PwaInstallBanner';
import { QuickSaleModal } from '@/components/QuickSaleModal';
import { RestockModal } from '@/components/RestockModal';
import { UpgradeModal } from '@/components/UpgradeModal';
import { AddProductModal } from '@/components/AddProductModal';
import { FeedbackModal } from '@/components/FeedbackModal';
import { ProductDetailModal } from '@/components/ProductDetailModal';
import { LegalModal } from '@/components/LegalModal';
import { ChatView } from '@/components/ChatView';
import { AuthView } from '@/components/AuthView';
import { OnboardingScreen, OnboardingResult } from '@/components/OnboardingScreen';
import { SplashScreen } from '@/components/SplashScreen';
import { SystemAnnouncementBanner } from '@/components/SystemAnnouncementBanner';
import {
  executeAction,
  executeActionBatch,
  revertActionUndo,
  ActionBatchProgress,
  ActionCommand,
  ActionResult,
} from '@/lib/actionExecutor';
import { ROUTES, getRouteForTab, resolveRoute } from '@/lib/routes';
import { Moon, Sun } from 'lucide-react';

function sanitizeNextRoute(nextParam: string | null): string {
  if (!nextParam || !nextParam.startsWith('/')) return ROUTES.dashboard;
  if (nextParam === ROUTES.admin) return ROUTES.admin;
  const resolved = resolveRoute(nextParam);
  if (resolved && (resolved.type === 'workspace' || resolved.type === 'plans')) {
    return nextParam;
  }
  return ROUTES.dashboard;
}

function AppWorkspaceInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();

  const routeInfo = resolveRoute(pathname);
  const lastWorkspaceTabRef = useRef<ViewTab>('dashboard');

  const currentTab: ViewTab =
    routeInfo?.type === 'workspace' && routeInfo.tab !== 'quicksale'
      ? routeInfo.tab
      : lastWorkspaceTabRef.current;

  useEffect(() => {
    if (routeInfo?.type === 'workspace' && routeInfo.tab !== 'quicksale') {
      lastWorkspaceTabRef.current = routeInfo.tab;
    }
  }, [routeInfo]);

  const [isDarkMode, setIsDarkMode] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isRecoveryFlow, setIsRecoveryFlow] = useState(false);
  const [initialStorePrefs, setInitialStorePrefs] = useState({
    storeName: '',
    currency: 'MT (Meticais)',
    taxRate: 0,
  });

  const [hasLoadedTheme, setHasLoadedTheme] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedDark = localStorage.getItem('business_dark_mode');
      const prefersDark =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches;
      setIsDarkMode(savedDark === null ? prefersDark : savedDark === 'true');
      setHasLoadedTheme(true);
      setInitialStorePrefs({
        storeName: localStorage.getItem('business_store_name') || '',
        currency: localStorage.getItem('business_currency') || 'MT (Meticais)',
        taxRate: Number(localStorage.getItem('business_tax_rate') || '0') || 0,
      });
      if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
        navigator.serviceWorker.register('/sw.js').catch(() => null);
      }
    }
  }, []);

  useEffect(() => {
    if (!hasLoadedTheme || typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', isDarkMode);
    document.documentElement.dataset.theme = isDarkMode ? 'dark' : 'light';
  }, [hasLoadedTheme, isDarkMode]);

  useEffect(() => {
    if (searchParams?.get('recovery') === '1') {
      setIsRecoveryFlow(true);
    }
  }, [searchParams]);

  const isReloadingRef = useRef<boolean>(false);
  const lastLoadedUserIdRef = useRef<string | null>(null);

  const navigateToTab = useCallback(
    (tab: ViewTab) => {
      const target = getRouteForTab(tab);
      if (pathname !== target) {
        router.push(target);
      }
    },
    [pathname, router]
  );

  const handleOpenAuth = useCallback(
    (mode: 'login' | 'register' = 'login') => {
      const target = mode === 'register' ? ROUTES.register : ROUTES.login;
      if (pathname !== target) {
        router.push(target);
      }
    },
    [pathname, router]
  );

  const [products, setProducts] = useState<Product[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [myDebts, setMyDebts] = useState<MyDebt[]>([]);
  const [isMenuDrawerOpen, setIsMenuDrawerOpen] = useState(false);
  const [highlightedItemId, setHighlightedItemId] = useState<string | null>(null);

  const handleCompleteOnboarding = async (result: OnboardingResult) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('business_onboarding_completed', 'true');
      localStorage.setItem('business_store_name', result.storeName);
      localStorage.setItem('business_segment', result.segment);
      localStorage.setItem('business_currency', result.currency);
      localStorage.setItem('business_tax_rate', String(result.taxRate));
    }
    setInitialStorePrefs({
      storeName: result.storeName,
      currency: result.currency,
      taxRate: result.taxRate,
    });
    if (user && supabaseService.isReady()) {
      supabaseService
        .saveSettings({
          storeName: result.storeName,
          currency: result.currency,
          taxRate: result.taxRate,
        })
        .catch(() => null);
      router.push(result.targetRoute === 'chat' ? ROUTES.chat : ROUTES.dashboard);
      return;
    }
    router.push(
      result.targetRoute === 'chat'
        ? `${ROUTES.register}?next=${encodeURIComponent(ROUTES.chat)}`
        : ROUTES.register
    );
  };

  const handleSkipOnboarding = () => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('business_onboarding_completed', 'true');
    }
    router.push(user ? ROUTES.dashboard : ROUTES.login);
  };

  const ensureAuthenticated = (): boolean => {
    if (!user || !supabaseService.isReady()) {
      router.push(`${ROUTES.login}?next=${encodeURIComponent(pathname || ROUTES.dashboard)}`);
      notify('Atenção: Faça login ou crie uma conta para acessar e salvar dados.');
      return false;
    }
    return true;
  };

  const reloadUserDataFromDatabase = async (targetUser?: User | null) => {
    try {
      if (supabaseService.isReady()) {
        const currentUser = targetUser !== undefined ? targetUser : await supabaseService.getCurrentUser();
        if (currentUser && currentUser.id) {
          if (isReloadingRef.current || lastLoadedUserIdRef.current === currentUser.id) {
            return;
          }
          isReloadingRef.current = true;

          const [spProducts, spTx, spDebts, spMyDebts, spSettings] = await Promise.all([
            supabaseService.fetchProducts().catch(() => null),
            supabaseService.fetchTransactions().catch(() => null),
            supabaseService.fetchDebts().catch(() => null),
            supabaseService.fetchMyDebts().catch(() => null),
            supabaseService.fetchSettings().catch(() => null),
          ]);

          if (spProducts !== null) setProducts(spProducts);
          if (spTx !== null) setTransactions(spTx);
          if (spDebts !== null) setDebts(spDebts);
          if (spMyDebts !== null) setMyDebts(spMyDebts);

          if (spSettings) {
            setInitialStorePrefs(spSettings);
            if (typeof window !== 'undefined') {
              if (spSettings.storeName) localStorage.setItem('business_store_name', spSettings.storeName);
              if (spSettings.currency) localStorage.setItem('business_currency', spSettings.currency);
              if (spSettings.taxRate !== undefined) localStorage.setItem('business_tax_rate', String(spSettings.taxRate));
            }
          }

          lastLoadedUserIdRef.current = currentUser.id;
        }
      }
    } catch (err) {
      console.error('Error reloading user data:', err);
    } finally {
      isReloadingRef.current = false;
    }
  };

  const handleLoginSuccess = async () => {
    if (supabaseService.isReady()) {
      const currentUser = await supabaseService.getCurrentUser();
      setUser(currentUser);
      if (currentUser) {
        if (initialStorePrefs.storeName) {
          supabaseService
            .saveSettings({
              storeName: initialStorePrefs.storeName,
              currency: initialStorePrefs.currency,
              taxRate: initialStorePrefs.taxRate,
            })
            .catch(() => null);
        } else {
          const businessFromMeta = typeof currentUser.user_metadata?.business_name === 'string'
            ? currentUser.user_metadata.business_name.trim()
            : '';
          if (businessFromMeta) {
            setInitialStorePrefs((prev) => ({ ...prev, storeName: businessFromMeta }));
          }
        }
        await reloadUserDataFromDatabase(currentUser);
        const destination = sanitizeNextRoute(searchParams?.get('next') ?? null);
        router.push(destination);
      }
    }
  };

  const handleSignOut = async () => {
    await supabaseService.signOut();
    setUser(null);
    setProducts([]);
    setTransactions([]);
    setDebts([]);
    setMyDebts([]);
    lastLoadedUserIdRef.current = null;
    router.push(ROUTES.login);
  };

  useEffect(() => {
    let mounted = true;

    if (typeof window !== 'undefined') {
      if (!supabaseService.isReady()) {
        setAuthLoading(false);
        return () => {
          mounted = false;
        };
      }

      const fallbackTimer = setTimeout(() => {
        if (mounted) {
          setAuthLoading(false);
        }
      }, 3000);

      const sub = supabaseService.onAuthStateChange((event, session) => {
        clearTimeout(fallbackTimer);
        if (!mounted) return;
        const newUser = session?.user || null;

        if (event === 'PASSWORD_RECOVERY') {
          if (newUser) setUser(newUser);
          setIsRecoveryFlow(true);
          setAuthLoading(false);
          router.replace(`${ROUTES.login}?recovery=1`);
        } else if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
          if (newUser) {
            setUser(newUser);
            if (lastLoadedUserIdRef.current !== newUser.id) {
              reloadUserDataFromDatabase(newUser);
            }
            setAuthLoading(false);
          } else if (event === 'INITIAL_SESSION' && !newUser) {
            setUser(null);
            setAuthLoading(false);
          }
        } else if (event === 'SIGNED_OUT') {
          setUser(null);
          setIsRecoveryFlow(false);
          setProducts([]);
          setTransactions([]);
          setDebts([]);
          setMyDebts([]);
          setAuthLoading(false);
          lastLoadedUserIdRef.current = null;
        }
      });

      return () => {
        mounted = false;
        clearTimeout(fallbackTimer);
        if (sub && typeof sub.unsubscribe === 'function') {
          sub.unsubscribe();
        }
      };
    }
  }, [router]);

  const isProtectedRoute = routeInfo?.type === 'workspace' || routeInfo?.type === 'plans';
  useEffect(() => {
    if (isProtectedRoute && !authLoading && !user) {
      router.replace(`${ROUTES.login}?next=${encodeURIComponent(pathname || ROUTES.dashboard)}`);
    }
  }, [isProtectedRoute, authLoading, user, pathname, router]);

  const handleToggleDarkMode = () => {
    const nextMode = !isDarkMode;
    setIsDarkMode(nextMode);
    if (typeof window !== 'undefined') {
      localStorage.setItem('business_dark_mode', String(nextMode));
    }
  };

  const [quickSaleInitialProductId, setQuickSaleInitialProductId] = useState<string | undefined>(undefined);
  const [isRestockOpen, setIsRestockOpen] = useState(false);
  const [isAddProductModalOpen, setIsAddProductModalOpen] = useState(false);
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
  const [selectedRestockProduct, setSelectedRestockProduct] = useState<Product | null>(null);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  const isQuickSaleRoute = routeInfo?.type === 'workspace' && routeInfo.tab === 'quicksale';
  const isPlansRoute = routeInfo?.type === 'plans';

  const closeQuickSale = () => {
    setQuickSaleInitialProductId(undefined);
    router.push(getRouteForTab(lastWorkspaceTabRef.current));
  };

  const closePlans = () => {
    router.push(getRouteForTab(lastWorkspaceTabRef.current));
  };

  const lowStockProducts = products.filter((p) => p.quantity <= p.minQuantity);

  const handleAddProduct = async (newProd: Omit<Product, 'id'>) => {
    if (!ensureAuthenticated()) return;
    const productWithId: Product = {
      ...newProd,
      id: generateId('prod'),
    };
    const saved = await supabaseService.upsertProduct(productWithId);
    if (!saved) {
      notify('Erro ao salvar produto na nuvem. Verifique sua conexão.');
      return;
    }
    setProducts((prev) => [productWithId, ...prev]);
  };

  const handleUpdateProduct = async (updatedProd: Product) => {
    if (!ensureAuthenticated()) return;
    const saved = await supabaseService.upsertProduct(updatedProd);
    if (!saved) {
      notify('Erro ao atualizar produto na nuvem.');
      return;
    }
    setProducts((prev) => prev.map((p) => (p.id === updatedProd.id ? updatedProd : p)));
  };

  const handleDeleteProduct = async (id: string) => {
    if (!ensureAuthenticated()) return;
    const deleted = await supabaseService.deleteProduct(id);
    if (!deleted) {
      notify('Erro ao remover produto na nuvem.');
      return;
    }
    setProducts((prev) => prev.filter((p) => p.id !== id));
  };

  const handleAdjustStock = async (id: string, delta: number, isSale = false, customPaymentMethod?: string): Promise<boolean> => {
    if (!ensureAuthenticated()) return false;
    const targetProduct = products.find((p) => p.id === id);
    if (!targetProduct) return false;

    if (delta < 0 && Math.abs(delta) > targetProduct.quantity) {
      notify('Quantidade em estoque insuficiente!');
      return false;
    }

    const updatedQty = Math.max(0, targetProduct.quantity + delta);
    const updatedProd = { ...targetProduct, quantity: updatedQty };

    const savedProd = await supabaseService.upsertProduct(updatedProd);
    if (!savedProd) {
      notify('Erro ao atualizar estoque na nuvem.');
      return false;
    }
    setProducts((prev) => prev.map((p) => (p.id === id ? updatedProd : p)));

    if (isSale && delta < 0) {
      const qtySold = Math.abs(delta);
      const saleAmount = targetProduct.salePrice * qtySold;
      const newTx: Transaction = {
        id: generateId('tx'),
        date: new Date().toISOString(),
        type: 'income',
        category: targetProduct.category || 'Venda de Produtos',
        description: `Venda de ${qtySold}x ${targetProduct.name}`,
        amount: saleAmount,
        paymentMethod: customPaymentMethod || 'M-Pesa',
        productId: targetProduct.id,
        quantity: qtySold,
      };
      const savedTx = await supabaseService.upsertTransaction(newTx);
      if (savedTx) {
        setTransactions((prev) => [newTx, ...prev]);
      } else {
        await supabaseService.upsertProduct(targetProduct);
        setProducts((prev) => prev.map((p) => (p.id === id ? targetProduct : p)));
        notify('Erro ao gravar a venda no caixa; alteração de estoque revertida.');
        return false;
      }
    }
    return true;
  };

  const handleAddTransaction = async (newTx: Omit<Transaction, 'id'>): Promise<boolean> => {
    if (!ensureAuthenticated()) return false;
    const txWithId: Transaction = {
      ...newTx,
      id: generateId('tx'),
    };
    const saved = await supabaseService.upsertTransaction(txWithId);
    if (!saved) {
      notify('Erro ao registrar transação na nuvem.');
      return false;
    }
    setTransactions((prev) => [txWithId, ...prev]);
    return true;
  };

  const handleUpdateTransaction = async (updatedTx: Transaction): Promise<boolean> => {
    if (!ensureAuthenticated()) return false;
    const saved = await supabaseService.upsertTransaction(updatedTx);
    if (!saved) {
      notify('Erro ao atualizar registro na nuvem.');
      return false;
    }
    setTransactions((prev) => prev.map((t) => (t.id === updatedTx.id ? updatedTx : t)));
    return true;
  };

  const handleDeleteTransaction = async (id: string) => {
    if (!ensureAuthenticated()) return;
    const deleted = await supabaseService.deleteTransaction(id);
    if (!deleted) {
      notify('Erro ao remover transação na nuvem.');
      return;
    }
    setTransactions((prev) => prev.filter((t) => t.id !== id));
  };

  const handleAddDebt = async (newDebt: Omit<Debt, 'id' | 'status'>) => {
    if (!ensureAuthenticated()) return;
    const debtWithId: Debt = {
      ...newDebt,
      id: generateId('debt'),
      status: 'pending',
    };
    const saved = await supabaseService.upsertDebt(debtWithId);
    if (!saved) {
      notify('Erro ao salvar dívida na nuvem.');
      return;
    }
    setDebts((prev) => [debtWithId, ...prev]);
  };

  const handleUpdateDebt = async (updatedDebt: Debt) => {
    if (!ensureAuthenticated()) return;
    const saved = await supabaseService.upsertDebt(updatedDebt);
    if (!saved) {
      notify('Erro ao atualizar dívida na nuvem.');
      return;
    }
    setDebts((prev) => prev.map((d) => (d.id === updatedDebt.id ? updatedDebt : d)));
  };

  const handlePayDebt = async (id: string) => {
    if (!ensureAuthenticated()) return;
    const debt = debts.find((d) => d.id === id);
    if (!debt || debt.status === 'paid') return;

    const updatedDebt: Debt = { ...debt, status: 'paid' };
    const savedDebt = await supabaseService.upsertDebt(updatedDebt);
    if (!savedDebt) {
      notify('Erro ao atualizar recebimento na nuvem.');
      return;
    }

    const newTx: Transaction = {
      id: generateId('tx'),
      date: new Date().toISOString(),
      type: 'income',
      category: 'Recebimento de Dívida',
      description: `Pagamento de dívida: ${debt.clientName} (${debt.description})`,
      amount: debt.amount,
      paymentMethod: 'M-Pesa',
    };
    const savedTx = await supabaseService.upsertTransaction(newTx);
    if (!savedTx) {
      await supabaseService.upsertDebt(debt);
      notify('Erro ao registrar entrada no caixa; recebimento revertido.');
      return;
    }

    setDebts((prev) => prev.map((d) => (d.id === id ? updatedDebt : d)));
    setTransactions((prev) => [newTx, ...prev]);
  };

  const handleDeleteDebt = async (id: string) => {
    if (!ensureAuthenticated()) return;
    const deleted = await supabaseService.deleteDebt(id);
    if (!deleted) {
      notify('Erro ao remover dívida na nuvem.');
      return;
    }
    setDebts((prev) => prev.filter((d) => d.id !== id));
  };

  const handleAddMyDebt = async (newDebt: Omit<MyDebt, 'id' | 'status'>) => {
    if (!ensureAuthenticated()) return;
    const debtWithId: MyDebt = {
      ...newDebt,
      id: generateId('mydebt'),
      status: 'pending',
    };
    const saved = await supabaseService.upsertMyDebt(debtWithId);
    if (!saved) {
      notify('Erro ao registrar conta a pagar na nuvem.');
      return;
    }
    setMyDebts((prev) => [debtWithId, ...prev]);
  };

  const handleUpdateMyDebt = async (updatedDebt: MyDebt) => {
    if (!ensureAuthenticated()) return;
    const saved = await supabaseService.upsertMyDebt(updatedDebt);
    if (!saved) {
      notify('Erro ao atualizar conta a pagar na nuvem.');
      return;
    }
    setMyDebts((prev) => prev.map((d) => (d.id === updatedDebt.id ? updatedDebt : d)));
  };

  const handlePayMyDebt = async (id: string) => {
    if (!ensureAuthenticated()) return;
    const debt = myDebts.find((d) => d.id === id);
    if (!debt || debt.status === 'paid') return;

    const updatedDebt: MyDebt = { ...debt, status: 'paid' };
    const savedDebt = await supabaseService.upsertMyDebt(updatedDebt);
    if (!savedDebt) {
      notify('Erro ao atualizar pagamento na nuvem.');
      return;
    }

    const newTx: Transaction = {
      id: generateId('tx'),
      date: new Date().toISOString(),
      type: 'expense',
      category: 'Pagamento de Dívida',
      description: `Pagamento de conta: ${debt.creditorName} (${debt.description})`,
      amount: debt.amount,
      paymentMethod: 'Transferência Bancária',
    };
    const savedTx = await supabaseService.upsertTransaction(newTx);
    if (!savedTx) {
      await supabaseService.upsertMyDebt(debt);
      notify('Erro ao registrar saída no caixa; pagamento revertido.');
      return;
    }

    setMyDebts((prev) => prev.map((d) => (d.id === id ? updatedDebt : d)));
    setTransactions((prev) => [newTx, ...prev]);
  };

  const handleDeleteMyDebt = async (id: string) => {
    if (!ensureAuthenticated()) return;
    const deleted = await supabaseService.deleteMyDebt(id);
    if (!deleted) {
      notify('Erro ao remover conta na nuvem.');
      return;
    }
    setMyDebts((prev) => prev.filter((d) => d.id !== id));
  };

  const handleResetData = async (): Promise<boolean> => {
    if (!ensureAuthenticated()) return false;
    const ok = await supabaseService.deleteAllUserData();
    if (!ok) {
      notify('Não foi possível apagar todos os registros da nuvem. Tente novamente.');
      return false;
    }
    setProducts([]);
    setTransactions([]);
    setDebts([]);
    setMyDebts([]);
    if (typeof window !== 'undefined') {
      const keysToClear: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith('gestao_ai_') || k === 'business_linked_sheet_url' || k === 'business_last_backup_time')) {
          keysToClear.push(k);
        }
      }
      keysToClear.forEach((k) => localStorage.removeItem(k));
    }
    return true;
  };

  const handleConfirmQuickSale = async (
    productId: string,
    quantitySold: number,
    paymentMethod: string,
    customCategory?: string,
    customDate?: string,
    customUnitPrice?: number,
    includeTax?: boolean
  ) => {
    if (!ensureAuthenticated()) return;
    const targetProduct = products.find((p) => p.id === productId);
    if (!targetProduct) {
      notify('Produto selecionado não encontrado.');
      return;
    }
    if (quantitySold <= 0 || quantitySold > targetProduct.quantity) {
      notify('Quantidade inválida ou insuficiente em estoque.');
      return;
    }

    const updatedProduct = {
      ...targetProduct,
      quantity: Math.max(0, targetProduct.quantity - quantitySold),
    };
    const savedProd = await supabaseService.upsertProduct(updatedProduct);
    if (!savedProd) {
      notify('Erro ao atualizar o estoque durante a venda rápida.');
      return;
    }

    const unitPrice = customUnitPrice !== undefined && customUnitPrice > 0 ? customUnitPrice : targetProduct.salePrice;
    const subtotal = unitPrice * quantitySold;
    const taxMultiplier = includeTax && initialStorePrefs.taxRate > 0 ? 1 + initialStorePrefs.taxRate / 100 : 1;
    const saleAmount = Number((subtotal * taxMultiplier).toFixed(2));

    const newTx: Transaction = {
      id: generateId('tx'),
      date: customDate || new Date().toISOString(),
      type: 'income',
      category: customCategory || targetProduct.category || 'Venda de Produtos',
      description: `Venda Rápida: ${quantitySold}x ${targetProduct.name}${includeTax && initialStorePrefs.taxRate > 0 ? ` (c/ IVA ${initialStorePrefs.taxRate}%)` : ''}`,
      amount: saleAmount,
      paymentMethod,
      productId: targetProduct.id,
      quantity: quantitySold,
    };
    const savedTx = await supabaseService.upsertTransaction(newTx);
    if (!savedTx) {
      await supabaseService.upsertProduct(targetProduct);
      notify('Erro ao registrar a venda no caixa; alteração de estoque revertida.');
      return;
    }

    setProducts((prev) => prev.map((p) => (p.id === productId ? updatedProduct : p)));
    setTransactions((prev) => [newTx, ...prev]);
  };

  const handleConfirmRestock = async (
    items: { productId: string; quantityToAdd: number }[],
    registerExpense: boolean
  ) => {
    if (!ensureAuthenticated()) return;
    let totalRestockCost = 0;
    const itemsDescriptionList: string[] = [];
    const productsToUpdate: Product[] = [];

    for (const p of products) {
      const itemConfig = items.find((it) => it.productId === p.id);
      if (itemConfig && itemConfig.quantityToAdd > 0) {
        totalRestockCost += itemConfig.quantityToAdd * p.purchasePrice;
        itemsDescriptionList.push(`${itemConfig.quantityToAdd}x ${p.name}`);
        productsToUpdate.push({ ...p, quantity: p.quantity + itemConfig.quantityToAdd });
      }
    }

    const updatedIds = new Map<string, Product>();
    for (const prod of productsToUpdate) {
      const ok = await supabaseService.upsertProduct(prod);
      if (ok) {
        updatedIds.set(prod.id, prod);
      }
    }

    if (updatedIds.size > 0) {
      setProducts((prev) => prev.map((p) => updatedIds.get(p.id) || p));
    }

    if (registerExpense && totalRestockCost > 0) {
      const newExpenseTx: Transaction = {
        id: generateId('tx'),
        date: new Date().toISOString().slice(0, 10),
        type: 'expense',
        category: 'Compra de Estoque',
        description: `Reposição de Estoque: ${itemsDescriptionList.join(', ')}`,
        amount: totalRestockCost,
        paymentMethod: 'Transferência Bancária',
      };
      const savedTx = await supabaseService.upsertTransaction(newExpenseTx);
      if (savedTx) {
        setTransactions((prev) => [newExpenseTx, ...prev]);
      }
    }
  };

  const handleOpenRestockSingle = (p: Product) => {
    setSelectedRestockProduct(p);
    setIsRestockOpen(true);
  };

  const handleOpenRestockBatch = () => {
    setSelectedRestockProduct(null);
    setIsRestockOpen(true);
  };

  const handleExecuteAIAction = async (rawAction: unknown): Promise<{ success: boolean; message: string; actionType: string }> => {
    if (!rawAction || typeof rawAction !== 'object') {
      return { success: false, actionType: 'DESCONHECIDO', message: 'Nenhuma ação foi especificada.' };
    }

    const result = await executeAction(rawAction as ActionCommand, {
      user,
      currency: initialStorePrefs.currency,
      products,
      setProducts,
      transactions,
      setTransactions,
      debts,
      setDebts,
      myDebts,
      setMyDebts,
      setActiveTab: navigateToTab,
      setHighlightedItemId,
      autoNavigate: false,
    });

    if (!result.success && result.error?.includes('Usuário não autenticado')) {
      router.push(`${ROUTES.login}?next=${encodeURIComponent(pathname || ROUTES.chat)}`);
    }

    return {
      success: result.success,
      actionType: result.actionType || 'DESCONHECIDO',
      message: result.message || result.error || 'Operação finalizada.',
    };
  };

  const handleExecuteAIActionBatch = async (
    rawActions: unknown[],
    onProgress?: (progress: ActionBatchProgress) => void
  ): Promise<ActionResult[]> => {
    const validCommands = rawActions.filter(
      (a): a is ActionCommand => Boolean(a && typeof a === 'object')
    );
    if (validCommands.length === 0) {
      return [{ success: false, actionType: 'DESCONHECIDO', error: 'Nenhuma ação válida foi especificada.' }];
    }

    const results = await executeActionBatch(
      validCommands,
      {
        user,
        currency: initialStorePrefs.currency,
        products,
        setProducts,
        transactions,
        setTransactions,
        debts,
        setDebts,
        myDebts,
        setMyDebts,
        setActiveTab: navigateToTab,
        setHighlightedItemId,
        autoNavigate: false,
      },
      onProgress
    );

    if (results.some((r) => !r.success && r.error?.includes('Usuário não autenticado'))) {
      router.push(`${ROUTES.login}?next=${encodeURIComponent(pathname || ROUTES.chat)}`);
    }

    return results;
  };

  const handleUndoAIAction = async (
    undoPayload: ActionUndoPayload
  ): Promise<{ success: boolean; message: string }> => {
    const res = await revertActionUndo(undoPayload, {
      user,
      currency: initialStorePrefs.currency,
      products,
      setProducts,
      transactions,
      setTransactions,
      debts,
      setDebts,
      myDebts,
      setMyDebts,
      setActiveTab: navigateToTab,
      setHighlightedItemId,
      autoNavigate: false,
    });

    if (!res.success && res.message.includes('Usuário não autenticado')) {
      router.push(`${ROUTES.login}?next=${encodeURIComponent(pathname || ROUTES.chat)}`);
    }

    return res;
  };

  if (!routeInfo) {
    return <>{children}</>;
  }

  if (isProtectedRoute && (authLoading || !user)) {
    return (
      <SplashScreen isDarkMode={hasLoadedTheme ? isDarkMode : undefined}>
        <FeedbackHost />
      </SplashScreen>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <FeedbackHost />
      <AnimatePresence mode="wait">
        {routeInfo.type === 'onboarding' ? (
          <OnboardingScreen
            key="onboarding"
            isDarkMode={isDarkMode}
            onToggleDarkMode={handleToggleDarkMode}
            initialStoreName={initialStorePrefs.storeName}
            initialCurrency={initialStorePrefs.currency}
            initialTaxRate={initialStorePrefs.taxRate}
            isAuthenticated={Boolean(user)}
            onComplete={handleCompleteOnboarding}
            onSkip={handleSkipOnboarding}
          />
        ) : routeInfo.type === 'auth' ? (
          <motion.div
            key={`auth-gate-${routeInfo.mode}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
            className={`relative min-h-[100dvh] w-full flex flex-col items-center justify-center p-4 sm:p-6 ${
              isDarkMode ? 'dark bg-zinc-950 text-zinc-100' : 'bg-slate-50 text-zinc-900'
            }`}
          >
            <button
              type="button"
              onClick={handleToggleDarkMode}
              className={`fixed top-5 right-5 z-10 p-2 rounded-lg border transition-colors ${
                isDarkMode
                  ? 'border-white/10 text-zinc-400 hover:text-white hover:bg-zinc-900'
                  : 'border-black/10 text-zinc-500 hover:text-zinc-900 hover:bg-white'
              }`}
              aria-label={isDarkMode ? 'Ativar modo claro' : 'Ativar modo escuro'}
              title={isDarkMode ? 'Modo claro' : 'Modo escuro'}
            >
              {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <div className="w-full max-w-5xl flex flex-col items-center gap-3">
              <AuthView
                initialMode={routeInfo.mode}
                isRecoveryFlow={isRecoveryFlow}
                onRecoveryComplete={() => setIsRecoveryFlow(false)}
                onLoginSuccess={handleLoginSuccess}
                onBackHome={() => router.push(ROUTES.home)}
                onModeChange={(nextMode) =>
                  router.push(nextMode === 'register' ? ROUTES.register : ROUTES.login)
                }
                onOpenLegal={(doc) =>
                  router.push(doc === 'terms' ? ROUTES.terms : ROUTES.privacy)
                }
              />
            </div>
          </motion.div>
        ) : routeInfo.type === 'legal' ? (
          <motion.div
            key={`legal-${routeInfo.doc}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className={`min-h-[100dvh] w-full ${
              isDarkMode ? 'dark bg-zinc-950 text-zinc-100' : 'bg-slate-50 text-zinc-900'
            }`}
          >
            <LegalModal
              isOpen={true}
              type={routeInfo.doc}
              onClose={() => {
                if (typeof window !== 'undefined' && window.history.length > 1) {
                  router.back();
                } else {
                  router.push(user ? ROUTES.dashboard : ROUTES.login);
                }
              }}
            />
          </motion.div>
        ) : (
          <motion.div
            key="app-shell"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.26, ease: [0.23, 1, 0.32, 1] }}
            className={`w-full flex flex-col transition-colors duration-200 ${
              currentTab === 'chat' ? 'h-[100dvh] overflow-hidden' : 'min-h-[100dvh] lg:h-[100dvh] lg:overflow-hidden'
            } ${
              isDarkMode ? 'dark bg-zinc-950 text-gray-100' : 'bg-gray-50 text-gray-900'
            }`}
          >
            <main
              className={`flex-1 w-full flex flex-col lg:flex-row ${
                currentTab === 'chat'
                  ? 'h-full overflow-hidden p-0 gap-0'
                  : 'p-2 pb-[calc(8px+env(safe-area-inset-bottom))] gap-2.5 lg:h-[100dvh] lg:overflow-hidden'
              }`}
            >
              <SidebarNav
                activeTab={currentTab}
                setActiveTab={navigateToTab}
                lowStockCount={lowStockProducts.length}
                onOpenQuickSale={() => router.push(ROUTES.quicksale)}
                onOpenMenuDrawer={() => setIsMenuDrawerOpen(true)}
                user={user}
                onOpenAuth={(mode) => handleOpenAuth(mode)}
              />

              {currentTab !== 'chat' && (
                <MenuDrawer
                  isOpen={isMenuDrawerOpen}
                  onClose={() => setIsMenuDrawerOpen(false)}
                  activeTab={currentTab}
                  setActiveTab={navigateToTab}
                  lowStockCount={lowStockProducts.length}
                  onOpenQuickSale={() => router.push(ROUTES.quicksale)}
                  isDarkMode={isDarkMode}
                  onToggleDarkMode={handleToggleDarkMode}
                  onOpenUpgrade={() => router.push(ROUTES.plans)}
                  onOpenFeedback={() => setIsFeedbackModalOpen(true)}
                  user={user}
                  onLogout={handleSignOut}
                />
              )}

              <div
                className={`flex-1 flex flex-col min-w-0 ${
                  currentTab === 'chat'
                    ? 'h-full overflow-hidden gap-0'
                    : 'gap-2.5 lg:h-full lg:overflow-y-auto overscroll-contain'
                }`}
              >
                {currentTab !== 'chat' && <SystemAnnouncementBanner />}
                {currentTab !== 'chat' && <PwaInstallBanner isDarkMode={isDarkMode} />}

                {currentTab === 'dashboard' && (
                  <RestockAlertsBanner
                    lowStockProducts={lowStockProducts}
                    onOpenRestockModal={handleOpenRestockBatch}
                    onSelectProductToRestock={handleOpenRestockSingle}
                  />
                )}

                <div className={`flex flex-col ${currentTab === 'chat' ? 'flex-1 h-full min-h-0 gap-0' : 'gap-2.5'}`}>
                  {currentTab === 'dashboard' && (
                    <DashboardView
                      products={products}
                      transactions={transactions}
                      setActiveTab={navigateToTab}
                      currency={initialStorePrefs.currency}
                      onOpenProductDetail={(prod) => {
                        setDetailProduct(prod);
                        setIsDetailModalOpen(true);
                      }}
                    />
                  )}

                  {currentTab === 'inventory' && (
                    <InventoryView
                      products={products}
                      transactions={transactions}
                      currency={initialStorePrefs.currency}
                      onAddProduct={handleAddProduct}
                      onUpdateProduct={handleUpdateProduct}
                      onDeleteProduct={handleDeleteProduct}
                      onAdjustStock={handleAdjustStock}
                      onBackToDashboard={() => navigateToTab('dashboard')}
                      highlightedItemId={highlightedItemId}
                      onOpenProductDetail={(prod) => {
                        setDetailProduct(prod);
                        setIsDetailModalOpen(true);
                      }}
                      onOpenQuickSale={(prod) => {
                        setQuickSaleInitialProductId(prod.id);
                        router.push(ROUTES.quicksale);
                      }}
                    />
                  )}

                  {currentTab === 'cashflow' && (
                    <CashFlowView
                      transactions={transactions}
                      products={products}
                      currency={initialStorePrefs.currency}
                      taxRate={initialStorePrefs.taxRate}
                      onAddTransaction={handleAddTransaction}
                      onUpdateTransaction={handleUpdateTransaction}
                      onDeleteTransaction={handleDeleteTransaction}
                      onAdjustStock={handleAdjustStock}
                      onBackToDashboard={() => navigateToTab('dashboard')}
                      setActiveTab={navigateToTab}
                      highlightedItemId={highlightedItemId}
                    />
                  )}

                  {currentTab === 'expenses' && (
                    <ExpensesView
                      transactions={transactions}
                      currency={initialStorePrefs.currency}
                      onAddTransaction={handleAddTransaction}
                      onUpdateTransaction={handleUpdateTransaction}
                      onDeleteTransaction={handleDeleteTransaction}
                      onBackToDashboard={() => navigateToTab('dashboard')}
                      highlightedItemId={highlightedItemId}
                    />
                  )}

                  {currentTab === 'debts' && (
                    <DebtsView
                      debts={debts}
                      currency={initialStorePrefs.currency}
                      onAddDebt={handleAddDebt}
                      onUpdateDebt={handleUpdateDebt}
                      onPayDebt={handlePayDebt}
                      onDeleteDebt={handleDeleteDebt}
                      onBackToDashboard={() => navigateToTab('dashboard')}
                      setActiveTab={navigateToTab}
                      highlightedItemId={highlightedItemId}
                    />
                  )}

                  {currentTab === 'mydebts' && (
                    <MyDebtsView
                      myDebts={myDebts}
                      currency={initialStorePrefs.currency}
                      onAddMyDebt={handleAddMyDebt}
                      onUpdateMyDebt={handleUpdateMyDebt}
                      onPayMyDebt={handlePayMyDebt}
                      onDeleteMyDebt={handleDeleteMyDebt}
                      onBackToDashboard={() => navigateToTab('dashboard')}
                      setActiveTab={navigateToTab}
                      highlightedItemId={highlightedItemId}
                    />
                  )}

                  {currentTab === 'settings' && (
                    <SettingsView
                      user={user}
                      onUserProfileUpdated={async () => {
                        const refreshed = await supabaseService.getCurrentUser();
                        if (refreshed) setUser(refreshed);
                      }}
                      products={products}
                      transactions={transactions}
                      debts={debts}
                      myDebts={myDebts}
                      initialStoreName={initialStorePrefs.storeName}
                      initialCurrency={initialStorePrefs.currency}
                      initialTaxRate={initialStorePrefs.taxRate}
                      onPrefsSaved={(prefs) => setInitialStorePrefs(prefs)}
                      onBackToDashboard={() => navigateToTab('dashboard')}
                      setActiveTab={navigateToTab}
                      onResetData={handleResetData}
                      onImportSpreadsheetActions={handleExecuteAIActionBatch}
                      onRestoreData={(restoredData) => {
                        if (restoredData.products) setProducts(restoredData.products);
                        if (restoredData.transactions) setTransactions(restoredData.transactions);
                        if (restoredData.debts) setDebts(restoredData.debts);
                        if (restoredData.myDebts) setMyDebts(restoredData.myDebts);
                      }}
                    />
                  )}

                  {currentTab === 'reports' && (
                    <ReportsView
                      products={products}
                      transactions={transactions}
                      debts={debts}
                      myDebts={myDebts}
                      storeName={initialStorePrefs.storeName}
                      currency={initialStorePrefs.currency}
                      taxRate={initialStorePrefs.taxRate}
                      onBackToDashboard={() => navigateToTab('dashboard')}
                    />
                  )}

                  {currentTab === 'chat' && (
                    <ChatView
                      products={products}
                      transactions={transactions}
                      debts={debts}
                      myDebts={myDebts}
                      currency={initialStorePrefs.currency}
                      isDarkMode={isDarkMode}
                      onBackToDashboard={() => navigateToTab('dashboard')}
                      onExecuteAIAction={handleExecuteAIAction}
                      onExecuteAIActionBatch={handleExecuteAIActionBatch}
                      onUndoAIAction={handleUndoAIAction}
                      user={user}
                      onOpenAuth={(mode) => handleOpenAuth(mode)}
                      onOpenProductDetail={(prod) => {
                        setDetailProduct(prod);
                        setIsDetailModalOpen(true);
                      }}
                      onNavigateToTab={(tab, highlightedId) => {
                        navigateToTab(tab);
                        if (highlightedId) setHighlightedItemId(highlightedId);
                      }}
                    />
                  )}
                </div>
              </div>

              <QuickSaleModal
                products={products}
                isOpen={isQuickSaleRoute}
                onClose={closeQuickSale}
                onConfirmSale={handleConfirmQuickSale}
                initialProductId={quickSaleInitialProductId}
                currency={initialStorePrefs.currency}
                taxRate={initialStorePrefs.taxRate}
              />

              {currentTab !== 'inventory' && (
                <ProductDetailModal
                  product={detailProduct ? products.find((p) => p.id === detailProduct.id) || detailProduct : null}
                  isOpen={isDetailModalOpen}
                  currency={initialStorePrefs.currency}
                  onClose={() => {
                    setIsDetailModalOpen(false);
                    setDetailProduct(null);
                  }}
                  onEdit={() => {
                    setIsDetailModalOpen(false);
                    navigateToTab('inventory');
                  }}
                  onDelete={(id) => {
                    handleDeleteProduct(id);
                    setIsDetailModalOpen(false);
                    setDetailProduct(null);
                  }}
                  onAdjustStock={handleAdjustStock}
                  transactions={transactions}
                  onOpenQuickSale={(prod) => {
                    setIsDetailModalOpen(false);
                    setQuickSaleInitialProductId(prod.id);
                    router.push(ROUTES.quicksale);
                  }}
                />
              )}

              <RestockModal
                products={products}
                isOpen={isRestockOpen}
                currency={initialStorePrefs.currency}
                onClose={() => {
                  setIsRestockOpen(false);
                  setSelectedRestockProduct(null);
                }}
                onConfirmRestock={handleConfirmRestock}
                initialSelectedProduct={selectedRestockProduct}
              />

              <AddProductModal
                isOpen={isAddProductModalOpen}
                onClose={() => setIsAddProductModalOpen(false)}
                onAddProduct={handleAddProduct}
                categories={Array.from(new Set(products.map((p) => p.category))).filter(Boolean)}
                currency={initialStorePrefs.currency}
              />

              <FeedbackModal
                isOpen={isFeedbackModalOpen}
                onClose={() => setIsFeedbackModalOpen(false)}
                user={user}
              />

              <UpgradeModal
                isOpen={isPlansRoute}
                onClose={closePlans}
                isDarkMode={isDarkMode}
              />
            </main>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}

export function AppWorkspaceShell({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<SplashScreen />}>
      <AppWorkspaceInner>{children}</AppWorkspaceInner>
    </Suspense>
  );
}
