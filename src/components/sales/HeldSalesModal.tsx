import { useEffect, useState } from 'react';
import { Play, Trash2, X } from 'lucide-react';
import type { HeldSaleRecord } from '../../types/sale';
import { formatPKR, formatSaleDate, formatSaleTime } from '../../utils/storage';

interface HeldSalesModalProps {
  isOpen: boolean;
  heldSales: HeldSaleRecord[];
  onClose: () => void;
  onReopen: (heldSale: HeldSaleRecord) => void;
  onDelete: (id: string) => Promise<void>;
}

export function HeldSalesModal({ isOpen, heldSales, onClose, onReopen, onDelete }: HeldSalesModalProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setConfirmDeleteId(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleDeleteConfirmed = async (id: string) => {
    setIsDeleting(true);
    try {
      await onDelete(id);
      setConfirmDeleteId(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="held-sales-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="held-sales-title" className="text-lg font-semibold text-[#0F294A]">
            Held Sales
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Held Sales"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {heldSales.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 py-12 text-center text-sm text-slate-600">
              No held sales right now.
            </div>
          ) : (
            <div className="space-y-3">
              {heldSales.map((held) => {
                const subtotal = held.items.reduce((sum, i) => sum + i.totalPrice, 0);
                const isConfirming = confirmDeleteId === held.id;

                return (
                  <div
                    key={held.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:bg-slate-50/50"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {held.customerName || 'Walk-in Customer'}
                          {held.customerMobile ? ` · ${held.customerMobile}` : ''}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Held on {formatSaleDate(held.createdAt)} at {formatSaleTime(held.createdAt)} ·{' '}
                          <span className="font-mono font-medium text-slate-700">
                            {held.items.length} {held.items.length === 1 ? 'item' : 'items'}
                          </span>{' '}
                          ·{' '}
                          <span className="font-mono font-semibold text-[#0F294A]">{formatPKR(subtotal)}</span>
                        </p>
                      </div>

                      {isConfirming ? (
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium text-red-600">Delete held sale?</span>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => void handleDeleteConfirmed(held.id)}
                            className="inline-flex min-h-[36px] items-center rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmDeleteId(null)}
                            className="inline-flex min-h-[36px] items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onReopen(held)}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0F294A] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#173A67] whitespace-nowrap"
                          >
                            <Play className="h-3.5 w-3.5" />
                            <span>Reopen Sale</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(held.id)}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 whitespace-nowrap"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
