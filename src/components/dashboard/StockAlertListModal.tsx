import { useEffect } from 'react';
import { AlertTriangle, Package, X } from 'lucide-react';
import type { PosItem } from '../../types/item';
import { formatPKR, formatQuantity, getLowStockLimit } from '../../utils/storage';
import { getItemUnitType, getUnitDefinition } from '../../utils/units';

interface StockAlertListModalProps {
  mode: 'low' | 'out' | null;
  items: PosItem[];
  onClose: () => void;
}

export function StockAlertListModal({ mode, items, onClose }: StockAlertListModalProps) {
  useEffect(() => {
    if (!mode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, onClose]);

  if (!mode) return null;

  const isOut = mode === 'out';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stock-alert-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className={`h-5 w-5 ${isOut ? 'text-red-600' : 'text-amber-600'}`} />
            <h2 id="stock-alert-modal-title" className="text-lg font-semibold text-[#0F294A]">
              {isOut ? 'Out of Stock Items' : 'Low Stock Alerts'} ({items.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {items.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 py-12 text-center text-sm text-slate-600">
              {isOut ? 'No out-of-stock items right now.' : 'No items are currently below their low stock limit.'}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {items.map((item) => {
                const unitDef = getUnitDefinition(getItemUnitType(item));
                const limit = getLowStockLimit(item);
                return (
                  <li key={item.id} className="flex items-center justify-between gap-4 px-4 py-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      {item.photo ? (
                        <img
                          src={item.photo}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="h-11 w-11 shrink-0 rounded-lg border border-slate-200 object-cover"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-[#0F294A]/70">
                          <Package className="h-5 w-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">{item.name}</p>
                        <p className="mt-0.5 font-mono text-xs text-slate-500">
                          {formatPKR(item.price)} / {unitDef.shortLabel}
                          {!isOut && ` · Limit: ${limit} ${unitDef.shortLabel}`}
                        </p>
                      </div>
                    </div>

                    <div className="text-right font-mono text-sm font-bold tabular-nums">
                      <span className={isOut ? 'text-red-600' : 'text-amber-700'}>
                        {formatQuantity(item.quantity)} {unitDef.shortLabel}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
