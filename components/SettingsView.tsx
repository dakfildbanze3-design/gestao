'use client';

import React, { useState, useRef, useEffect } from 'react';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { askConfirm } from '@/components/Feedback';
import { ViewTab, Product, Transaction, Debt, MyDebt, StagedAIAction } from '@/types/business';
import { CURRENCY_OPTIONS } from '@/lib/utils';
import type { ActionBatchProgress, ActionResult } from '@/lib/actionExecutor';
import type { ParsedSpreadsheetResult } from '@/lib/spreadsheetParser';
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
  User as UserIcon,
  Camera,
  Link2,
  ClipboardPaste,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import { supabaseService } from '@/lib/supabaseService';

interface RestoredDataPayload {
  products?: Product[];
  transactions?: Transaction[];
  debts?: Debt[];
  myDebts?: MyDebt[];
}

interface SpreadsheetMappingResponse {
  summary: string;
  detectedKind: string;
  columnMapping: Array<{ sourceColumn: string; mappedField: string }>;
  warnings: string[];
  actions: StagedAIAction[];
}

interface SettingsViewProps {
  user?: SupabaseUser | null;
  onUserProfileUpdated?: () => Promise<void> | void;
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
  onImportSpreadsheetActions?: (
    rawActions: unknown[],
    onProgress?: (progress: ActionBatchProgress) => void
  ) => Promise<ActionResult[]>;
  onRestoreData?: (data: RestoredDataPayload) => void;
}

const LINKED_SHEET_KEY = 'business_linked_sheet_url';

