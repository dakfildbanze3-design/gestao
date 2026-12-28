'use client';

import React, { useState, useEffect } from 'react';
import { Product } from '@/types/business';
import { formatMZN, getCurrencySymbol } from '@/lib/utils';
import { ShoppingCart, X } from 'lucide-react';

interface QuickSaleModalProps {
  products: Product[];
  currency?: string;
  taxRate?: number;
  isOpen: boolean;
  onClose: () => void;
  onConfirmSale: (
    productId: string,
    quantity: number,
    paymentMethod: string,
    category?: string,
    date?: string,
    customUnitPrice?: number,
    includeTax?: boolean
  ) => void;
  initialProductId?: string;
}

export const QuickSaleModal: React.FC<QuickSaleModalProps> = ({
  products,
  currency,
  taxRate = 0,
  isOpen,
  onClose,
  onConfirmSale,
  initialProductId,
}) => {
  const currencySymbol = getCurrencySymbol(currency);
  const availableProducts = products.filter((p) => p.quantity > 0);
  const initialProduct = initialProductId
    ? products.find((p) => p.id === initialProductId)
    : availableProducts[0] || products[0];

  const [productName, setProductName] = useState<string>(initialProduct?.name || '');
  const [selectedProductId, setSelectedProductId] = useState<string>(initialProduct?.id || '');
  const [quantity, setQuantity] = useState<number>(1);
  const [paymentMethod, setPaymentMethod] = useState<string>('M-Pesa');
  const [category, setCategory] = useState<string>(initialProduct?.category || 'Venda de Produtos');
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [customPrice, setCustomPrice] = useState<number | ''>('');
  const [includeTax, setIncludeTax] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    const avail = products.filter((p) => p.quantity > 0);
    const target = initialProductId
      ? products.find((p) => p.id === initialProductId)
      : avail[0] || products[0];
    setSelectedProductId(target?.id || '');
    setProductName(target?.name || '');
    setCategory(target?.category || 'Venda de Produtos');
    setCustomPrice('');
    setQuantity(1);
    setIncludeTax(false);
    setDate(new Date().toISOString().slice(0, 10));
  }, [isOpen, initialProductId, products]);

  if (!isOpen) return null;

  const selectedProduct = products.find(
    (p) => p.id === selectedProductId || p.name.toLowerCase().trim() === productName.toLowerCase().trim()
  );

  const unitPrice = customPrice !== '' ? Number(customPrice) : (selectedProduct ? selectedProduct.salePrice : 0);
  const subtotal = unitPrice * quantity;
  const totalAmount = includeTax && taxRate > 0 ? Number((subtotal * (1 + taxRate / 100)).toFixed(2)) : subtotal;
  const isStockEnough = selectedProduct ? selectedProduct.quantity >= quantity : true;

  const handleProductTextChange = (text: string) => {
    setProductName(text);
    const found = products.find((p) => p.name.toLowerCase().trim() === text.toLowerCase().trim());
    if (found) {
      setSelectedProductId(found.id);
      if (found.category) setCategory(found.category);
      setCustomPrice('');
    } else {
      setSelectedProductId('');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!productName.trim() || quantity <= 0 || !isStockEnough || totalAmount <= 0) return;

    onConfirmSale(
      selectedProduct ? selectedProduct.id : productName.trim(),
      quantity,
      paymentMethod,
      category || (selectedProduct ? selectedProduct.category : 'Venda de Produtos'),
      date,
      customPrice !== '' ? Number(customPrice) : undefined,
      includeTax && taxRate > 0
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 z-50 modal-backdrop-enter"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 p-4 rounded-xl max-w-sm w-full flex flex-col gap-3 max-h-[90dvh] overflow-y-auto overscroll-contain shadow-2xl modal-surface-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-2 border-b border-gray-100 dark:border-zinc-700">
          <div className="flex items-center gap-2">
            <div className="bg-blue-600 text-white p-1.5 rounded-lg">
              <ShoppingCart className="w-5 h-5" />
            </div>
            <h3 className="text-base font-black text-gray-900 dark:text-white">
              Registrar Venda Rápida
            </h3>
          </div>
          <button
            onClick={onClose}
            className="border border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300 p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-zinc-700 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div>
            <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
              Nome do Produto (Escreva ou Escolha)
            </label>
            <input
              type="text"
              list="quick-sale-products-list"
              value={productName}
              onChange={(e) => handleProductTextChange(e.target.value)}
              placeholder="Escreva o nome do produto..."
              className="w-full bg-gray-50 dark:bg-zinc-900 text-gray-900 dark:text-white text-sm font-bold p-2.5 rounded-lg border border-gray-200 dark:border-zinc-700 focus:outline-none focus:ring-1 focus:ring-blue-600"
              required
            />
            <datalist id="quick-sale-products-list">
              {products.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.name} ({p.quantity} em estoque - {formatMZN(p.salePrice, currency)})
                </option>
              ))}
            </datalist>
          </div>

          {selectedProduct ? (
            <div className="border border-gray-200 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-750 p-2.5 rounded-lg flex items-center justify-between text-xs font-semibold text-gray-700 dark:text-gray-300">
              <span>Estoque: <strong className="text-blue-600 dark:text-blue-400">{selectedProduct.quantity} {selectedProduct.unit}</strong></span>
              <span>Preço un: <strong className="text-gray-900 dark:text-white">{formatMZN(selectedProduct.salePrice, currency)}</strong></span>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                Preço Unitário ({currencySymbol})
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={customPrice}
                onChange={(e) => setCustomPrice(e.target.value === '' ? '' : Number(e.target.value))}
                placeholder="Ex: 50"
                className="w-full bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 text-gray-900 dark:text-white text-sm font-bold p-2 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
                required
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                Quantidade
              </label>
              <input
                type="number"
                min="1"
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                className="w-full bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 text-gray-900 dark:text-white text-sm font-bold p-2 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                Forma de Pagamento
              </label>
              <input
                type="text"
                list="quick-sale-payment-methods"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                placeholder="Ex: M-Pesa, Dinheiro"
                className="w-full bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 text-gray-900 dark:text-white text-sm font-bold p-2 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
                required
              />
              <datalist id="quick-sale-payment-methods">
                <option value="M-Pesa" />
                <option value="e-Mola" />
                <option value="mKesh" />
                <option value="Dinheiro" />
                <option value="POS / Cartão" />
                <option value="Transferência Bancária" />
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                Categoria da Venda
              </label>
              <input
                type="text"
                list="quick-sale-categories"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Ex: Venda de Produtos"
                className="w-full bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 text-gray-900 dark:text-white text-sm font-bold p-2 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
                required
              />
              <datalist id="quick-sale-categories">
                <option value="Venda de Produtos" />
                <option value="Alimentação & Bebidas" />
                <option value="Vestuário & Calçados" />
                <option value="Eletrônicos & Acessórios" />
                <option value="Serviços" />
                <option value="Geral" />
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                Data do Registro
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 text-gray-900 dark:text-white text-sm font-bold p-2 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
                required
              />
            </div>
          </div>

          {taxRate > 0 && (
            <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 dark:text-gray-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includeTax}
                onChange={(e) => setIncludeTax(e.target.checked)}
                className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
              />
              <span>Incluir IVA ({taxRate}%) sobre o total</span>
            </label>
          )}

          {!isStockEnough && (
            <p className="text-xs font-bold text-rose-600 dark:text-rose-400">
              Quantidade solicitada excede o estoque disponível ({selectedProduct?.quantity}).
            </p>
          )}

          <div className="bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 p-3 rounded-lg flex items-center justify-between mt-1">
            <span className="text-xs font-bold text-blue-900 dark:text-blue-300">Total a Pagar:</span>
            <span className="text-base font-black text-blue-700 dark:text-blue-400">{formatMZN(totalAmount, currency)}</span>
          </div>

          <div className="flex items-center gap-2 mt-2 pt-2 border-t border-gray-100 dark:border-zinc-700">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-gray-100 dark:bg-zinc-700 hover:bg-gray-200 dark:hover:bg-zinc-600 text-gray-700 dark:text-gray-300 font-bold py-2 px-3 rounded-lg text-sm transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={totalAmount <= 0 || !isStockEnough}
              className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold py-2 px-3 rounded-lg text-sm transition-colors shadow-sm flex items-center justify-center"
            >
              <span>Concluir Venda</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
