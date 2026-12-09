import { useState } from 'react';
import { Package, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import type { PosItem } from '../types/item';
import { formatPKR, formatQuantity, getLowStockLimit } from '../utils/storage';
import { getItemUnitType, getUnitDefinition } from '../utils/units';

interface ItemsListProps {
  items: PosItem[];
  totalCount: number;
  searchQuery: string;
  isLoading: boolean;
  onAddClick: () => void;
  onClearSearch: () => void;
  onEdit: (item: PosItem) => void;
  onDelete: (item: PosItem) => void;
}

function ItemThumbnail({ photo, name }: { photo: string | null; name: string }) {
  const [hasError, setHasError] = useState(false);

  if (!photo || hasError) {
    return (
      <div
        aria-label={`${name} placeholder`}
        className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-[#0F294A]/70"
      >
        <Package className="h-6 w-6" />
      </div>
    );
  }

  return (
    <img
      src={photo}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 bg-white object-cover"
    />
  );
}

export function ItemsList({
  items,
  totalCount,
  searchQuery,
  isLoading,
  onAddClick,
  onClearSearch,
  onEdit,
  onDelete,
}: ItemsListProps) {
  if (isLoading) {
    return (
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="divide-y divide-slate-100">
          {[1, 2, 3].map((row) => (
            <div key={row} className="flex items-center justify-between gap-4 px-6 py-4">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 animate-pulse rounded-lg bg-slate-100" />
                <div className="space-y-2">
                  <div className="h-4 w-40 animate-pulse rounded bg-slate-100" />
                  <div className="h-3 w-24 animate-pulse rounded bg-slate-100" />
                </div>
              </div>
              <div className="flex gap-2">
                <div className="h-9 w-20 animate-pulse rounded-lg bg-slate-100" />
                <div className="h-9 w-20 animate-pulse rounded-lg bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (totalCount === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-16 text-center shadow-xs">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-[#0F294A]">
          <Package className="h-7 w-7" />
        </div>
        <h2 className="text-base font-semibold text-slate-900">No items added yet</h2>
        <p className="mt-1.5 max-w-sm text-sm text-slate-500">
          Add your first supermarket item with its photo, quantity, unit type, and PKR price to build your items list.
        </p>
        <button
          type="button"
          onClick={onAddClick}
          className="mt-6 inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#0F294A] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#173A67] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F294A] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>Add Item</span>
        </button>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-14 text-center shadow-xs">
        <div className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500">
          <Search className="h-5 w-5" />
        </div>
        <h2 className="text-base font-semibold text-slate-900">No matching items</h2>
        <p className="mt-1 text-sm text-slate-500">
          No items match <span className="font-medium text-slate-700">&ldquo;{searchQuery}&rdquo;</span>.
        </p>
        <button
          type="button"
          onClick={onClearSearch}
          className="mt-5 inline-flex min-h-[40px] items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F294A] whitespace-nowrap shrink-0"
        >
          Clear Search
        </button>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
      {/* Desktop & Tablet Table Header */}
      <div className="hidden border-b border-slate-200 bg-slate-50/80 px-6 py-3.5 md:grid md:grid-cols-12 md:items-center md:gap-4">
        <div className="col-span-5 text-xs font-semibold tracking-wide text-slate-600">Item</div>
        <div className="col-span-2 text-right text-xs font-semibold tracking-wide text-slate-600">Quantity</div>
        <div className="col-span-2 text-right text-xs font-semibold tracking-wide text-slate-600">Price (PKR)</div>
        <div className="col-span-3 text-right text-xs font-semibold tracking-wide text-slate-600">Actions</div>
      </div>

      {/* Rows */}
      <ul className="divide-y divide-slate-100" aria-label="Items List">
        {items.map((item) => {
          const unitDef = getUnitDefinition(getItemUnitType(item));
          const lowLimit = getLowStockLimit(item);
          const isOut = item.quantity <= 0;
          const isLow = !isOut && item.quantity <= lowLimit;

          return (
            <li key={item.id} className="transition-colors hover:bg-slate-50/70">
              {/* Desktop & Tablet Row */}
              <div className="hidden px-6 py-4 md:grid md:grid-cols-12 md:items-center md:gap-4">
                <div className="col-span-5 flex min-w-0 items-center gap-4">
                  <ItemThumbnail photo={item.photo} name={item.name} />
                  <div className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-slate-900" title={item.name}>
                      {item.name}
                    </span>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500">
                      <span>
                        Min Limit: <span className="font-mono tabular-nums">{formatQuantity(lowLimit)} {unitDef.shortLabel}</span>
                      </span>
                      {item.barcode && (
                        <>
                          <span aria-hidden="true" className="text-slate-300">·</span>
                          <span className="font-mono">Barcode: {item.barcode}</span>
                        </>
                      )}
                      {isOut && <span className="font-semibold text-red-600">Out of Stock</span>}
                      {isLow && <span className="font-semibold text-amber-700">Low Stock</span>}
                    </div>
                  </div>
                </div>

                <div className="col-span-2 text-right font-mono text-sm font-medium tabular-nums text-slate-800">
                  {formatQuantity(item.quantity)} {unitDef.shortLabel}
                </div>

                <div className="col-span-2 text-right font-mono text-sm font-semibold tabular-nums text-[#0F294A]">
                  {formatPKR(item.price)}{' '}
                  <span className="text-xs font-normal text-slate-500">/ {unitDef.shortLabel}</span>
                </div>

                <div className="col-span-3 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => onEdit(item)}
                    aria-label={`Edit ${item.name}`}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0F294A] transition-colors hover:border-[#0F294A] hover:bg-[#0F294A]/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F294A] whitespace-nowrap shrink-0"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(item)}
                    aria-label={`Delete ${item.name}`}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-red-600 transition-colors hover:border-red-300 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>

              {/* Mobile Card Row */}
              <div className="flex flex-col gap-4 p-4 md:hidden">
                <div className="flex items-center gap-3.5">
                  <ItemThumbnail photo={item.photo} name={item.name} />
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-semibold text-slate-900">{item.name}</h3>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      <span>
                        Qty:{' '}
                        <span className="font-mono font-medium tabular-nums text-slate-900">
                          {formatQuantity(item.quantity)} {unitDef.shortLabel}
                        </span>
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-[#0F294A]">
                        {formatPKR(item.price)} / {unitDef.shortLabel}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500">
                      <span>
                        Min Limit: <span className="font-mono tabular-nums">{formatQuantity(lowLimit)} {unitDef.shortLabel}</span>
                      </span>
                      {item.barcode && (
                        <>
                          <span aria-hidden="true" className="text-slate-300">·</span>
                          <span className="font-mono">Barcode: {item.barcode}</span>
                        </>
                      )}
                    </div>
                    {isOut && <p className="mt-0.5 text-[11px] font-semibold text-red-600">Out of Stock</p>}
                    {isLow && <p className="mt-0.5 text-[11px] font-semibold text-amber-700">Low Stock</p>}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => onEdit(item)}
                    aria-label={`Edit ${item.name}`}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0F294A] transition-colors hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(item)}
                    aria-label={`Delete ${item.name}`}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-600 transition-colors hover:bg-red-50 whitespace-nowrap"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