function escapeCsvCell(val: unknown): string {
  const raw = String(val ?? '');
  const trimmed = raw.trimStart();
  const isNumeric = /^-?\d+(?:\.\d+)?$/.test(trimmed);
  const safe = !isNumeric && /^[=+\-@\t\r]/.test(trimmed) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  onUserProfileUpdated,
  products,
  transactions,
  debts,
  myDebts,
  initialStoreName,
  initialCurrency,
  initialTaxRate,
  onPrefsSaved,
  onBackToDashboard,
  setActiveTab,
  onResetData,
  onImportSpreadsheetActions,
  onRestoreData,
}) => {
  const [storeName, setStoreName] = useState(initialStoreName || 'Gestão de Negócio');
  const [currency, setCurrency] = useState(initialCurrency || 'MT (Meticais)');
  const [taxRate, setTaxRate] = useState(initialTaxRate ?? 0);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [lastBackupDate, setLastBackupDate] = useState('');

  // Account profile state
  const [profileName, setProfileName] = useState(
    (user?.user_metadata?.full_name as string) ||
      (user?.user_metadata?.name as string) ||
      ''
  );
  const [profileAvatarPreview, setProfileAvatarPreview] = useState<string>(
    (user?.user_metadata?.avatar_url as string) ||
      (user?.user_metadata?.picture as string) ||
      ''
  );
  const [pendingAvatarDataUrl, setPendingAvatarDataUrl] = useState<string | undefined>(undefined);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  // External Spreadsheet Connector state
  const [sheetMode, setSheetMode] = useState<'file' | 'url' | 'text'>('file');
  const [sheetUrl, setSheetUrl] = useState('');
  const [savedLinkedUrl, setSavedLinkedUrl] = useState('');
  const [pastedTableText, setPastedTableText] = useState('');
  const [sheetUserHint, setSheetUserHint] = useState('');
  const [isAnalyzingSheet, setIsAnalyzingSheet] = useState(false);
  const [isImportingSheet, setIsImportingSheet] = useState(false);
  const [sheetImportProgress, setSheetImportProgress] = useState<{ done: number; total: number } | null>(null);
  const [parsedWorkbook, setParsedWorkbook] = useState<ParsedSpreadsheetResult | null>(null);
  const [mappedPreview, setMappedPreview] = useState<SpreadsheetMappingResponse | null>(null);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const sheetFileInputRef = useRef<HTMLInputElement>(null);

  // JSON restore state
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
    const nextName =
      (user?.user_metadata?.full_name as string) ||
      (user?.user_metadata?.name as string) ||
      '';
    const nextAvatar =
      (user?.user_metadata?.avatar_url as string) ||
      (user?.user_metadata?.picture as string) ||
      '';
    if (nextName) setProfileName(nextName);
    if (nextAvatar && !pendingAvatarDataUrl) setProfileAvatarPreview(nextAvatar);
  }, [user, pendingAvatarDataUrl]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setLastBackupDate(localStorage.getItem('business_last_backup_time') || '');
    const storedSheet = localStorage.getItem(LINKED_SHEET_KEY) || '';
    if (storedSheet) {
      setSavedLinkedUrl(storedSheet);
      setSheetUrl(storedSheet);
    }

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

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFeedbackMessage({ type: 'error', text: 'Selecione um ficheiro de imagem válido (JPG, PNG ou WebP).' });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 256;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL('image/jpeg', 0.82);
        setPendingAvatarDataUrl(compressed);
        setProfileAvatarPreview(compressed);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
    if (avatarInputRef.current) avatarInputRef.current.value = '';
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileName.trim()) {
      setFeedbackMessage({ type: 'error', text: 'Informe o seu nome completo.' });
      return;
    }
    setIsSavingProfile(true);
    setFeedbackMessage(null);
    const res = await supabaseService.updateUserProfile({
      fullName: profileName.trim(),
      businessName: storeName.trim() || undefined,
      avatarDataUrl: pendingAvatarDataUrl,
    });
    setIsSavingProfile(false);

    if (res.success) {
      setPendingAvatarDataUrl(undefined);
      if (res.avatarUrl) setProfileAvatarPreview(res.avatarUrl);
      await onUserProfileUpdated?.();
      setFeedbackMessage({ type: 'success', text: res.message });
      setTimeout(() => setFeedbackMessage(null), 4000);
    } else {
      setFeedbackMessage({ type: 'error', text: res.message });
    }
  };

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
        text: 'Preferências aplicadas localmente, mas não foi possível gravar na nuvem.',
      });
    }
  };

  // Spreadsheet Connector Helpers
  const runSpreadsheetPipeline = async (
    parseBody: Record<string, unknown>,
    rememberUrl?: string
  ) => {
    setSheetError(null);
    setMappedPreview(null);
    setParsedWorkbook(null);
    setIsAnalyzingSheet(true);

    try {
      const token = await supabaseService.getAccessToken();
      if (!token) {
        throw new Error('Faça login na sua conta para conectar e analisar planilhas externas.');
      }

      const parseRes = await fetch('/api/sheets/parse', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(parseBody),
      });
      const parseData = (await parseRes.json()) as ParsedSpreadsheetResult & { error?: string };
      if (!parseRes.ok) {
        throw new Error(parseData.error || 'Não foi possível ler a planilha.');
      }

      setParsedWorkbook(parseData);

      if (rememberUrl && typeof window !== 'undefined') {
        localStorage.setItem(LINKED_SHEET_KEY, rememberUrl);
        setSavedLinkedUrl(rememberUrl);
      }

      const mapRes = await fetch('/api/sheets/ai-map', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          sourceName: parseData.sourceName,
          currency,
          userHint: sheetUserHint.trim(),
          sheets: parseData.sheets,
        }),
      });
      const mapData = (await mapRes.json()) as SpreadsheetMappingResponse & { error?: string };
      if (!mapRes.ok) {
        throw new Error(mapData.error || 'A IA não conseguiu mapear as colunas da planilha.');
      }

      setMappedPreview(mapData);
    } catch (err: unknown) {
      setSheetError(err instanceof Error ? err.message : 'Erro ao processar a planilha externa.');
    } finally {
      setIsAnalyzingSheet(false);
    }
  };

  const handleSheetFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setSheetError('A planilha excede o limite de 5 MB.');
      if (sheetFileInputRef.current) sheetFileInputRef.current.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const result = String(reader.result || '');
      const base64Data = result.includes(',') ? result.split(',')[1] : '';
      await runSpreadsheetPipeline({
        mode: 'file',
        fileName: file.name,
        base64Data,
      });
    };
    reader.readAsDataURL(file);
    if (sheetFileInputRef.current) sheetFileInputRef.current.value = '';
  };

  const handleConfirmSheetImport = async () => {
    if (!mappedPreview || mappedPreview.actions.length === 0 || !onImportSpreadsheetActions) return;
    setIsImportingSheet(true);
    setSheetImportProgress({ done: 0, total: mappedPreview.actions.length });
    setSheetError(null);

    try {
      const results = await onImportSpreadsheetActions(mappedPreview.actions, (prog) => {
        if (prog.phase === 'done') {
          setSheetImportProgress({ done: prog.index + 1, total: prog.total });
        }
      });

      const okCount = results.filter((r) => r.success).length;
      const failCount = results.length - okCount;

      if (okCount > 0) {
        setFeedbackMessage({
          type: 'success',
          text:
            failCount > 0
              ? `${okCount} registos importados da planilha (${failCount} com aviso).`
              : `Importação concluída: ${okCount} registos integrados no sistema com sucesso!`,
        });
        setMappedPreview(null);
        setParsedWorkbook(null);
      } else {
        setSheetError(results[0]?.error || 'Nenhum registo pôde ser importado.');
      }
    } catch (err: unknown) {
      setSheetError(err instanceof Error ? err.message : 'Erro ao gravar registos importados.');
    } finally {
      setIsImportingSheet(false);
      setSheetImportProgress(null);
    }
  };

  // Export Helpers
  const downloadCsv = (filePrefix: string, headers: string[], rowMatrix: unknown[][], emptyMsg: string) => {
    if (typeof window === 'undefined') return;
    if (rowMatrix.length === 0) {
      setFeedbackMessage({ type: 'error', text: emptyMsg });
      return;
    }
    const rows = rowMatrix.map((cols) => cols.map(escapeCsvCell).join(';'));
    const csvContent = '\uFEFF' + [headers.map(escapeCsvCell).join(';'), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeStoreSlug = storeName.toLowerCase().replace(/[^a-z0-9]/g, '_') || 'empresa';
    const stamp = new Date().toISOString().slice(0, 10);
    link.setAttribute('href', url);
    link.setAttribute('download', `${filePrefix}_${safeStoreSlug}_${stamp}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setFeedbackMessage({
      type: 'success',
      text: `Folha ${filePrefix.toUpperCase()} (.csv) descarregada com codificação UTF-8 para Excel/Google Sheets.`,
    });
    setTimeout(() => setFeedbackMessage(null), 4000);
  };

  const handleExportProductsCSV = () => {
    downloadCsv(
      'produtos',
      [
        'ID',
        'SKU',
        'Produto',
        'Categoria',
        'Descrição',
        'Estoque Atual',
        'Estoque Mínimo',
        'Unidade',
        'Preço de Custo',
        'Preço de Venda',
        'Valor Total (Custo)',
        'Valor Total (Venda)',
      ],
      products.map((p) => {
        const qty = Number(p.quantity) || 0;
        const buy = Number(p.purchasePrice) || 0;
        const sell = Number(p.salePrice) || 0;
        return [
          p.id,
          p.sku || '',
          p.name,
          p.category || '',
          p.description || '',
          qty,
          p.minQuantity || 5,
          p.unit || 'un',
          buy.toFixed(2),
          sell.toFixed(2),
          (qty * buy).toFixed(2),
          (qty * sell).toFixed(2),
        ];
      }),
      'Nenhum produto cadastrado para exportar.'
    );
  };

  const handleExportSalesCSV = () => {
    const incomes = transactions.filter((t) => t.type === 'income');
    downloadCsv(
      'vendas_entradas',
      ['ID', 'Data', 'Categoria', 'Descrição', 'Quantidade', 'Método de Pagamento', 'Valor'],
      incomes.map((t) => [
        t.id,
        t.date.slice(0, 10),
        t.category,
        t.description,
        t.quantity ?? '',
        t.paymentMethod,
        Number(t.amount).toFixed(2),
      ]),
      'Nenhuma venda ou entrada registada para exportar.'
    );
  };

  const handleExportExpensesCSV = () => {
    const expenses = transactions.filter((t) => t.type === 'expense');
    downloadCsv(
      'despesas',
      ['ID', 'Data', 'Categoria', 'Descrição', 'Método de Pagamento', 'Valor'],
      expenses.map((t) => [
        t.id,
        t.date.slice(0, 10),
        t.category,
        t.description,
        t.paymentMethod,
        Number(t.amount).toFixed(2),
      ]),
      'Nenhuma despesa registada para exportar.'
    );
  };

  const handleExportDebtsCSV = () => {
    const rows = [
      ...debts.map((d) => [
        'Cliente a Receber',
        d.clientName,
        d.phone || '',
        d.description,
        Number(d.amount).toFixed(2),
        d.status === 'paid' ? 'Pago' : 'Pendente',
        d.date.slice(0, 10),
        d.dueDate || '',
      ]),
      ...myDebts.map((d) => [
        'Conta a Pagar',
        d.creditorName,
        d.phone || '',
        d.description,
        Number(d.amount).toFixed(2),
        d.status === 'paid' ? 'Pago' : 'Pendente',
        d.date.slice(0, 10),
        d.dueDate || '',
      ]),
    ];
    downloadCsv(
      'dividas',
      ['Tipo', 'Cliente / Fornecedor', 'Telefone', 'Descrição', 'Valor', 'Estado', 'Data', 'Vencimento'],
      rows,
      'Nenhuma dívida ou conta a pagar registada para exportar.'
    );
  };

  // Full JSON Backup
  const handleExportFullJSON = () => {
    if (typeof window === 'undefined') return;
    try {
      const now = new Date();
      const isoDate = now.toISOString();
      const formattedTimestamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);

      const backupPayload = {
        metadata: {
          software: 'Gestão de Negócio',
          version: '2.6.0',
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

  // Restore JSON Backup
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
          incomingVersion = typeof parsed.metadata.version === 'string' ? parsed.metadata.version : '2.6.0';
        } else if (Array.isArray(parsed.products) || Array.isArray(parsed.transactions)) {
          incomingProducts = sanitizeProducts(parsed.products);
          incomingTransactions = sanitizeTransactions(parsed.transactions);
          incomingDebts = sanitizeDebts(parsed.debts);
          incomingMyDebts = sanitizeMyDebts(parsed.myDebts);
          incomingDate = typeof parsed.exportDate === 'string' ? parsed.exportDate : '';
          incomingVersion = '1.0 (Legado)';
        } else {
          throw new Error('Formato de arquivo inválido.');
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
    <div className="flex flex-col gap-3 pb-24 w-full max-w-4xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white dark:bg-zinc-900 p-3 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-xs">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBackToDashboard}
            className="p-2 bg-gray-100 dark:bg-zinc-800 hover:bg-gray-200 dark:hover:bg-zinc-700 text-gray-800 dark:text-white rounded-lg transition-colors"
            title="Voltar ao Painel"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-lg sm:text-xl font-black text-gray-900 dark:text-white tracking-tight flex items-center gap-2">
              <Settings className="w-5 h-5 text-blue-600" />
              Configurações, Planilhas & Conta
            </h1>
            <p className="text-xs font-medium text-gray-600 dark:text-gray-400">
              Perfil, parâmetros da loja, conector universal de planilhas com IA e cópias de segurança
            </p>
          </div>
        </div>
      </div>

      {savedSuccess && (
        <div className="bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 p-2.5 rounded-xl flex items-center gap-2 text-xs font-bold shadow-xs banner-enter">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          Configurações da loja gravadas com sucesso!
        </div>
      )}

      {feedbackMessage && (
        <div
          className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 banner-enter ${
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

      {/* 1. Perfil da Conta */}
      {user && (
        <div className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl p-4 shadow-xs flex flex-col gap-3">
          <div className="flex items-center justify-between border-b border-gray-100 dark:border-zinc-800 pb-2.5">
            <h2 className="text-sm font-black text-gray-900 dark:text-white flex items-center gap-2">
              <UserIcon className="w-4 h-4 text-blue-600" />
              Perfil da Conta
            </h2>
            <span className="text-[11px] font-medium text-gray-500 dark:text-zinc-400 truncate max-w-[210px]">
              {user.email}
            </span>
          </div>

          <form onSubmit={handleSaveProfile} className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <div className="relative shrink-0">
              <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 overflow-hidden flex items-center justify-center">
                {profileAvatarPreview ? (
                  <img
                    src={profileAvatarPreview}
                    alt="Foto do perfil"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <UserIcon className="w-7 h-7 text-slate-400" />
                )}
              </div>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleAvatarFileChange}
                className="hidden"
                id="settings-avatar-input"
              />
              <label
                htmlFor="settings-avatar-input"
                title="Alterar foto de perfil"
                className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shadow-sm cursor-pointer transition-colors"
              >
                <Camera className="w-3.5 h-3.5" />
              </label>
            </div>

            <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2.5 items-end">
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                  Nome Completo / Responsável
                </label>
                <input
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  placeholder="Ex: João Cumbe"
                  className="w-full bg-gray-50 dark:bg-zinc-950 border border-gray-200 dark:border-zinc-700 text-gray-900 dark:text-white text-xs font-semibold p-2.5 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>

              <button
                type="submit"
                disabled={isSavingProfile}
                className="h-9 px-4 bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-zinc-200 text-white dark:text-slate-900 font-bold rounded-lg text-xs inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSavingProfile ? 'Atualizando...' : 'Atualizar Perfil'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 2. Informações do Estabelecimento */}
      <div className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl p-4 shadow-xs flex flex-col gap-3">
        <h2 className="text-sm font-black text-gray-900 dark:text-white flex items-center gap-2 pb-2 border-b border-gray-100 dark:border-zinc-800">
          <Building className="w-4 h-4 text-blue-600" />
          Informações do Estabelecimento
        </h2>

        <form onSubmit={handleSaveSettings} className="flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                Nome da Loja / Negócio
              </label>
              <input
                type="text"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="w-full bg-gray-50 dark:bg-zinc-950 border border-gray-200 dark:border-zinc-700 text-gray-900 dark:text-white text-xs font-semibold p-2.5 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                Moeda Principal
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full bg-gray-50 dark:bg-zinc-950 border border-gray-200 dark:border-zinc-700 text-gray-900 dark:text-white text-xs font-semibold p-2.5 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
              >
                {CURRENCY_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                Taxa de Imposto / IVA (%)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={taxRate}
                onChange={(e) => setTaxRate(Number(e.target.value))}
                className="w-full bg-gray-50 dark:bg-zinc-950 border border-gray-200 dark:border-zinc-700 text-gray-900 dark:text-white text-xs font-semibold p-2.5 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSavingDb}
              className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-lg text-xs transition-colors shadow-xs disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSavingDb ? 'Gravando...' : 'Salvar Preferências'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* 3. Conector Universal de Planilhas Externas com IA */}
      <div className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl p-4 shadow-xs flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 dark:border-zinc-800 pb-2.5">
          <div>
            <h2 className="text-sm font-black text-gray-900 dark:text-white flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              Conectar Qualquer Planilha Externa (IA)
            </h2>
            <p className="text-xs text-gray-600 dark:text-gray-400">
              Suporta Excel (.xlsx/.xls), LibreOffice (.ods), CSV, TSV, tabelas coladas e links públicos do Google Sheets
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Importar via Chat IA</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        {/* Mode Segmented Tabs */}
        <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-zinc-800 rounded-lg">
          <button
            type="button"
            onClick={() => {
              setSheetMode('file');
              setSheetError(null);
            }}
            className={`py-2 px-2.5 rounded-md text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all ${
              sheetMode === 'file'
                ? 'bg-white dark:bg-zinc-950 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Upload className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Ficheiro (.xlsx/.csv)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSheetMode('url');
              setSheetError(null);
            }}
            className={`py-2 px-2.5 rounded-md text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all ${
              sheetMode === 'url'
                ? 'bg-white dark:bg-zinc-950 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Link2 className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Link (Google Sheets)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSheetMode('text');
              setSheetError(null);
            }}
            className={`py-2 px-2.5 rounded-md text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all ${
              sheetMode === 'text'
                ? 'bg-white dark:bg-zinc-950 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Colar Tabela</span>
          </button>
        </div>

        {/* Optional User Mapping Hint */}
        <div>
          <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-400 mb-1">
            Instrução opcional para a IA (ex: &ldquo;Importar como despesas de Março&rdquo; ou &ldquo;Atualizar preços&rdquo;)
          </label>
          <input
            type="text"
            value={sheetUserHint}
            onChange={(e) => setSheetUserHint(e.target.value)}
            placeholder="Deixe em branco para a IA detetar colunas e destino automaticamente..."
            className="w-full bg-gray-50 dark:bg-zinc-950 border border-gray-200 dark:border-zinc-700 text-gray-900 dark:text-white text-xs p-2 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600"
          />
        </div>

        {/* Mode Content */}
        {sheetMode === 'file' && (
          <div className="p-3 rounded-lg bg-emerald-50/50 dark:bg-emerald-950/20 border border-dashed border-emerald-300 dark:border-emerald-800 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="text-xs text-slate-700 dark:text-zinc-300">
              <span className="font-bold block text-slate-900 dark:text-white">
                Carregue qualquer planilha do seu computador ou telemóvel
              </span>
              Formatos aceites: .xlsx, .xls, .ods, .csv e .tsv (até 5 MB).
            </div>
            <div className="shrink-0">
              <input
                ref={sheetFileInputRef}
                type="file"
                accept=".xlsx,.xls,.ods,.csv,.tsv"
                onChange={handleSheetFileSelected}
                className="hidden"
                id="external-sheet-upload"
              />
              <label
                htmlFor="external-sheet-upload"
                className={`cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white transition-colors ${
                  isAnalyzingSheet
                    ? 'bg-emerald-600/60 pointer-events-none'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {isAnalyzingSheet ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>A IA está a ler...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5" />
                    <span>Escolher Planilha</span>
                  </>
                )}
              </label>
            </div>
          </div>
        )}

        {sheetMode === 'url' && (
          <div className="flex flex-col gap-2">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={sheetUrl}
                onChange={(e) => setSheetUrl(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="flex-1 bg-gray-50 dark:bg-zinc-950 border border-gray-200 dark:border-zinc-700 text-gray-900 dark:text-white text-xs p-2.5 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600"
              />
              <button
                type="button"
                disabled={isAnalyzingSheet || !sheetUrl.trim()}
                onClick={() => runSpreadsheetPipeline({ mode: 'url', url: sheetUrl.trim() }, sheetUrl.trim())}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0"
              >
                {isAnalyzingSheet ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>A conectar...</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Conectar & Analisar</span>
                  </>
                )}
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-zinc-400">
              <span>
                No Google Sheets use: <strong>Partilhar → Qualquer pessoa com o link pode ver</strong>.
              </span>
              {savedLinkedUrl && (
                <button
                  type="button"
                  disabled={isAnalyzingSheet}
                  onClick={() => runSpreadsheetPipeline({ mode: 'url', url: savedLinkedUrl }, savedLinkedUrl)}
                  className="text-emerald-700 dark:text-emerald-400 font-bold hover:underline inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Re-sincronizar link guardado</span>
                </button>
              )}
            </div>
          </div>
        )}

        {sheetMode === 'text' && (
          <div className="flex flex-col gap-2">
            <textarea
              rows={4}
              value={pastedTableText}
              onChange={(e) => setPastedTableText(e.target.value)}
              placeholder={'Cole aqui linhas copiadas do Excel, Google Sheets ou CSV...\nEx: Produto\tQtd\tPreço\nArroz 25kg\t10\t1250'}
              className="w-full bg-gray-50 dark:bg-zinc-950 border border-gray-200 dark:border-zinc-700 text-gray-900 dark:text-white text-xs font-mono p-2.5 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
            <div className="flex justify-end">
              <button
                type="button"
                disabled={isAnalyzingSheet || !pastedTableText.trim()}
                onClick={() =>
                  runSpreadsheetPipeline({
                    mode: 'text',
                    rawText: pastedTableText,
                    fileName: 'tabela-colada.tsv',
                  })
                }
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                {isAnalyzingSheet ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>A mapear...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Analisar Tabela Colada com IA</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {sheetError && (
          <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{sheetError}</span>
          </div>
        )}

        {/* AI Mapping Preview Card */}
        {mappedPreview && (
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-emerald-300 dark:border-emerald-800/70 flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-200 dark:border-zinc-800 pb-2">
              <div>
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  <span>{parsedWorkbook?.sourceName || 'Planilha'}</span>
                  <span className="text-slate-400">·</span>
                  <span className="text-emerald-700 dark:text-emerald-400">{mappedPreview.detectedKind}</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">{mappedPreview.summary}</p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setMappedPreview(null);
                  setParsedWorkbook(null);
                }}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-zinc-200 self-end sm:self-center"
              >
                Descartar
              </button>
            </div>

            {mappedPreview.columnMapping.length > 0 && (
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {mappedPreview.columnMapping.map((col, idx) => (
                  <span
                    key={idx}
                    className="px-2 py-0.5 rounded bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300"
                  >
                    <strong>{col.sourceColumn}</strong> → {col.mappedField}
                  </span>
                ))}
              </div>
            )}

            {mappedPreview.warnings.length > 0 && (
              <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-lg p-2">
                {mappedPreview.warnings.join(' · ')}
              </div>
            )}

            {mappedPreview.actions.length > 0 ? (
              <>
                <div className="max-h-48 overflow-y-auto divide-y divide-gray-200 dark:divide-zinc-800 rounded-lg border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
                  {mappedPreview.actions.slice(0, 12).map((act, idx) => (
                    <div key={act.id || idx} className="px-3 py-2 text-xs flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-800 dark:text-zinc-200 truncate">
                        {act.label}
                      </span>
                      <span className="font-mono text-[10px] text-slate-500 dark:text-zinc-400 shrink-0">
                        {act.action}
                      </span>
                    </div>
                  ))}
                  {mappedPreview.actions.length > 12 && (
                    <div className="px-3 py-1.5 text-[11px] text-slate-500 text-center">
                      + {mappedPreview.actions.length - 12} registos adicionais preparados
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-xs font-semibold text-slate-600 dark:text-zinc-400 tabular-nums">
                    Total preparado: {mappedPreview.actions.length} registos
                  </span>
                  <button
                    type="button"
                    disabled={isImportingSheet}
                    onClick={handleConfirmSheetImport}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    {isImportingSheet ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>
                          Importando {sheetImportProgress?.done || 0}/{sheetImportProgress?.total || mappedPreview.actions.length}...
                        </span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Importar {mappedPreview.actions.length} registos agora</span>
                      </>
                    )}
                  </button>
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-600 dark:text-zinc-400">
                Nenhuma linha importável foi identificada automaticamente. Tente adicionar uma instrução para a IA acima.
              </p>
            )}
          </div>
        )}
      </div>

      {/* 4. Backup, Exportações CSV & Recuperação */}
      <div className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl p-4 shadow-xs flex flex-col gap-3">
        <div className="flex items-center justify-between border-b border-gray-100 dark:border-zinc-800 pb-2.5">
          <h2 className="text-sm font-black text-gray-900 dark:text-white flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-blue-600" />
            Exportação Excel/CSV & Cópia de Segurança
          </h2>
          <span className="text-xs font-bold text-blue-700 dark:text-blue-300 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" /> UTF-8 Compatível
          </span>
        </div>

        {/* Live Data Status Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-gray-50 dark:bg-zinc-950 p-3 rounded-lg border border-gray-200 dark:border-zinc-800">
          <div className="flex flex-col">
            <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400">Produtos</span>
            <span className="text-base font-black text-gray-900 dark:text-white tabular-nums">{products.length} itens</span>
            <span className="text-[11px] text-gray-500 dark:text-gray-400 tabular-nums">({totalStockUnits} un.)</span>
          </div>
          <div className="flex flex-col">
            <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400">Transações</span>
            <span className="text-base font-black text-gray-900 dark:text-white tabular-nums">{transactions.length}</span>
            <span className="text-[11px] text-gray-500 dark:text-gray-400">vendas & despesas</span>
          </div>
          <div className="flex flex-col">
            <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400">Dívidas Clientes</span>
            <span className="text-base font-black text-gray-900 dark:text-white tabular-nums">{debts.length}</span>
            <span className="text-[11px] text-gray-500 dark:text-gray-400">a receber</span>
          </div>
          <div className="flex flex-col">
            <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400">Contas a Pagar</span>
            <span className="text-base font-black text-gray-900 dark:text-white tabular-nums">{myDebts.length}</span>
            <span className="text-[11px] text-gray-500 dark:text-gray-400">fornecedores</span>
          </div>
        </div>

        {/* Dedicated CSV Exports */}
        <div className="p-3 bg-emerald-50/40 dark:bg-emerald-950/20 rounded-lg border border-emerald-200 dark:border-emerald-900/40 flex flex-col gap-2.5">
          <div>
            <h3 className="text-xs font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              Exportar Tabelas Individuais para Excel / Google Sheets (.csv)
            </h3>
            <p className="text-xs text-gray-600 dark:text-gray-400">
              Escolha exatamente qual tabela pretende abrir ou partilhar em folha de cálculo:
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              onClick={handleExportProductsCSV}
              className="flex items-center justify-center gap-1.5 bg-white dark:bg-zinc-900 hover:bg-emerald-50 dark:hover:bg-zinc-800 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-bold py-2 px-3 rounded-lg text-xs transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Produtos</span>
            </button>
            <button
              type="button"
              onClick={handleExportSalesCSV}
              className="flex items-center justify-center gap-1.5 bg-white dark:bg-zinc-900 hover:bg-emerald-50 dark:hover:bg-zinc-800 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-bold py-2 px-3 rounded-lg text-xs transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Vendas</span>
            </button>
            <button
              type="button"
              onClick={handleExportExpensesCSV}
              className="flex items-center justify-center gap-1.5 bg-white dark:bg-zinc-900 hover:bg-emerald-50 dark:hover:bg-zinc-800 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-bold py-2 px-3 rounded-lg text-xs transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Despesas</span>
            </button>
            <button
              type="button"
              onClick={handleExportDebtsCSV}
              className="flex items-center justify-center gap-1.5 bg-white dark:bg-zinc-900 hover:bg-emerald-50 dark:hover:bg-zinc-800 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-bold py-2 px-3 rounded-lg text-xs transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Dívidas</span>
            </button>
          </div>
        </div>

        {lastBackupDate && (
          <p className="text-xs font-semibold text-gray-500 dark:text-gray-400">
            Último backup completo descarregado: <span className="font-bold text-gray-800 dark:text-gray-200">{lastBackupDate}</span>
          </p>
        )}

        {/* Full JSON Backup */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 p-3 bg-blue-50/50 dark:bg-blue-950/20 rounded-lg border border-blue-200 dark:border-blue-900/40">
          <div className="flex items-start gap-2.5">
            <div className="p-2 bg-blue-100 dark:bg-blue-900/60 rounded-lg text-blue-700 dark:text-blue-300 shrink-0">
              <FileJson className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-gray-900 dark:text-white">
                Cópia de Segurança Completa (JSON)
              </h3>
              <p className="text-xs text-gray-600 dark:text-gray-400">
                Exporta todos os registos (produtos, vendas, despesas e dívidas) num único ficheiro para restauro futuro.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleExportFullJSON}
            className="flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-3.5 rounded-lg text-xs transition-colors shadow-xs shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Descarregar Backup (.json)</span>
          </button>
        </div>

        {/* Restore JSON Backup */}
        <div className="flex flex-col gap-2.5 p-3 bg-purple-50/50 dark:bg-purple-950/20 rounded-lg border border-purple-200 dark:border-purple-900/40">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            <div className="flex items-start gap-2.5">
              <div className="p-2 bg-purple-100 dark:bg-purple-900/60 rounded-lg text-purple-700 dark:text-purple-300 shrink-0">
                <Upload className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-gray-900 dark:text-white">
                  Restaurar Cópia de Segurança (.json)
                </h3>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  Carregue um ficheiro JSON exportado anteriormente para mesclar ou substituir os dados.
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
                className="cursor-pointer flex items-center justify-center gap-1.5 bg-purple-600 hover:bg-purple-700 text-white font-bold py-2 px-3.5 rounded-lg text-xs transition-colors shadow-xs shrink-0"
              >
                <Upload className="w-4 h-4" />
                <span>Selecionar Ficheiro JSON</span>
              </label>
            </div>
          </div>

          {restorePreview && (
            <div className="mt-2 p-3 bg-white dark:bg-zinc-900 rounded-lg border border-purple-300 dark:border-purple-800 flex flex-col gap-2 modal-surface-enter">
              <div className="flex items-center justify-between border-b border-gray-100 dark:border-zinc-800 pb-2">
                <div className="flex items-center gap-2">
                  <Eye className="w-4 h-4 text-purple-600" />
                  <span className="text-xs font-bold text-gray-900 dark:text-white">
                    Pré-visualização: <span className="text-purple-600">{restorePreview.fileName}</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setRestorePreview(null)}
                  className="text-xs text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
                >
                  Cancelar
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="bg-gray-50 dark:bg-zinc-800 p-2 rounded">
                  <span className="block text-xs text-gray-500 font-bold">Produtos</span>
                  <span className="font-black text-gray-900 dark:text-white">{restorePreview.products.length} itens</span>
                </div>
                <div className="bg-gray-50 dark:bg-zinc-800 p-2 rounded">
                  <span className="block text-xs text-gray-500 font-bold">Movimentações</span>
                  <span className="font-black text-gray-900 dark:text-white">{restorePreview.transactions.length} registos</span>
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
                  type="button"
                  onClick={() => handleConfirmRestore('merge')}
                  disabled={isRestoring}
                  className="px-3 py-1.5 bg-gray-100 dark:bg-zinc-800 hover:bg-gray-200 dark:hover:bg-zinc-700 text-gray-900 dark:text-white text-xs font-bold rounded-lg transition-colors"
                >
                  {isRestoring ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : 'Mesclar com Dados Atuais'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (await askConfirm('Atenção: A opção Substituir irá sobrescrever os dados atuais com os do arquivo. Deseja continuar?', 'Substituir')) {
                      handleConfirmRestore('replace');
                    }
                  }}
                  disabled={isRestoring}
                  className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-lg transition-colors shadow-xs"
                >
                  {isRestoring ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : 'Substituir Dados Atuais'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Clear All Data */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 p-3 bg-rose-50 dark:bg-rose-950/40 rounded-lg border border-rose-200 dark:border-rose-900/50">
          <div>
            <h3 className="text-xs font-bold text-rose-900 dark:text-rose-300">Limpar Registros</h3>
            <p className="text-xs text-rose-700 dark:text-rose-400">
              Apaga permanentemente todos os registos de estoque, vendas, despesas e dívidas da sua conta.
            </p>
          </div>
          <button
            type="button"
            disabled={isResetting}
            onClick={async () => {
              if (await askConfirm('ATENÇÃO CRÍTICA: Deseja realmente apagar todos os registros da sua conta (nuvem e dispositivo)? Certifique-se de que já descarregou uma cópia de segurança antes.')) {
                setIsResetting(true);
                const result = await onResetData();
                setIsResetting(false);
                if (result !== false) {
                  setFeedbackMessage({
                    type: 'success',
                    text: 'Todos os registos da sua conta foram removidos.',
                  });
                  setTimeout(() => setFeedbackMessage(null), 4000);
                }
              }
            }}
            className="flex items-center justify-center gap-1.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold py-2 px-3.5 rounded-lg text-xs transition-colors shadow-xs shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{isResetting ? 'Limpando...' : 'Limpar Todos os Dados'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
