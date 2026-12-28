import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export const CURRENCY_OPTIONS = [
  'MT (Meticais)',
  'KZ (Kwanzas)',
  '$ (Dólar)',
  'R$ (Real)',
  '€ (Euro)',
] as const;

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getActiveCurrency(): string {
  if (typeof window !== 'undefined') {
    return localStorage.getItem('business_currency') || 'MT (Meticais)';
  }
  return 'MT (Meticais)';
}

export function getCurrencySymbol(currencySetting?: string): string {
  const raw = (currencySetting || getActiveCurrency()).trim();
  const upper = raw.toUpperCase();
  if (upper.startsWith('KZ') || upper.includes('KWANZA') || upper === 'AOA') return 'KZ';
  if (upper.startsWith('R$') || upper.includes('REAL') || upper === 'BRL') return 'R$';
  if (upper.startsWith('$') || upper.includes('DÓLAR') || upper.includes('DOLAR') || upper === 'USD') return '$';
  if (upper.startsWith('€') || upper.includes('EURO') || upper === 'EUR') return '€';
  return 'MT';
}

export function formatMZN(value: number, currencyOverride?: string): string {
  const symbol = getCurrencySymbol(currencyOverride);
  const num = Number(value || 0);
  const isNegative = num < 0;
  const absVal = Math.abs(num).toFixed(2).replace('.', ',');
  const parts = absVal.split(',');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const formattedNumber = `${isNegative ? '-' : ''}${parts.join(',')}`;

  if (symbol === 'R$' || symbol === '$' || symbol === '€') {
    return `${isNegative ? '-' : ''}${symbol} ${parts.join(',')}`;
  }
  return `${formattedNumber} ${symbol}`;
}

export const formatBRL = formatMZN;
export const formatCurrency = formatMZN;

export function formatDate(dateInput: string | Date | number): string {
  if (!dateInput) return '';

  let dateObj: Date;

  if (typeof dateInput === 'string') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
      const [year, month, day] = dateInput.split('-').map(Number);
      dateObj = new Date(year, month - 1, day, 12, 0, 0);
    } else {
      dateObj = new Date(dateInput);
    }
  } else {
    dateObj = new Date(dateInput);
  }

  if (isNaN(dateObj.getTime())) return String(dateInput);

  const now = new Date();
  const diffMs = now.getTime() - dateObj.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHours = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHours / 24);

  const ptPlural = new Intl.PluralRules('pt-MZ');
  const formatUnit = (n: number, singular: string, plural: string) =>
    ptPlural.select(n) === 'one' ? singular : plural;

  // Special check if dateInput is just YYYY-MM-DD string
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    
    // Check if it's today's date
    if (dateInput === todayStr) {
      if (diffHours >= 1 && diffHours < 24) {
        return `há ${diffHours} ${formatUnit(diffHours, 'hora', 'horas')}`;
      }
      return 'hoje';
    }
  }

  if (diffSec < 45 && diffSec >= -10) {
    return 'há poucos segundos';
  } else if (diffMin < 60 && diffMin >= 0) {
    const m = Math.max(1, diffMin);
    return `há ${m} ${formatUnit(m, 'minuto', 'minutos')}`;
  } else if (diffHours < 24 && diffHours >= 0) {
    const h = Math.max(1, diffHours);
    return `há ${h} ${formatUnit(h, 'hora', 'horas')}`;
  } else if (diffDays < 7 && diffDays >= 0) {
    const d = Math.max(1, diffDays);
    return `há ${d} ${formatUnit(d, 'dia', 'dias')}`;
  }

  // Switch to an absolute date after a week (ui-cheatsheet)
  const day = String(dateObj.getDate()).padStart(2, '0');
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const year = dateObj.getFullYear();
  return `${day}/${month}/${year}`;
}

const defaultPluralRules = new Intl.PluralRules('pt-MZ');

/**
 * Pluralizes Portuguese nouns accurately using Intl.PluralRules.
 */
export function pluralize(count: number, singular: string, plural: string): string {
  return defaultPluralRules.select(count) === 'one' ? singular : plural;
}

/**
 * Formats full date and time nicely (e.g. 13/09/2026 às 14:35)
 */
export function formatDateTime(dateInput: string | Date | number): string {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return String(dateInput);

  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');

  return `${day}/${month}/${year} às ${hours}:${minutes}`;
}

/**
 * Sanitizes and extracts clean human-readable text from transaction descriptions,
 * safely handling stringified JSONs or [object Object] anomalies.
 */
export function formatTransactionDescription(rawDesc: unknown, defaultText = 'Venda Registrada'): string {
  if (!rawDesc) return defaultText;
  if (typeof rawDesc === 'object') {
    const obj = rawDesc as Record<string, unknown>;
    if (obj.description) return String(obj.description);
    if (obj.productName || obj.name) {
      const q = obj.quantity ? `${String(obj.quantity)}x ` : '';
      return `Venda: ${q}${String(obj.productName || obj.name)}`;
    }
    return defaultText;
  }

  const str = String(rawDesc).trim();
  if (str === '[object Object]') return defaultText;

  // If someone stored raw JSON string like {"action":"REGISTER_SALE",...}
  if (str.startsWith('{') && str.endsWith('}')) {
    try {
      const parsed = JSON.parse(str);
      if (parsed.description && typeof parsed.description === 'string' && !parsed.description.startsWith('{')) {
        return parsed.description;
      }
      const pName = parsed.product_name || parsed.productName || parsed.produto || parsed.name;
      const qty = parsed.quantity || parsed.quantidade || 1;
      const client = parsed.customer || parsed.cliente ? ` (Cliente: ${parsed.customer || parsed.cliente})` : '';
      if (pName) {
        return `Venda: ${qty}x ${pName}${client}`;
      }
    } catch {
      // ignore parse error and return original cleaned string
    }
  }

  return str;
}

/**
 * Parses customer, quantity, and product info from transaction description if available
 */
export function extractSaleMetaFromTransaction(tx: { description?: string; quantity?: number; paymentMethod?: string; amount?: number }): {
  cleanDescription: string;
  extractedClient?: string;
  extractedQuantity?: number;
  extractedProduct?: string;
} {
  const clean = formatTransactionDescription(tx.description);
  let extractedClient: string | undefined;
  let extractedQuantity: number | undefined = tx.quantity;
  let extractedProduct: string | undefined;

  // Match "(Cliente: Fulano)" or "Cliente: Fulano"
  const clientMatch = clean.match(/(?:Cliente:\s*|\(Cliente:\s*)([^)]+)\)?/i);
  if (clientMatch && clientMatch[1]) {
    extractedClient = clientMatch[1].trim();
  }

  // Match "Venda: 2x Arroz" or "2x Arroz"
  const prodMatch = clean.match(/(?:Venda:\s*)?(\d+)\s*x\s*([^(\n\r]+)/i);
  if (prodMatch) {
    if (!extractedQuantity && prodMatch[1]) {
      extractedQuantity = Number(prodMatch[1]);
    }
    if (prodMatch[2]) {
      extractedProduct = prodMatch[2].trim();
    }
  }

  return {
    cleanDescription: clean,
    extractedClient,
    extractedQuantity,
    extractedProduct,
  };
}

