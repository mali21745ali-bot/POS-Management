import { useEffect } from 'react';
import { Download, Printer, X } from 'lucide-react';
import type { SaleRecord } from '../../types/sale';
import { downloadReceiptPdf } from '../../utils/receiptPdf';
import { formatPKR, formatSaleDate, formatSaleTime } from '../../utils/storage';
import { formatConvertedEquivalence, getUnitDefinition } from '../../utils/units';

interface ReceiptModalProps {
  sale: SaleRecord | null;
  onClose: () => void;
}

export function ReceiptModal({ sale, onClose }: ReceiptModalProps) {
  useEffect(() => {
    if (!sale) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sale, onClose]);

  if (!sale) return null;

  const formatItemMeasure = (item: SaleRecord['items'][number]) => {
    const stockUnit =
      item.itemUnitType ?? (item.unitMode === 'gram' ? 'kg' : item.unitMode === 'ml' ? 'liter' : item.unitMode);
    const soldQty = item.soldQuantity ?? item.stockQuantity;
    return formatConvertedEquivalence(soldQty, item.unitMode, item.stockQuantity, stockUnit);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl print:max-h-none print:border-0 print:shadow-none">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 print:hidden">
          <h2 id="receipt-modal-title" className="text-base font-semibold text-[#0F294A]">
            Sale Receipt — {sale.billNumber}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Printable Receipt Body */}
        <div id="pos-receipt-print-area" className="overflow-y-auto px-6 py-5 font-mono text-xs text-slate-900">
          <div className="border-b border-dashed border-slate-300 pb-3 text-center">
            <p className="text-sm font-bold tracking-wide text-[#0F294A]">SALES RECEIPT</p>
            <p className="mt-1 text-[11px] text-slate-600">
              {formatSaleDate(sale.createdAt)} · {formatSaleTime(sale.createdAt)}
            </p>
          </div>

          <div className="space-y-1 border-b border-dashed border-slate-300 py-3 text-[11px]">
            <div className="flex justify-between">
              <span className="text-slate-600">Bill Number:</span>
              <span className="font-bold text-slate-900">{sale.billNumber}</span>
            </div>
            {sale.customerName && (
              <div className="flex justify-between">
                <span className="text-slate-600">Customer:</span>
                <span className="font-semibold text-slate-900">{sale.customerName}</span>
              </div>
            )}
            {sale.customerMobile && (
              <div className="flex justify-between">
                <span className="text-slate-600">Mobile:</span>
                <span className="font-semibold text-slate-900">{sale.customerMobile}</span>
              </div>
            )}
          </div>

          <div className="border-b border-dashed border-slate-300 py-3">
            <div className="mb-2 flex justify-between text-[11px] font-bold text-slate-700">
              <span>Item</span>
              <span>Total</span>
            </div>
            <div className="space-y-2.5">
              {sale.items.map((item, idx) => {
                const stockUnit =
                  item.itemUnitType ?? (item.unitMode === 'gram' ? 'kg' : item.unitMode === 'ml' ? 'liter' : item.unitMode);
                const stockUnitLabel = getUnitDefinition(stockUnit).shortLabel;
                return (
                  <div key={`${item.itemId}_${idx}`} className="space-y-0.5">
                    <div className="flex justify-between gap-2">
                      <span className="font-semibold text-slate-900">{item.itemName}</span>
                      <span className="shrink-0 font-semibold tabular-nums">{formatPKR(item.totalPrice)}</span>
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {formatItemMeasure(item)} × {formatPKR(item.unitPrice)}/{stockUnitLabel}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5 border-b border-dashed border-slate-300 py-3 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600">Subtotal:</span>
              <span className="tabular-nums">{formatPKR(sale.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Discount:</span>
              <span className="tabular-nums">{formatPKR(sale.discount)}</span>
            </div>
            <div className="flex justify-between pt-1 text-sm font-bold text-[#0F294A]">
              <span>Grand Total:</span>
              <span className="tabular-nums">{formatPKR(sale.grandTotal)}</span>
            </div>
            <div className="flex justify-between pt-1">
              <span className="text-slate-600">Cash Received:</span>
              <span className="tabular-nums">{formatPKR(sale.cashReceived)}</span>
            </div>
            <div className="flex justify-between font-bold text-slate-900">
              <span>Change Return:</span>
              <span className="tabular-nums">{formatPKR(sale.changeReturn)}</span>
            </div>
          </div>

          <p className="pt-3 text-center text-[11px] text-slate-500">Thank you for shopping with us.</p>
        </div>

        {/* Receipt Action Buttons */}
        <div className="grid grid-cols-2 gap-2.5 border-t border-slate-200 bg-slate-50 px-5 py-3.5 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#0F294A] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#173A67] whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print Receipt</span>
          </button>
          <button
            type="button"
            onClick={() => downloadReceiptPdf(sale)}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0F294A] transition-colors hover:bg-slate-100 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Save Receipt as PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
}
