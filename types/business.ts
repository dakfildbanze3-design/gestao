export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  quantity: number;
  minQuantity: number;
  purchasePrice: number;
  salePrice: number;
  unit: string;
  description?: string;
  paymentMethod?: string;
}

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  type: 'income' | 'expense';
  category: string;
  description: string;
  amount: number;
  paymentMethod: string;
  productId?: string;
  quantity?: number;
}

export interface Debt {
  id: string;
  clientName: string;
  phone?: string;
  amount: number;
  description: string;
  date: string;
  status: 'pending' | 'paid';
  dueDate?: string;
}

export interface MyDebt {
  id: string;
  creditorName: string;
  phone?: string;
  amount: number;
  description: string;
  date: string;
  status: 'pending' | 'paid';
  dueDate?: string;
}

export type ViewTab = 'dashboard' | 'inventory' | 'cashflow' | 'expenses' | 'reports' | 'debts' | 'mydebts' | 'settings' | 'quicksale' | 'chat';

export interface SplitPaymentEntry {
  method: string;
  amount: number;
}

export interface StagedAIAction {
  id: string;
  action: string;
  label: string;
  destructive?: boolean;
  data: Record<string, unknown>;
}

export interface ActionUndoPayload {
  restoreProducts?: Product[];
  deleteProductIds?: string[];
  restoreTransactions?: Transaction[];
  deleteTransactionIds?: string[];
  restoreDebts?: Debt[];
  deleteDebtIds?: string[];
  restoreMyDebts?: MyDebt[];
  deleteMyDebtIds?: string[];
}

export interface ItemExecutionStatus {
  status: 'pending' | 'running' | 'success' | 'error';
  error?: string;
}

export interface AiReportRecord {
  id: string;
  monthKey: string;
  monthLabel: string;
  revenue: number;
  expenses: number;
  netProfit: number;
  reportText: string;
  createdAt: string;
}

export interface GeneratedSpreadsheetFile {
  id: string;
  title: string;
  fileName: string;
  sheetName: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  summary?: string;
}
