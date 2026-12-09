import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, History, PauseCircle, RotateCcw, X } from 'lucide-react';
import type { PosItem } from '../../types/item';
import type { CartItem, HeldSaleRecord, SaleRecord, SalesReturnRecord } from '../../types/sale';
import {
  cancelSaleTransaction,
  completeSaleTransaction,
  deleteHeldSaleRecord,
  loadHeldSales,
  loadSales,
  loadSalesReturns,
  processSalesReturnTransaction,
  roundCurrency,
  saveHeldSaleRecord,
} from '../../utils/storage';
import { roundStockQuantity } from '../../utils/units';
import { CancelSaleModal } from './CancelSaleModal';
import { CheckoutSummaryPanel } from './CheckoutSummaryPanel';
import { HeldSalesModal } from './HeldSalesModal';
import { ReceiptModal } from './ReceiptModal';
import { SalesHistoryModal } from './SalesHistoryModal';
import { SalesReturnModal } from './SalesReturnModal';
import { ShoppingCartSection } from './ShoppingCartSection';
import { SmartItemBilling } from './SmartItemBilling';

interface SalesManagementPageProps {
  items: PosItem[];
  onItemsUpdated: (items: PosItem[]) => void;
}

interface NoticeState {
  id: number;
  message: string;
}

function generateLineId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `line_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function SalesManagementPage({ items, onItemsUpdated }: SalesManagementPageProps) {
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [discountInput, setDiscountInput] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [cashReceivedInput, setCashReceivedInput] = useState('');
  const [reopenedHeldSaleId, setReopenedHeldSaleId] = useState<string | null>(null);

  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [heldSales, setHeldSales] = useState<HeldSaleRecord[]>([]);
  const [returnsHistory, setReturnsHistory] = useState<SalesReturnRecord[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [notice, setNotice] = useState<NoticeState | null>(null);

  const [activeReceipt, setActiveReceipt] = useState<SaleRecord | null>(null);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isHeldOpen, setIsHeldOpen] = useState(false);
  const [isReturnOpen, setIsReturnOpen] = useState(false);
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([loadSales(), loadHeldSales(), loadSalesReturns()]).then(([loadedSales, loadedHeld, loadedReturns]) => {
      if (!active) return;
      setSales(loadedSales);
      setHeldSales(loadedHeld);
      setReturnsHistory(loadedReturns);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const showNotice = (message: string) => {
    setNotice({ id: Date.now(), message });
  };

  const subtotal = useMemo(
    () => roundCurrency(cartItems.reduce((sum, item) => sum + item.totalPrice, 0)),
    [cartItems],
  );

  const handleAddToCart = (incoming: Omit<CartItem, 'lineId'>) => {
    setCheckoutError(null);
    setCartItems((prev) => {
      const existingIndex = prev.findIndex(
        (line) => line.itemId === incoming.itemId && line.unitMode === incoming.unitMode,
      );
      if (existingIndex >= 0) {
        const next = [...prev];
        const current = next[existingIndex];
        const mergedSoldQty = roundStockQuantity((current.soldQuantity ?? current.stockQuantity) + incoming.soldQuantity);
        const mergedStockQty = roundStockQuantity(current.stockQuantity + incoming.stockQuantity);
        const isMass = incoming.itemUnitType === 'kg' || incoming.itemUnitType === 'gram';
        const mergedWeightKg = isMass ? roundStockQuantity((current.weightKg ?? 0) + (incoming.weightKg ?? 0)) : null;
        const mergedGrams = mergedWeightKg !== null ? Math.round(mergedWeightKg * 1000) : null;

        next[existingIndex] = {
          ...current,
          soldQuantity: mergedSoldQty,
          stockQuantity: mergedStockQty,
          weightKg: mergedWeightKg,
          weightGrams: mergedGrams,
          totalPrice: roundCurrency(current.totalPrice + incoming.totalPrice),
        };
        return next;
      }

      return [...prev, { ...incoming, lineId: generateLineId() }];
    });
  };

  const handleUpdateCartLine = (lineId: string, updated: Omit<CartItem, 'lineId'>) => {
    setCheckoutError(null);
    setCartItems((prev) => prev.map((line) => (line.lineId === lineId ? { ...updated, lineId } : line)));
  };

  const handleRemoveCartLine = (lineId: string) => {
    setCheckoutError(null);
    setCartItems((prev) => prev.filter((line) => line.lineId !== lineId));
  };

  const resetActiveSaleForm = () => {
    setCartItems([]);
    setDiscountInput('');
    setCustomerName('');
    setCustomerMobile('');
    setCashReceivedInput('');
    setReopenedHeldSaleId(null);
    setCheckoutError(null);
  };

  const handleCompleteSale = async () => {
    if (submitLockRef.current || isSubmitting) return;
    setCheckoutError(null);

    if (cartItems.length === 0) {
      setCheckoutError('Add at least one item to the cart before completing the sale.');
      return;
    }

    const discount = discountInput.trim() === '' ? 0 : Number(discountInput);
    if (!Number.isFinite(discount) || discount < 0 || discount > subtotal) {
      setCheckoutError('Enter a valid discount that does not exceed the subtotal.');
      return;
    }

    const grandTotal = roundCurrency(subtotal - discount);
    const cashReceived = cashReceivedInput.trim() === '' ? NaN : Number(cashReceivedInput);
    if (!Number.isFinite(cashReceived) || cashReceived < grandTotal) {
      setCheckoutError(`Cash received must be at least ${grandTotal.toLocaleString('en-PK')} PKR.`);
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    try {
      const result = await completeSaleTransaction({
        cartItems,
        discount,
        cashReceived,
        customerName,
        customerMobile,
        reopenedHeldSaleId,
      });

      onItemsUpdated(result.updatedItems);
      setSales((prev) => [result.sale, ...prev]);
      if (reopenedHeldSaleId) {
        setHeldSales((prev) => prev.filter((h) => h.id !== reopenedHeldSaleId));
      }
      resetActiveSaleForm();
      setActiveReceipt(result.sale);
      showNotice(`Sale ${result.sale.billNumber} completed successfully.`);
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Failed to complete sale.');
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleHoldSale = async () => {
    if (cartItems.length === 0) return;
    setCheckoutError(null);

    const discount = discountInput.trim() === '' ? 0 : Number(discountInput);
    const validDiscount = Number.isFinite(discount) && discount >= 0 && discount <= subtotal ? roundCurrency(discount) : 0;

    const heldRecord: HeldSaleRecord = {
      id: reopenedHeldSaleId ?? generateLineId(),
      createdAt: Date.now(),
      customerName: customerName.trim(),
      customerMobile: customerMobile.trim(),
      discount: validDiscount,
      items: cartItems,
    };

    await saveHeldSaleRecord(heldRecord);
    setHeldSales((prev) => {
      const exists = prev.some((h) => h.id === heldRecord.id);
      return exists ? prev.map((h) => (h.id === heldRecord.id ? heldRecord : h)) : [heldRecord, ...prev];
    });
    resetActiveSaleForm();
    showNotice('Current sale placed on hold. Stock was not deducted.');
  };

  const handleReopenHeldSale = (held: HeldSaleRecord) => {
    setCartItems(held.items);
    setDiscountInput(held.discount > 0 ? String(held.discount) : '');
    setCustomerName(held.customerName);
    setCustomerMobile(held.customerMobile);
    setCashReceivedInput('');
    setReopenedHeldSaleId(held.id);
    setCheckoutError(null);
    setIsHeldOpen(false);
    showNotice('Held sale reopened. Continue billing or complete payment.');
  };

  const handleDeleteHeldSale = async (id: string) => {
    await deleteHeldSaleRecord(id);
    setHeldSales((prev) => prev.filter((h) => h.id !== id));
    if (reopenedHeldSaleId === id) {
      setReopenedHeldSaleId(null);
    }
    showNotice('Held sale deleted.');
  };

  const handleConfirmCancelSale = async () => {
    if (isCancelling) return;
    setIsCancelling(true);
    try {
      const discount = discountInput.trim() === '' ? 0 : Number(discountInput);
      const cancelledSale = await cancelSaleTransaction({
        cartItems,
        discount: Number.isFinite(discount) ? discount : 0,
        customerName,
        customerMobile,
        reopenedHeldSaleId,
      });

      setSales((prev) => [cancelledSale, ...prev]);
      if (reopenedHeldSaleId) {
        setHeldSales((prev) => prev.filter((h) => h.id !== reopenedHeldSaleId));
      }
      resetActiveSaleForm();
      setIsCancelOpen(false);
      showNotice(`Sale ${cancelledSale.billNumber} cancelled. No stock was deducted.`);
    } finally {
      setIsCancelling(false);
    }
  };

  const handleProcessReturn = async (params: {
    saleId: string;
    lines: { itemIndex: number; returnQuantity: number }[];
  }): Promise<SalesReturnRecord> => {
    const result = await processSalesReturnTransaction(params);
    onItemsUpdated(result.updatedItems);
    setSales((prev) => prev.map((s) => (s.id === result.updatedSale.id ? result.updatedSale : s)));
    setReturnsHistory((prev) => [result.returnRecord, ...prev]);
    return result.returnRecord;
  };

  return (
    <>
      <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8 print:hidden">
        {/* Page Header + Requested Utility Access */}
        <header className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-2xl font-bold tracking-tight text-[#0F294A] sm:text-3xl">Sales Management</h1>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsHeldOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0F294A] transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <PauseCircle className="h-4 w-4" />
              <span>Held Sales ({heldSales.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setIsHistoryOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0F294A] transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <History className="h-4 w-4" />
              <span>Sales History</span>
            </button>
            <button
              type="button"
              onClick={() => setIsReturnOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#0F294A] bg-white px-4 py-2 text-xs font-semibold text-[#0F294A] transition-colors hover:bg-[#0F294A]/5 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Sales Return</span>
            </button>
          </div>
        </header>

        {/* Status Notification */}
        {notice && (
          <div
            role="status"
            aria-live="polite"
            className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
          >
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
              <span>{notice.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss notification"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-emerald-700 hover:bg-emerald-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Main Working Layout */}
        <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left: Item Search & Smart Billing + Shopping Cart Directly Below */}
          <div className="space-y-6 lg:col-span-8">
            <SmartItemBilling items={items} sales={sales} cartItems={cartItems} onAddToCart={handleAddToCart} />

            <ShoppingCartSection
              cartItems={cartItems}
              inventoryItems={items}
              onUpdateLine={handleUpdateCartLine}
              onRemoveLine={handleRemoveCartLine}
            />
          </div>

          {/* Right: Discount, Customer Details, Cash Payment & Actions */}
          <div className="lg:col-span-4">
            <CheckoutSummaryPanel
              hasItems={cartItems.length > 0}
              subtotal={subtotal}
              discountInput={discountInput}
              onDiscountChange={(val) => {
                setDiscountInput(val);
                setCheckoutError(null);
              }}
              customerName={customerName}
              onCustomerNameChange={setCustomerName}
              customerMobile={customerMobile}
              onCustomerMobileChange={setCustomerMobile}
              cashReceivedInput={cashReceivedInput}
              onCashReceivedChange={(val) => {
                setCashReceivedInput(val);
                setCheckoutError(null);
              }}
              isSubmitting={isSubmitting}
              checkoutError={checkoutError}
              onCompleteSale={() => void handleCompleteSale()}
              onHoldSale={() => void handleHoldSale()}
              onCancelSale={() => setIsCancelOpen(true)}
            />
          </div>
        </div>
      </div>

      {/* Modals */}
      <ReceiptModal sale={activeReceipt} onClose={() => setActiveReceipt(null)} />

      <SalesHistoryModal
        isOpen={isHistoryOpen}
        sales={sales}
        onClose={() => setIsHistoryOpen(false)}
        onOpenReceipt={(sale) => setActiveReceipt(sale)}
      />

      <HeldSalesModal
        isOpen={isHeldOpen}
        heldSales={heldSales}
        onClose={() => setIsHeldOpen(false)}
        onReopen={handleReopenHeldSale}
        onDelete={handleDeleteHeldSale}
      />

      <SalesReturnModal
        isOpen={isReturnOpen}
        sales={sales}
        returnsHistory={returnsHistory}
        onClose={() => setIsReturnOpen(false)}
        onProcessReturn={handleProcessReturn}
      />

      <CancelSaleModal
        isOpen={isCancelOpen}
        isCancelling={isCancelling}
        onClose={() => setIsCancelOpen(false)}
        onConfirm={handleConfirmCancelSale}
      />
    </>
  );
}
