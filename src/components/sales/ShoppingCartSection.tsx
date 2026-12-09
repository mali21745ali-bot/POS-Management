import { useState } from 'react';
import { AlertCircle, Check, Pencil, ShoppingBag, Trash2, X } from 'lucide-react';
import type { PosItem } from '../../types/item';
import type { CartItem, UnitMode } from '../../types/sale';
import { formatPKR, formatQuantity, roundCurrency } from '../../utils/storage';
import {
  convertQuantityBetweenUnits,
  formatConvertedEquivalence,
  getAllowedSaleUnits,
  getItemUnitType,
  getUnitDefinition,
  roundStockQuantity,
  supportsAmountToQuantityBilling,
} from '../../utils/units';

interface ShoppingCartSectionProps {
  cartItems: CartItem[];
  inventoryItems: PosItem[];
  onUpdateLine: (lineId: string, updated: Omit<CartItem, 'lineId'>) => void;
  onRemoveLine: (lineId: string) => void;
}

export function ShoppingCartSection({
  cartItems,
  inventoryItems,
  onUpdateLine,
  onRemoveLine,
}: ShoppingCartSectionProps) {
  const [editingLineId, setEditingLineId] = useState<string | null>(null);
  const [editUnitMode, setEditUnitMode] = useState<UnitMode>('piece');
  const [editQty, setEditQty] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editDriver, setEditDriver] = useState<'quantity' | 'amount'>('quantity');
  const [editError, setEditError] = useState<string | null>(null);

  const startEditing = (line: CartItem) => {
    setEditingLineId(line.lineId);
    setEditUnitMode(line.unitMode);
    setEditQty(String(line.soldQuantity ?? line.stockQuantity));
    setEditAmount(String(line.totalPrice));
    setEditDriver('quantity');
    setEditError(null);
  };

  const cancelEditing = () => {
    setEditingLineId(null);
    setEditError(null);
  };

  const handleEditSave = (line: CartItem) => {
    setEditError(null);
    const inventoryItem = inventoryItems.find((i) => i.id === line.itemId);
    const baseUnit = inventoryItem ? getItemUnitType(inventoryItem) : line.itemUnitType;
    const baseUnitDef = getUnitDefinition(baseUnit);
    const totalInventory = inventoryItem?.quantity ?? 0;

    const otherCartStock = cartItems
      .filter((c) => c.itemId === line.itemId && c.lineId !== line.lineId)
      .reduce((sum, c) => sum + c.stockQuantity, 0);
    const maxAllowed = Math.max(0, roundStockQuantity(totalInventory - otherCartStock));

    let stockQuantity = 0;
    let soldQuantity = 0;
    let totalPrice = 0;

    if (supportsAmountToQuantityBilling(baseUnit) && editDriver === 'amount') {
      const amt = Number(editAmount);
      if (!Number.isFinite(amt) || amt <= 0) {
        setEditError('Amount must be greater than 0 PKR.');
        return;
      }
      const exactBase = amt / line.unitPrice;
      stockQuantity = roundStockQuantity(exactBase);
      soldQuantity = roundStockQuantity(convertQuantityBetweenUnits(exactBase, baseUnit, editUnitMode));
      totalPrice = roundCurrency(amt);
    } else {
      const qty = Number(editQty);
      if (!Number.isFinite(qty) || qty <= 0) {
        setEditError('Quantity must be greater than 0.');
        return;
      }
      const exactBase = convertQuantityBetweenUnits(qty, editUnitMode, baseUnit);
      stockQuantity = roundStockQuantity(exactBase);
      soldQuantity = roundStockQuantity(qty);
      const amtNum = Number(editAmount);
      totalPrice =
        !supportsAmountToQuantityBilling(baseUnit) && Number.isFinite(amtNum) && amtNum > 0 && editDriver === 'amount'
          ? roundCurrency(amtNum)
          : roundCurrency(exactBase * line.unitPrice);
    }

    if (stockQuantity <= 0) {
      setEditError('Quantity must be greater than 0.');
      return;
    }

    if (stockQuantity > maxAllowed + 1e-6) {
      setEditError(`Exceeds available stock (${formatQuantity(maxAllowed)} ${baseUnitDef.shortLabel}).`);
      return;
    }

    const isMass = baseUnit === 'kg' || baseUnit === 'gram';
    const weightKg = isMass ? roundStockQuantity(convertQuantityBetweenUnits(stockQuantity, baseUnit, 'kg')) : null;
    const weightGrams = weightKg !== null ? Math.round(weightKg * 1000) : null;

    onUpdateLine(line.lineId, {
      itemId: line.itemId,
      itemName: line.itemName,
      unitMode: editUnitMode,
      itemUnitType: baseUnit,
      soldQuantity,
      stockQuantity,
      weightKg,
      weightGrams,
      unitPrice: line.unitPrice,
      totalPrice,
    });
    setEditingLineId(null);
  };

  return (
    <section
      aria-label="Shopping Cart"
      className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <ShoppingBag className="h-4 w-4 text-[#0F294A]" />
          <h2 className="text-base font-semibold text-[#0F294A]">Shopping Cart</h2>
        </div>
        <span className="font-mono text-xs font-medium tabular-nums text-slate-600">
          {cartItems.length} {cartItems.length === 1 ? 'item' : 'items'}
        </span>
      </div>

      {cartItems.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-700">Your shopping cart is empty</p>
          <p className="mt-1 text-xs text-slate-500">
            Search or scan an item above and click Add to Cart to start billing.
          </p>
        </div>
      ) : (
        <>
          {/* Table Header (Desktop) */}
          <div className="hidden border-b border-slate-200 bg-slate-50/80 px-6 py-3 md:grid md:grid-cols-12 md:items-center md:gap-3">
            <div className="col-span-4 text-xs font-semibold text-slate-600">Item Name</div>
            <div className="col-span-2 text-right text-xs font-semibold text-slate-600">Qty / Unit</div>
            <div className="col-span-2 text-right text-xs font-semibold text-slate-600">Unit Price</div>
            <div className="col-span-2 text-right text-xs font-semibold text-slate-600">Total Price</div>
            <div className="col-span-2 text-right text-xs font-semibold text-slate-600">Actions</div>
          </div>

          <ul className="divide-y divide-slate-100">
            {cartItems.map((line) => {
              const isEditing = editingLineId === line.lineId;
              const baseUnit = line.itemUnitType ?? (line.unitMode === 'gram' ? 'kg' : line.unitMode);
              const baseUnitDef = getUnitDefinition(baseUnit);
              const allowedUnits = getAllowedSaleUnits(baseUnit);
              const isDual = supportsAmountToQuantityBilling(baseUnit);

              if (isEditing) {
                const editUnitDef = getUnitDefinition(editUnitMode);
                return (
                  <li key={line.lineId} className="bg-slate-50/90 px-5 py-4 sm:px-6">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">{line.itemName}</span>
                      <span className="font-mono text-xs text-slate-500">
                        Unit Price: {formatPKR(line.unitPrice)} / {baseUnitDef.shortLabel}
                      </span>
                    </div>

                    {allowedUnits.length > 1 && (
                      <div className="mb-3 flex items-center gap-2">
                        <span className="text-xs font-medium text-slate-600">Sale Unit:</span>
                        {allowedUnits.map((unitOpt) => (
                          <button
                            key={unitOpt}
                            type="button"
                            onClick={() => {
                              if (unitOpt === editUnitMode) return;
                              const num = Number(editQty);
                              if (editQty.trim() !== '' && Number.isFinite(num) && num > 0) {
                                const conv = convertQuantityBetweenUnits(num, editUnitMode, unitOpt);
                                setEditQty(
                                  unitOpt === 'gram' || unitOpt === 'ml'
                                    ? String(Math.round(conv))
                                    : String(roundStockQuantity(conv)),
                                );
                              }
                              setEditUnitMode(unitOpt);
                            }}
                            className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
                              editUnitMode === unitOpt
                                ? 'border-[#0F294A] bg-[#0F294A] text-white'
                                : 'border-slate-300 bg-white text-slate-700'
                            }`}
                          >
                            {getUnitDefinition(unitOpt).shortLabel}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-12">
                      <div className="sm:col-span-4">
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Quantity ({editUnitDef.shortLabel})
                        </label>
                        <input
                          type="number"
                          min="0.001"
                          step={editUnitMode === 'gram' || editUnitMode === 'ml' || editUnitMode === 'piece' ? '1' : '0.001'}
                          value={editQty}
                          onChange={(e) => {
                            const val = e.target.value;
                            setEditDriver('quantity');
                            setEditQty(val);
                            const num = Number(val);
                            if (Number.isFinite(num) && num > 0) {
                              const baseQty = convertQuantityBetweenUnits(num, editUnitMode, baseUnit);
                              setEditAmount(String(roundCurrency(baseQty * line.unitPrice)));
                            } else {
                              setEditAmount('');
                            }
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-[#0F294A] focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-4">
                        <label className="mb-1 block text-xs font-medium text-slate-700">Amount (PKR)</label>
                        <input
                          type="number"
                          min="0.01"
                          step="any"
                          value={editAmount}
                          onChange={(e) => {
                            const val = e.target.value;
                            setEditDriver('amount');
                            setEditAmount(val);
                            const num = Number(val);
                            if (Number.isFinite(num) && num > 0 && line.unitPrice > 0 && isDual) {
                              const baseQty = num / line.unitPrice;
                              const conv = convertQuantityBetweenUnits(baseQty, baseUnit, editUnitMode);
                              setEditQty(
                                editUnitMode === 'gram' || editUnitMode === 'ml'
                                  ? String(Math.round(conv))
                                  : String(roundStockQuantity(conv)),
                              );
                            }
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-[#0F294A] focus:outline-none"
                        />
                      </div>

                      <div className="flex gap-2 sm:col-span-4 sm:justify-end">
                        <button
                          type="button"
                          onClick={() => handleEditSave(line)}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-[#0F294A] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#173A67]"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Save</span>
                        </button>
                        <button
                          type="button"
                          onClick={cancelEditing}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Cancel</span>
                        </button>
                      </div>
                    </div>

                    {editError && (
                      <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-red-600">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        <span>{editError}</span>
                      </p>
                    )}
                  </li>
                );
              }

              const measureLabel = formatConvertedEquivalence(
                line.soldQuantity ?? line.stockQuantity,
                line.unitMode,
                line.stockQuantity,
                baseUnit,
              );

              return (
                <li key={line.lineId} className="transition-colors hover:bg-slate-50/70">
                  {/* Desktop Row */}
                  <div className="hidden px-6 py-3.5 md:grid md:grid-cols-12 md:items-center md:gap-3">
                    <div className="col-span-4 truncate text-sm font-semibold text-slate-900" title={line.itemName}>
                      {line.itemName}
                    </div>
                    <div className="col-span-2 text-right font-mono text-xs font-medium tabular-nums text-slate-700">
                      {measureLabel}
                    </div>
                    <div className="col-span-2 text-right font-mono text-xs tabular-nums text-slate-600">
                      {formatPKR(line.unitPrice)}/{baseUnitDef.shortLabel}
                    </div>
                    <div className="col-span-2 text-right font-mono text-sm font-semibold tabular-nums text-[#0F294A]">
                      {formatPKR(line.totalPrice)}
                    </div>
                    <div className="col-span-2 flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => startEditing(line)}
                        aria-label={`Edit ${line.itemName}`}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-[#0F294A] hover:bg-slate-50 whitespace-nowrap"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveLine(line.lineId)}
                        aria-label={`Remove ${line.itemName}`}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 whitespace-nowrap"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>

                  {/* Mobile Card Row */}
                  <div className="flex flex-col gap-2.5 p-4 md:hidden">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{line.itemName}</p>
                        <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-600">
                          {measureLabel} × {formatPKR(line.unitPrice)}/{baseUnitDef.shortLabel}
                        </p>
                      </div>
                      <p className="font-mono text-sm font-semibold tabular-nums text-[#0F294A]">
                        {formatPKR(line.totalPrice)}
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => startEditing(line)}
                        className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-[#0F294A]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveLine(line.lineId)}
                        className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-xs font-semibold text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
