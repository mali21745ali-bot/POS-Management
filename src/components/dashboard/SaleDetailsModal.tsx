import { useEffect } from 'react';
import { X } from 'lucide-react';
import type { SaleRecord } from '../../types/sale';
import { formatPKR, formatQuantity, formatSaleDate, formatSaleTime } from '../../utils/storage';
import { formatConvertedEquivalence, getUnitDefinition } from '../../utils/units';

interface SaleDetailsModalProps {
  sale: SaleRecord | null;
  onClose: () => void;
}

export function SaleDetailsModal({ sale, onClose }: SaleDetailsModalProps) {
  useEffect(() => {
    if (!sale) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sale, onClose]);

  if (!sale) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sale-details-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="sale-details-title" className="text-lg font-semibold text-[#0F294A]">
              Sale Details — {sale.billNumber}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {formatSaleDate(sale.createdAt)} · {formatSaleTime(sale.createdAt)} · Status: {sale.status}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sale details"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Customer & Payment Info */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-3">
            <div>
              <p className="text-slate-500">Customer Name</p>
              <p className="mt-0.5 font-semibold text-slate-900">{sale.customerName || 'Walk-in Customer'}</p>
            </div>
            <div>
              <p className="text-slate-500">Mobile Number</p>
              <p className="mt-0.5 font-mono font-semibold text-slate-900">{sale.customerMobile || '—'}</p>
            </div>
            <div>
              <p className="text-slate-500">Payment Method</p>
              <p className="mt-0.5 font-semibold text-[#0F294A]">Cash</p>
            </div>
          </div>

          {/* Items Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[520px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Item</th>
                  <th className="px-4 py-3 text-right font-semibold">Quantity / Unit</th>
                  <th className="px-4 py-3 text-right font-semibold">Unit Price</th>
                  <th className="px-4 py-3 text-right font-semibold">Returned</th>
                  <th className="px-4 py-3 text-right font-semibold">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {sale.items.map((item, idx) => {
                  const stockUnit = item.itemUnitType ?? (item.unitMode === 'gram' ? 'kg' : item.unitMode);
                  const unitLabel = getUnitDefinition(stockUnit).shortLabel;
                  const measure = formatConvertedEquivalence(
                    item.soldQuantity ?? item.stockQuantity,
                    item.unitMode,
                    item.stockQuantity,
                    stockUnit,
                  );

                  return (
                    <tr key={`${item.itemId}_${idx}`}>
                      <td className="px-4 py-3 font-semibold text-slate-900">{item.itemName}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">{measure}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                        {formatPKR(item.unitPrice)}/{unitLabel}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-amber-700">
                        {item.returnedQuantity > 0 ? `${formatQuantity(item.returnedQuantity)} ${unitLabel}` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#0F294A]">
                        {formatPKR(item.totalPrice)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Totals Summary */}
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600">Subtotal</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900">{formatPKR(sale.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Discount</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900">{formatPKR(sale.discount)}</span>
            </div>
            <div className="flex justify-between border-y border-slate-200 py-2 text-sm font-bold text-[#0F294A]">
              <span>Grand Total</span>
              <span className="font-mono tabular-nums">{formatPKR(sale.grandTotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Cash Received</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900">{formatPKR(sale.cashReceived)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Change Return</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900">{formatPKR(sale.changeReturn)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
