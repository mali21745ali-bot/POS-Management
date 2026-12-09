import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, ImagePlus, ScanBarcode, Trash2, Upload, X } from 'lucide-react';
import type { PosItem, PosItemFormValues } from '../types/item';
import {
  DEFAULT_LOW_STOCK_LIMIT,
  formatQuantity,
  getLowStockLimit,
  readImageFileAsDataUrl,
} from '../utils/storage';
import {
  getItemUnitType,
  getUnitDefinition,
  ITEM_UNIT_OPTIONS,
  type ItemUnitType,
} from '../utils/units';

interface ItemModalProps {
  isOpen: boolean;
  editingItem: PosItem | null;
  existingItems: PosItem[];
  onClose: () => void;
  onSave: (values: {
    name: string;
    quantity: number;
    unitType: ItemUnitType;
    price: number;
    lowStockLimit: number;
    barcode?: string;
    photo: string | null;
  }) => Promise<void>;
}

interface FormErrors {
  name?: string;
  quantity?: string;
  price?: string;
  lowStockLimit?: string;
  barcode?: string;
  unitChange?: string;
  photo?: string;
}

export function ItemModal({ isOpen, editingItem, existingItems, onClose, onSave }: ItemModalProps) {
  const [formValues, setFormValues] = useState<PosItemFormValues>({
    name: '',
    quantity: '',
    unitType: 'piece',
    price: '',
    lowStockLimit: String(DEFAULT_LOW_STOCK_LIMIT),
    barcode: '',
    photo: null,
  });
  const [unitChangeConfirmed, setUnitChangeConfirmed] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isReadingImage, setIsReadingImage] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const nameInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    if (editingItem) {
      setFormValues({
        name: editingItem.name,
        quantity: String(editingItem.quantity),
        unitType: getItemUnitType(editingItem),
        price: String(editingItem.price),
        lowStockLimit: String(getLowStockLimit(editingItem)),
        barcode: editingItem.barcode ?? '',
        photo: editingItem.photo,
      });
    } else {
      setFormValues({
        name: '',
        quantity: '',
        unitType: 'piece',
        price: '',
        lowStockLimit: String(DEFAULT_LOW_STOCK_LIMIT),
        barcode: '',
        photo: null,
      });
    }
    setUnitChangeConfirmed(false);
    setErrors({});
    setIsSaving(false);
    setIsReadingImage(false);
    setIsDragging(false);

    const timer = window.setTimeout(() => {
      nameInputRef.current?.focus();
    }, 20);

    return () => window.clearTimeout(timer);
  }, [isOpen, editingItem]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSaving) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSaving, onClose]);

  if (!isOpen) return null;

  const selectedUnitDef = getUnitDefinition(formValues.unitType);
  const originalUnitType = editingItem ? getItemUnitType(editingItem) : null;
  const hasUnitChangedInEdit = Boolean(editingItem && originalUnitType && originalUnitType !== formValues.unitType);

  const handleImageSelection = async (file: File | null | undefined) => {
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrors((prev) => ({
        ...prev,
        photo: 'Please select a valid image file (PNG, JPG, WEBP, or GIF).',
      }));
      return;
    }

    setIsReadingImage(true);
    setErrors((prev) => ({ ...prev, photo: undefined }));
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      setFormValues((prev) => ({ ...prev, photo: dataUrl }));
    } catch {
      setErrors((prev) => ({
        ...prev,
        photo: 'Could not load the selected image. Please try another file.',
      }));
    } finally {
      setIsReadingImage(false);
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    void handleImageSelection(file);
    event.target.value = '';
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    void handleImageSelection(file);
  };

  const validate = (): {
    isValid: boolean;
    parsed?: {
      name: string;
      quantity: number;
      unitType: ItemUnitType;
      price: number;
      lowStockLimit: number;
      barcode?: string;
      photo: string | null;
    };
  } => {
    const nextErrors: FormErrors = {};
    const trimmedName = formValues.name.trim();
    const trimmedBarcode = formValues.barcode.trim();
    const parsedQuantity = Number(formValues.quantity);
    const parsedPrice = Number(formValues.price);
    const parsedLowStockLimit =
      formValues.lowStockLimit.trim() === ''
        ? DEFAULT_LOW_STOCK_LIMIT
        : Number(formValues.lowStockLimit);

    if (!trimmedName) {
      nextErrors.name = 'Item name is required.';
    }

    if (formValues.quantity.trim() === '') {
      nextErrors.quantity = 'Item quantity is required.';
    } else if (
      !Number.isFinite(parsedQuantity) ||
      (editingItem ? parsedQuantity < 0 : parsedQuantity <= 0)
    ) {
      nextErrors.quantity = editingItem
        ? 'Item quantity cannot be negative.'
        : 'Item quantity must be a positive number greater than 0.';
    }

    if (formValues.price.trim() === '') {
      nextErrors.price = 'Item price is required.';
    } else if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      nextErrors.price = 'Item price must be greater than 0 PKR.';
    }

    if (!Number.isFinite(parsedLowStockLimit) || parsedLowStockLimit < 0) {
      nextErrors.lowStockLimit = 'Low stock limit must be 0 or greater.';
    }

    if (trimmedBarcode !== '') {
      const normalized = trimmedBarcode.toLowerCase();
      const duplicateItem = existingItems.find(
        (item) =>
          item.id !== editingItem?.id &&
          typeof item.barcode === 'string' &&
          item.barcode.trim().toLowerCase() === normalized,
      );
      if (duplicateItem) {
        nextErrors.barcode = `Barcode "${trimmedBarcode}" is already assigned to "${duplicateItem.name}".`;
      }
    }

    if (hasUnitChangedInEdit && !unitChangeConfirmed) {
      nextErrors.unitChange = `Please confirm quantity, limit, and price match ${selectedUnitDef.shortLabel} before saving.`;
    }

    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      return { isValid: false };
    }

    return {
      isValid: true,
      parsed: {
        name: trimmedName,
        quantity: parsedQuantity,
        unitType: formValues.unitType,
        price: parsedPrice,
        lowStockLimit: parsedLowStockLimit,
        barcode: trimmedBarcode !== '' ? trimmedBarcode : undefined,
        photo: formValues.photo,
      },
    };
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving || isReadingImage) return;

    const result = validate();
    if (!result.isValid || !result.parsed) return;

    setIsSaving(true);
    try {
      await onSave(result.parsed);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) {
          onClose();
        }
      }}
    >
      <div className="flex h-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-lg min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl sm:max-h-[min(90dvh,800px)]">
        {/* Fixed Modal Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-5 py-3.5 sm:px-6 sm:py-4">
          <h2 id="item-modal-title" className="text-lg font-semibold text-[#0F294A]">
            {editingItem ? 'Edit Item' : 'Add Item'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Close popup"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F294A] disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form wrapper spans scrollable body and fixed footer */}
        <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {/* Independently Scrollable Form Body */}
          <div className="min-h-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto overscroll-contain px-5 py-4 sm:space-y-5 sm:px-6 sm:py-5">
          {/* Field 1: Item Name */}
          <div>
            <label htmlFor="item-name-input" className="mb-1.5 block text-sm font-medium text-slate-800">
              Item Name <span className="text-red-600">*</span>
            </label>
            <input
              ref={nameInputRef}
              id="item-name-input"
              type="text"
              value={formValues.name}
              onChange={(e) => {
                setFormValues((prev) => ({ ...prev, name: e.target.value }));
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="e.g., Sugar, Milk, Eggs, Soap"
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'item-name-error' : undefined}
              className={`w-full rounded-lg border px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none ${
                errors.name
                  ? 'border-red-500 bg-red-50/40 focus:border-red-600 focus:ring-2 focus:ring-red-100'
                  : 'border-slate-300 bg-white focus:border-[#0F294A] focus:ring-2 focus:ring-[#0F294A]/15'
              }`}
            />
            {errors.name && (
              <p id="item-name-error" className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-600">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{errors.name}</span>
              </p>
            )}
          </div>

          {/* Field 2 & Field 3: Item Quantity & Unit Type */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Field 2: Item Quantity */}
            <div>
              <label htmlFor="item-quantity-input" className="mb-1.5 block text-sm font-medium text-slate-800">
                Item Quantity ({selectedUnitDef.shortLabel}) <span className="text-red-600">*</span>
              </label>
              <input
                id="item-quantity-input"
                type="number"
                min={editingItem ? '0' : '0.001'}
                step="any"
                value={formValues.quantity}
                onChange={(e) => {
                  setFormValues((prev) => ({ ...prev, quantity: e.target.value }));
                  if (errors.quantity) setErrors((prev) => ({ ...prev, quantity: undefined }));
                }}
                placeholder="e.g., 50"
                aria-invalid={Boolean(errors.quantity)}
                aria-describedby={errors.quantity ? 'item-quantity-error' : undefined}
                className={`w-full rounded-lg border px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 placeholder:font-sans placeholder:text-slate-400 transition-colors focus:outline-none ${
                  errors.quantity
                    ? 'border-red-500 bg-red-50/40 focus:border-red-600 focus:ring-2 focus:ring-red-100'
                    : 'border-slate-300 bg-white focus:border-[#0F294A] focus:ring-2 focus:ring-[#0F294A]/15'
                }`}
              />
              {errors.quantity && (
                <p
                  id="item-quantity-error"
                  className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-600"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{errors.quantity}</span>
                </p>
              )}
            </div>

            {/* Field 3: Unit Type */}
            <div>
              <label htmlFor="item-unit-select" className="mb-1.5 block text-sm font-medium text-slate-800">
                Unit Type <span className="text-red-600">*</span>
              </label>
              <select
                id="item-unit-select"
                value={formValues.unitType}
                onChange={(e) => {
                  const nextUnit = e.target.value as ItemUnitType;
                  setFormValues((prev) => ({ ...prev, unitType: nextUnit }));
                  setUnitChangeConfirmed(false);
                  if (errors.unitChange) setErrors((prev) => ({ ...prev, unitChange: undefined }));
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-[#0F294A] focus:ring-2 focus:ring-[#0F294A]/15 focus:outline-none"
              >
                {ITEM_UNIT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.dropdownLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {editingItem && !editingItem.unitType && !hasUnitChangedInEdit && (
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-600">
              No unit type was saved previously for this item (defaulting to Piece). Choose its actual unit above if needed.
            </p>
          )}

          {hasUnitChangedInEdit && originalUnitType && editingItem && (
            <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-900">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div className="space-y-1">
                  <p>
                    Unit Type changed from <strong>{getUnitDefinition(originalUnitType).shortLabel}</strong> to{' '}
                    <strong>{selectedUnitDef.shortLabel}</strong>. Existing stock and price were not altered
                    automatically.
                  </p>
                  <p className="font-mono text-[11px] text-amber-800">
                    Saved: {formatQuantity(editingItem.quantity)} {getUnitDefinition(originalUnitType).shortLabel} · PKR{' '}
                    {editingItem.price} / {getUnitDefinition(originalUnitType).shortLabel}
                  </p>
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2 pt-0.5 font-medium text-amber-950">
                <input
                  type="checkbox"
                  checked={unitChangeConfirmed}
                  onChange={(e) => {
                    setUnitChangeConfirmed(e.target.checked);
                    if (errors.unitChange) setErrors((prev) => ({ ...prev, unitChange: undefined }));
                  }}
                  className="h-4 w-4 rounded border-amber-400 text-[#0F294A] focus:ring-[#0F294A]"
                />
                <span>
                  I confirm quantity, low stock limit, and price match {selectedUnitDef.shortLabel}
                </span>
              </label>
              {errors.unitChange && (
                <p className="flex items-center gap-1.5 font-medium text-red-600">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{errors.unitChange}</span>
                </p>
              )}
            </div>
          )}

          {/* Field 4: Item Price (PKR) */}
          <div>
            <label htmlFor="item-price-input" className="mb-1.5 block text-sm font-medium text-slate-800">
              Item Price (PKR per {selectedUnitDef.shortLabel}) <span className="text-red-600">*</span>
            </label>
            <div
              className={`flex items-center overflow-hidden rounded-lg border transition-colors focus-within:ring-2 ${
                errors.price
                  ? 'border-red-500 bg-red-50/40 focus-within:border-red-600 focus-within:ring-red-100'
                  : 'border-slate-300 bg-white focus-within:border-[#0F294A] focus-within:ring-[#0F294A]/15'
              }`}
            >
              <span className="border-r border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold tracking-wide text-[#0F294A] select-none">
                PKR
              </span>
              <input
                id="item-price-input"
                type="number"
                min="0.01"
                step="any"
                value={formValues.price}
                onChange={(e) => {
                  setFormValues((prev) => ({ ...prev, price: e.target.value }));
                  if (errors.price) setErrors((prev) => ({ ...prev, price: undefined }));
                }}
                placeholder={`e.g., 100 per ${selectedUnitDef.shortLabel}`}
                aria-invalid={Boolean(errors.price)}
                aria-describedby={errors.price ? 'item-price-error' : undefined}
                className="w-full bg-transparent px-3 py-2.5 font-mono text-sm tabular-nums text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:outline-none"
              />
              <span className="border-l border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-600 select-none whitespace-nowrap">
                / {selectedUnitDef.shortLabel}
              </span>
            </div>
            {errors.price && (
              <p id="item-price-error" className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-600">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{errors.price}</span>
              </p>
            )}
          </div>

          {/* Field 5 & Field 6: Low Stock Limit & Optional Barcode */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Low Stock Limit */}
            <div>
              <label htmlFor="item-low-stock-input" className="mb-1.5 block text-sm font-medium text-slate-800">
                Low Stock Limit ({selectedUnitDef.shortLabel})
              </label>
              <div
                className={`flex items-center overflow-hidden rounded-lg border transition-colors focus-within:ring-2 ${
                  errors.lowStockLimit
                    ? 'border-red-500 bg-red-50/40 focus-within:border-red-600 focus-within:ring-red-100'
                    : 'border-slate-300 bg-white focus-within:border-[#0F294A] focus-within:ring-[#0F294A]/15'
                }`}
              >
                <input
                  id="item-low-stock-input"
                  type="number"
                  min="0"
                  step="any"
                  value={formValues.lowStockLimit}
                  onChange={(e) => {
                    setFormValues((prev) => ({ ...prev, lowStockLimit: e.target.value }));
                    if (errors.lowStockLimit) setErrors((prev) => ({ ...prev, lowStockLimit: undefined }));
                  }}
                  placeholder={`e.g., 5`}
                  aria-invalid={Boolean(errors.lowStockLimit)}
                  aria-describedby={errors.lowStockLimit ? 'item-low-stock-error' : undefined}
                  className="w-full bg-transparent px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:outline-none"
                />
                <span className="border-l border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-600 select-none whitespace-nowrap">
                  {selectedUnitDef.shortLabel}
                </span>
              </div>
              {errors.lowStockLimit && (
                <p
                  id="item-low-stock-error"
                  className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-600"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{errors.lowStockLimit}</span>
                </p>
              )}
            </div>

            {/* Barcode (Optional) */}
            <div>
              <label htmlFor="item-barcode-input" className="mb-1.5 block text-sm font-medium text-slate-800">
                Barcode <span className="text-xs font-normal text-slate-500">(Optional)</span>
              </label>
              <div className="relative">
                <ScanBarcode className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="item-barcode-input"
                  type="text"
                  value={formValues.barcode}
                  onChange={(e) => {
                    setFormValues((prev) => ({ ...prev, barcode: e.target.value }));
                    if (errors.barcode) setErrors((prev) => ({ ...prev, barcode: undefined }));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                    }
                  }}
                  placeholder="Scan or enter barcode"
                  aria-invalid={Boolean(errors.barcode)}
                  aria-describedby={errors.barcode ? 'item-barcode-error' : undefined}
                  className={`w-full rounded-lg border py-2.5 pr-3 pl-9 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 transition-colors focus:outline-none ${
                    errors.barcode
                      ? 'border-red-500 bg-red-50/40 focus:border-red-600 focus:ring-2 focus:ring-red-100'
                      : 'border-slate-300 bg-white focus:border-[#0F294A] focus:ring-2 focus:ring-[#0F294A]/15'
                  }`}
                />
              </div>
              {errors.barcode && (
                <p
                  id="item-barcode-error"
                  className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-600"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{errors.barcode}</span>
                </p>
              )}
            </div>
          </div>

          {/* Field 5: Item Photo */}
          <div>
            <label htmlFor="item-photo-input" className="mb-1.5 block text-sm font-medium text-slate-800">
              Item Photo
            </label>

            <input
              ref={fileInputRef}
              id="item-photo-input"
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="sr-only"
            />

            {formValues.photo ? (
              <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3.5">
                  <img
                    src={formValues.photo}
                    alt={formValues.name.trim() ? `${formValues.name.trim()} preview` : 'Selected item preview'}
                    referrerPolicy="no-referrer"
                    className="h-20 w-20 shrink-0 rounded-lg border border-slate-200 bg-white object-cover"
                  />
                  <div>
                    <p className="text-sm font-medium text-slate-900">Image Preview</p>
                    <p className="mt-0.5 text-xs text-slate-500">Ready to save with item</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Change</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormValues((prev) => ({ ...prev, photo: null }))}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Remove</span>
                  </button>
                </div>
              </div>
            ) : (
              <div
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-6 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F294A] ${
                  isDragging
                    ? 'border-[#0F294A] bg-[#0F294A]/5'
                    : 'border-slate-300 bg-slate-50/70 hover:border-[#0F294A]/60 hover:bg-slate-50'
                }`}
              >
                <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-[#0F294A] shadow-xs">
                  <ImagePlus className="h-5 w-5" />
                </div>
                <p className="text-sm font-medium text-slate-800">
                  {isReadingImage ? 'Processing image...' : 'Click to upload item photo'}
                </p>
                <p className="mt-1 text-xs text-slate-500">PNG, JPG, or WEBP from your device</p>
              </div>
            )}

            {errors.photo && (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-600">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{errors.photo}</span>
              </p>
            )}
          </div>

          </div>

          {/* Fixed Footer Buttons */}
          <div className="flex shrink-0 flex-col-reverse gap-2.5 border-t border-slate-200 bg-white px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-6 sm:py-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="inline-flex min-h-[42px] items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F294A] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || isReadingImage}
              className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[#0F294A] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#173A67] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F294A] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {isSaving ? 'Saving...' : 'Save Item'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
