import { jsPDF } from 'jspdf';
import type { SaleRecord } from '../types/sale';
import { formatPKR, formatSaleDate, formatSaleTime } from './storage';
import { formatConvertedEquivalence, getUnitDefinition } from './units';

function formatLineMeasure(item: SaleRecord['items'][number]): string {
  const stockUnit =
    item.itemUnitType ?? (item.unitMode === 'gram' ? 'kg' : item.unitMode === 'ml' ? 'liter' : item.unitMode);
  const soldQty = item.soldQuantity ?? item.stockQuantity;
  return formatConvertedEquivalence(soldQty, item.unitMode, item.stockQuantity, stockUnit);
}

export function downloadReceiptPdf(sale: SaleRecord): void {
  const estimatedHeight = Math.max(150, 95 + sale.items.length * 14);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [80, estimatedHeight],
  });

  const left = 5;
  const right = 75;
  let y = 9;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('SALES RECEIPT', 40, y, { align: 'center' });
  y += 6;

  doc.setDrawColor(180);
  doc.line(left, y, right, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Bill No: ${sale.billNumber}`, left, y);
  y += 4.2;
  doc.text(`Date: ${formatSaleDate(sale.createdAt)}  ${formatSaleTime(sale.createdAt)}`, left, y);
  y += 4.2;

  if (sale.customerName) {
    doc.text(`Customer: ${sale.customerName}`, left, y);
    y += 4.2;
  }
  if (sale.customerMobile) {
    doc.text(`Mobile: ${sale.customerMobile}`, left, y);
    y += 4.2;
  }

  y += 1.5;
  doc.line(left, y, right, y);
  y += 4.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('Item', left, y);
  doc.text('Total', right, y, { align: 'right' });
  y += 3.5;
  doc.line(left, y, right, y);
  y += 4.2;

  doc.setFont('helvetica', 'normal');
  for (const item of sale.items) {
    const wrappedName = doc.splitTextToSize(item.itemName, 44) as string[];
    doc.setFont('helvetica', 'bold');
    doc.text(wrappedName, left, y);
    doc.text(formatPKR(item.totalPrice), right, y, { align: 'right' });
    y += wrappedName.length * 3.8;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    const stockUnit =
      item.itemUnitType ?? (item.unitMode === 'gram' ? 'kg' : item.unitMode === 'ml' ? 'liter' : item.unitMode);
    const rateLabel = `${formatPKR(item.unitPrice)}/${getUnitDefinition(stockUnit).shortLabel}`;
    doc.text(`${formatLineMeasure(item)} x ${rateLabel}`, left, y);
    doc.setFontSize(8);
    y += 4.8;
  }

  doc.line(left, y, right, y);
  y += 4.8;

  const drawSummaryRow = (label: string, value: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 9.5 : 8.5);
    doc.text(label, left, y);
    doc.text(value, right, y, { align: 'right' });
    y += bold ? 5.2 : 4.4;
  };

  drawSummaryRow('Subtotal:', formatPKR(sale.subtotal));
  drawSummaryRow('Discount:', formatPKR(sale.discount));
  drawSummaryRow('Grand Total:', formatPKR(sale.grandTotal), true);
  drawSummaryRow('Cash Received:', formatPKR(sale.cashReceived));
  drawSummaryRow('Change Return:', formatPKR(sale.changeReturn), true);

  y += 3;
  doc.line(left, y, right, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text('Thank you for shopping with us.', 40, y, { align: 'center' });

  doc.save(`${sale.billNumber}.pdf`);
}
