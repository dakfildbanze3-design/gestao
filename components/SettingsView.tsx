'use client';

import React, { useState, useRef, useEffect } from 'react';
import { askConfirm } from '@/components/Feedback';
import { ViewTab, Product, Transaction, Debt, MyDebt } from '@/types/business';
import { CURRENCY_OPTIONS } from '@/lib/utils';
import {
  Settings,
  ArrowLeft,
  Download,
  Trash2,
  Save,
  CheckCircle2,
  Building,
  HardDrive,
  Upload,
  FileSpreadsheet,
  ShieldCheck,
  FileJson,
  AlertTriangle,
  RefreshCw,
  Eye,
  Check,
} from 'lucide-react';
import { supabaseService } from '@/lib/supabaseService';

interface RestoredDataPayload {
  products?: Product[];
  transactions?: Transaction[];
  debts?: Debt[];
  myDebts?: MyDebt[];
}

interface SettingsViewProps {
  products: Product[];
  transactions: Transaction[];
  debts: Debt[];
  myDebts: MyDebt[];
  initialStoreName?: string;
  initialCurrency?: string;
  initialTaxRate?: number;
  onPrefsSaved?: (prefs: { storeName: string; currency: string; taxRate: number }) => void;
  onBackToDashboard: () => void;
  setActiveTab: (tab: ViewTab) => void;
  onResetData: () => Promise<boolean> | void;
  onRestoreData?: (data: RestoredDataPayload) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  products,
  transactions,
  debts,
  myDebts,
  initialStoreName,
  initialCurrency,
  initialTaxRate,
  onPrefsSaved,
  onBackToDashboard,
  onResetData,
  onRestoreData,
}) => {
  const [storeName, setStoreName] = useState(initialStoreName || 'Gestão de Negócio');
  const [currency, setCurrency] = useState(initialCurrency || 'MT (Meticais)');
  const [taxRate, setTaxRate] = useState(initialTaxRate ?? 0);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [lastBackupDate, setLastBackupDate] = useState('');

  const [restorePreview, setRestorePreview] = useState<{
    fileName: string;
    version?: string;
    exportDate?: string;
    storeName?: string;
    products: Product[];
    transactions: Transaction[];
    debts: Debt[];
    myDebts: MyDebt[];
  } | null>(null);

  const [isRestoring, setIsRestoring] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isSavingDb, setIsSavingDb] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  useEffect(() => {
    if (initialStoreName) setStoreName(initialStoreName);
    if (initialCurrency) setCurrency(initialCurrency);
    if (initialTaxRate !== undefined) setTaxRate(initialTaxRate);
  }, [initialStoreName, initialCurrency, initialTaxRate]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setLastBackupDate(localStorage.getItem('business_last_backup_time') || '');

    const savedStore = localStorage.getItem('business_store_name');
    const savedCurrency = localStorage.getItem('business_currency');
    const savedTax = localStorage.getItem('business_tax_rate');

    if (savedStore && !initialStoreName) setStoreName(savedStore);
    if (savedCurrency && !initialCurrency) setCurrency(savedCurrency);
    if (savedTax !== null && initialTaxRate === undefined) setTaxRate(Number(savedTax) || 0);

    if (supabaseService.isReady()) {
      supabaseService
        .fetchSettings()
        .then((dbSettings) => {
          if (!dbSettings) return;
          if (dbSettings.storeName) {
            setStoreName(dbSettings.storeName);
            localStorage.setItem('business_store_name', dbSettings.storeName);
          }
          if (dbSettings.currency) {
            setCurrency(dbSettings.currency);
            localStorage.setItem('business_currency', dbSettings.currency);
          }
          if (dbSettings.taxRate !== undefined) {
            setTaxRate(dbSettings.taxRate);
            localStorage.setItem('business_tax_rate', String(dbSettings.taxRate));
          }
        })
        .catch(() => null);
    }
  }, [initialStoreName, initialCurrency, initialTaxRate]);

  const totalStockUnits = products.reduce((acc, p) => acc + (Number(p.quantity) || 0), 0);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingDb(true);
    setFeedbackMessage(null);

    const trimmedStore = storeName.trim() || 'Gestão de Negócio';
    const normalizedTax = Math.max(0, Math.min(100, Number(taxRate) || 0));

    if (typeof window !== 'undefined') {
      localStorage.setItem('business_store_name', trimmedStore);
      localStorage.setItem('business_currency', currency);
      localStorage.setItem('business_tax_rate', String(normalizedTax));
    }

    let cloudOk = true;
    if (supabaseService.isReady()) {
      cloudOk = await supabaseService.saveSettings({
        storeName: trimmedStore,
        currency,
        taxRate: normalizedTax,
      });
    }

    setStoreName(trimmedStore);
    setTaxRate(normalizedTax);
    onPrefsSaved?.({ storeName: trimmedStore, currency, taxRate: normalizedTax });
    setIsSavingDb(false);

    if (cloudOk) {
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } else {
      setFeedbackMessage({
        type: 'error',
        text: 'Preferências aplicadas localmente, mas não foi possível gravar na nuvem. Verifique a ligação ou o esquema da tabela settings.',
      });
    }
  };

  // 1. Export Full JSON Backup using LIVE application state
  const handleExportFullJSON = () => {
    if (typeof window === 'undefined') return;
    try {
      const now = new Date();
      const isoDate = now.toISOString();
      const formattedTimestamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);

      const backupPayload = {
        metadata: {
          software: 'Gestão de Negócio',
          version: '2.5.0',
          exportDate: isoDate,
          storeName,
          currency,
          taxRate,
          summary: {
            totalProducts: products.length,
            totalTransactions: transactions.length,
            totalClientDebts: debts.length,
            totalCompanyDebts: myDebts.length,
          },
        },
        data: {
          products,
          transactions,
          debts,
          myDebts,
        },
      };

      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(backupPayload, null, 2));
      const downloadAnchor = document.createElement('a');
      const safeStoreSlug = storeName.toLowerCase().replace(/[^a-z0-9]/g, '_') || 'empresa';
      downloadAnchor.setAttribute('href', dataStr);
      downloadAnchor.setAttribute('download', `backup_${safeStoreSlug}_${formattedTimestamp}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();

      const backupLabel = now.toLocaleString('pt-MZ');
      localStorage.setItem('business_last_backup_time', backupLabel);
      setLastBackupDate(backupLabel);

      setFeedbackMessage({
        type: 'success',
        text: 'Cópia de segurança em formato JSON gerada e descarregada com sucesso.',
      });
      setTimeout(() => setFeedbackMessage(null), 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setFeedbackMessage({
        type: 'error',
        text: `Falha ao gerar backup: ${msg}`,
      });
    }
  };

  // 2. Export Structured CSV using LIVE application state
  const handleExportCSV = () => {
    if (typeof window === 'undefined') return;
    try {
      if (products.length === 0) {
        setFeedbackMessage({
          type: 'error',
          text: 'Nenhum produto cadastrado para exportação em folha de cálculo.',
        });
        return;
      }

      const headers = [
        'Código / ID',
        'SKU',
        'Nome do Produto',
        'Categoria Comercial',
        'Descrição',
        'Estoque Atual',
        'Estoque Mínimo',
        'Unidade',
        'Preço de Custo (Compra)',
        'Preço de Venda',
        'Via de Pagamento / Aquisição',
        'Valor Total em Estoque (Custo)',
        'Valor Total em Estoque (Venda)',
      ];

      const rows = products.map((p) => {
        const qty = Number(p.quantity) || 0;
        const buyPrice = Number(p.purchasePrice) || 0;
        const sellPrice = Number(p.salePrice) || 0;
        const totalCostVal = (qty * buyPrice).toFixed(2);
        const totalSaleVal = (qty * sellPrice).toFixed(2);

        const escapeCell = (val: unknown) => {
          const raw = String(val ?? '');
          const trimmed = raw.trimStart();
          const isNumeric = /^-?\d+(?:\.\d+)?$/.test(trimmed);
          const safe = !isNumeric && /^[=+\-@\t\r]/.test(trimmed) ? `'${raw}` : raw;
          return `"${safe.replace(/"/g, '""')}"`;
        };

        return [
          escapeCell(p.id),
          escapeCell(p.sku || ''),
          escapeCell(p.name),
          escapeCell(p.category || ''),
          escapeCell(p.description || ''),
          escapeCell(qty),
          escapeCell(p.minQuantity || 5),
          escapeCell(p.unit || 'un'),
          escapeCell(buyPrice.toFixed(2)),
          escapeCell(sellPrice.toFixed(2)),
          escapeCell(p.paymentMethod || 'Numerário'),
          escapeCell(totalCostVal),
          escapeCell(totalSaleVal),
        ].join(';');
      });

      const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\r\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const safeStoreSlug = storeName.toLowerCase().replace(/[^a-z0-9]/g, '_') || 'empresa';
      const formattedTimestamp = new Date().toISOString().slice(0, 10);
      link.setAttribute('href', url);
      link.setAttribute('download', `produtos_${safeStoreSlug}_${formattedTimestamp}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      setFeedbackMessage({
        type: 'success',
        text: 'Folha de produtos (CSV/Excel) descarregada com sucesso com codificação UTF-8.',
      });
      setTimeout(() => setFeedbackMessage(null), 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setFeedbackMessage({
        type: 'error',
        text: `Erro ao exportar CSV: ${msg}`,
      });
    }
  };

  // 3. Handle File Upload & Strict Schema Validation for Restore
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      setFeedbackMessage({
        type: 'error',
        text: 'O ficheiro de backup excede o tamanho máximo permitido de 10 MB.',
      });
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const toSafeNonNeg = (val: unknown, fallback = 0) => {
      const n = Number(val);
      return Number.isFinite(n) && n >= 0 ? n : fallback;
    };

    const sanitizeProducts = (list: unknown): Product[] => {
      if (!Array.isArray(list)) return [];
      const out: Product[] = [];
      for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        const r = item as Record<string, unknown>;
        const name = typeof r.name === 'string' ? r.name.trim() : '';
        if (!name) continue;
        const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : `prod-${Date.now()}-${out.length}`;
        out.push({
          id,
          sku: typeof r.sku === 'string' && r.sku.trim() ? r.sku.trim() : `SKU-${out.length + 1}`,
          name,
          category: typeof r.category === 'string' && r.category.trim() ? r.category.trim() : 'Geral',
          quantity: Math.round(toSafeNonNeg(r.quantity, 0)),
          minQuantity: Math.round(toSafeNonNeg(r.minQuantity, 5)),
          purchasePrice: Number(toSafeNonNeg(r.purchasePrice, 0).toFixed(2)),
          salePrice: Number(toSafeNonNeg(r.salePrice, 0).toFixed(2)),
          unit: typeof r.unit === 'string' && r.unit.trim() ? r.unit.trim() : 'un',
          description: typeof r.description === 'string' ? r.description : undefined,
          paymentMethod: typeof r.paymentMethod === 'string' ? r.paymentMethod : undefined,
        });
      }
      return out;
    };

    const sanitizeTransactions = (list: unknown): Transaction[] => {
      if (!Array.isArray(list)) return [];
      const out: Transaction[] = [];
      for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        const r = item as Record<string, unknown>;
        const description = typeof r.description === 'string' ? r.description.trim() : '';
        const amount = toSafeNonNeg(r.amount, -1);
        if (!description || amount < 0) continue;
        const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : `tx-${Date.now()}-${out.length}`;
        const rawQty = r.quantity !== undefined && r.quantity !== null ? Number(r.quantity) : undefined;
        out.push({
          id,
          date: typeof r.date === 'string' && r.date.trim() ? r.date.trim() : new Date().toISOString().slice(0, 10),
          type: r.type === 'expense' ? 'expense' : 'income',
          category: typeof r.category === 'string' && r.category.trim() ? r.category.trim() : 'Geral',
          description,
          amount: Number(amount.toFixed(2)),
          paymentMethod: typeof r.paymentMethod === 'string' && r.paymentMethod.trim() ? r.paymentMethod.trim() : 'Numerário',
          productId: typeof r.productId === 'string' && r.productId.trim() ? r.productId.trim() : undefined,
          quantity: rawQty !== undefined && Number.isFinite(rawQty) && rawQty > 0 ? Math.round(rawQty) : undefined,
        });
      }
      return out;
    };

    const sanitizeDebts = (list: unknown): Debt[] => {
      if (!Array.isArray(list)) return [];
      const out: Debt[] = [];
      for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        const r = item as Record<string, unknown>;
        const clientName = typeof r.clientName === 'string' ? r.clientName.trim() : '';
        const amount = toSafeNonNeg(r.amount, -1);
        if (!clientName || amount < 0) continue;
        const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : `debt-${Date.now()}-${out.length}`;
        out.push({
          id,
          clientName,
          phone: typeof r.phone === 'string' ? r.phone : undefined,
          amount: Number(amount.toFixed(2)),
          description: typeof r.description === 'string' && r.description.trim() ? r.description.trim() : 'Dívida restaurada',
          date: typeof r.date === 'string' && r.date.trim() ? r.date.trim() : new Date().toISOString().slice(0, 10),
          status: r.status === 'paid' ? 'paid' : 'pending',
          dueDate: typeof r.dueDate === 'string' ? r.dueDate : undefined,
        });
      }
      return out;
    };

    const sanitizeMyDebts = (list: unknown): MyDebt[] => {
      if (!Array.isArray(list)) return [];
      const out: MyDebt[] = [];
      for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        const r = item as Record<string, unknown>;
        const creditorName = typeof r.creditorName === 'string' ? r.creditorName.trim() : '';
        const amount = toSafeNonNeg(r.amount, -1);
        if (!creditorName || amount < 0) continue;
        const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : `mydebt-${Date.now()}-${out.length}`;
        out.push({
          id,
          creditorName,
          phone: typeof r.phone === 'string' ? r.phone : undefined,
          amount: Number(amount.toFixed(2)),
          description: typeof r.description === 'string' && r.description.trim() ? r.description.trim() : 'Conta a pagar restaurada',
          date: typeof r.date === 'string' && r.date.trim() ? r.date.trim() : new Date().toISOString().slice(0, 10),
          status: r.status === 'paid' ? 'paid' : 'pending',
          dueDate: typeof r.dueDate === 'string' ? r.dueDate : undefined,
        });
      }
      return out;
    };

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        const parsed = JSON.parse(content);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('Estrutura JSON inválida.');
        }

        let incomingProducts: Product[] = [];
        let incomingTransactions: Transaction[] = [];
        let incomingDebts: Debt[] = [];
        let incomingMyDebts: MyDebt[] = [];
        let incomingStoreName = '';
        let incomingDate = '';
        let incomingVersion = '';

        if (parsed.data && parsed.metadata && typeof parsed.data === 'object') {
          incomingProducts = sanitizeProducts(parsed.data.products);
          incomingTransactions = sanitizeTransactions(parsed.data.transactions);
          incomingDebts = sanitizeDebts(parsed.data.debts);
          incomingMyDebts = sanitizeMyDebts(parsed.data.myDebts);
          incomingStoreName = typeof parsed.metadata.storeName === 'string' ? parsed.metadata.storeName.trim() : '';
          incomingDate = typeof parsed.metadata.exportDate === 'string' ? parsed.metadata.exportDate : '';
          incomingVersion = typeof parsed.metadata.version === 'string' ? parsed.metadata.version : '2.5.0';
        } else if (Array.isArray(parsed.products) || Array.isArray(parsed.transactions)) {
          incomingProducts = sanitizeProducts(parsed.products);
          incomingTransactions = sanitizeTransactions(parsed.transactions);
          incomingDebts = sanitizeDebts(parsed.debts);
          incomingMyDebts = sanitizeMyDebts(parsed.myDebts);
          incomingDate = typeof parsed.exportDate === 'string' ? parsed.exportDate : '';
          incomingVersion = '1.0 (Legado)';
        } else {
          throw new Error('Formato de arquivo inválido. O arquivo selecionado não contém uma estrutura de backup reconhecida.');
        }

        setRestorePreview({
          fileName: file.name,
          version: incomingVersion,
          exportDate: incomingDate,
          storeName: incomingStoreName,
          products: incomingProducts,
          transactions: incomingTransactions,
          debts: incomingDebts,
          myDebts: incomingMyDebts,
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Arquivo corrompido ou formato não suportado.';
        setFeedbackMessage({
          type: 'error',
          text: `Não foi possível ler o arquivo: ${msg}`,
        });
      }
    };

    reader.readAsText(file);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // 4. Confirm and Apply Restore using LIVE state for merge
  const handleConfirmRestore = async (mergeMode: 'replace' | 'merge') => {
    if (!restorePreview) return;
    setIsRestoring(true);
    setFeedbackMessage(null);

    try {
      let finalProducts = [...restorePreview.products];
      let finalTransactions = [...restorePreview.transactions];
      let finalDebts = [...restorePreview.debts];
      let finalMyDebts = [...restorePreview.myDebts];

      if (mergeMode === 'merge') {
        const prodMap = new Map<string, Product>();
        products.forEach((p) => prodMap.set(p.id, p));
        restorePreview.products.forEach((p) => prodMap.set(p.id, p));
        finalProducts = Array.from(prodMap.values());

        const txMap = new Map<string, Transaction>();
        transactions.forEach((t) => txMap.set(t.id, t));
        restorePreview.transactions.forEach((t) => txMap.set(t.id, t));
        finalTransactions = Array.from(txMap.values());

        const debtMap = new Map<string, Debt>();
        debts.forEach((d) => debtMap.set(d.id, d));
        restorePreview.debts.forEach((d) => debtMap.set(d.id, d));
        finalDebts = Array.from(debtMap.values());

        const myDebtMap = new Map<string, MyDebt>();
        myDebts.forEach((d) => myDebtMap.set(d.id, d));
        restorePreview.myDebts.forEach((d) => myDebtMap.set(d.id, d));
        finalMyDebts = Array.from(myDebtMap.values());
      }

      if (supabaseService.isReady()) {
        if (mergeMode === 'replace') {
          const cleared = await supabaseService.deleteOperationalData();
          if (!cleared) {
            throw new Error('Não foi possível limpar os dados antigos na nuvem antes da substituição.');
          }
        }

        const syncRes = await supabaseService.syncAllToSupabase(
          finalProducts,
          finalTransactions,
          finalDebts,
          finalMyDebts
        );
        if (!syncRes.success) {
          throw new Error(syncRes.message || 'Falha ao sincronizar backup com a nuvem.');
        }

        if (restorePreview.storeName && mergeMode === 'replace') {
          await supabaseService.saveSettings({
            storeName: restorePreview.storeName,
            currency,
            taxRate,
          });
        }
      }

      if (typeof window !== 'undefined' && restorePreview.storeName && mergeMode === 'replace') {
        localStorage.setItem('business_store_name', restorePreview.storeName);
        setStoreName(restorePreview.storeName);
        onPrefsSaved?.({ storeName: restorePreview.storeName, currency, taxRate });
      }

      if (onRestoreData) {
        onRestoreData({
          products: finalProducts,
          transactions: finalTransactions,
          debts: finalDebts,
          myDebts: finalMyDebts,
        });
      }

      setRestorePreview(null);

      setFeedbackMessage({
        type: 'success',
        text: `Restauração concluída com sucesso! ${finalProducts.length} produtos e ${finalTransactions.length} movimentações atualizados.`,
      });
      setTimeout(() => setFeedbackMessage(null), 5000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setFeedbackMessage({
        type: 'error',
        text: `Erro ao aplicar restauração: ${msg}`,
      });
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 pb-20 w-full max-w-4xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white dark:bg-zinc-800 p-2.5 rounded-md border border-gray-200 dark:border-zinc-700 shadow-sm">
        <div className="flex items-center gap-2">
          <button
            onClick={onBackToDashboard}
            className="p-1.5 bg-gray-100 dark:bg-zinc-700 hover:bg-gray-200 dark:hover:bg-zinc-600 text-gray-800 dark:text-white rounded-md transition-colors"
            title="Voltar ao Painel"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-xl font-black text-gray-900 dark:text-white tracking-tight flex items-center gap-2">
              <Settings className="w-5 h-5 text-blue-600" />
              Configurações & Cópia de Segurança
            </h1>
            <p className="text-xs font-semibold text-gray-600 dark:text-gray-400">
              Personalize parâmetros do seu negócio e gerencie backups dos seus dados
            </p>
          </div>
        </div>
      </div>

      {savedSuccess && (
        <div className="bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 p-2 rounded-md flex items-center gap-2 text-sm font-bold shadow-xs banner-enter">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          Configurações salvas com sucesso!
        </div>
      )}

      {feedbackMessage && (
        <div
          className={`p-2.5 rounded-md border text-xs font-bold flex items-center gap-2 banner-enter ${
            feedbackMessage.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
          }`}
        >
          {feedbackMessage.type === 'success' ? (
            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          )}
          <span>{feedbackMessage.text}</span>
        </div>
      )}

      {/* Main Store Settings Form */}
      <div className="bg-white dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 rounded-md p-3 shadow-sm flex flex-col gap-2">
        <h2 className="text-sm font-black text-gray-900 dark:text-white flex items-center gap-2 pb-2 border-b border-gray-100 dark:border-zinc-700">
          <Building className="w-4 h-4 text-blue-600" />
          Informações do Estabelecimento
        </h2>

        <form onSubmit={handleSaveSettings} className="flex flex-col gap-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Nome da Loja / Negócio</label>
              <input
                type="text"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="w-full bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 text-gray-900 dark:text-white text-xs font-semibold p-2 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-600"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Moeda Principal</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 text-gray-900 dark:text-white text-xs font-semibold p-2 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-600"
              >
                {CURRENCY_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Taxa de Imposto / IVA (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={taxRate}
                onChange={(e) => setTaxRate(Number(e.target.value))}
                className="w-full bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 text-gray-900 dark:text-white text-xs font-semibold p-2 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={isSavingDb}
              className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold py-1.5 px-3 rounded-md text-xs transition-colors shadow-xs disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSavingDb ? 'Gravando...' : 'Salvar Alterações'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Backup & Restore Suite */}
      <div className="bg-white dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 rounded-md p-3 shadow-sm flex flex-col gap-3">
        <div className="flex items-center justify-between border-b border-gray-100 dark:border-zinc-700 pb-2">
          <h2 className="text-sm font-black text-gray-900 dark:text-white flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-blue-600" />
            Cópia de Segurança & Recuperação de Dados
          </h2>
          <span className="text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-800 dark:bg-blue-950/80 dark:text-blue-300 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" /> Exportação & Restauro
          </span>
        </div>

        {/* Live Data Status Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-gray-50 dark:bg-zinc-900 p-2.5 rounded-md border border-gray-200 dark:border-zinc-700">
          <div className="flex flex-col">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Produtos</span>
            <span className="text-base font-black text-gray-900 dark:text-white">{products.length} itens</span>
            <span className="text-xs text-gray-500 dark:text-gray-400">({totalStockUnits} un. em estoque)</span>
          </div>
          <div className="flex flex-col">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Transações</span>
            <span className="text-base font-black text-gray-900 dark:text-white">{transactions.length}</span>
            <span className="text-xs text-gray-500 dark:text-gray-400">vendas & despesas</span>
          </div>
          <div className="flex flex-col">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Dívidas Clientes</span>
            <span className="text-base font-black text-gray-900 dark:text-white">{debts.length}</span>
            <span className="text-xs text-gray-500 dark:text-gray-400">a receber</span>
          </div>
          <div className="flex flex-col">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Contas a Pagar</span>
            <span className="text-base font-black text-gray-900 dark:text-white">{myDebts.length}</span>
            <span className="text-xs text-gray-500 dark:text-gray-400">fornecedores</span>
          </div>
        </div>

        {lastBackupDate && (
          <p className="text-xs font-semibold text-gray-500 dark:text-gray-400">
            Último backup descarregado: <span className="font-bold text-gray-800 dark:text-gray-200">{lastBackupDate}</span>
          </p>
        )}

        {/* Action 1: Export Complete JSON Backup */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 p-3 bg-blue-50/50 dark:bg-blue-950/20 rounded-md border border-blue-200 dark:border-blue-900/40">
          <div className="flex items-start gap-2.5">
            <div className="p-2 bg-blue-100 dark:bg-blue-900/60 rounded-md text-blue-700 dark:text-blue-300 shrink-0">
              <FileJson className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                Cópia de Segurança Completa (Arquivo JSON)
              </h3>
              <p className="text-xs text-gray-600 dark:text-gray-400">
                Gera um arquivo estruturado (JSON) com todos os seus registros: estoque, histórico contábil, vendas e dívidas.
              </p>
            </div>
          </div>
          <button
            onClick={handleExportFullJSON}
            className="flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-3.5 rounded-md text-xs transition-colors shadow-xs shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Descarregar Backup (.json)</span>
          </button>
        </div>

        {/* Action 2: Export CSV / Excel Table */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 p-3 bg-emerald-50/50 dark:bg-emerald-950/20 rounded-md border border-emerald-200 dark:border-emerald-900/40">
          <div className="flex items-start gap-2.5">
            <div className="p-2 bg-emerald-100 dark:bg-emerald-900/60 rounded-md text-emerald-700 dark:text-emerald-300 shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                Exportar Folha de Estoque (Excel / CSV)
              </h3>
              <p className="text-xs text-gray-600 dark:text-gray-400">
                Exporta a relação completa de produtos, preços de custo, margens de venda e valores totais para abrir no Microsoft Excel ou Google Planilhas.
              </p>
            </div>
          </div>
          <button
            onClick={handleExportCSV}
            className="flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 px-3.5 rounded-md text-xs transition-colors shadow-xs shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Exportar para Excel (.csv)</span>
          </button>
        </div>

        {/* Action 3: Restore Data from Backup File */}
        <div className="flex flex-col gap-2.5 p-3 bg-purple-50/50 dark:bg-purple-950/20 rounded-md border border-purple-200 dark:border-purple-900/40">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            <div className="flex items-start gap-2.5">
              <div className="p-2 bg-purple-100 dark:bg-purple-900/60 rounded-md text-purple-700 dark:text-purple-300 shrink-0">
                <Upload className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                  Restaurar Cópia de Segurança
                </h3>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  Carregue um arquivo JSON gerado anteriormente para recuperar dados em caso de troca de aparelho ou auditoria.
                </p>
              </div>
            </div>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                onChange={handleFileSelect}
                className="hidden"
                id="backup-file-upload"
              />
              <label
                htmlFor="backup-file-upload"
                className="cursor-pointer flex items-center justify-center gap-1.5 bg-purple-600 hover:bg-purple-700 text-white font-bold py-2 px-3.5 rounded-md text-xs transition-colors shadow-xs shrink-0"
              >
                <Upload className="w-4 h-4" />
                <span>Selecionar Ficheiro JSON</span>
              </label>
            </div>
          </div>

          {restorePreview && (
            <div className="mt-2 p-3 bg-white dark:bg-zinc-900 rounded-md border border-purple-300 dark:border-purple-800 flex flex-col gap-2 modal-surface-enter">
              <div className="flex items-center justify-between border-b border-gray-100 dark:border-zinc-800 pb-2">
                <div className="flex items-center gap-2">
                  <Eye className="w-4 h-4 text-purple-600" />
                  <span className="text-xs font-bold text-gray-900 dark:text-white">
                    Pré-visualização do Ficheiro: <span className="text-purple-600">{restorePreview.fileName}</span>
                  </span>
                </div>
                <button
                  onClick={() => setRestorePreview(null)}
                  className="text-xs text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
                >
                  Cancelar
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="bg-gray-50 dark:bg-zinc-800 p-2 rounded">
                  <span className="block text-xs text-gray-500 font-bold">Produtos no Arquivo</span>
                  <span className="font-black text-gray-900 dark:text-white">{restorePreview.products.length} itens</span>
                </div>
                <div className="bg-gray-50 dark:bg-zinc-800 p-2 rounded">
                  <span className="block text-xs text-gray-500 font-bold">Movimentações</span>
                  <span className="font-black text-gray-900 dark:text-white">{restorePreview.transactions.length} registros</span>
                </div>
                <div className="bg-gray-50 dark:bg-zinc-800 p-2 rounded">
                  <span className="block text-xs text-gray-500 font-bold">Dívidas Clientes</span>
                  <span className="font-black text-gray-900 dark:text-white">{restorePreview.debts.length} contas</span>
                </div>
                <div className="bg-gray-50 dark:bg-zinc-800 p-2 rounded">
                  <span className="block text-xs text-gray-500 font-bold">Data de Emissão</span>
                  <span className="font-black text-gray-900 dark:text-white truncate">
                    {restorePreview.exportDate ? new Date(restorePreview.exportDate).toLocaleDateString('pt-MZ') : 'Desconhecida'}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-gray-100 dark:border-zinc-800">
                <button
                  onClick={() => handleConfirmRestore('merge')}
                  disabled={isRestoring}
                  className="px-3 py-1.5 bg-gray-100 dark:bg-zinc-800 hover:bg-gray-200 dark:hover:bg-zinc-700 text-gray-900 dark:text-white text-xs font-bold rounded-md transition-colors"
                >
                  {isRestoring ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : 'Mesclar com Dados Atuais'}
                </button>
                <button
                  onClick={async () => {
                    if (await askConfirm('Atenção: A opção Substituir irá sobrescrever os dados atuais com os do arquivo. Deseja continuar?', 'Substituir')) {
                      handleConfirmRestore('replace');
                    }
                  }}
                  disabled={isRestoring}
                  className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-md transition-colors shadow-xs"
                >
                  {isRestoring ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : 'Substituir Dados Atuais'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Action 4: Clear Data */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 p-2.5 bg-rose-50 dark:bg-rose-950/40 rounded-md border border-rose-200 dark:border-rose-900/50">
          <div>
            <h3 className="text-xs font-bold text-rose-900 dark:text-rose-300">Limpar Registros</h3>
            <p className="text-xs text-rose-700 dark:text-rose-400">Apaga permanentemente todos os registros de estoque, vendas, despesas e dívidas da sua conta.</p>
          </div>
          <button
            disabled={isResetting}
            onClick={async () => {
              if (await askConfirm('ATENÇÃO CRÍTICA: Deseja realmente apagar todos os registros da sua conta (nuvem e dispositivo)? Certifique-se de que já descarregou uma cópia de segurança antes.')) {
                setIsResetting(true);
                const result = await onResetData();
                setIsResetting(false);
                if (result !== false) {
                  setFeedbackMessage({
                    type: 'success',
                    text: 'Todos os registros da sua conta foram removidos.',
                  });
                  setTimeout(() => setFeedbackMessage(null), 4000);
                }
              }
            }}
            className="flex items-center justify-center gap-1.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold py-1.5 px-3 rounded-md text-xs transition-colors shadow-xs shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{isResetting ? 'Limpando...' : 'Limpar Todos os Dados'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
