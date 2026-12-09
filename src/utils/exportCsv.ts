import type { SaleRecord } from '../types/sale';
import { formatSaleTime, getLocalDateString, roundCurrency } from './storage';
import { formatConvertedEquivalence } from './units';

const CSV_HEADERS = [
  'Bill Number',
  'Sale Date',
  'Sale Time',
  'Customer Name',
  'Customer Mobile',
  'Total Items',
  'Items Summary',
  'Subtotal (PKR)',
  'Discount (PKR)',
  'Grand Total (PKR)',
  'Cash Received (PKR)',
  'Change Return (PKR)',
  'Sale Status',
] as const;

export function filterCompletedSalesForCsv(sales: SaleRecord[]): SaleRecord[] {
  return sales.filter((sale) => sale.status !== 'Cancelled');
}

export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) {
    return '';
  }

  let text = String(value);

  // Guard against spreadsheet formula injection on string inputs
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }

  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }

  return text;
}

function formatItemsSummary(sale: SaleRecord): string {
  return sale.items
    .map((item) => {
      const stockUnit = item.itemUnitType ?? (item.unitMode === 'gram' ? 'kg' : item.unitMode);
      const measure = formatConvertedEquivalence(
        item.soldQuantity ?? item.stockQuantity,
        item.unitMode,
        item.stockQuantity,
        stockUnit,
      );
      const returnedNote = item.returnedQuantity > 0 ? ' [Returned]' : '';
      return `${item.itemName} (${measure})${returnedNote}`;
    })
    .join('; ');
}

function formatNumericAmount(amount: number): string {
  return roundCurrency(amount).toFixed(2);
}

export function buildCompletedSalesCsv(sales: SaleRecord[]): string {
  const completedSales = filterCompletedSalesForCsv(sales);
  const rows: string[] = [CSV_HEADERS.map((header) => escapeCsvCell(header)).join(',')];

  for (const sale of completedSales) {
    const saleDate = sale.saleDate || getLocalDateString(sale.createdAt);
    const saleTime = formatSaleTime(sale.createdAt);
    const customerName = sale.customerName.trim() || 'Walk-in Customer';
    const customerMobile = sale.customerMobile.trim();

    const row = [
      escapeCsvCell(sale.billNumber),
      escapeCsvCell(saleDate),
      escapeCsvCell(saleTime),
      escapeCsvCell(customerName),
      escapeCsvCell(customerMobile),
      escapeCsvCell(sale.items.length),
      escapeCsvCell(formatItemsSummary(sale)),
      escapeCsvCell(formatNumericAmount(sale.subtotal)),
      escapeCsvCell(formatNumericAmount(sale.discount)),
      escapeCsvCell(formatNumericAmount(sale.grandTotal)),
      escapeCsvCell(formatNumericAmount(sale.cashReceived)),
      escapeCsvCell(formatNumericAmount(sale.changeReturn)),
      escapeCsvCell(sale.status),
    ];

    rows.push(row.join(','));
  }

  return rows.join('\r\n');
}

export function downloadCompletedSalesCsv(sales: SaleRecord[], filename?: string): number {
  const completedSales = filterCompletedSalesForCsv(sales);
  if (completedSales.length === 0) {
    return 0;
  }

  const csvContent = buildCompletedSalesCsv(completedSales);
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const resolvedFilename = filename || `completed-sales-${getLocalDateString(Date.now())}.csv`;
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', resolvedFilename);
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);

  return completedSales.length;
}
