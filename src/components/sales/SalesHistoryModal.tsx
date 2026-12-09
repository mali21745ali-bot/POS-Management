import { useEffect, useMemo, useState } from 'react';
import { Download, Eye, Printer, Search, X } from 'lucide-react';
import type { SaleRecord } from '../../types/sale';
import { formatPKR, formatQuantity, formatSaleDate, formatSaleTime, getLocalDateString } from '../../utils/storage';
import { downloadCompletedSalesCsv, filterCompletedSalesForCsv } from '../../utils/exportCsv';
import { formatConvertedEquivalence, getUnitDefinition } from '../../utils/units';

interface SalesHistoryModalProps {
  isOpen: boolean;
  sales: SaleRecord[];
  onClose: () => void;
  onOpenReceipt: (sale: SaleRecord) => void;
}

export function SalesHistoryModal({ isOpen, sales, onClose, onOpenReceipt }: SalesHistoryModalProps) {
  const [billSearch, setBillSearch] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [expandedSaleId, setExpandedSaleId] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setExportNotice(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const filteredSales = useMemo(() => {
    const billQ = billSearch.trim().toLowerCase();
    const custQ = customerSearch.trim().toLowerCase();

    return sales.filter((sale) => {
      if (billQ && !sale.billNumber.toLowerCase().includes(billQ)) return false;
      if (custQ && !sale.customerName.toLowerCase().includes(custQ)) return false;
      if (dateFilter && sale.saleDate !== dateFilter) return false;
      return true;
    });
  }, [sales, billSearch, customerSearch, dateFilter]);

  const completedSalesToExport = useMemo(
    () => filterCompletedSalesForCsv(filteredSales),
    [filteredSales],
  );

  useEffect(() => {
    if (!exportNotice) return;
    const timer = window.setTimeout(() => setExportNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [exportNotice]);

  if (!isOpen) return null;

  const handleExportCsv = () => {
    const dateSuffix = dateFilter || getLocalDateString(Date.now());
    const exportedCount = downloadCompletedSalesCsv(
      completedSalesToExport,
      `completed-sales-${dateSuffix}.csv`,
    );
    if (exportedCount > 0) {
      setExportNotice(
        `Exported ${exportedCount} completed ${exportedCount === 1 ? 'sale' : 'sales'} to CSV.`,
      );
    }
  };

  const statusTextClass = (status: SaleRecord['status']) => {
    switch (status) {
      case 'Completed':
        return 'text-emerald-700';
      case 'Partial Return':
        return 'text-amber-700';
      case 'Returned':
        return 'text-blue-700';
      case 'Cancelled':
        return 'text-red-600';
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sales-history-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="sales-history-title" className="text-lg font-semibold text-[#0F294A]">
              Sales History
            </h2>
            {exportNotice && (
              <span className="text-xs font-medium text-emerald-700">{exportNotice}</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={completedSalesToExport.length === 0}
              title={
                completedSalesToExport.length === 0
                  ? 'No completed sales records available to export'
                  : 'Export completed sales records matching current filters as CSV (excludes cancelled sales)'
              }
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#0F294A] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#163863] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
              <span className="font-mono tabular-nums opacity-85">
                ({completedSalesToExport.length})
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Sales History"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 gap-3 border-b border-slate-200 bg-slate-50 px-6 py-4 sm:grid-cols-3">
          <div className="relative">
            <label htmlFor="history-bill-search" className="mb-1 block text-xs font-medium text-slate-700">
              Search by Bill Number
            </label>
            <Search className="pointer-events-none absolute top-[34px] left-3 h-3.5 w-3.5 text-slate-400" />
            <input
              id="history-bill-search"
              type="text"
              value={billSearch}
              onChange={(e) => setBillSearch(e.target.value)}
              placeholder="e.g., INV-0001"
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-8 font-mono text-xs text-slate-900 placeholder:font-sans focus:border-[#0F294A] focus:outline-none"
            />
          </div>

          <div className="relative">
            <label htmlFor="history-customer-search" className="mb-1 block text-xs font-medium text-slate-700">
              Search by Customer Name
            </label>
            <Search className="pointer-events-none absolute top-[34px] left-3 h-3.5 w-3.5 text-slate-400" />
            <input
              id="history-customer-search"
              type="text"
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              placeholder="Customer name..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-8 text-xs text-slate-900 focus:border-[#0F294A] focus:outline-none"
            />
          </div>

          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label htmlFor="history-date-filter" className="mb-1 block text-xs font-medium text-slate-700">
                Filter by Date
              </label>
              <input
                id="history-date-filter"
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0F294A] focus:outline-none"
              />
            </div>
            {(billSearch || customerSearch || dateFilter) && (
              <button
                type="button"
                onClick={() => {
                  setBillSearch('');
                  setCustomerSearch('');
                  setDateFilter('');
                }}
                className="inline-flex h-[34px] items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-6">
          {filteredSales.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 py-12 text-center text-sm text-slate-600">
              No sales records found.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Bill No</th>
                    <th className="px-4 py-3 font-semibold">Date &amp; Time</th>
                    <th className="px-4 py-3 font-semibold">Customer</th>
                    <th className="px-4 py-3 text-right font-semibold">Items</th>
                    <th className="px-4 py-3 text-right font-semibold">Subtotal</th>
                    <th className="px-4 py-3 text-right font-semibold">Discount</th>
                    <th className="px-4 py-3 text-right font-semibold">Grand Total</th>
                    <th className="px-4 py-3 text-right font-semibold">Cash</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {filteredSales.map((sale) => {
                    const isExpanded = expandedSaleId === sale.id;
                    return (
                      <FragmentRow
                        key={sale.id}
                        sale={sale}
                        isExpanded={isExpanded}
                        statusClass={statusTextClass(sale.status)}
                        onToggleDetails={() => setExpandedSaleId(isExpanded ? null : sale.id)}
                        onOpenReceipt={() => onOpenReceipt(sale)}
                      />
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function FragmentRow({
  sale,
  isExpanded,
  statusClass,
  onToggleDetails,
  onOpenReceipt,
}: {
  sale: SaleRecord;
  isExpanded: boolean;
  statusClass: string;
  onToggleDetails: () => void;
  onOpenReceipt: () => void;
}) {
  return (
    <>
      <tr className="hover:bg-slate-50/70">
        <td className="px-4 py-3 font-mono font-semibold text-[#0F294A]">{sale.billNumber}</td>
        <td className="px-4 py-3 text-slate-600">
          <div>{formatSaleDate(sale.createdAt)}</div>
          <div className="font-mono text-[11px] text-slate-500">{formatSaleTime(sale.createdAt)}</div>
        </td>
        <td className="px-4 py-3 text-slate-800">{sale.customerName || 'Walk-in Customer'}</td>
        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">{sale.items.length}</td>
        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">{formatPKR(sale.subtotal)}</td>
        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">{formatPKR(sale.discount)}</td>
        <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#0F294A]">
          {formatPKR(sale.grandTotal)}
        </td>
        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">{formatPKR(sale.cashReceived)}</td>
        <td className={`px-4 py-3 font-semibold ${statusClass}`}>{sale.status}</td>
        <td className="px-4 py-3">
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={onToggleDetails}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Eye className="h-3 w-3" />
              <span>{isExpanded ? 'Hide' : 'Details'}</span>
            </button>
            {sale.status !== 'Cancelled' && (
              <button
                type="button"
                onClick={onOpenReceipt}
                className="inline-flex items-center gap-1 rounded-md border border-[#0F294A]/30 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0F294A] hover:bg-[#0F294A]/5 whitespace-nowrap"
              >
                <Printer className="h-3 w-3" />
                <span>Receipt</span>
              </button>
            )}
          </div>
        </td>
      </tr>
      {isExpanded && (
        <tr className="bg-slate-50/80">
          <td colSpan={10} className="px-6 py-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-xs text-slate-600">
                <span>
                  Change Return:{' '}
                  <strong className="font-mono text-slate-900">{formatPKR(sale.changeReturn)}</strong>
                </span>
                {sale.customerMobile && (
                  <span>
                    Mobile: <strong className="font-mono text-slate-900">{sale.customerMobile}</strong>
                  </span>
                )}
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <p className="mb-2 text-[11px] font-semibold text-slate-600">Sold Items</p>
                <div className="divide-y divide-slate-100">
                  {sale.items.map((item, idx) => {
                    const stockUnit = item.itemUnitType ?? (item.unitMode === 'gram' ? 'kg' : item.unitMode);
                    const stockUnitLabel = getUnitDefinition(stockUnit).shortLabel;
                    const measure = formatConvertedEquivalence(
                      item.soldQuantity ?? item.stockQuantity,
                      item.unitMode,
                      item.stockQuantity,
                      stockUnit,
                    );
                    return (
                      <div
                        key={`${item.itemId}_${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-xs"
                      >
                        <span className="font-medium text-slate-900">{item.itemName}</span>
                        <div className="flex items-center gap-4 font-mono tabular-nums text-slate-600">
                          <span>{measure}</span>
                          {item.returnedQuantity > 0 && (
                            <span className="text-amber-700">
                              Returned: {formatQuantity(item.returnedQuantity)} {stockUnitLabel}
                            </span>
                          )}
                          <span className="font-semibold text-[#0F294A]">{formatPKR(item.totalPrice)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
