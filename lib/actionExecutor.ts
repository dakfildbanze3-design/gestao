import type { User } from '@supabase/supabase-js';
import { supabaseService } from './supabaseService';
import { generateId, formatMZN } from './utils';
import {
  ActionUndoPayload,
  Product,
  Transaction,
  Debt,
  MyDebt,
  ViewTab,
  SplitPaymentEntry,
  StagedAIAction,
  StorePrefsSnapshot,
} from '@/types/business';

export interface ActionCommandData {
  product_id?: string;
  productId?: string;
  product_name?: string;
  productName?: string;
  produto?: string;
  name?: string;
  new_name?: string;
  newName?: string;
  novo_nome?: string;
  color?: string;
  cor?: string;
  quantity?: number | string;
  quantidade?: number | string;
  quantityToAdd?: number | string;
  price?: number | string;
  unit_price?: number | string;
  unitPrice?: number | string;
  valor?: number | string;
  amount?: number | string;
  total?: number | string;
  salePrice?: number | string;
  sale_price?: number | string;
  preco_venda?: number | string;
  purchasePrice?: number | string;
  purchase_price?: number | string;
  preco_custo?: number | string;
  preco_compra?: number | string;
  minQuantity?: number | string;
  min_quantity?: number | string;
  estoque_minimo?: number | string;
  customer?: string;
  cliente?: string;
  clientName?: string;
  client_name?: string;
  supplier?: string;
  fornecedor?: string;
  creditorName?: string;
  creditor_name?: string;
  debt_id?: string;
  debtId?: string;
  due_date?: string;
  dueDate?: string;
  category?: string;
  categoria?: string;
  description?: string;
  descricao?: string;
  new_description?: string;
  newDescription?: string;
  payment_method?: string;
  paymentMethod?: string;
  formaPagamento?: string;
  split_payments?: Array<{ method?: string; amount?: number | string }>;
  splitPayments?: Array<{ method?: string; amount?: number | string }>;
  date?: string;
  data?: string;
  unit?: string;
  phone?: string;
  id?: string;
  store_name?: string;
  storeName?: string;
  currency?: string;
  moeda?: string;
  tax_rate?: number | string;
  taxRate?: number | string;
  [key: string]: unknown;
}

export interface ActionCommand extends Omit<ActionCommandData, 'data'> {
  action?: string;
  tipo?: string;
  type?: string;
  data?: ActionCommandData | string;
}

export interface DisambiguationCandidate {
  label: string;
  action: StagedAIAction;
}

export interface ActionResult {
  success: boolean;
  message?: string;
  error?: string;
  actionType?: string;
  data?: unknown;
  candidates?: DisambiguationCandidate[];
  undo?: ActionUndoPayload;
}

export interface ActionBatchProgress {
  index: number;
  total: number;
  actionId?: string;
  phase: 'start' | 'done';
  result?: ActionResult;
}

export interface ExecutionContext {
  user?: User | null;
  currency?: string;
  storePrefs?: StorePrefsSnapshot;
  onUpdateStoreSettings?: (next: StorePrefsSnapshot) => Promise<boolean> | boolean | void;
  products: Product[];
  setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  transactions: Transaction[];
  setTransactions: React.Dispatch<React.SetStateAction<Transaction[]>>;
  debts: Debt[];
  setDebts: React.Dispatch<React.SetStateAction<Debt[]>>;
  myDebts: MyDebt[];
  setMyDebts: React.Dispatch<React.SetStateAction<MyDebt[]>>;
  setActiveTab?: (tab: ViewTab) => void;
  setHighlightedItemId?: (id: string | null) => void;
  autoNavigate?: boolean;
}

const MAX_SAFE_AMOUNT = 1_000_000_000;

function isReasonablePositiveNumber(val: unknown): val is number {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 && n <= MAX_SAFE_AMOUNT;
}

function sanitizeIsoDateInput(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    const parsed = Date.parse(trimmed.slice(0, 10));
    if (Number.isFinite(parsed)) return trimmed.slice(0, 10);
  }
  return undefined;
}

function isDangerousInput(value: unknown): boolean {
  if (!value) return false;
  const str = String(value).toLowerCase();
  const dangerousPatterns = [
    '<script',
    '</script>',
    'javascript:',
    'vbscript:',
    'data:text/html',
    'onerror=',
    'onload=',
  ];
  return dangerousPatterns.some((pattern) => str.includes(pattern));
}

function asStr(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function asNumOrStr(value: unknown): number | string | undefined {
  return typeof value === 'number' || typeof value === 'string' ? value : undefined;
}

function parseSplitPayments(raw: unknown): SplitPaymentEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const obj = entry as Record<string, unknown>;
      const method = typeof obj.method === 'string' ? obj.method.trim() : '';
      const amount = Number(obj.amount);
      if (!method || !Number.isFinite(amount) || amount <= 0) return null;
      return { method, amount: Number(amount.toFixed(2)) };
    })
    .filter((item): item is SplitPaymentEntry => Boolean(item));
}

function normalizeData(command: ActionCommand) {
  const d: ActionCommandData = command.data && typeof command.data === 'object' ? command.data : {};
  return {
    productId: asStr(command.product_id ?? d.product_id ?? command.productId ?? d.productId),
    productName: asStr(
      command.product_name ??
        d.product_name ??
        command.produto ??
        d.produto ??
        command.name ??
        d.name ??
        command.productName ??
        d.productName
    ),
    newName: asStr(
      command.new_name ?? d.new_name ?? command.newName ?? d.newName ?? command.novo_nome ?? d.novo_nome
    ),
    color: asStr(command.color ?? d.color ?? command.cor ?? d.cor),
    quantity: asNumOrStr(command.quantity ?? d.quantity ?? command.quantidade ?? d.quantidade),
    quantityToAdd: asNumOrStr(command.quantityToAdd ?? d.quantityToAdd),
    unitPrice: asNumOrStr(
      command.unit_price ??
        d.unit_price ??
        command.unitPrice ??
        d.unitPrice ??
        command.price ??
        d.price ??
        command.valor ??
        d.valor
    ),
    price: asNumOrStr(
      command.price ?? d.price ?? command.unit_price ?? d.unit_price ?? command.valor ?? d.valor ?? command.amount ?? d.amount
    ),
    total: asNumOrStr(command.total ?? d.total ?? command.amount ?? d.amount),
    amount: asNumOrStr(command.amount ?? d.amount ?? command.valor ?? d.valor ?? command.price ?? d.price),
    salePrice: asNumOrStr(
      command.salePrice ?? d.salePrice ?? command.sale_price ?? d.sale_price ?? command.preco_venda ?? d.preco_venda
    ),
    purchasePrice: asNumOrStr(
      command.purchasePrice ??
        d.purchasePrice ??
        command.purchase_price ??
        d.purchase_price ??
        command.preco_custo ??
        d.preco_custo ??
        command.preco_compra ??
        d.preco_compra
    ),
    minQuantity: asNumOrStr(
      command.minQuantity ?? d.minQuantity ?? command.min_quantity ?? d.min_quantity ?? command.estoque_minimo ?? d.estoque_minimo
    ),
    customer: asStr(
      command.customer ??
        d.customer ??
        command.cliente ??
        d.cliente ??
        command.clientName ??
        d.clientName ??
        command.client_name ??
        d.client_name
    ),
    supplier: asStr(
      command.supplier ??
        d.supplier ??
        command.fornecedor ??
        d.fornecedor ??
        command.creditorName ??
        d.creditorName ??
        command.creditor_name ??
        d.creditor_name
    ),
    debtId: asStr(command.debt_id ?? d.debt_id ?? command.debtId ?? d.debtId ?? command.id ?? d.id),
    dueDate: asStr(command.due_date ?? d.due_date ?? command.dueDate ?? d.dueDate),
    category: asStr(command.category ?? d.category ?? command.categoria ?? d.categoria),
    description: asStr(command.description ?? d.description ?? command.descricao ?? d.descricao),
    newDescription: asStr(
      command.new_description ?? d.new_description ?? command.newDescription ?? d.newDescription
    ),
    paymentMethod: asStr(
      command.payment_method ??
        d.payment_method ??
        command.paymentMethod ??
        d.paymentMethod ??
        command.formaPagamento ??
        d.formaPagamento
    ),
    splitPayments: parseSplitPayments(
      command.split_payments ?? d.split_payments ?? command.splitPayments ?? d.splitPayments
    ),
    date: asStr(command.date ?? d.date ?? (typeof command.data === 'string' ? command.data : undefined) ?? d.data),
    unit: asStr(command.unit ?? d.unit) || 'un',
    phone: asStr(command.phone ?? d.phone),
    id: asStr(command.id ?? d.id),
    storeName: asStr(command.store_name ?? d.store_name ?? command.storeName ?? d.storeName),
    currency: asStr(command.currency ?? d.currency ?? command.moeda ?? d.moeda),
    taxRate: asNumOrStr(command.tax_rate ?? d.tax_rate ?? command.taxRate ?? d.taxRate),
  };
}

