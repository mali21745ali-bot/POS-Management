import type { PosItem } from '../types/item';
import type { SaleRecord, SalesReturnRecord } from '../types/sale';
import { getLocalDateString, getLowStockLimit, roundCurrency } from './storage';
import { getItemUnitType, getUnitDefinition, type ItemUnitType, roundStockQuantity } from './units';

export type DashboardPeriod = 'daily' | 'weekly' | 'monthly';

export interface DashboardOverviewStats {
  todaysSales: number;
  totalSales: number;
  totalBills: number;
  totalItems: number;
  lowStockItems: PosItem[];
  outOfStockItems: PosItem[];
  todaysDiscount: number;
  cashReceivedToday: number;
}

export interface ChartDataPoint {
  key: string;
  label: string;
  fullLabel: string;
  salesAmount: number;
  billCount: number;
}

export interface PeriodSalesSummary {
  periodTotalSales: number;
  periodBillCount: number;
  periodDiscount: number;
  periodLabel: string;
  chartPoints: ChartDataPoint[];
}

export interface BestSellingItemRow {
  key: string;
  itemId: string;
  itemName: string;
  photo: string | null;
  quantitySold: number;
  unitType: ItemUnitType;
  unitLabel: string;
  totalSalesAmount: number;
}

/**
 * Computes net sale amount for a completed sale after subtracting any recorded sales returns
 * for that sale, ensuring cancelled/held sales are never included.
 */
export function buildReturnsBySaleMap(returns: SalesReturnRecord[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const ret of returns) {
    const prev = map.get(ret.saleId) ?? 0;
    map.set(ret.saleId, roundCurrency(prev + ret.totalReturnAmount));
  }
  return map;
}

export function getCompletedSales(sales: SaleRecord[]): SaleRecord[] {
  return sales.filter((sale) => sale.status !== 'Cancelled');
}

export function getNetSaleAmount(sale: SaleRecord, returnsBySaleId: Map<string, number>): number {
  const returnedAmount = returnsBySaleId.get(sale.id) ?? 0;
  return Math.max(0, roundCurrency(sale.grandTotal - returnedAmount));
}

export function computeDashboardOverview(
  items: PosItem[],
  sales: SaleRecord[],
  returns: SalesReturnRecord[],
  todayDateStr: string = getLocalDateString(Date.now()),
): DashboardOverviewStats {
  const completedSales = getCompletedSales(sales);
  const returnsBySaleId = buildReturnsBySaleMap(returns);

  let todaysSales = 0;
  let totalSales = 0;
  let todaysDiscount = 0;
  let cashReceivedToday = 0;

  for (const sale of completedSales) {
    const netAmount = getNetSaleAmount(sale, returnsBySaleId);
    totalSales = roundCurrency(totalSales + netAmount);

    const saleDate = sale.saleDate || getLocalDateString(sale.createdAt);
    if (saleDate === todayDateStr) {
      todaysSales = roundCurrency(todaysSales + netAmount);
      todaysDiscount = roundCurrency(todaysDiscount + sale.discount);
      cashReceivedToday = roundCurrency(cashReceivedToday + sale.cashReceived);
    }
  }

  const outOfStockItems = items.filter((item) => item.quantity <= 0);
  const lowStockItems = items.filter(
    (item) => item.quantity > 0 && item.quantity <= getLowStockLimit(item),
  );

  return {
    todaysSales,
    totalSales,
    totalBills: completedSales.length,
    totalItems: items.length,
    lowStockItems,
    outOfStockItems,
    todaysDiscount,
    cashReceivedToday,
  };
}

function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

function formatShortMonthDay(date: Date): string {
  return date.toLocaleDateString('en-PK', { month: 'short', day: '2-digit' });
}

