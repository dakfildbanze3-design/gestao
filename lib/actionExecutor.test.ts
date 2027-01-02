import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Dispatch, SetStateAction } from 'react';
import {
  executeAction,
  executeActionBatch,
  revertActionUndo,
  type ExecutionContext,
} from './actionExecutor';
import { supabaseService } from './supabaseService';
import type { Debt, MyDebt, Product, StorePrefsSnapshot, Transaction } from '@/types/business';

function makeSetter<T>(get: () => T, set: (next: T) => void): Dispatch<SetStateAction<T>> {
  return (updater) => {
    const current = get();
    const next = typeof updater === 'function' ? (updater as (prev: T) => T)(current) : updater;
    set(next);
  };
}

function createHarness(initial?: {
  products?: Product[];
  transactions?: Transaction[];
  debts?: Debt[];
  myDebts?: MyDebt[];
  storePrefs?: StorePrefsSnapshot;
}) {
  let products: Product[] = initial?.products ? [...initial.products] : [];
  let transactions: Transaction[] = initial?.transactions ? [...initial.transactions] : [];
  let debts: Debt[] = initial?.debts ? [...initial.debts] : [];
  let myDebts: MyDebt[] = initial?.myDebts ? [...initial.myDebts] : [];
  let storePrefs: StorePrefsSnapshot = initial?.storePrefs
    ? { ...initial.storePrefs }
    : { storeName: 'Loja Teste', currency: 'MT (Meticais)', taxRate: 16 };

  const ctx: ExecutionContext = {
    user: null,
    currency: storePrefs.currency,
    get storePrefs() {
      return storePrefs;
    },
    onUpdateStoreSettings: (next) => {
      storePrefs = { ...next };
      return true;
    },
    get products() {
      return products;
    },
    setProducts: makeSetter(
      () => products,
      (v) => {
        products = v;
      }
    ),
    get transactions() {
      return transactions;
    },
    setTransactions: makeSetter(
      () => transactions,
      (v) => {
        transactions = v;
      }
    ),
    get debts() {
      return debts;
    },
    setDebts: makeSetter(
      () => debts,
      (v) => {
        debts = v;
      }
    ),
    get myDebts() {
      return myDebts;
    },
    setMyDebts: makeSetter(
      () => myDebts,
      (v) => {
        myDebts = v;
      }
    ),
    autoNavigate: false,
  };

  return {
    ctx,
    getProducts: () => products,
    getTransactions: () => transactions,
    getDebts: () => debts,
    getMyDebts: () => myDebts,
    getStorePrefs: () => storePrefs,
  };
}

