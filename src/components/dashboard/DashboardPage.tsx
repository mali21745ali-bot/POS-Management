import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Boxes,
  Eye,
  Package,
  PackageX,
  Percent,
  Receipt,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { PosItem } from '../../types/item';
import type { SaleRecord, SalesReturnRecord } from '../../types/sale';
import {
  computeBestSellingItems,
  computeDashboardOverview,
  computePeriodSales,
  getCompletedSales,
  type DashboardPeriod,
} from '../../utils/dashboardAnalytics';
import {
  formatPKR,
  formatQuantity,
  formatSaleDate,
  formatSaleTime,
  getLocalDateString,
  loadSales,
  loadSalesReturns,
} from '../../utils/storage';
import { SaleDetailsModal } from './SaleDetailsModal';
import { SalesOverviewChart } from './SalesOverviewChart';
import { StockAlertListModal } from './StockAlertListModal';

interface DashboardPageProps {
  items: PosItem[];
}

export function DashboardPage({ items }: DashboardPageProps) {
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [returns, setReturns] = useState<SalesReturnRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [period, setPeriod] = useState<DashboardPeriod>('daily');
  const [selectedDate, setSelectedDate] = useState(() => getLocalDateString(Date.now()));
  const [selectedMonth, setSelectedMonth] = useState(() => getLocalDateString(Date.now()).slice(0, 7));

  const [stockAlertModalMode, setStockAlertModalMode] = useState<'low' | 'out' | null>(null);
  const [viewingSale, setViewingSale] = useState<SaleRecord | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([loadSales(), loadSalesReturns()])
      .then(([loadedSales, loadedReturns]) => {
        if (!active) return;
        setSales(loadedSales);
        setReturns(loadedReturns);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const overview = useMemo(
    () => computeDashboardOverview(items, sales, returns),
    [items, sales, returns],
  );

  const periodSummary = useMemo(
    () => computePeriodSales(sales, returns, period, selectedDate, selectedMonth),
    [sales, returns, period, selectedDate, selectedMonth],
  );

  const recentCompletedSales = useMemo(
    () => getCompletedSales(sales).slice(0, 10),
    [sales],
  );

  const bestSellingItems = useMemo(
    () => computeBestSellingItems(items, sales).slice(0, 10),
    [items, sales],
  );

  const statusColorClass = (status: SaleRecord['status']) => {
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
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8 print:hidden">
      {/* Page Header */}
      <header className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-bold tracking-tight text-[#0F294A] sm:text-3xl">Dashboard</h1>
      </header>

      {/* 8 Overview Cards */}
      <section aria-label="Dashboard Overview Cards" className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Card 1: Today's Sales */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">Today&apos;s Sales</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F294A]/5 text-[#0F294A]">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 font-mono text-xl font-bold tabular-nums text-[#0F294A]">
            {isLoading ? '—' : formatPKR(overview.todaysSales)}
          </p>
        </div>

        {/* Card 2: Total Sales */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">Total Sales</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F294A]/5 text-[#0F294A]">
              <Wallet className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 font-mono text-xl font-bold tabular-nums text-[#0F294A]">
            {isLoading ? '—' : formatPKR(overview.totalSales)}
          </p>
        </div>

        {/* Card 3: Total Bills */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">Total Bills</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F294A]/5 text-[#0F294A]">
              <Receipt className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 font-mono text-xl font-bold tabular-nums text-slate-900">
            {isLoading ? '—' : overview.totalBills.toLocaleString('en-PK')}
          </p>
        </div>

        {/* Card 4: Total Items */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">Total Items</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F294A]/5 text-[#0F294A]">
              <Boxes className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 font-mono text-xl font-bold tabular-nums text-slate-900">
            {overview.totalItems.toLocaleString('en-PK')}
          </p>
        </div>

        {/* Card 5: Low Stock Alerts (Clickable) */}
        <button
          type="button"
          onClick={() => setStockAlertModalMode('low')}
          className="rounded-xl border border-slate-200 bg-white p-5 text-left shadow-xs transition-colors hover:border-[#0F294A]/40 hover:bg-slate-50/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F294A]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">Low Stock Alerts</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <p className="font-mono text-xl font-bold tabular-nums text-amber-700">
              {overview.lowStockItems.length.toLocaleString('en-PK')}
            </p>
            <span className="text-xs font-medium text-[#0F294A]">View items</span>
          </div>
        </button>

        {/* Card 6: Out of Stock Items (Clickable) */}
        <button
          type="button"
          onClick={() => setStockAlertModalMode('out')}
          className="rounded-xl border border-slate-200 bg-white p-5 text-left shadow-xs transition-colors hover:border-[#0F294A]/40 hover:bg-slate-50/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F294A]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">Out of Stock Items</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-50 text-red-600">
              <PackageX className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <p className="font-mono text-xl font-bold tabular-nums text-red-600">
              {overview.outOfStockItems.length.toLocaleString('en-PK')}
            </p>
            <span className="text-xs font-medium text-[#0F294A]">View items</span>
          </div>
        </button>

        {/* Card 7: Today's Discount */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">Today&apos;s Discount</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F294A]/5 text-[#0F294A]">
              <Percent className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 font-mono text-xl font-bold tabular-nums text-slate-900">
            {isLoading ? '—' : formatPKR(overview.todaysDiscount)}
          </p>
        </div>

        {/* Card 8: Cash Received */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">Cash Received</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F294A]/5 text-[#0F294A]">
              <Banknote className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 font-mono text-xl font-bold tabular-nums text-[#0F294A]">
            {isLoading ? '—' : formatPKR(overview.cashReceivedToday)}
          </p>
        </div>
      </section>

      {/* Sales Overview Chart (Daily / Weekly / Monthly) */}
      <div className="mt-6">
        <SalesOverviewChart
          period={period}
          selectedDate={selectedDate}
          selectedMonth={selectedMonth}
          summary={periodSummary}
          onPeriodChange={setPeriod}
          onDateChange={setSelectedDate}
          onMonthChange={setSelectedMonth}
        />
      </div>

      {/* Recent Sales & Best Selling Items */}
      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Recent Sales */}
        <section
          aria-label="Recent Sales"
          className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs xl:col-span-7"
        >
          <div className="border-b border-slate-200 px-5 py-4 sm:px-6">
            <h2 className="text-base font-semibold text-[#0F294A]">Recent Sales</h2>
          </div>

          {recentCompletedSales.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500">No completed sales recorded yet.</div>
          ) : (
            <>
              {/* Desktop & Tablet Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-600">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Bill Number</th>
                      <th className="px-4 py-3 font-semibold">Date</th>
                      <th className="px-4 py-3 font-semibold">Time</th>
                      <th className="px-4 py-3 font-semibold">Customer Name</th>
                      <th className="px-4 py-3 text-right font-semibold">Total Amount</th>
                      <th className="px-4 py-3 text-right font-semibold">Discount</th>
                      <th className="px-4 py-3 font-semibold">Payment</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 text-right font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {recentCompletedSales.map((sale) => (
                      <tr key={sale.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono font-semibold text-[#0F294A]">{sale.billNumber}</td>
                        <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                          {formatSaleDate(sale.createdAt)}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-600 whitespace-nowrap">
                          {formatSaleTime(sale.createdAt)}
                        </td>
                        <td className="px-4 py-3 text-slate-800">{sale.customerName || 'Walk-in Customer'}</td>
                        <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#0F294A]">
                          {formatPKR(sale.grandTotal)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                          {formatPKR(sale.discount)}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-700">Cash</td>
                        <td className={`px-4 py-3 font-semibold whitespace-nowrap ${statusColorClass(sale.status)}`}>
                          {sale.status}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setViewingSale(sale)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0F294A] hover:bg-slate-50 whitespace-nowrap"
                          >
                            <Eye className="h-3 w-3" />
                            <span>View Sale</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <ul className="divide-y divide-slate-100 md:hidden">
                {recentCompletedSales.map((sale) => (
                  <li key={sale.id} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-sm font-bold text-[#0F294A]">{sale.billNumber}</p>
                        <p className="text-xs text-slate-500">
                          {formatSaleDate(sale.createdAt)} · {formatSaleTime(sale.createdAt)}
                        </p>
                      </div>
                      <span className={`text-xs font-semibold ${statusColorClass(sale.status)}`}>{sale.status}</span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
                      <span>{sale.customerName || 'Walk-in Customer'} · Cash</span>
                      <div className="text-right font-mono tabular-nums">
                        <span className="font-bold text-[#0F294A]">{formatPKR(sale.grandTotal)}</span>
                        {sale.discount > 0 && (
                          <span className="ml-2 text-slate-500">(Disc: {formatPKR(sale.discount)})</span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setViewingSale(sale)}
                      className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-[#0F294A]"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>View Sale</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        {/* Best Selling Items */}
        <section
          aria-label="Best Selling Items"
          className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs xl:col-span-5"
        >
          <div className="border-b border-slate-200 px-5 py-4 sm:px-6">
            <h2 className="text-base font-semibold text-[#0F294A]">Best Selling Items</h2>
          </div>

          {bestSellingItems.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500">No sold items recorded yet.</div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {bestSellingItems.map((row) => (
                <li key={row.key} className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/70">
                  <div className="flex min-w-0 items-center gap-3">
                    {row.photo ? (
                      <img
                        src={row.photo}
                        alt={row.itemName}
                        referrerPolicy="no-referrer"
                        className="h-11 w-11 shrink-0 rounded-lg border border-slate-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-[#0F294A]/70">
                        <Package className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{row.itemName}</p>
                      <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-600">
                        Sold: {formatQuantity(row.quantitySold)} {row.unitLabel}
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <p className="font-mono text-sm font-bold tabular-nums text-[#0F294A]">
                      {formatPKR(row.totalSalesAmount)}
                    </p>
                    <p className="text-[11px] text-slate-500">{row.unitLabel}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Low Stock / Out of Stock Items Modal */}
      <StockAlertListModal
        mode={stockAlertModalMode}
        items={stockAlertModalMode === 'out' ? overview.outOfStockItems : overview.lowStockItems}
        onClose={() => setStockAlertModalMode(null)}
      />

      {/* View Sale Details Modal */}
      <SaleDetailsModal sale={viewingSale} onClose={() => setViewingSale(null)} />
    </div>
  );
}
