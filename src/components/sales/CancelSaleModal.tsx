import { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface CancelSaleModalProps {
  isOpen: boolean;
  isCancelling: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export function CancelSaleModal({ isOpen, isCancelling, onClose, onConfirm }: CancelSaleModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isCancelling) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isCancelling, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-sale-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isCancelling) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h2 id="cancel-sale-title" className="text-base font-semibold text-slate-900">
                Cancel Sale
              </h2>
              <p className="text-xs text-slate-500">No stock will be deducted.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isCancelling}
            aria-label="Close"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 py-5">
          <p className="text-sm text-slate-600">
            Are you sure you want to cancel the current unpaid sale? The cart will be cleared and marked as cancelled.
          </p>
        </div>

        <div className="flex flex-col-reverse gap-2.5 border-t border-slate-200 px-6 py-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={isCancelling}
            className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Keep Sale
          </button>
          <button
            type="button"
            onClick={() => void onConfirm()}
            disabled={isCancelling}
            className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
          >
            {isCancelling ? 'Cancelling...' : 'Confirm Cancel Sale'}
          </button>
        </div>
      </div>
    </div>
  );
}