describe('actionExecutor', () => {
  const originalIsReady = supabaseService.isReady;

  beforeEach(() => {
    supabaseService.isReady = () => false;
  });

  afterEach(() => {
    supabaseService.isReady = originalIsReady;
  });

  it('REGISTER_SALE updates stock, adds transaction, and reverts cleanly via undo', async () => {
    const h = createHarness({
      products: [
        {
          id: 'prod-1',
          sku: 'SKU-001',
          name: 'Sumo Natural',
          category: 'Bebidas',
          quantity: 10,
          minQuantity: 2,
          purchasePrice: 40,
          salePrice: 75,
          unit: 'un',
        },
      ],
    });

    const res = await executeAction(
      {
        action: 'REGISTER_SALE',
        data: { product_name: 'Sumo Natural', quantity: 3, payment_method: 'M-Pesa' },
      },
      h.ctx
    );

    assert.equal(res.success, true);
    assert.equal(h.getProducts()[0].quantity, 7);
    assert.equal(h.getTransactions().length, 1);
    assert.equal(h.getTransactions()[0].amount, 225);
    assert.ok(res.undo);

    const undoRes = await revertActionUndo(res.undo!, h.ctx);
    assert.equal(undoRes.success, true);
    assert.equal(h.getProducts()[0].quantity, 10);
    assert.equal(h.getTransactions().length, 0);
  });

  it('REGISTER_SALE supports split payments and rejects unsafe inputs', async () => {
    const h = createHarness({
      products: [
        {
          id: 'prod-2',
          sku: 'SKU-002',
          name: 'Arroz 25kg',
          category: 'Mercearia',
          quantity: 5,
          minQuantity: 1,
          purchasePrice: 900,
          salePrice: 1200,
          unit: 'saco',
        },
      ],
    });

    const xss = await executeAction(
      {
        action: 'REGISTER_PRODUCT',
        data: { name: '<script>alert(1)</script>', sale_price: 100 },
      },
      h.ctx
    );
    assert.equal(xss.success, false);

    const tooBig = await executeAction(
      {
        action: 'REGISTER_EXPENSE',
        data: { amount: 999_999_999_999, description: 'Teste absurdo' },
      },
      h.ctx
    );
    assert.equal(tooBig.success, false);

    const splitRes = await executeAction(
      {
        action: 'REGISTER_SALE',
        data: {
          product_name: 'Arroz 25kg',
          quantity: 1,
          split_payments: [
            { method: 'M-Pesa', amount: 700 },
            { method: 'Numerário', amount: 500 },
          ],
        },
      },
      h.ctx
    );

    assert.equal(splitRes.success, true);
    assert.equal(h.getTransactions().length, 2);
    assert.equal(h.getProducts()[0].quantity, 4);
  });

  it('PAY_DEBT handles partial and full settlement and UPDATE_DEBT edits & reverts', async () => {
    const h = createHarness({
      debts: [
        {
          id: 'debt-1',
          clientName: 'Carlos M.',
          amount: 1000,
          description: 'Compra a prazo',
          date: '2026-05-01',
          status: 'pending',
        },
      ],
    });

    const editRes = await executeAction(
      {
        action: 'UPDATE_DEBT',
        data: { client_name: 'Carlos', amount: 1200, due_date: '2026-05-30' },
      },
      h.ctx
    );
    assert.equal(editRes.success, true);
    assert.equal(h.getDebts()[0].amount, 1200);
    assert.equal(h.getDebts()[0].dueDate, '2026-05-30');

    const partialPay = await executeAction(
      {
        action: 'PAY_DEBT',
        data: { client_name: 'Carlos', amount: 400, payment_method: 'e-Mola' },
      },
      h.ctx
    );
    assert.equal(partialPay.success, true);
    assert.equal(h.getDebts()[0].status, 'pending');
    assert.equal(h.getDebts()[0].amount, 800);
    assert.equal(h.getTransactions().length, 1);

    const fullPay = await executeAction(
      {
        action: 'PAY_DEBT',
        data: { client_name: 'Carlos' },
      },
      h.ctx
    );
    assert.equal(fullPay.success, true);
    assert.equal(h.getDebts()[0].status, 'paid');
    assert.equal(h.getTransactions().length, 2);

    const undoEdit = await revertActionUndo(editRes.undo!, h.ctx);
    assert.equal(undoEdit.success, true);
    assert.equal(h.getDebts()[0].amount, 1000);
    assert.equal(h.getDebts()[0].status, 'pending');
  });

  it('UPDATE_STORE_SETTINGS validates IVA range, updates prefs, and supports undo', async () => {
    const h = createHarness();

    const invalid = await executeAction(
      {
        action: 'UPDATE_STORE_SETTINGS',
        data: { tax_rate: 150 },
      },
      h.ctx
    );
    assert.equal(invalid.success, false);

    const valid = await executeAction(
      {
        action: 'UPDATE_STORE_SETTINGS',
        data: { store_name: 'Mercado Central', currency: 'USD ($)', tax_rate: 12.5 },
      },
      h.ctx
    );
    assert.equal(valid.success, true);
    assert.deepEqual(h.getStorePrefs(), {
      storeName: 'Mercado Central',
      currency: 'USD ($)',
      taxRate: 12.5,
    });

    const undone = await revertActionUndo(valid.undo!, h.ctx);
    assert.equal(undone.success, true);
    assert.deepEqual(h.getStorePrefs(), {
      storeName: 'Loja Teste',
      currency: 'MT (Meticais)',
      taxRate: 16,
    });
  });

  it('executeActionBatch runs sequentially across newly added products', async () => {
    const h = createHarness();
    const results = await executeActionBatch(
      [
        {
          action: 'REGISTER_PRODUCT',
          data: { product_name: 'Café 250g', quantity: 5, sale_price: 250, purchase_price: 150 },
        },
        {
          action: 'REGISTER_SALE',
          data: { product_name: 'Café 250g', quantity: 2 },
        },
      ],
      h.ctx
    );

    assert.equal(results.length, 2);
    assert.equal(results[0].success, true);
    assert.equal(results[1].success, true);
    assert.equal(h.getProducts()[0].quantity, 3);
    assert.equal(h.getTransactions().length, 2); // initial stock purchase + sale
  });
});