export function computePeriodSales(
  sales: SaleRecord[],
  returns: SalesReturnRecord[],
  period: DashboardPeriod,
  selectedDate: string,
  selectedMonth: string,
): PeriodSalesSummary {
  const completedSales = getCompletedSales(sales);
  const returnsBySaleId = buildReturnsBySaleMap(returns);

  let periodTotalSales = 0;
  let periodBillCount = 0;
  let periodDiscount = 0;

  if (period === 'daily') {
    const anchor = parseLocalDate(selectedDate);
    const dayStr = getLocalDateString(anchor.getTime());
    const hourlyBuckets: ChartDataPoint[] = Array.from({ length: 24 }, (_, hour) => {
      const hourLabel = `${String(hour).padStart(2, '0')}:00`;
      return {
        key: String(hour),
        label: hour % 3 === 0 ? hourLabel : '',
        fullLabel: `${formatShortMonthDay(anchor)} · ${hourLabel}`,
        salesAmount: 0,
        billCount: 0,
      };
    });

    for (const sale of completedSales) {
      const saleDay = sale.saleDate || getLocalDateString(sale.createdAt);
      if (saleDay !== dayStr) continue;

      const netAmt = getNetSaleAmount(sale, returnsBySaleId);
      const hour = new Date(sale.createdAt).getHours();
      const bucket = hourlyBuckets[hour];
      if (bucket) {
        bucket.salesAmount = roundCurrency(bucket.salesAmount + netAmt);
        bucket.billCount += 1;
      }
      periodTotalSales = roundCurrency(periodTotalSales + netAmt);
      periodDiscount = roundCurrency(periodDiscount + sale.discount);
      periodBillCount += 1;
    }

    return {
      periodTotalSales,
      periodBillCount,
      periodDiscount,
      periodLabel: anchor.toLocaleDateString('en-PK', {
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: '2-digit',
      }),
      chartPoints: hourlyBuckets,
    };
  }

  if (period === 'weekly') {
    const anchor = parseLocalDate(selectedDate);
    const dayOfWeek = anchor.getDay(); // 0 = Sun, 1 = Mon ...
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(anchor);
    monday.setDate(anchor.getDate() + diffToMonday);
    monday.setHours(0, 0, 0, 0);

    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);

    const dayBuckets: ChartDataPoint[] = Array.from({ length: 7 }, (_, offset) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + offset);
      const dateStr = getLocalDateString(d.getTime());
      return {
        key: dateStr,
        label: d.toLocaleDateString('en-PK', { weekday: 'short', day: '2-digit' }),
        fullLabel: d.toLocaleDateString('en-PK', { weekday: 'short', month: 'short', day: '2-digit', year: 'numeric' }),
        salesAmount: 0,
        billCount: 0,
      };
    });

    const bucketMap = new Map(dayBuckets.map((b) => [b.key, b]));

    for (const sale of completedSales) {
      const saleDay = sale.saleDate || getLocalDateString(sale.createdAt);
      const bucket = bucketMap.get(saleDay);
      if (!bucket) continue;

      const netAmt = getNetSaleAmount(sale, returnsBySaleId);
      bucket.salesAmount = roundCurrency(bucket.salesAmount + netAmt);
      bucket.billCount += 1;
      periodTotalSales = roundCurrency(periodTotalSales + netAmt);
      periodDiscount = roundCurrency(periodDiscount + sale.discount);
      periodBillCount += 1;
    }

    return {
      periodTotalSales,
      periodBillCount,
      periodDiscount,
      periodLabel: `${formatShortMonthDay(monday)} – ${formatShortMonthDay(sunday)}, ${sunday.getFullYear()}`,
      chartPoints: dayBuckets,
    };
  }

  // Monthly: selected calendar month YYYY-MM
  const [yrStr, moStr] = selectedMonth.split('-');
  const year = Number(yrStr) || new Date().getFullYear();
  const monthIndex = (Number(moStr) || new Date().getMonth() + 1) - 1;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const monthStart = new Date(year, monthIndex, 1);

  const monthBuckets: ChartDataPoint[] = Array.from({ length: daysInMonth }, (_, i) => {
    const dayNum = i + 1;
    const d = new Date(year, monthIndex, dayNum);
    const dateStr = getLocalDateString(d.getTime());
    return {
      key: dateStr,
      label: dayNum === 1 || dayNum % 5 === 0 || dayNum === daysInMonth ? String(dayNum) : '',
      fullLabel: d.toLocaleDateString('en-PK', { month: 'short', day: '2-digit', year: 'numeric' }),
      salesAmount: 0,
      billCount: 0,
    };
  });

  const monthMap = new Map(monthBuckets.map((b) => [b.key, b]));

  for (const sale of completedSales) {
    const saleDay = sale.saleDate || getLocalDateString(sale.createdAt);
    const bucket = monthMap.get(saleDay);
    if (!bucket) continue;

    const netAmt = getNetSaleAmount(sale, returnsBySaleId);
    bucket.salesAmount = roundCurrency(bucket.salesAmount + netAmt);
    bucket.billCount += 1;
    periodTotalSales = roundCurrency(periodTotalSales + netAmt);
    periodDiscount = roundCurrency(periodDiscount + sale.discount);
    periodBillCount += 1;
  }

  return {
    periodTotalSales,
    periodBillCount,
    periodDiscount,
    periodLabel: monthStart.toLocaleDateString('en-PK', { month: 'long', year: 'numeric' }),
    chartPoints: monthBuckets,
  };
}