function cleanStr(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function findMatchingProducts(products: Product[], productName: string, color?: string): Product[] {
  if (!products || products.length === 0) return [];
  const normSearchName = cleanStr(productName);
  const exact = products.filter((p) => cleanStr(p.name) === normSearchName || cleanStr(p.sku) === normSearchName);
  if (exact.length === 1) return exact;

  const stem = normSearchName.replace(/(es|s)$/, '');
  const normColor = color ? cleanStr(color) : '';
  const colorStem = normColor ? normColor.replace(/(a|o|as|os)$/, '') : '';

  return products.filter((p) => {
    const pName = cleanStr(p.name);
    const pCat = cleanStr(p.category || '');

    const nameMatch =
      pName.includes(normSearchName) ||
      normSearchName.includes(pName) ||
      (stem.length >= 3 && pName.includes(stem)) ||
      (pName.length >= 3 && stem.includes(pName));

    if (!nameMatch) return false;

    if (colorStem) {
      return (
        pName.includes(normColor) ||
        pName.includes(colorStem) ||
        pCat.includes(normColor) ||
        pCat.includes(colorStem)
      );
    }
    return true;
  });
}

export async function executeAction(
  command: ActionCommand,
  ctx: ExecutionContext
): Promise<ActionResult> {
  const actionType = (command.action || command.tipo || command.type || '').toUpperCase().trim();

  if (!ctx.user && supabaseService.isReady()) {
    return {
      success: false,
      actionType,
      error: 'Usuário não autenticado. Por favor, faça login para registrar ações no banco de dados.',
    };
  }

  if (isDangerousInput(JSON.stringify(command))) {
    return {
      success: false,
      actionType,
      error: 'Comando recusado por conter caracteres ou instruções inválidas.',
    };
  }

  const payload = normalizeData(command);
  const shouldNavigate = Boolean(ctx.autoNavigate);
  const userDisplayName = ctx.user?.user_metadata?.full_name || ctx.user?.email?.split('@')[0] || '';
  const nameGreeting = userDisplayName && userDisplayName !== 'Minha Conta' ? `${userDisplayName}, ` : '';

  switch (actionType) {
    // ==========================================
    // REGISTER_SALE (supports split_payments & disambiguation)
    // ==========================================
    case 'REGISTER_SALE': {
      const productName = payload.productName;
      const color = payload.color;
      const qty = payload.quantity !== undefined && payload.quantity !== null ? Number(payload.quantity) : 1;
      const unitPrice =
        payload.unitPrice !== undefined && payload.unitPrice !== null
          ? Number(payload.unitPrice)
          : payload.price !== undefined && payload.price !== null
            ? Number(payload.price)
            : undefined;

      if (!productName || !productName.trim()) {
        return { success: false, actionType, error: 'Nome do produto não informado para registrar a venda.' };
      }

      if (isNaN(qty) || qty <= 0) {
        return { success: false, actionType, error: 'Quantidade vendida deve ser maior que zero.' };
      }

      let targetProduct = payload.productId
        ? ctx.products.find((p) => p.id === payload.productId)
        : undefined;

      if (!targetProduct) {
        const matchingProducts = findMatchingProducts(ctx.products, productName, color);

        if (matchingProducts.length === 0) {
          const colorDesc = color ? ` da cor '${color}'` : '';
          return {
            success: false,
            actionType,
            error: `${nameGreeting}o produto '${productName}'${colorDesc} não foi encontrado no seu estoque. Indique a quantidade e o preço para o cadastrar primeiro.`,
          };
        }

        if (matchingProducts.length > 1) {
          const candidates: DisambiguationCandidate[] = matchingProducts.slice(0, 6).map((p) => ({
            label: `${p.name} (${p.quantity} ${p.unit} • ${formatMZN(p.salePrice, ctx.currency)})`,
            action: {
              id: `pick-sale-${p.id}`,
              action: 'REGISTER_SALE',
              label: `Vender ${qty}x ${p.name}`,
              data: {
                ...(command.data && typeof command.data === 'object' ? command.data : {}),
                product_id: p.id,
                product_name: p.name,
                quantity: qty,
              },
            },
          }));
          return {
            success: false,
            actionType,
            error: `${nameGreeting}encontrei ${matchingProducts.length} produtos parecidos com '${productName}'. Escolha abaixo qual deseja vender:`,
            candidates,
          };
        }
        targetProduct = matchingProducts[0];
      }

      if (targetProduct.quantity < qty) {
        return {
          success: false,
          actionType,
          error: `${nameGreeting}o estoque atual de '${targetProduct.name}' é de apenas ${targetProduct.quantity} ${targetProduct.unit}, insuficiente para vender ${qty}.`,
        };
      }

      const price =
        unitPrice !== undefined && Number.isFinite(unitPrice) && unitPrice >= 0 ? unitPrice : targetProduct.salePrice;
      const rawTotal = payload.total !== undefined ? Number(payload.total) : qty * price;
      if (!Number.isFinite(price) || price < 0 || !isReasonablePositiveNumber(rawTotal)) {
        return { success: false, actionType, error: 'Valor ou preço unitário inválido para registrar a venda.' };
      }

      const totalAmount = Number(rawTotal.toFixed(2));
      const txDate = sanitizeIsoDateInput(payload.date) || new Date().toISOString();
      const txCategory = payload.category || targetProduct.category || 'Venda de Produtos';

      const updatedProduct: Product = {
        ...targetProduct,
        quantity: targetProduct.quantity - qty,
      };

      if (supabaseService.isReady()) {
        const savedProd = await supabaseService.upsertProduct(updatedProduct);
        if (!savedProd) {
          return { success: false, actionType, error: 'Erro ao atualizar o estoque no banco de dados.' };
        }
      }
      ctx.setProducts((prev) => prev.map((p) => (p.id === targetProduct.id ? updatedProduct : p)));

      const splits =
        payload.splitPayments.length > 1
          ? payload.splitPayments
          : [{ method: payload.paymentMethod || 'M-Pesa', amount: totalAmount }];

      const createdTxs: Transaction[] = [];
      for (let i = 0; i < splits.length; i++) {
        const sp = splits[i];
        const newTx: Transaction = {
          id: generateId('tx'),
          date: txDate,
          type: 'income',
          category: txCategory,
          description:
            payload.description ||
            `Venda: ${qty}x ${targetProduct.name}${color ? ` (${color})` : ''}${payload.customer ? ` (Cliente: ${payload.customer})` : ''}${splits.length > 1 ? ` [${sp.method}]` : ''}`,
          amount: sp.amount,
          paymentMethod: sp.method,
          productId: targetProduct.id,
          quantity: i === 0 ? qty : undefined,
        };
        if (supabaseService.isReady()) {
          const savedTx = await supabaseService.upsertTransaction(newTx);
          if (!savedTx) {
            for (const rollbackTx of createdTxs) {
              await supabaseService.deleteTransaction(rollbackTx.id);
            }
            const restoredProdOk = await supabaseService.upsertProduct(targetProduct);
            if (restoredProdOk) {
              ctx.setProducts((prev) => prev.map((p) => (p.id === targetProduct.id ? targetProduct : p)));
            }
            return {
              success: false,
              actionType,
              error: restoredProdOk
                ? 'Erro ao registrar a transação financeira no banco de dados. O estoque foi restaurado.'
                : 'Erro ao registrar a venda e ao restaurar o estoque automaticamente. Confira o estoque do produto.',
            };
          }
        }
        createdTxs.push(newTx);
      }

      ctx.setTransactions((prev) => [...createdTxs, ...prev]);

      if (shouldNavigate && ctx.setActiveTab) ctx.setActiveTab('cashflow');
      if (ctx.setHighlightedItemId && createdTxs[0]) ctx.setHighlightedItemId(createdTxs[0].id);

      const unitCost = targetProduct.purchasePrice || 0;
      const totalProfit = (price - unitCost) * qty;
      const paymentDesc =
        splits.length > 1
          ? splits.map((s) => `${s.method}: ${formatMZN(s.amount, ctx.currency)}`).join(' + ')
          : splits[0].method;
      const clientLabel = payload.customer ? `\n• **Cliente**: ${payload.customer}` : '';

      const detailedMsg = `• **Venda Registrada com Sucesso!**\n• **Produto**: ${targetProduct.name}${color ? ` (${color})` : ''}\n• **Quantidade**: ${qty} ${targetProduct.unit || 'un'}\n• **Total**: ${formatMZN(totalAmount, ctx.currency)}\n• **Lucro Estimado**: ${totalProfit >= 0 ? `+${formatMZN(totalProfit, ctx.currency)}` : formatMZN(totalProfit, ctx.currency)}\n• **Estoque Restante**: ${updatedProduct.quantity} ${targetProduct.unit || 'un'}\n• **Pagamento**: ${paymentDesc}${clientLabel}\n\n[Ver produto no Estoque](product:${targetProduct.id}) [Abrir Fluxo de Caixa](tab:cashflow)`;

      return {
        success: true,
        actionType,
        message: detailedMsg,
        data: { productName: targetProduct.name, quantity: qty, total: totalAmount },
        undo: {
          restoreProducts: [{ ...targetProduct }],
          deleteTransactionIds: createdTxs.map((t) => t.id),
        },
      };
    }

    // ==========================================
    // REGISTER_PRODUCT
    // ==========================================
    case 'REGISTER_PRODUCT': {
      const name = payload.productName;
      if (!name || !name.trim()) {
        return { success: false, actionType, error: 'Nome do produto não informado para realizar o cadastro.' };
      }

      const salePrice =
        payload.salePrice !== undefined ? Number(payload.salePrice) : payload.price !== undefined ? Number(payload.price) : 0;
      const purchasePrice =
        payload.purchasePrice !== undefined
          ? Number(payload.purchasePrice)
          : payload.unitPrice !== undefined
            ? Number(payload.unitPrice)
            : 0;
      const initialQty =
        payload.quantity !== undefined
          ? Number(payload.quantity)
          : payload.quantityToAdd !== undefined
            ? Number(payload.quantityToAdd)
            : 1;
      const category = payload.category && payload.category.trim() ? payload.category.trim() : 'Geral';
      const unit = payload.unit && payload.unit.trim() ? payload.unit.trim() : 'un';
      const minQuantity = payload.minQuantity !== undefined ? Number(payload.minQuantity) : 5;
      const paymentMethod = payload.paymentMethod || 'Numerário';

      const description =
        payload.description && payload.description.trim()
          ? payload.description.trim()
          : `${name.trim()} - Categoria ${category}, unidade ${unit}.`;

      if (
        !Number.isFinite(salePrice) ||
        !Number.isFinite(purchasePrice) ||
        !Number.isFinite(initialQty) ||
        !Number.isFinite(minQuantity) ||
        salePrice < 0 ||
        salePrice > MAX_SAFE_AMOUNT ||
        purchasePrice < 0 ||
        purchasePrice > MAX_SAFE_AMOUNT ||
        initialQty < 0 ||
        initialQty > MAX_SAFE_AMOUNT ||
        minQuantity < 0
      ) {
        return { success: false, actionType, error: 'Valores e quantidades devem ser números válidos e dentro dos limites permitidos.' };
      }

      const newProdId = generateId('prod');
      const newProduct: Product = {
        id: newProdId,
        sku: `SKU-${Math.floor(1000 + Math.random() * 9000)}`,
        name: name.trim(),
        category,
        quantity: Math.round(initialQty),
        minQuantity: Math.round(minQuantity),
        purchasePrice: Number(purchasePrice.toFixed(2)),
        salePrice: Number(salePrice.toFixed(2)),
        unit,
        description,
        paymentMethod,
      };

      if (supabaseService.isReady()) {
        const saved = await supabaseService.upsertProduct(newProduct);
        if (!saved) {
          return { success: false, actionType, error: 'Erro ao salvar o produto no banco de dados.' };
        }
      }
      ctx.setProducts((prev) => [newProduct, ...prev]);

      const createdTxIds: string[] = [];
      if (purchasePrice > 0 && initialQty > 0) {
        const newExpenseTx: Transaction = {
          id: generateId('tx-buy'),
          date: new Date().toISOString().split('T')[0],
          type: 'expense',
          category: 'Compra de Estoque',
          description: `Compra inicial de estoque: ${newProduct.quantity}x ${newProduct.name}`,
          amount: Number((purchasePrice * newProduct.quantity).toFixed(2)),
          paymentMethod,
          productId: newProdId,
          quantity: newProduct.quantity,
        };
        if (!supabaseService.isReady() || (await supabaseService.upsertTransaction(newExpenseTx))) {
          ctx.setTransactions((prev) => [newExpenseTx, ...prev]);
          createdTxIds.push(newExpenseTx.id);
        }
      }

      if (ctx.setHighlightedItemId) ctx.setHighlightedItemId(newProdId);

      const profitUnit = newProduct.salePrice - newProduct.purchasePrice;
      const profitMarginPercent = newProduct.salePrice > 0 ? Math.round((profitUnit / newProduct.salePrice) * 100) : 0;

      return {
        success: true,
        actionType,
        message: `• **Produto Cadastrado!** ${newProduct.name} (${newProduct.quantity} ${newProduct.unit}) • Venda: ${formatMZN(newProduct.salePrice, ctx.currency)} • Custo: ${formatMZN(newProduct.purchasePrice, ctx.currency)} • Margem: ${profitMarginPercent}%\n\n[Ver produto no Estoque](product:${newProduct.id})`,
        data: newProduct,
        undo: {
          deleteProductIds: [newProdId],
          deleteTransactionIds: createdTxIds,
        },
      };
    }

    // ==========================================
    // UPDATE_PRODUCT / CORRECT_PRODUCT
    // ==========================================
    case 'UPDATE_PRODUCT':
    case 'CORRECT_PRODUCT':
    case 'EDIT_PRODUCT': {
      const searchName = payload.productName;
      if (!searchName || !searchName.trim()) {
        return { success: false, actionType, error: 'Nome do produto não informado para atualização.' };
      }

      let targetProduct = ctx.products.find(
        (p) => p.id === payload.productId || p.sku.toLowerCase() === searchName.toLowerCase().trim()
      );

      if (!targetProduct) {
        const matches = findMatchingProducts(ctx.products, searchName, payload.color);
        if (matches.length === 1) {
          targetProduct = matches[0];
        } else if (matches.length > 1) {
          const candidates: DisambiguationCandidate[] = matches.slice(0, 6).map((p) => ({
            label: `${p.name} (${formatMZN(p.salePrice, ctx.currency)})`,
            action: {
              id: `pick-upd-${p.id}`,
              action: 'UPDATE_PRODUCT',
              label: `Atualizar ${p.name}`,
              data: {
                ...(command.data && typeof command.data === 'object' ? command.data : {}),
                product_id: p.id,
                product_name: p.name,
              },
            },
          }));
          return {
            success: false,
            actionType,
            error: `Foram encontrados múltiplos produtos compatíveis com '${searchName}'. Escolha qual atualizar:`,
            candidates,
          };
        }
      }

      if (!targetProduct) {
        return { success: false, actionType, error: `Produto '${searchName}' não foi encontrado.` };
      }

      const updatedName =
        payload.newName && payload.newName.trim()
          ? payload.newName.trim()
          : targetProduct.name;
      const updatedSalePrice =
        payload.salePrice !== undefined && Number.isFinite(Number(payload.salePrice))
          ? Number(payload.salePrice)
          : payload.price !== undefined && Number.isFinite(Number(payload.price))
            ? Number(payload.price)
            : targetProduct.salePrice;
      const updatedPurchasePrice =
        payload.purchasePrice !== undefined && Number.isFinite(Number(payload.purchasePrice))
          ? Number(payload.purchasePrice)
          : payload.unitPrice !== undefined && Number.isFinite(Number(payload.unitPrice))
            ? Number(payload.unitPrice)
            : targetProduct.purchasePrice;
      const updatedQty =
        payload.quantity !== undefined && Number.isFinite(Number(payload.quantity))
          ? Math.round(Number(payload.quantity))
          : targetProduct.quantity;
      const updatedMinQty =
        payload.minQuantity !== undefined && Number.isFinite(Number(payload.minQuantity))
          ? Math.round(Number(payload.minQuantity))
          : targetProduct.minQuantity;

      if (updatedSalePrice < 0 || updatedPurchasePrice < 0 || updatedQty < 0 || updatedMinQty < 0) {
        return { success: false, actionType, error: 'Preços e quantidades do produto não podem ser negativos.' };
      }

      const updatedProduct: Product = {
        ...targetProduct,
        name: updatedName,
        salePrice: Number(updatedSalePrice.toFixed(2)),
        purchasePrice: Number(updatedPurchasePrice.toFixed(2)),
        quantity: updatedQty,
        minQuantity: updatedMinQty,
        category: payload.category && payload.category.trim() ? payload.category.trim() : targetProduct.category,
        unit: payload.unit && payload.unit.trim() ? payload.unit.trim() : targetProduct.unit,
        description:
          payload.description && payload.description.trim() ? payload.description.trim() : targetProduct.description,
        paymentMethod: payload.paymentMethod || targetProduct.paymentMethod || 'Numerário',
      };

      if (supabaseService.isReady()) {
        const saved = await supabaseService.upsertProduct(updatedProduct);
        if (!saved) {
          return { success: false, actionType, error: 'Erro ao salvar correção do produto no banco de dados.' };
        }
      }
      ctx.setProducts((prev) => prev.map((p) => (p.id === targetProduct.id ? updatedProduct : p)));
      if (ctx.setHighlightedItemId) ctx.setHighlightedItemId(updatedProduct.id);

      return {
        success: true,
        actionType,
        message: `• **Produto Atualizado!** ${updatedProduct.name} • Estoque: ${updatedProduct.quantity} ${updatedProduct.unit} • Venda: ${formatMZN(updatedProduct.salePrice, ctx.currency)}\n\n[Ver produto no Estoque](product:${updatedProduct.id})`,
        data: updatedProduct,
        undo: {
          restoreProducts: [{ ...targetProduct }],
        },
      };
    }

    // ==========================================
    // REGISTER_EXPENSE (supports split_payments)
    // ==========================================
    case 'REGISTER_EXPENSE': {
      const amount =
        payload.amount !== undefined
          ? Number(payload.amount)
          : payload.price !== undefined
            ? Number(payload.price)
            : undefined;

      const splits =
        payload.splitPayments.length > 1
          ? payload.splitPayments.filter((s) => isReasonablePositiveNumber(s.amount))
          : isReasonablePositiveNumber(amount)
            ? [{ method: payload.paymentMethod || 'Numerário', amount: Number(Number(amount).toFixed(2)) }]
            : [];

      if (splits.length === 0) {
        return { success: false, actionType, error: 'Valor da despesa inválido ou fora dos limites permitidos.' };
      }

      const createdTxs: Transaction[] = [];
      for (const sp of splits) {
        const newTx: Transaction = {
          id: generateId('tx'),
          date: payload.date || new Date().toISOString(),
          type: 'expense',
          category: payload.category || 'Outras Despesas',
          description: `${payload.description || `Despesa registrada${payload.supplier ? ` (${payload.supplier})` : ''}`}${splits.length > 1 ? ` [${sp.method}]` : ''}`,
          amount: sp.amount,
          paymentMethod: sp.method,
        };
        if (supabaseService.isReady()) {
          const saved = await supabaseService.upsertTransaction(newTx);
          if (!saved) {
            for (const rollbackTx of createdTxs) {
              await supabaseService.deleteTransaction(rollbackTx.id);
            }
            return { success: false, actionType, error: 'Erro ao salvar a despesa no banco de dados.' };
          }
        }
        createdTxs.push(newTx);
      }

      ctx.setTransactions((prev) => [...createdTxs, ...prev]);
      if (shouldNavigate && ctx.setActiveTab) ctx.setActiveTab('expenses');
      if (ctx.setHighlightedItemId && createdTxs[0]) ctx.setHighlightedItemId(createdTxs[0].id);

      const totalExp = splits.reduce((acc, s) => acc + s.amount, 0);
      return {
        success: true,
        actionType,
        message: `• **Despesa Registrada!** ${formatMZN(totalExp, ctx.currency)} (${createdTxs[0].category}) [Abrir Despesas](tab:expenses)`,
        data: createdTxs[0],
        undo: {
          deleteTransactionIds: createdTxs.map((t) => t.id),
        },
      };
    }

    // ==========================================
    // REGISTER_INCOME (supports split_payments)
    // ==========================================
    case 'REGISTER_INCOME': {
      const amount =
        payload.amount !== undefined
          ? Number(payload.amount)
          : payload.price !== undefined
            ? Number(payload.price)
            : undefined;

      const splits =
        payload.splitPayments.length > 1
          ? payload.splitPayments.filter((s) => isReasonablePositiveNumber(s.amount))
          : isReasonablePositiveNumber(amount)
            ? [{ method: payload.paymentMethod || 'M-Pesa', amount: Number(Number(amount).toFixed(2)) }]
            : [];

      if (splits.length === 0) {
        return { success: false, actionType, error: 'Valor da receita inválido ou fora dos limites permitidos.' };
      }

      const createdTxs: Transaction[] = [];
      for (const sp of splits) {
        const newTx: Transaction = {
          id: generateId('tx'),
          date: payload.date || new Date().toISOString(),
          type: 'income',
          category: payload.category || 'Outras Receitas',
          description: `${payload.description || 'Receita registrada via IA'}${splits.length > 1 ? ` [${sp.method}]` : ''}`,
          amount: sp.amount,
          paymentMethod: sp.method,
        };
        if (supabaseService.isReady()) {
          const saved = await supabaseService.upsertTransaction(newTx);
          if (!saved) {
            for (const rollbackTx of createdTxs) {
              await supabaseService.deleteTransaction(rollbackTx.id);
            }
            return { success: false, actionType, error: 'Erro ao salvar a receita no banco de dados.' };
          }
        }
        createdTxs.push(newTx);
      }

      ctx.setTransactions((prev) => [...createdTxs, ...prev]);
      if (shouldNavigate && ctx.setActiveTab) ctx.setActiveTab('cashflow');
      if (ctx.setHighlightedItemId && createdTxs[0]) ctx.setHighlightedItemId(createdTxs[0].id);

      const totalInc = splits.reduce((acc, s) => acc + s.amount, 0);
      return {
        success: true,
        actionType,
        message: `• **Receita Registrada!** ${formatMZN(totalInc, ctx.currency)} [Abrir Fluxo de Caixa](tab:cashflow)`,
        data: createdTxs[0],
        undo: {
          deleteTransactionIds: createdTxs.map((t) => t.id),
        },
      };
    }

    // ==========================================
    // UPDATE_STOCK / ADJUST_STOCK
    // ==========================================
    case 'UPDATE_STOCK':
    case 'ADJUST_STOCK': {
      const productName = payload.productName;
      if (!productName || !productName.trim()) {
        return { success: false, actionType, error: 'Nome do produto não informado para ajuste de estoque.' };
      }

      let targetProduct = ctx.products.find(
        (p) => p.id === payload.productId || p.sku.toLowerCase() === productName.toLowerCase().trim()
      );

      if (!targetProduct) {
        const matches = findMatchingProducts(ctx.products, productName, payload.color);
        if (matches.length === 1) {
          targetProduct = matches[0];
        } else if (matches.length > 1) {
          return {
            success: false,
            actionType,
            error: `Múltiplos produtos encontrados para '${productName}'. Escolha qual ajustar:`,
            candidates: matches.slice(0, 6).map((p) => ({
              label: `${p.name} (${p.quantity} ${p.unit})`,
              action: {
                id: `pick-stk-${p.id}`,
                action: 'ADJUST_STOCK',
                label: `Ajustar estoque de ${p.name}`,
                data: {
                  ...(command.data && typeof command.data === 'object' ? command.data : {}),
                  product_id: p.id,
                  product_name: p.name,
                },
              },
            })),
          };
        }
      }

      if (!targetProduct) {
        return { success: false, actionType, error: `Produto '${productName}' não encontrado no estoque.` };
      }

      const delta =
        payload.quantityToAdd !== undefined && payload.quantityToAdd !== null
          ? Number(payload.quantityToAdd)
          : payload.quantity !== undefined && payload.quantity !== null
            ? Number(payload.quantity)
            : 0;

      if (!Number.isFinite(delta) || delta === 0) {
        return { success: false, actionType, error: 'Quantidade de ajuste de estoque inválida.' };
      }

      const newQty = Math.max(0, Math.round(targetProduct.quantity + delta));
      const updatedProduct: Product = { ...targetProduct, quantity: newQty };

      if (supabaseService.isReady()) {
        const saved = await supabaseService.upsertProduct(updatedProduct);
        if (!saved) {
          return { success: false, actionType, error: 'Erro ao atualizar o estoque no banco de dados.' };
        }
      }
      ctx.setProducts((prev) => prev.map((p) => (p.id === targetProduct.id ? updatedProduct : p)));

      const createdTxIds: string[] = [];
      if (delta > 0 && targetProduct.purchasePrice > 0) {
        const newTx: Transaction = {
          id: generateId('tx'),
          date: payload.date || new Date().toISOString(),
          type: 'expense',
          category: 'Compras de Estoque',
          description: `Reposição de Estoque: +${delta}x ${targetProduct.name}`,
          amount: Number((delta * targetProduct.purchasePrice).toFixed(2)),
          paymentMethod: payload.paymentMethod || 'Numerário',
          productId: targetProduct.id,
          quantity: delta,
        };
        if (!supabaseService.isReady() || (await supabaseService.upsertTransaction(newTx))) {
          ctx.setTransactions((prev) => [newTx, ...prev]);
          createdTxIds.push(newTx.id);
        }
      }

      if (shouldNavigate && ctx.setActiveTab) ctx.setActiveTab('inventory');
      if (ctx.setHighlightedItemId) ctx.setHighlightedItemId(targetProduct.id);

      return {
        success: true,
        actionType,
        message: `• **Estoque Atualizado!** '${targetProduct.name}' agora possui ${newQty} ${targetProduct.unit}. [Ver no Estoque](product:${targetProduct.id})`,
        data: updatedProduct,
        undo: {
          restoreProducts: [{ ...targetProduct }],
          deleteTransactionIds: createdTxIds,
        },
      };
    }

    // ==========================================
    // REGISTER_CUSTOMER / REGISTER_DEBT (with client_name & due_date)
    // ==========================================
    case 'REGISTER_CUSTOMER':
    case 'REGISTER_DEBT': {
      const customer = payload.customer;
      const amount =
        payload.amount !== undefined
          ? Number(payload.amount)
          : payload.price !== undefined
            ? Number(payload.price)
            : undefined;

      if (!customer || !customer.trim()) {
        return { success: false, actionType, error: 'Nome do cliente não informado.' };
      }

      if (!isReasonablePositiveNumber(amount)) {
        return { success: false, actionType, error: 'Valor da dívida do cliente inválido ou fora do limite.' };
      }

      const newDebtId = generateId('debt');
      const newDebt: Debt = {
        id: newDebtId,
        clientName: customer.trim(),
        amount: Number(Number(amount).toFixed(2)),
        description: payload.description || 'Dívida registrada via IA',
        phone: payload.phone || '',
        date: sanitizeIsoDateInput(payload.date) || new Date().toISOString().slice(0, 10),
        dueDate: sanitizeIsoDateInput(payload.dueDate),
        status: 'pending',
      };

      if (supabaseService.isReady()) {
        const saved = await supabaseService.upsertDebt(newDebt);
        if (!saved) {
          return { success: false, actionType, error: 'Erro ao salvar a dívida do cliente no banco de dados.' };
        }
      }
      ctx.setDebts((prev) => [newDebt, ...prev]);

      if (shouldNavigate && ctx.setActiveTab) ctx.setActiveTab('debts');
      if (ctx.setHighlightedItemId) ctx.setHighlightedItemId(newDebtId);

      const dueNote = newDebt.dueDate ? ` • Vencimento: ${newDebt.dueDate}` : '';
      return {
        success: true,
        actionType,
        message: `• **Dívida de Cliente Registrada!** ${newDebt.clientName} (${formatMZN(newDebt.amount, ctx.currency)})${dueNote} [Abrir Dívidas](tab:debts)`,
        data: newDebt,
        undo: {
          deleteDebtIds: [newDebtId],
        },
      };
    }

    // ==========================================
    // REGISTER_MY_DEBT (with creditor_name & due_date)
    // ==========================================
    case 'REGISTER_MY_DEBT': {
      const supplier = payload.supplier;
      const amount =
        payload.amount !== undefined
          ? Number(payload.amount)
          : payload.price !== undefined
            ? Number(payload.price)
            : undefined;

      if (!supplier || !supplier.trim()) {
        return { success: false, actionType, error: 'Nome do fornecedor/credor não informado.' };
      }

      if (!isReasonablePositiveNumber(amount)) {
        return { success: false, actionType, error: 'Valor da conta a pagar inválido ou fora do limite.' };
      }

      const newMyDebtId = generateId('mydebt');
      const newMyDebt: MyDebt = {
        id: newMyDebtId,
        creditorName: supplier.trim(),
        amount: Number(Number(amount).toFixed(2)),
        description: payload.description || 'Conta a pagar registrada via IA',
        phone: payload.phone || '',
        date: sanitizeIsoDateInput(payload.date) || new Date().toISOString().slice(0, 10),
        dueDate: sanitizeIsoDateInput(payload.dueDate),
        status: 'pending',
      };

      if (supabaseService.isReady()) {
        const saved = await supabaseService.upsertMyDebt(newMyDebt);
        if (!saved) {
          return { success: false, actionType, error: 'Erro ao salvar a conta a pagar no banco de dados.' };
        }
      }
      ctx.setMyDebts((prev) => [newMyDebt, ...prev]);

      if (shouldNavigate && ctx.setActiveTab) ctx.setActiveTab('mydebts');
      if (ctx.setHighlightedItemId) ctx.setHighlightedItemId(newMyDebtId);

      const dueNote = newMyDebt.dueDate ? ` • Vencimento: ${newMyDebt.dueDate}` : '';
      return {
        success: true,
        actionType,
        message: `• **Conta a Pagar Registrada!** ${newMyDebt.creditorName} (${formatMZN(newMyDebt.amount, ctx.currency)})${dueNote} [Abrir Contas a Pagar](tab:mydebts)`,
        data: newMyDebt,
        undo: {
          deleteMyDebtIds: [newMyDebtId],
        },
      };
    }

    // ==========================================
    // PAY_DEBT (Full or partial settlement of client debt)
    // ==========================================
    case 'PAY_DEBT': {
      const targetId = payload.debtId;
      const clientQuery = payload.customer ? cleanStr(payload.customer) : '';
      const pendingDebts = ctx.debts.filter((d) => d.status === 'pending');

      let targetDebt = targetId ? pendingDebts.find((d) => d.id === targetId) : undefined;

      if (!targetDebt && clientQuery) {
        const matches = pendingDebts.filter((d) => cleanStr(d.clientName).includes(clientQuery));
        if (matches.length === 1) {
          targetDebt = matches[0];
        } else if (matches.length > 1) {
          return {
            success: false,
            actionType,
            error: `Existem ${matches.length} dívidas pendentes para '${payload.customer}'. Escolha qual quitar:`,
            candidates: matches.slice(0, 6).map((d) => ({
              label: `${d.clientName} • ${formatMZN(d.amount, ctx.currency)} (${d.description})`,
              action: {
                id: `pick-paydebt-${d.id}`,
                action: 'PAY_DEBT',
                label: `Receber dívida de ${d.clientName}`,
                data: {
                  ...(command.data && typeof command.data === 'object' ? command.data : {}),
                  debt_id: d.id,
                  client_name: d.clientName,
                },
              },
            })),
          };
        }
      }

      if (!targetDebt) {
        return { success: false, actionType, error: 'Nenhuma dívida pendente encontrada para este cliente.' };
      }

      const requestedAmount =
        payload.amount !== undefined && Number.isFinite(Number(payload.amount)) && Number(payload.amount) > 0
          ? Number(payload.amount)
          : targetDebt.amount;

      const paidAmount = Number(Math.min(requestedAmount, targetDebt.amount).toFixed(2));
      const remainingAmount = Number(Math.max(0, targetDebt.amount - paidAmount).toFixed(2));
      const isFullPayment = remainingAmount <= 0.009;

      const updatedDebt: Debt = {
        ...targetDebt,
        amount: isFullPayment ? targetDebt.amount : remainingAmount,
        status: isFullPayment ? 'paid' : 'pending',
        description: isFullPayment
          ? targetDebt.description
          : `${targetDebt.description} (Abatido ${formatMZN(paidAmount, ctx.currency)})`,
      };

      if (supabaseService.isReady()) {
        const savedDebt = await supabaseService.upsertDebt(updatedDebt);
        if (!savedDebt) {
          return { success: false, actionType, error: 'Erro ao atualizar a dívida no banco de dados.' };
        }
      }

      const newTx: Transaction = {
        id: generateId('tx'),
        date: payload.date || new Date().toISOString(),
        type: 'income',
        category: 'Recebimento de Dívida',
        description: `${isFullPayment ? 'Quitação' : 'Pagamento parcial'} de dívida: ${targetDebt.clientName}`,
        amount: paidAmount,
        paymentMethod: payload.paymentMethod || 'M-Pesa',
      };

      if (supabaseService.isReady()) {
        const savedTx = await supabaseService.upsertTransaction(newTx);
        if (!savedTx) {
          const rollbackOk = await supabaseService.upsertDebt(targetDebt);
          return {
            success: false,
            actionType,
            error: rollbackOk
              ? 'Erro ao registrar recebimento no fluxo de caixa. A dívida foi restaurada.'
              : 'Erro ao registrar recebimento no caixa e ao reverter o estado da dívida. Confira a aba Dívidas.',
          };
        }
      }

      ctx.setDebts((prev) => prev.map((d) => (d.id === targetDebt.id ? updatedDebt : d)));
      ctx.setTransactions((prev) => [newTx, ...prev]);

      return {
        success: true,
        actionType,
        message: isFullPayment
          ? `• **Dívida Quitada!** Recebido ${formatMZN(paidAmount, ctx.currency)} de ${targetDebt.clientName} (${newTx.paymentMethod}). [Ver Dívidas](tab:debts)`
          : `• **Pagamento Parcial Registrado!** Recebido ${formatMZN(paidAmount, ctx.currency)} de ${targetDebt.clientName}. Saldo restante: ${formatMZN(remainingAmount, ctx.currency)}. [Ver Dívidas](tab:debts)`,
        data: { updatedDebt, newTx },
        undo: {
          restoreDebts: [{ ...targetDebt }],
          deleteTransactionIds: [newTx.id],
        },
      };
    }

    // ==========================================
    // PAY_MY_DEBT (Full or partial settlement of supplier debt)
    // ==========================================
    case 'PAY_MY_DEBT': {
      const targetId = payload.debtId;
      const supplierQuery = payload.supplier ? cleanStr(payload.supplier) : '';
      const pendingMyDebts = ctx.myDebts.filter((d) => d.status === 'pending');

      let targetDebt = targetId ? pendingMyDebts.find((d) => d.id === targetId) : undefined;

      if (!targetDebt && supplierQuery) {
        const matches = pendingMyDebts.filter((d) => cleanStr(d.creditorName).includes(supplierQuery));
        if (matches.length === 1) {
          targetDebt = matches[0];
        } else if (matches.length > 1) {
          return {
            success: false,
            actionType,
            error: `Existem ${matches.length} contas pendentes para '${payload.supplier}'. Escolha qual pagar:`,
            candidates: matches.slice(0, 6).map((d) => ({
              label: `${d.creditorName} • ${formatMZN(d.amount, ctx.currency)} (${d.description})`,
              action: {
                id: `pick-paymydebt-${d.id}`,
                action: 'PAY_MY_DEBT',
                label: `Pagar conta a ${d.creditorName}`,
                data: {
                  ...(command.data && typeof command.data === 'object' ? command.data : {}),
                  debt_id: d.id,
                  creditor_name: d.creditorName,
                },
              },
            })),
          };
        }
      }

      if (!targetDebt) {
        return { success: false, actionType, error: 'Nenhuma conta a pagar pendente encontrada para este fornecedor.' };
      }

      const requestedAmount =
        payload.amount !== undefined && Number.isFinite(Number(payload.amount)) && Number(payload.amount) > 0
          ? Number(payload.amount)
          : targetDebt.amount;

      const paidAmount = Number(Math.min(requestedAmount, targetDebt.amount).toFixed(2));
      const remainingAmount = Number(Math.max(0, targetDebt.amount - paidAmount).toFixed(2));
      const isFullPayment = remainingAmount <= 0.009;

      const updatedDebt: MyDebt = {
        ...targetDebt,
        amount: isFullPayment ? targetDebt.amount : remainingAmount,
        status: isFullPayment ? 'paid' : 'pending',
        description: isFullPayment
          ? targetDebt.description
          : `${targetDebt.description} (Pago ${formatMZN(paidAmount, ctx.currency)})`,
      };

      if (supabaseService.isReady()) {
        const savedDebt = await supabaseService.upsertMyDebt(updatedDebt);
        if (!savedDebt) {
          return { success: false, actionType, error: 'Erro ao atualizar a conta a pagar no banco de dados.' };
        }
      }

      const newTx: Transaction = {
        id: generateId('tx'),
        date: payload.date || new Date().toISOString(),
        type: 'expense',
        category: 'Pagamento de Dívida',
        description: `${isFullPayment ? 'Pagamento' : 'Abatimento'} de conta: ${targetDebt.creditorName}`,
        amount: paidAmount,
        paymentMethod: payload.paymentMethod || 'Transferência Bancária',
      };

      if (supabaseService.isReady()) {
        const savedTx = await supabaseService.upsertTransaction(newTx);
        if (!savedTx) {
          const rollbackOk = await supabaseService.upsertMyDebt(targetDebt);
          return {
            success: false,
            actionType,
            error: rollbackOk
              ? 'Erro ao registrar saída no fluxo de caixa. A conta foi restaurada.'
              : 'Erro ao registrar saída no caixa e ao reverter a conta a pagar. Confira a aba Contas a Pagar.',
          };
        }
      }

      ctx.setMyDebts((prev) => prev.map((d) => (d.id === targetDebt.id ? updatedDebt : d)));
      ctx.setTransactions((prev) => [newTx, ...prev]);

      return {
        success: true,
        actionType,
        message: isFullPayment
          ? `• **Conta Paga!** Pago ${formatMZN(paidAmount, ctx.currency)} a ${targetDebt.creditorName}. [Ver Contas a Pagar](tab:mydebts)`
          : `• **Pagamento Parcial Registrado!** Pago ${formatMZN(paidAmount, ctx.currency)} a ${targetDebt.creditorName}. Saldo restante: ${formatMZN(remainingAmount, ctx.currency)}. [Ver Contas a Pagar](tab:mydebts)`,
        data: { updatedDebt, newTx },
        undo: {
          restoreMyDebts: [{ ...targetDebt }],
          deleteTransactionIds: [newTx.id],
        },
      };
    }

    // ==========================================
    // UPDATE_TRANSACTION
    // ==========================================
    case 'UPDATE_TRANSACTION': {
      const txId = payload.id;
      const desc = payload.description?.trim().toLowerCase();

      let targetTx = ctx.transactions.find(
        (t) => (txId && t.id === txId) || (desc && t.description.toLowerCase().trim() === desc)
      );

      if (!targetTx && desc) {
        const matches = ctx.transactions.filter((t) => t.description.toLowerCase().includes(desc));
        if (matches.length === 1) targetTx = matches[0];
        else if (matches.length > 1) {
          return {
            success: false,
            actionType,
            error: `Encontradas ${matches.length} transações correspondentes a '${payload.description}'. Escolha qual editar:`,
            candidates: matches.slice(0, 6).map((t) => ({
              label: `${t.description} (${formatMZN(t.amount, ctx.currency)} • ${t.date.slice(0, 10)})`,
              action: {
                id: `pick-utx-${t.id}`,
                action: 'UPDATE_TRANSACTION',
                label: `Editar ${t.description}`,
                data: {
                  ...(command.data && typeof command.data === 'object' ? command.data : {}),
                  id: t.id,
                },
              },
            })),
          };
        }
      }

      if (!targetTx) {
        return { success: false, actionType, error: 'Transação não encontrada para edição.' };
      }

      const newAmount =
        payload.amount !== undefined && Number.isFinite(Number(payload.amount)) && Number(payload.amount) > 0
          ? Number(Number(payload.amount).toFixed(2))
          : targetTx.amount;

      const updatedTx: Transaction = {
        ...targetTx,
        description: payload.newDescription?.trim() || targetTx.description,
        amount: newAmount,
        category: payload.category?.trim() || targetTx.category,
        paymentMethod: payload.paymentMethod?.trim() || targetTx.paymentMethod,
        date: payload.date?.trim() || targetTx.date,
      };

      if (supabaseService.isReady()) {
        const saved = await supabaseService.upsertTransaction(updatedTx);
        if (!saved) {
          return { success: false, actionType, error: 'Erro ao atualizar a transação no banco de dados.' };
        }
      }
      ctx.setTransactions((prev) => prev.map((t) => (t.id === targetTx.id ? updatedTx : t)));

      return {
        success: true,
        actionType,
        message: `• **Transação Atualizada!** ${updatedTx.description} • ${formatMZN(updatedTx.amount, ctx.currency)} (${updatedTx.paymentMethod}) [Abrir Fluxo de Caixa](tab:cashflow)`,
        data: updatedTx,
        undo: {
          restoreTransactions: [{ ...targetTx }],
        },
      };
    }

    // ==========================================
    // UPDATE_DEBT
    // ==========================================
    case 'UPDATE_DEBT': {
      const targetId = payload.debtId;
      const clientQuery = payload.customer ? cleanStr(payload.customer) : '';
      let targetDebt = targetId ? ctx.debts.find((d) => d.id === targetId) : undefined;

      if (!targetDebt && clientQuery) {
        const matches = ctx.debts.filter((d) => cleanStr(d.clientName).includes(clientQuery));
        if (matches.length === 1) {
          targetDebt = matches[0];
        } else if (matches.length > 1) {
          return {
            success: false,
            actionType,
            error: `Existem ${matches.length} dívidas para '${payload.customer}'. Escolha qual editar:`,
            candidates: matches.slice(0, 6).map((d) => ({
              label: `${d.clientName} • ${formatMZN(d.amount, ctx.currency)} (${d.description})`,
              action: {
                id: `pick-udebt-${d.id}`,
                action: 'UPDATE_DEBT',
                label: `Editar dívida de ${d.clientName}`,
                data: {
                  ...(command.data && typeof command.data === 'object' ? command.data : {}),
                  debt_id: d.id,
                  client_name: d.clientName,
                },
              },
            })),
          };
        }
      }

      if (!targetDebt) {
        return { success: false, actionType, error: 'Dívida de cliente não encontrada para edição.' };
      }

      const nextAmount =
        payload.amount !== undefined
          ? isReasonablePositiveNumber(payload.amount)
            ? Number(Number(payload.amount).toFixed(2))
            : NaN
          : targetDebt.amount;

      if (!Number.isFinite(nextAmount) || nextAmount <= 0) {
        return { success: false, actionType, error: 'Valor da dívida inválido para atualização.' };
      }

      const nextDueDate = payload.dueDate ? sanitizeIsoDateInput(payload.dueDate) || targetDebt.dueDate : targetDebt.dueDate;
      const updatedDebt: Debt = {
        ...targetDebt,
        clientName: payload.newName?.trim() || targetDebt.clientName,
        amount: nextAmount,
        description: payload.newDescription?.trim() || payload.description?.trim() || targetDebt.description,
        phone: payload.phone !== undefined ? payload.phone.trim() : targetDebt.phone,
        dueDate: nextDueDate,
      };

      if (supabaseService.isReady()) {
        const saved = await supabaseService.upsertDebt(updatedDebt);
        if (!saved) {
          return { success: false, actionType, error: 'Erro ao atualizar a dívida no banco de dados.' };
        }
      }
      ctx.setDebts((prev) => prev.map((d) => (d.id === targetDebt.id ? updatedDebt : d)));
      if (ctx.setHighlightedItemId) ctx.setHighlightedItemId(updatedDebt.id);

      return {
        success: true,
        actionType,
        message: `• **Dívida Atualizada!** ${updatedDebt.clientName} • ${formatMZN(updatedDebt.amount, ctx.currency)}${updatedDebt.dueDate ? ` • Venc.: ${updatedDebt.dueDate}` : ''} [Abrir Dívidas](tab:debts)`,
        data: updatedDebt,
        undo: {
          restoreDebts: [{ ...targetDebt }],
        },
      };
    }

    // ==========================================
    // UPDATE_MY_DEBT
    // ==========================================
    case 'UPDATE_MY_DEBT': {
      const targetId = payload.debtId;
      const supplierQuery = payload.supplier ? cleanStr(payload.supplier) : '';
      let targetDebt = targetId ? ctx.myDebts.find((d) => d.id === targetId) : undefined;

      if (!targetDebt && supplierQuery) {
        const matches = ctx.myDebts.filter((d) => cleanStr(d.creditorName).includes(supplierQuery));
        if (matches.length === 1) {
          targetDebt = matches[0];
        } else if (matches.length > 1) {
          return {
            success: false,
            actionType,
            error: `Existem ${matches.length} contas a pagar para '${payload.supplier}'. Escolha qual editar:`,
            candidates: matches.slice(0, 6).map((d) => ({
              label: `${d.creditorName} • ${formatMZN(d.amount, ctx.currency)} (${d.description})`,
              action: {
                id: `pick-umydebt-${d.id}`,
                action: 'UPDATE_MY_DEBT',
                label: `Editar conta de ${d.creditorName}`,
                data: {
                  ...(command.data && typeof command.data === 'object' ? command.data : {}),
                  debt_id: d.id,
                  creditor_name: d.creditorName,
                },
              },
            })),
          };
        }
      }

      if (!targetDebt) {
        return { success: false, actionType, error: 'Conta a pagar não encontrada para edição.' };
      }

      const nextAmount =
        payload.amount !== undefined
          ? isReasonablePositiveNumber(payload.amount)
            ? Number(Number(payload.amount).toFixed(2))
            : NaN
          : targetDebt.amount;

      if (!Number.isFinite(nextAmount) || nextAmount <= 0) {
        return { success: false, actionType, error: 'Valor da conta inválido para atualização.' };
      }

      const nextDueDate = payload.dueDate ? sanitizeIsoDateInput(payload.dueDate) || targetDebt.dueDate : targetDebt.dueDate;
      const updatedDebt: MyDebt = {
        ...targetDebt,
        creditorName: payload.newName?.trim() || targetDebt.creditorName,
        amount: nextAmount,
        description: payload.newDescription?.trim() || payload.description?.trim() || targetDebt.description,
        phone: payload.phone !== undefined ? payload.phone.trim() : targetDebt.phone,
        dueDate: nextDueDate,
      };

      if (supabaseService.isReady()) {
        const saved = await supabaseService.upsertMyDebt(updatedDebt);
        if (!saved) {
          return { success: false, actionType, error: 'Erro ao atualizar a conta a pagar no banco de dados.' };
        }
      }
      ctx.setMyDebts((prev) => prev.map((d) => (d.id === targetDebt.id ? updatedDebt : d)));
      if (ctx.setHighlightedItemId) ctx.setHighlightedItemId(updatedDebt.id);

      return {
        success: true,
        actionType,
        message: `• **Conta a Pagar Atualizada!** ${updatedDebt.creditorName} • ${formatMZN(updatedDebt.amount, ctx.currency)}${updatedDebt.dueDate ? ` • Venc.: ${updatedDebt.dueDate}` : ''} [Abrir Contas a Pagar](tab:mydebts)`,
        data: updatedDebt,
        undo: {
          restoreMyDebts: [{ ...targetDebt }],
        },
      };
    }

    // ==========================================
    // UPDATE_STORE_SETTINGS
    // ==========================================
    case 'UPDATE_STORE_SETTINGS': {
      const currentPrefs: StorePrefsSnapshot = ctx.storePrefs || {
        storeName: 'Gestão de Negócio',
        currency: ctx.currency || 'MT (Meticais)',
        taxRate: 0,
      };

      const nextStoreName = payload.storeName?.trim() || payload.newName?.trim() || currentPrefs.storeName;
      const nextCurrency = payload.currency?.trim() || currentPrefs.currency;
      let nextTaxRate = currentPrefs.taxRate;

      if (payload.taxRate !== undefined && payload.taxRate !== '') {
        const parsedTax = Number(payload.taxRate);
        if (!Number.isFinite(parsedTax) || parsedTax < 0 || parsedTax > 100) {
          return { success: false, actionType, error: 'A taxa de IVA deve estar entre 0% e 100%.' };
        }
        nextTaxRate = Number(parsedTax.toFixed(2));
      }

      const nextPrefs: StorePrefsSnapshot = {
        storeName: nextStoreName.slice(0, 100),
        currency: nextCurrency.slice(0, 40),
        taxRate: nextTaxRate,
      };

      if (supabaseService.isReady()) {
        const saved = await supabaseService.saveSettings(nextPrefs);
        if (!saved) {
          return { success: false, actionType, error: 'Erro ao guardar configurações da loja no banco de dados.' };
        }
      }

      if (ctx.onUpdateStoreSettings) {
        await ctx.onUpdateStoreSettings(nextPrefs);
      }

      return {
        success: true,
        actionType,
        message: `• **Configurações Atualizadas!** Loja: ${nextPrefs.storeName} • Moeda: ${nextPrefs.currency} • IVA: ${nextPrefs.taxRate}% [Abrir Configurações](tab:settings)`,
        data: nextPrefs,
        undo: {
          restoreStoreSettings: { ...currentPrefs },
        },
      };
    }

    // ==========================================
    // DELETE_PRODUCT
    // ==========================================
    case 'DELETE_PRODUCT': {
      const productName = payload.productName?.trim();
      const targetId = payload.id || payload.productId;

      let targetProduct = ctx.products.find(
        (p) =>
          (targetId && p.id === targetId) ||
          (productName && (p.sku.toLowerCase() === productName.toLowerCase() || p.name.toLowerCase().trim() === productName.toLowerCase()))
      );

      if (!targetProduct && productName) {
        const matches = findMatchingProducts(ctx.products, productName, payload.color);
        if (matches.length === 1) targetProduct = matches[0];
        else if (matches.length > 1) {
          return {
            success: false,
            actionType,
            error: `Múltiplos produtos compatíveis com '${productName}'. Especifique qual apagar.`,
          };
        }
      }

      if (!targetProduct) {
        return { success: false, actionType, error: 'Produto não encontrado para remoção.' };
      }

      if (supabaseService.isReady()) {
        const deleted = await supabaseService.deleteProduct(targetProduct.id);
        if (!deleted) {
          return { success: false, actionType, error: 'Erro ao remover o produto do banco de dados.' };
        }
      }
      ctx.setProducts((prev) => prev.filter((p) => p.id !== targetProduct.id));

      return {
        success: true,
        actionType,
        message: `• **Produto Removido**: '${targetProduct.name}' foi excluído do estoque.`,
        undo: {
          restoreProducts: [{ ...targetProduct }],
        },
      };
    }

    // ==========================================
    // DELETE_TRANSACTION
    // ==========================================
    case 'DELETE_TRANSACTION': {
      const txId = payload.id;
      const desc = payload.description?.trim().toLowerCase();

      let targetTx = ctx.transactions.find(
        (t) => (txId && t.id === txId) || (desc && t.description.toLowerCase().trim() === desc)
      );

      if (!targetTx && desc) {
        const matches = ctx.transactions.filter((t) => t.description.toLowerCase().includes(desc));
        if (matches.length === 1) targetTx = matches[0];
        else if (matches.length > 1) {
          return {
            success: false,
            actionType,
            error: `Foram encontradas ${matches.length} transações correspondentes. Especifique melhor qual apagar.`,
          };
        }
      }

      if (!targetTx) {
        return { success: false, actionType, error: 'Transação não encontrada para exclusão.' };
      }

      if (supabaseService.isReady()) {
        const deleted = await supabaseService.deleteTransaction(targetTx.id);
        if (!deleted) {
          return { success: false, actionType, error: 'Erro ao excluir a transação do banco de dados.' };
        }
      }
      ctx.setTransactions((prev) => prev.filter((t) => t.id !== targetTx.id));

      return {
        success: true,
        actionType,
        message: `• **Transação Removida**: '${targetTx.description}' foi excluída.`,
        undo: {
          restoreTransactions: [{ ...targetTx }],
        },
      };
    }

    // ==========================================
    // DELETE_DEBT / DELETE_MY_DEBT
    // ==========================================
    case 'DELETE_DEBT': {
      const targetId = payload.debtId;
      const nameQ = payload.customer ? cleanStr(payload.customer) : '';
      let targetDebt = targetId ? ctx.debts.find((d) => d.id === targetId) : undefined;
      if (!targetDebt && nameQ) {
        const matches = ctx.debts.filter((d) => cleanStr(d.clientName).includes(nameQ));
        if (matches.length === 1) targetDebt = matches[0];
        else if (matches.length > 1) {
          return {
            success: false,
            actionType,
            error: `Existem ${matches.length} dívidas para '${payload.customer}'. Especifique qual apagar.`,
          };
        }
      }
      if (!targetDebt) {
        return { success: false, actionType, error: 'Dívida de cliente não encontrada para exclusão.' };
      }
      if (supabaseService.isReady()) {
        const deleted = await supabaseService.deleteDebt(targetDebt.id);
        if (!deleted) {
          return { success: false, actionType, error: 'Erro ao apagar dívida no banco de dados.' };
        }
      }
      ctx.setDebts((prev) => prev.filter((d) => d.id !== targetDebt.id));
      return {
        success: true,
        actionType,
        message: `• **Dívida Removida**: Registro de ${targetDebt.clientName} excluído.`,
        undo: {
          restoreDebts: [{ ...targetDebt }],
        },
      };
    }

    case 'DELETE_MY_DEBT': {
      const targetId = payload.debtId;
      const nameQ = payload.supplier ? cleanStr(payload.supplier) : '';
      let targetDebt = targetId ? ctx.myDebts.find((d) => d.id === targetId) : undefined;
      if (!targetDebt && nameQ) {
        const matches = ctx.myDebts.filter((d) => cleanStr(d.creditorName).includes(nameQ));
        if (matches.length === 1) targetDebt = matches[0];
        else if (matches.length > 1) {
          return {
            success: false,
            actionType,
            error: `Existem ${matches.length} contas a pagar para '${payload.supplier}'. Especifique qual apagar.`,
          };
        }
      }
      if (!targetDebt) {
        return { success: false, actionType, error: 'Conta a pagar não encontrada para exclusão.' };
      }
      if (supabaseService.isReady()) {
        const deleted = await supabaseService.deleteMyDebt(targetDebt.id);
        if (!deleted) {
          return { success: false, actionType, error: 'Erro ao apagar conta a pagar no banco de dados.' };
        }
      }
      ctx.setMyDebts((prev) => prev.filter((d) => d.id !== targetDebt.id));
      return {
        success: true,
        actionType,
        message: `• **Conta a Pagar Removida**: Registro de ${targetDebt.creditorName} excluído.`,
        undo: {
          restoreMyDebts: [{ ...targetDebt }],
        },
      };
    }

    default: {
      return {
        success: false,
        actionType,
        error: `Ação '${actionType || 'DESCONHECIDA'}' não reconhecida pelo Action Engine.`,
      };
    }
  }
}

/**
 * Executes a batch of actions sequentially using mutable up-to-date working arrays
 * so later actions in the same batch see changes made by earlier actions (e.g. register product then sell it).
 */
export async function executeActionBatch(
  commands: ActionCommand[],
  ctx: ExecutionContext,
  onProgress?: (progress: ActionBatchProgress) => void
): Promise<ActionResult[]> {
  let workingProducts = [...ctx.products];
  let workingTransactions = [...ctx.transactions];
  let workingDebts = [...ctx.debts];
  let workingMyDebts = [...ctx.myDebts];

  const applyUpdater = <T>(
    current: T[],
    updater: React.SetStateAction<T[]>,
    setter: React.Dispatch<React.SetStateAction<T[]>>
  ): T[] => {
    const next = typeof updater === 'function' ? (updater as (prev: T[]) => T[])(current) : updater;
    setter(updater);
    return next;
  };

  const results: ActionResult[] = [];
  for (let i = 0; i < commands.length; i++) {
    const cmd = commands[i];
    const actionId = typeof cmd.id === 'string' ? cmd.id : undefined;
    onProgress?.({ index: i, total: commands.length, actionId, phase: 'start' });

    const batchCtx: ExecutionContext = {
      ...ctx,
      products: workingProducts,
      transactions: workingTransactions,
      debts: workingDebts,
      myDebts: workingMyDebts,
      setProducts: (u) => {
        workingProducts = applyUpdater(workingProducts, u, ctx.setProducts);
      },
      setTransactions: (u) => {
        workingTransactions = applyUpdater(workingTransactions, u, ctx.setTransactions);
      },
      setDebts: (u) => {
        workingDebts = applyUpdater(workingDebts, u, ctx.setDebts);
      },
      setMyDebts: (u) => {
        workingMyDebts = applyUpdater(workingMyDebts, u, ctx.setMyDebts);
      },
    };
    const res = await executeAction(cmd, batchCtx);
    results.push(res);
    onProgress?.({ index: i, total: commands.length, actionId, phase: 'done', result: res });
  }
  return results;
}

/**
 * Merges undo payloads from sequential batch execution while preserving earliest pre-batch snapshots
 * and skipping intermediate snapshots of records created inside the same batch.
 */
export function mergeUndoPayloads(undos: Array<ActionUndoPayload | undefined>): ActionUndoPayload | undefined {
  const createdProductIds = new Set<string>();
  const createdTxIds = new Set<string>();
  const createdDebtIds = new Set<string>();
  const createdMyDebtIds = new Set<string>();

  const restoreProductMap = new Map<string, Product>();
  const restoreTxMap = new Map<string, Transaction>();
  const restoreDebtMap = new Map<string, Debt>();
  const restoreMyDebtMap = new Map<string, MyDebt>();

  let restoreStoreSettings: StorePrefsSnapshot | undefined;

  for (const u of undos) {
    if (!u) continue;
    if (u.restoreStoreSettings && !restoreStoreSettings) {
      restoreStoreSettings = { ...u.restoreStoreSettings };
    }

    for (const p of u.restoreProducts || []) {
      if (!createdProductIds.has(p.id) && !restoreProductMap.has(p.id)) {
        restoreProductMap.set(p.id, { ...p });
      }
    }
    for (const id of u.deleteProductIds || []) {
      createdProductIds.add(id);
    }

    for (const t of u.restoreTransactions || []) {
      if (!createdTxIds.has(t.id) && !restoreTxMap.has(t.id)) {
        restoreTxMap.set(t.id, { ...t });
      }
    }
    for (const id of u.deleteTransactionIds || []) {
      createdTxIds.add(id);
    }

    for (const d of u.restoreDebts || []) {
      if (!createdDebtIds.has(d.id) && !restoreDebtMap.has(d.id)) {
        restoreDebtMap.set(d.id, { ...d });
      }
    }
    for (const id of u.deleteDebtIds || []) {
      createdDebtIds.add(id);
    }

    for (const md of u.restoreMyDebts || []) {
      if (!createdMyDebtIds.has(md.id) && !restoreMyDebtMap.has(md.id)) {
        restoreMyDebtMap.set(md.id, { ...md });
      }
    }
    for (const id of u.deleteMyDebtIds || []) {
      createdMyDebtIds.add(id);
    }
  }

  const merged: ActionUndoPayload = {
    restoreProducts: Array.from(restoreProductMap.values()),
    deleteProductIds: Array.from(createdProductIds),
    restoreTransactions: Array.from(restoreTxMap.values()),
    deleteTransactionIds: Array.from(createdTxIds),
    restoreDebts: Array.from(restoreDebtMap.values()),
    deleteDebtIds: Array.from(createdDebtIds),
    restoreMyDebts: Array.from(restoreMyDebtMap.values()),
    deleteMyDebtIds: Array.from(createdMyDebtIds),
    restoreStoreSettings,
  };

  const hasAny =
    (merged.restoreProducts?.length || 0) > 0 ||
    (merged.deleteProductIds?.length || 0) > 0 ||
    (merged.restoreTransactions?.length || 0) > 0 ||
    (merged.deleteTransactionIds?.length || 0) > 0 ||
    (merged.restoreDebts?.length || 0) > 0 ||
    (merged.deleteDebtIds?.length || 0) > 0 ||
    (merged.restoreMyDebts?.length || 0) > 0 ||
    (merged.deleteMyDebtIds?.length || 0) > 0 ||
    Boolean(merged.restoreStoreSettings);

  return hasAny ? merged : undefined;
}

/**
 * Reverts previously executed actions in FK-safe order (restore parent entities first,
 * delete child transactions before deleting newly created parent products).
 */
export async function revertActionUndo(
  undo: ActionUndoPayload,
  ctx: ExecutionContext
): Promise<{ success: boolean; message: string }> {
  if (!ctx.user && supabaseService.isReady()) {
    return {
      success: false,
      message: 'Usuário não autenticado. Faça login para reverter alterações no banco de dados.',
    };
  }

  let succeededOps = 0;
  let failedOps = 0;
  const dbReady = supabaseService.isReady();

  // 1. Restore products first (transactions may reference product_id)
  const restoredProducts: Product[] = [];
  for (const prod of undo.restoreProducts || []) {
    if (dbReady) {
      const ok = await supabaseService.upsertProduct(prod);
      if (!ok) {
        failedOps++;
        continue;
      }
    }
    restoredProducts.push(prod);
    succeededOps++;
  }
  if (restoredProducts.length > 0) {
    ctx.setProducts((prev) => {
      let next = [...prev];
      for (const p of restoredProducts) {
        const exists = next.some((item) => item.id === p.id);
        next = exists ? next.map((item) => (item.id === p.id ? p : item)) : [p, ...next];
      }
      return next;
    });
  }

  // 2. Restore transactions
  const restoredTxs: Transaction[] = [];
  for (const tx of undo.restoreTransactions || []) {
    if (dbReady) {
      const ok = await supabaseService.upsertTransaction(tx);
      if (!ok) {
        failedOps++;
        continue;
      }
    }
    restoredTxs.push(tx);
    succeededOps++;
  }
  if (restoredTxs.length > 0) {
    ctx.setTransactions((prev) => {
      let next = [...prev];
      for (const t of restoredTxs) {
        const exists = next.some((item) => item.id === t.id);
        next = exists ? next.map((item) => (item.id === t.id ? t : item)) : [t, ...next];
      }
      return next;
    });
  }

  // 3. Restore client debts
  const restoredDebts: Debt[] = [];
  for (const debt of undo.restoreDebts || []) {
    if (dbReady) {
      const ok = await supabaseService.upsertDebt(debt);
      if (!ok) {
        failedOps++;
        continue;
      }
    }
    restoredDebts.push(debt);
    succeededOps++;
  }
  if (restoredDebts.length > 0) {
    ctx.setDebts((prev) => {
      let next = [...prev];
      for (const d of restoredDebts) {
        const exists = next.some((item) => item.id === d.id);
        next = exists ? next.map((item) => (item.id === d.id ? d : item)) : [d, ...next];
      }
      return next;
    });
  }

  // 4. Restore supplier debts
  const restoredMyDebts: MyDebt[] = [];
  for (const md of undo.restoreMyDebts || []) {
    if (dbReady) {
      const ok = await supabaseService.upsertMyDebt(md);
      if (!ok) {
        failedOps++;
        continue;
      }
    }
    restoredMyDebts.push(md);
    succeededOps++;
  }
  if (restoredMyDebts.length > 0) {
    ctx.setMyDebts((prev) => {
      let next = [...prev];
      for (const d of restoredMyDebts) {
        const exists = next.some((item) => item.id === d.id);
        next = exists ? next.map((item) => (item.id === d.id ? d : item)) : [d, ...next];
      }
      return next;
    });
  }

  // 5. Delete newly created transactions before products
  const deletedTxIds: string[] = [];
  for (const id of undo.deleteTransactionIds || []) {
    if (dbReady) {
      const ok = await supabaseService.deleteTransaction(id);
      if (!ok) {
        failedOps++;
        continue;
      }
    }
    deletedTxIds.push(id);
    succeededOps++;
  }
  if (deletedTxIds.length > 0) {
    const idSet = new Set(deletedTxIds);
    ctx.setTransactions((prev) => prev.filter((t) => !idSet.has(t.id)));
  }

  // 6. Delete newly created debts
  const deletedDebtIds: string[] = [];
  for (const id of undo.deleteDebtIds || []) {
    if (dbReady) {
      const ok = await supabaseService.deleteDebt(id);
      if (!ok) {
        failedOps++;
        continue;
      }
    }
    deletedDebtIds.push(id);
    succeededOps++;
  }
  if (deletedDebtIds.length > 0) {
    const idSet = new Set(deletedDebtIds);
    ctx.setDebts((prev) => prev.filter((d) => !idSet.has(d.id)));
  }

  // 7. Delete newly created supplier debts
  const deletedMyDebtIds: string[] = [];
  for (const id of undo.deleteMyDebtIds || []) {
    if (dbReady) {
      const ok = await supabaseService.deleteMyDebt(id);
      if (!ok) {
        failedOps++;
        continue;
      }
    }
    deletedMyDebtIds.push(id);
    succeededOps++;
  }
  if (deletedMyDebtIds.length > 0) {
    const idSet = new Set(deletedMyDebtIds);
    ctx.setMyDebts((prev) => prev.filter((d) => !idSet.has(d.id)));
  }

  // 8. Delete newly created products last
  const deletedProdIds: string[] = [];
  for (const id of undo.deleteProductIds || []) {
    if (dbReady) {
      const ok = await supabaseService.deleteProduct(id);
      if (!ok) {
        failedOps++;
        continue;
      }
    }
    deletedProdIds.push(id);
    succeededOps++;
  }
  if (deletedProdIds.length > 0) {
    const idSet = new Set(deletedProdIds);
    ctx.setProducts((prev) => prev.filter((p) => !idSet.has(p.id)));
  }

  // 9. Restore store settings snapshot if modified
  if (undo.restoreStoreSettings) {
    let settingsRestored = true;
    if (dbReady) {
      settingsRestored = await supabaseService.saveSettings(undo.restoreStoreSettings);
    }
    if (settingsRestored) {
      if (ctx.onUpdateStoreSettings) {
        await ctx.onUpdateStoreSettings(undo.restoreStoreSettings);
      }
      succeededOps++;
    } else {
      failedOps++;
    }
  }

  if (failedOps > 0 && succeededOps === 0) {
    return {
      success: false,
      message: 'Não foi possível reverter as alterações no banco de dados. Tente novamente.',
    };
  }

  if (failedOps > 0) {
    return {
      success: true,
      message: `Reversão parcial concluída (${succeededOps} revertidas, ${failedOps} falharam). Verifique o saldo e o estoque.`,
    };
  }

  return {
    success: true,
    message: '• **Alteração Desfeita!** Todos os dados afetados foram restaurados ao estado anterior.',
  };
}

