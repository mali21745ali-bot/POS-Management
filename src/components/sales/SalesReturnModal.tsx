import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, RotateCcw, Search, X } from 'lucide-react';
import type { SaleRecord, SalesReturnRecord } from '../../types/sale';
import {
  formatPKR,
  formatQuantity,
  formatSaleDate,
  formatSaleTime,
  roundCurrency,
} from '../../utils/storage';
import { formatConvertedEquivalence, getUnitDefinition, roundStockQuantity } from '../../utils/units';

interface SalesReturnModalProps {
  isOpen: boolean;
  sales: SaleRecord[];
  returnsHistory: SalesReturnRecord[];
  onClose: () => void;
  onProcessReturn: (params: {
    saleId: string;
    lines: { itemIndex: number; returnQuantity: number }[];
  }) => Promise<SalesReturnRecord>;
}

export function SalesReturnModal({
  isOpen,
  sales,
  returnsHistory,
  onClose,
  onProcessReturn,
}: SalesReturnModalProps) {
  const [activeTab, setActiveTab] = useState<'process' | 'history'>('process');
  const [billQuery, setBillQuery] = useState('');
  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null);
  const [returnInputs, setReturnInputs] = useState<Record<number, string>>({});
  const [searchError, setSearchError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setSearchError(null);
    setSubmitError(null);
    setSuccessMessage(null);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const selectedSale = sales.find((s) => s.id === selectedSaleId) ?? null;

  const handleFindBill = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchError(null);
    setSubmitError(null);
    setSuccessMessage(null);

    const normalized = billQuery.trim().toLowerCase();
    if (!normalized) {
      setSearchError('Enter a Bill Number (e.g., INV-0001).');
      return;
    }

    const found = sales.find((s) => s.billNumber.trim().toLowerCase() === normalized);
    if (!found) {
      setSelectedSaleId(null);
      setSearchError(`No sale found with Bill Number "${billQuery.trim()}".`);
      return;
    }

    if (found.status === 'Cancelled') {
      setSelectedSaleId(null);
      setSearchError(`Sale "${found.billNumber}" was cancelled and has no items to return.`);
      return;
    }

    setSelectedSaleId(found.id);
    setReturnInputs({});
  };

  const calculateReturnPreview = () => {
    if (!selectedSale) return { lines: [], totalAmount: 0, hasValidationError: false };
    let totalAmount = 0;
    const lines: { itemIndex: number; returnQuantity: number }[] = [];
    let hasValidationError = false;

    selectedSale.items.forEach((item, idx) => {
      const raw = (returnInputs[idx] ?? '').trim();
      if (!raw) return;
      const num = Number(raw);
      const remaining = roundStockQuantity(item.stockQuantity - (item.returnedQuantity ?? 0));
      if (!Number.isFinite(num) || num <= 0 || num > remaining + 1e-6) {
        hasValidationError = true;
        return;
      }
      const lineAmount =
        Math.abs(num - item.stockQuantity) < 1e-6 && (item.returnedQuantity ?? 0) === 0
          ? item.totalPrice
          : roundCurrency(num * item.unitPrice);
      totalAmount = roundCurrency(totalAmount + lineAmount);
      lines.push({ itemIndex: idx, returnQuantity: num });
    });

    return { lines, totalAmount, hasValidationError };
  };

  const preview = calculateReturnPreview();

  const handleSubmitReturn = async () => {
    if (!selectedSale || isSubmitting) return;
    setSubmitError(null);
    setSuccessMessage(null);

    if (preview.hasValidationError) {
      setSubmitError('One or more return quantities exceed the remaining sold quantity or are invalid.');
      return;
    }
    if (preview.lines.length === 0) {
      setSubmitError('Enter a return quantity or weight for at least one item.');
      return;
    }

    setIsSubmitting(true);
    try {
      const record = await onProcessReturn({
        saleId: selectedSale.id,
        lines: preview.lines,
      });
      setReturnInputs({});
      setSuccessMessage(
        `Return saved for ${record.billNumber}. Refund Amount: ${formatPKR(record.totalReturnAmount)}. Stock restored.`,
      );
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to process sales return.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sales-return-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-4">
            <h2 id="sales-return-title" className="text-lg font-semibold text-[#0F294A]">
              Sales Return
            </h2>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => setActiveTab('process')}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  activeTab === 'process' ? 'bg-[#0F294A] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Process Return
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  activeTab === 'history' ? 'bg-[#0F294A] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Return History ({returnsHistory.length})
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close Sales Return"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === 'process' ? (
            <div className="space-y-5">
              {/* Bill Search */}
              <form onSubmit={handleFindBill} className="flex flex-col gap-2.5 sm:flex-row">
                <div className="relative flex-1">
                  <label htmlFor="return-bill-search" className="sr-only">
                    Search original sale by Bill Number
                  </label>
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="return-bill-search"
                    type="text"
                    value={billQuery}
                    onChange={(e) => setBillQuery(e.target.value)}
                    placeholder="Enter Bill Number (e.g., INV-0001)..."
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-4 pl-10 font-mono text-sm text-slate-900 placeholder:font-sans focus:border-[#0F294A] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[#0F294A] px-5 py-2 text-sm font-semibold text-white hover:bg-[#173A67] whitespace-nowrap"
                >
                  Find Sale
                </button>
              </form>

              {searchError && (
                <p className="flex items-center gap-1.5 text-xs font-medium text-red-600">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{searchError}</span>
                </p>
              )}

              {successMessage && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                  <span>{successMessage}</span>
                </div>
              )}

              {selectedSale && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
                    <div className="space-y-0.5">
                      <p className="font-mono text-sm font-bold text-[#0F294A]">{selectedSale.billNumber}</p>
                      <p className="text-slate-600">
                        {formatSaleDate(selectedSale.createdAt)} · {formatSaleTime(selectedSale.createdAt)} ·{' '}
                        {selectedSale.customerName || 'Walk-in Customer'}
                      </p>
                    </div>
                    <span className="font-semibold text-slate-800">Status: {selectedSale.status}</span>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full min-w-[600px] text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Item</th>
                          <th className="px-4 py-3 text-right font-semibold">Sold</th>
                          <th className="px-4 py-3 text-right font-semibold">Remaining</th>
                          <th className="px-4 py-3 text-right font-semibold">Unit Price</th>
                          <th className="px-4 py-3 text-right font-semibold">Return Qty (Base Unit)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {selectedSale.items.map((item, idx) => {
                          const alreadyReturned = item.returnedQuantity ?? 0;
                          const remaining = Math.max(0, roundStockQuantity(item.stockQuantity - alreadyReturned));
                          const stockUnit = item.itemUnitType ?? (item.unitMode === 'gram' ? 'kg' : item.unitMode);
                          const unitLabel = getUnitDefinition(stockUnit).shortLabel;
                          const soldLabel = formatConvertedEquivalence(
                            item.soldQuantity ?? item.stockQuantity,
                            item.unitMode,
                            item.stockQuantity,
                            stockUnit,
                          );
                          const rawInput = returnInputs[idx] ?? '';
                          const numInput = Number(rawInput);
                          const isInvalid =
                            rawInput.trim() !== '' &&
                            (!Number.isFinite(numInput) || numInput <= 0 || numInput > remaining + 1e-6);

                          return (
                            <tr key={`${item.itemId}_${idx}`}>
                              <td className="px-4 py-3 font-semibold text-slate-900">{item.itemName}</td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                                {soldLabel}
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                                {formatQuantity(remaining)} {unitLabel}
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                                {formatPKR(item.unitPrice)}/{unitLabel}
                              </td>
                              <td className="px-4 py-3 text-right">
                                <input
                                  type="number"
                                  min="0"
                                  max={remaining}
                                  step={stockUnit === 'piece' || stockUnit === 'pack' || stockUnit === 'box' || stockUnit === 'bottle' ? '1' : 'any'}
                                  disabled={remaining <= 0}
                                  value={rawInput}
                                  onChange={(e) => {
                                    setReturnInputs((prev) => ({ ...prev, [idx]: e.target.value }));
                                    setSubmitError(null);
                                  }}
                                  placeholder={remaining <= 0 ? 'Returned' : `Max ${formatQuantity(remaining)} ${unitLabel}`}
                                  className={`w-28 rounded-lg border px-2.5 py-1.5 text-right font-mono text-xs tabular-nums focus:outline-none ${
                                    isInvalid
                                      ? 'border-red-500 bg-red-50 text-red-700'
                                      : 'border-slate-300 bg-white text-slate-900 focus:border-[#0F294A]'
                                  }`}
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {submitError && (
                    <p className="flex items-center gap-1.5 text-xs font-medium text-red-600">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>{submitError}</span>
                    </p>
                  )}

                  <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-5 py-4 sm:flex-row sm:items-center">
                    <div>
                      <p className="text-xs text-slate-600">Calculated Return Amount</p>
                      <p className="font-mono text-lg font-bold tabular-nums text-[#0F294A]">
                        {formatPKR(preview.totalAmount)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isSubmitting || preview.lines.length === 0 || preview.hasValidationError}
                      onClick={() => void handleSubmitReturn()}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#0F294A] px-5 py-2 text-sm font-semibold text-white hover:bg-[#173A67] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>{isSubmitting ? 'Processing Return...' : 'Confirm Sales Return'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div>
              {returnsHistory.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 py-12 text-center text-sm text-slate-600">
                  No sales returns recorded yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {returnsHistory.map((ret) => (
                    <div key={ret.id} className="rounded-xl border border-slate-200 bg-white p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                        <div>
                          <span className="font-mono text-sm font-bold text-[#0F294A]">{ret.billNumber}</span>
                          <span className="ml-3 text-xs text-slate-500">
                            {formatSaleDate(ret.createdAt)} · {formatSaleTime(ret.createdAt)}
                          </span>
                        </div>
                        <span className="font-mono text-sm font-bold tabular-nums text-[#0F294A]">
                          Refund: {formatPKR(ret.totalReturnAmount)}
                        </span>
                      </div>
                      <div className="mt-2.5 space-y-1">
                        {ret.items.map((item, idx) => {
                          const stockUnit = item.itemUnitType ?? (item.unitMode === 'gram' ? 'kg' : item.unitMode);
                          const unitLabel = getUnitDefinition(stockUnit).shortLabel;
                          return (
                            <div key={`${item.itemId}_${idx}`} className="flex justify-between text-xs text-slate-700">
                              <span>
                                {item.itemName} ({formatQuantity(item.returnedQuantity)} {unitLabel})
                              </span>
                              <span className="font-mono tabular-nums">{formatPKR(item.returnAmount)}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