/**
 * Aggregates Best Selling Items from actual completed sales (excluding cancelled and held),
 * subtracting returned quantities and never mixing incompatible units.
 */
export function computeBestSellingItems(
  items: PosItem[],
  sales: SaleRecord[],
): BestSellingItemRow[] {
  const completedSales = getCompletedSales(sales);
  const itemLookup = new Map(items.map((item) => [item.id, item]));
  const aggregated = new Map<string, BestSellingItemRow>();

  for (const sale of completedSales) {
    for (const line of sale.items) {
      const effectiveUnit: ItemUnitType =
        line.itemUnitType ?? (line.unitMode === 'gram' ? 'kg' : line.unitMode);

      const returnedQty = line.returnedQuantity ?? 0;
      const netQty = Math.max(0, roundStockQuantity(line.stockQuantity - returnedQty));
      if (netQty <= 0) continue;

      const netAmount =
        returnedQty > 0 && line.stockQuantity > 0
          ? roundCurrency(line.totalPrice * (netQty / line.stockQuantity))
          : line.totalPrice;

      // Key by itemId + effectiveUnit so incompatible units are never mixed
      const groupKey = `${line.itemId}::${effectiveUnit}`;
      const existing = aggregated.get(groupKey);
      const currentInventoryItem = itemLookup.get(line.itemId);

      if (existing) {
        existing.quantitySold = roundStockQuantity(existing.quantitySold + netQty);
        existing.totalSalesAmount = roundCurrency(existing.totalSalesAmount + netAmount);
        if (!existing.photo && currentInventoryItem?.photo) {
          existing.photo = currentInventoryItem.photo;
        }
      } else {
        aggregated.set(groupKey, {
          key: groupKey,
          itemId: line.itemId,
          itemName: currentInventoryItem?.name ?? line.itemName,
          photo: currentInventoryItem?.photo ?? null,
          quantitySold: netQty,
          unitType: effectiveUnit,
          unitLabel: getUnitDefinition(effectiveUnit).shortLabel,
          totalSalesAmount: netAmount,
        });
      }
    }
  }

  return Array.from(aggregated.values()).sort((a, b) => {
    if (b.quantitySold !== a.quantitySold) {
      return b.quantitySold - a.quantitySold;
    }
    return b.totalSalesAmount - a.totalSalesAmount;
  });
}

export interface TopSellingPosItem {
  item: PosItem;
  netSoldQuantity: number;
  unitLabel: string;
}

/**
 * Returns up to `limit` active inventory products ranked highest-first by actual net
 * completed sold quantity (after returns, excluding cancelled/held sales, without mixing
 * incompatible units).
 */
export function computeTopSellingPosItems(
  items: PosItem[],
  sales: SaleRecord[],
  limit = 6,
): TopSellingPosItem[] {
  const rankedRows = computeBestSellingItems(items, sales);
  const itemById = new Map(items.map((item) => [item.id, item]));
  const seenItemIds = new Set<string>();
  const topItems: TopSellingPosItem[] = [];

  for (const row of rankedRows) {
    const activeItem = itemById.get(row.itemId);
    if (!activeItem) continue;
    if (seenItemIds.has(activeItem.id)) continue;
    if (getItemUnitType(activeItem) !== row.unitType) continue;

    seenItemIds.add(activeItem.id);
    topItems.push({
      item: activeItem,
      netSoldQuantity: row.quantitySold,
      unitLabel: row.unitLabel,
    });

    if (topItems.length >= limit) break;
  }

  return topItems;
}

