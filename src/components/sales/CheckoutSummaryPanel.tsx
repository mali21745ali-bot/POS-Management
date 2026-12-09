import { AlertCircle, CheckCircle2, PauseCircle, XCircle } from 'lucide-react';
import { formatPKR, roundCurrency } from '../../utils/storage';

interface CheckoutSummaryPanelProps {
  hasItems: boolean;
  subtotal: number;
  discountInput: string;
  onDiscountChange: (value: string) => void;
  customerName: string;
  onCustomerNameChange: (value: string) => void;
  customerMobile: string;
  onCustomerMobileChange: (value: string) => void;
  cashReceivedInput: string;
  onCashReceivedChange: (value: string) => void;
  isSubmitting: boolean;
  checkoutError: string | null;
  onCompleteSale: () => void;
  onHoldSale: () => void;
  onCancelSale: () => void;
}

export function CheckoutSummaryPanel({
  hasItems,
  subtotal,
  discountInput,
  onDiscountChange,
  customerName,
  onCustomerNameChange,
  customerMobile,
  onCustomerMobileChange,
  cashReceivedInput,
  onCashReceivedChange,
  isSubmitting,
  checkoutError,
  onCompleteSale,
  onHoldSale,
  onCancelSale,
}: CheckoutSummaryPanelProps) {
  const rawDiscount = discountInput.trim() === '' ? 0 : Number(discountInput);
  const isDiscountInvalid =
    discountInput.trim() !== '' && (!Number.isFinite(rawDiscount) || rawDiscount < 0 || rawDiscount > subtotal);

  const validDiscount = isDiscountInvalid ? 0 : roundCurrency(Math.max(0, rawDiscount));
  const grandTotal = roundCurrency(Math.max(0, subtotal - validDiscount));

  const rawCash = cashReceivedInput.trim() === '' ? NaN : Number(cashReceivedInput);
  const hasCashInput = cashReceivedInput.trim() !== '';
  const isCashValidNumber = Number.isFinite(rawCash) && rawCash >= 0;
  const changeReturn = isCashValidNumber ? roundCurrency(rawCash - grandTotal) : null;
  const isCashShort = hasItems && hasCashInput && isCashValidNumber && rawCash < grandTotal;

  return (
    <aside
      aria-label="Billing Summary and Cash Payment"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
    >
      <h2 className="border-b border-slate-200 pb-3.5 text-base font-semibold text-[#0F294A]">
        Payment &amp; Checkout
      </h2>

      {/* Totals & Discount */}
      <div className="mt-4 space-y-3.5">
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-600">Subtotal</span>
          <span className="font-mono font-semibold tabular-nums text-slate-900">{formatPKR(subtotal)}</span>
        </div>

        <div>
          <label htmlFor="sales-discount-input" className="mb-1.5 block text-xs font-medium text-slate-700">
            Discount (PKR)
          </label>
          <div
            className={`flex items-center overflow-hidden rounded-lg border bg-white focus-within:ring-2 ${
              isDiscountInvalid
                ? 'border-red-500 focus-within:border-red-600 focus-within:ring-red-100'
                : 'border-slate-300 focus-within:border-[#0F294A] focus-within:ring-[#0F294A]/15'
            }`}
          >
            <span className="border-r border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-[#0F294A]">
              PKR
            </span>
            <input
              id="sales-discount-input"
              type="number"
              min="0"
              step="any"
              value={discountInput}
              onChange={(e) => onDiscountChange(e.target.value)}
              placeholder="0"
              className="w-full bg-transparent px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:outline-none"
            />
          </div>
          {isDiscountInvalid && (
            <p className="mt-1 flex items-center gap-1 text-xs font-medium text-red-600">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>Discount cannot exceed subtotal ({formatPKR(subtotal)}).</span>
            </p>
          )}
        </div>

        <div className="flex items-center justify-between border-y border-slate-200 py-3">
          <span className="text-sm font-semibold text-slate-900">Grand Total</span>
          <span className="font-mono text-lg font-bold tabular-nums text-[#0F294A]">{formatPKR(grandTotal)}</span>
        </div>
      </div>

      {/* Optional Customer Details */}
      <div className="mt-5 space-y-3 border-b border-slate-200 pb-5">
        <p className="text-xs font-semibold tracking-wide text-slate-600">Customer Details (Optional)</p>
        <div>
          <label htmlFor="sales-customer-name" className="mb-1 block text-xs font-medium text-slate-700">
            Customer Name
          </label>
          <input
            id="sales-customer-name"
            type="text"
            value={customerName}
            onChange={(e) => onCustomerNameChange(e.target.value)}
            placeholder="Optional customer name"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0F294A] focus:ring-2 focus:ring-[#0F294A]/15 focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="sales-customer-mobile" className="mb-1 block text-xs font-medium text-slate-700">
            Mobile Number
          </label>
          <input
            id="sales-customer-mobile"
            type="tel"
            value={customerMobile}
            onChange={(e) => onCustomerMobileChange(e.target.value)}
            placeholder="Optional mobile number"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-[#0F294A] focus:ring-2 focus:ring-[#0F294A]/15 focus:outline-none"
          />
        </div>
      </div>

      {/* Cash Payment Only */}
      <div className="mt-5 space-y-3.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold tracking-wide text-slate-600">Cash Payment</span>
          <span className="text-xs font-medium text-[#0F294A]">Cash Only</span>
        </div>

        <div>
          <label htmlFor="sales-cash-received" className="mb-1.5 block text-xs font-medium text-slate-700">
            Cash Received (PKR)
          </label>
          <div
            className={`flex items-center overflow-hidden rounded-lg border bg-white focus-within:ring-2 ${
              isCashShort
                ? 'border-red-500 focus-within:border-red-600 focus-within:ring-red-100'
                : 'border-slate-300 focus-within:border-[#0F294A] focus-within:ring-[#0F294A]/15'
            }`}
          >
            <span className="border-r border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-[#0F294A]">
              PKR
            </span>
            <input
              id="sales-cash-received"
              type="number"
              min="0"
              step="any"
              value={cashReceivedInput}
              onChange={(e) => onCashReceivedChange(e.target.value)}
              placeholder="Enter cash received"
              className="w-full bg-transparent px-3 py-2.5 font-mono text-sm tabular-nums text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
          <span className="text-xs font-medium text-slate-700">Change Return</span>
          <span
            className={`font-mono text-sm font-bold tabular-nums ${
              isCashShort ? 'text-red-600' : 'text-[#0F294A]'
            }`}
          >
            {changeReturn !== null && changeReturn >= 0 ? formatPKR(changeReturn) : 'PKR 0'}
          </span>
        </div>

        {isCashShort && (
          <p className="flex items-center gap-1.5 text-xs font-medium text-red-600">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>Cash received is less than Grand Total by {formatPKR(grandTotal - rawCash)}.</span>
          </p>
        )}

        {checkoutError && (
          <p className="flex items-center gap-1.5 text-xs font-medium text-red-600" role="alert">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{checkoutError}</span>
          </p>
        )}
      </div>

      {/* Sale Action Buttons */}
      <div className="mt-6 space-y-2.5">
        <button
          type="button"
          onClick={onCompleteSale}
          disabled={isSubmitting || !hasItems || isDiscountInvalid}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F294A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#173A67] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
        >
          <CheckCircle2 className="h-4 w-4" />
          <span>{isSubmitting ? 'Processing Sale...' : 'Complete Sale'}</span>
        </button>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onHoldSale}
            disabled={isSubmitting || !hasItems}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0F294A] transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
          >
            <PauseCircle className="h-3.5 w-3.5" />
            <span>Hold Sale</span>
          </button>
          <button
            type="button"
            onClick={onCancelSale}
            disabled={isSubmitting || !hasItems}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
          >
            <XCircle className="h-3.5 w-3.5" />
            <span>Cancel Sale</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
