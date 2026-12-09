import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, Camera, Package, Plus, ScanBarcode, Search, X } from 'lucide-react';
import type { PosItem } from '../../types/item';
import type { CartItem, SaleRecord, UnitMode } from '../../types/sale';
import { computeTopSellingPosItems } from '../../utils/dashboardAnalytics';
import { formatPKR, formatQuantity, getLowStockLimit, roundCurrency } from '../../utils/storage';
import {
  convertQuantityBetweenUnits,
  formatConvertedEquivalence,
  getAllowedSaleUnits,
  getItemUnitType,
  getUnitDefinition,
  roundStockQuantity,
  supportsAmountToQuantityBilling,
} from '../../utils/units';

interface SmartItemBillingProps {
  items: PosItem[];
  sales: SaleRecord[];
  cartItems: CartItem[];
  onAddToCart: (line: Omit<CartItem, 'lineId'>) => void;
}

interface BarcodeDetectorResult {
  rawValue?: string;
}

interface BrowserBarcodeDetector {
  detect(source: HTMLVideoElement): Promise<BarcodeDetectorResult[]>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats?: string[] }) => BrowserBarcodeDetector;
  }
}

export function SmartItemBilling({ items, sales, cartItems, onAddToCart }: SmartItemBillingProps) {
  const [searchText, setSearchText] = useState('');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [saleUnit, setSaleUnit] = useState<UnitMode>('piece');

  // Quantity/Weight/Volume & Amount inputs (single active driver prevents calculation loops)
  const [quantityInput, setQuantityInput] = useState('1');
  const [amountInput, setAmountInput] = useState('');
  const [lastDriver, setLastDriver] = useState<'quantity' | 'amount'>('quantity');

  const [lookupMessage, setLookupMessage] = useState<string | null>(null);
  const [billingError, setBillingError] = useState<string | null>(null);

  const [supportsCameraScanner, setSupportsCameraScanner] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      'BarcodeDetector' in window &&
      typeof navigator.mediaDevices?.getUserMedia === 'function'
    ) {
      setSupportsCameraScanner(true);
    }
  }, []);

  const selectedItem = useMemo(
    () => items.find((item) => item.id === selectedItemId) ?? null,
    [items, selectedItemId],
  );

  const selectedItemBaseUnit = useMemo(
    () => (selectedItem ? getItemUnitType(selectedItem) : 'piece'),
    [selectedItem],
  );

  const allowedUnits = useMemo(
    () => getAllowedSaleUnits(selectedItemBaseUnit),
    [selectedItemBaseUnit],
  );

  const isConvertibleDualMode = useMemo(
    () => supportsAmountToQuantityBilling(selectedItemBaseUnit),
    [selectedItemBaseUnit],
  );

  useEffect(() => {
    if (!selectedItem) return;
    if (!allowedUnits.includes(saleUnit)) {
      setSaleUnit(selectedItemBaseUnit);
    }
  }, [selectedItem, selectedItemBaseUnit, allowedUnits, saleUnit]);

  const inCartStockForSelected = useMemo(() => {
    if (!selectedItem) return 0;
    return cartItems
      .filter((c) => c.itemId === selectedItem.id)
      .reduce((sum, c) => sum + c.stockQuantity, 0);
  }, [cartItems, selectedItem]);

  const remainingAvailableStock = useMemo(() => {
    if (!selectedItem) return 0;
    return Math.max(0, roundStockQuantity(selectedItem.quantity - inCartStockForSelected));
  }, [selectedItem, inCartStockForSelected]);

  const hasSearchQuery = searchText.trim().length > 0;

  const topBestSellingItems = useMemo(
    () => computeTopSellingPosItems(items, sales, 6),
    [items, sales],
  );

  const matchingItems = useMemo(() => {
    const query = searchText.trim().toLowerCase();
    if (!query) return [];
    return items.filter((item) => {
      const nameMatch = item.name.toLowerCase().includes(query);
      const barcodeMatch = item.barcode ? item.barcode.toLowerCase().includes(query) : false;
      return nameMatch || barcodeMatch;
    });
  }, [items, searchText]);

  const selectItem = (item: PosItem) => {
    const baseUnit = getItemUnitType(item);
    setSelectedItemId(item.id);
    setSaleUnit(baseUnit);
    if (supportsAmountToQuantityBilling(baseUnit)) {
      setQuantityInput('');
      setAmountInput('');
    } else {
      setQuantityInput('1');
      setAmountInput(String(roundCurrency(item.price)));
    }
    setLastDriver('quantity');
    setBillingError(null);
    setLookupMessage(null);
  };

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const rawQuery = searchText.trim();
    if (!rawQuery) return;

    const lowered = rawQuery.toLowerCase();
    const exactBarcodeMatch = items.find((item) => item.barcode && item.barcode.trim().toLowerCase() === lowered);
    if (exactBarcodeMatch) {
      selectItem(exactBarcodeMatch);
      return;
    }

    const exactNameMatch = items.find((item) => item.name.trim().toLowerCase() === lowered);
    if (exactNameMatch) {
      selectItem(exactNameMatch);
      return;
    }

    if (matchingItems.length === 1) {
      selectItem(matchingItems[0]);
      return;
    }

    if (matchingItems.length === 0) {
      setSelectedItemId(null);
      setLookupMessage(`Item or barcode "${rawQuery}" not found.`);
    }
  };

  const stopCameraScanner = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setIsScannerOpen(false);
    setScannerError(null);
  };

  useEffect(() => {
    if (!isScannerOpen) return;
    let cancelled = false;
    let rafId = 0;

    const startScan = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const DetectorCtor = window.BarcodeDetector;
        if (!DetectorCtor) return;
        const detector = new DetectorCtor();

        const scanFrame = async () => {
          if (cancelled || !videoRef.current) return;
          try {
            const barcodes = await detector.detect(videoRef.current);
            const code = barcodes[0]?.rawValue?.trim();
            if (code) {
              setSearchText(code);
              const matched = items.find((i) => i.barcode && i.barcode.trim().toLowerCase() === code.toLowerCase());
              if (matched) {
                selectItem(matched);
              } else {
                setSelectedItemId(null);
                setLookupMessage(`Barcode "${code}" not found.`);
              }
              stopCameraScanner();
              return;
            }
          } catch {
            // Continue scanning
          }
          rafId = window.requestAnimationFrame(() => void scanFrame());
        };
        rafId = window.requestAnimationFrame(() => void scanFrame());
      } catch {
        setScannerError('Camera access was denied or unavailable.');
      }
    };

    void startScan();
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, [isScannerOpen, items]);

  const handleSaleUnitChange = (nextUnit: UnitMode) => {
    setBillingError(null);
    if (nextUnit === saleUnit || !selectedItem) return;

    const currentQty = Number(quantityInput);
    if (quantityInput.trim() !== '' && Number.isFinite(currentQty) && currentQty > 0) {
      const converted = convertQuantityBetweenUnits(currentQty, saleUnit, nextUnit);
      const formatted =
        nextUnit === 'gram' || nextUnit === 'ml'
          ? String(Math.round(converted))
          : String(roundStockQuantity(converted));
      setQuantityInput(formatted);
    }
    setSaleUnit(nextUnit);
  };

  const handleQuantityChange = (raw: string) => {
    setBillingError(null);
    setLastDriver('quantity');
    setQuantityInput(raw);

    if (!selectedItem || raw.trim() === '') {
      setAmountInput('');
      return;
    }

    const numericQty = Number(raw);
    if (!Number.isFinite(numericQty) || numericQty <= 0) {
      setAmountInput('');
      return;
    }

    const exactBaseQty = convertQuantityBetweenUnits(numericQty, saleUnit, selectedItemBaseUnit);
    setAmountInput(String(roundCurrency(exactBaseQty * selectedItem.price)));
  };

  const handleAmountChange = (raw: string) => {
    setBillingError(null);
    setLastDriver('amount');
    setAmountInput(raw);

    if (!selectedItem || raw.trim() === '' || selectedItem.price <= 0) {
      setQuantityInput('');
      return;
    }

    const numericAmount = Number(raw);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setQuantityInput('');
      return;
    }

    const baseQty = numericAmount / selectedItem.price;
    const inSaleUnit = convertQuantityBetweenUnits(baseQty, selectedItemBaseUnit, saleUnit);
    if (saleUnit === 'gram' || saleUnit === 'ml') {
      setQuantityInput(String(Math.round(inSaleUnit)));
    } else {
      setQuantityInput(String(roundStockQuantity(inSaleUnit)));
    }
  };

  const computedPreview = useMemo(() => {
    if (!selectedItem) return null;

    if (isConvertibleDualMode && lastDriver === 'amount') {
      const amt = Number(amountInput);
      const valid = amountInput.trim() !== '' && Number.isFinite(amt) && amt > 0 && selectedItem.price > 0;
      const exactBaseQty = valid ? amt / selectedItem.price : 0;
      const stockQuantity = valid ? roundStockQuantity(exactBaseQty) : 0;
      const soldQuantity = valid
        ? roundStockQuantity(convertQuantityBetweenUnits(exactBaseQty, selectedItemBaseUnit, saleUnit))
        : 0;
      const isMass = selectedItemBaseUnit === 'kg' || selectedItemBaseUnit === 'gram';
      const weightKg = valid && isMass ? roundStockQuantity(convertQuantityBetweenUnits(exactBaseQty, selectedItemBaseUnit, 'kg')) : null;
      const weightGrams = weightKg !== null ? Math.round(weightKg * 1000) : null;

      return {
        valid: valid && stockQuantity > 0,
        soldQuantity,
        stockQuantity,
        weightKg,
        weightGrams,
        totalPrice: valid ? roundCurrency(amt) : 0,
      };
    }

    const rawQty = Number(quantityInput);
    const valid = quantityInput.trim() !== '' && Number.isFinite(rawQty) && rawQty > 0;
    const exactBaseQty = valid ? convertQuantityBetweenUnits(rawQty, saleUnit, selectedItemBaseUnit) : 0;
    const stockQuantity = valid ? roundStockQuantity(exactBaseQty) : 0;
    const totalPrice = valid ? roundCurrency(exactBaseQty * selectedItem.price) : 0;
    const isMass = selectedItemBaseUnit === 'kg' || selectedItemBaseUnit === 'gram';
    const weightKg = valid && isMass ? roundStockQuantity(convertQuantityBetweenUnits(exactBaseQty, selectedItemBaseUnit, 'kg')) : null;
    const weightGrams = weightKg !== null ? Math.round(weightKg * 1000) : null;

    return {
      valid: valid && stockQuantity > 0,
      soldQuantity: valid ? roundStockQuantity(rawQty) : 0,
      stockQuantity,
      weightKg,
      weightGrams,
      totalPrice,
    };
  }, [selectedItem, selectedItemBaseUnit, saleUnit, isConvertibleDualMode, quantityInput, amountInput, lastDriver]);

  const handleAddClick = () => {
    if (!selectedItem) return;
    setBillingError(null);

    const baseUnitDef = getUnitDefinition(selectedItemBaseUnit);

    if (remainingAvailableStock <= 0) {
      setBillingError(
        `"${selectedItem.name}" is out of stock (available: ${formatQuantity(selectedItem.quantity)} ${baseUnitDef.shortLabel}).`,
      );
      return;
    }

    if (!computedPreview || !computedPreview.valid) {
      setBillingError('Please enter a valid positive quantity or amount.');
      return;
    }

    if (computedPreview.stockQuantity > remainingAvailableStock + 1e-6) {
      setBillingError(
        `Requested quantity (${formatQuantity(computedPreview.stockQuantity)} ${baseUnitDef.shortLabel}) exceeds remaining available stock (${formatQuantity(remainingAvailableStock)} ${baseUnitDef.shortLabel}).`,
      );
      return;
    }

    onAddToCart({
      itemId: selectedItem.id,
      itemName: selectedItem.name,
      unitMode: saleUnit,
      itemUnitType: selectedItemBaseUnit,
      soldQuantity: computedPreview.soldQuantity,
      stockQuantity: computedPreview.stockQuantity,
      weightKg: computedPreview.weightKg,
      weightGrams: computedPreview.weightGrams,
      unitPrice: selectedItem.price,
      totalPrice: computedPreview.totalPrice,
    });

    if (isConvertibleDualMode) {
      setQuantityInput('');
      setAmountInput('');
    } else {
      setQuantityInput('1');
      setAmountInput(String(roundCurrency(selectedItem.price)));
    }
    setBillingError(null);
    searchInputRef.current?.focus();
  };

  const baseUnitDef = getUnitDefinition(selectedItemBaseUnit);
  const saleUnitDef = getUnitDefinition(saleUnit);

  const quantityFieldLabel =
    selectedItemBaseUnit === 'kg' || selectedItemBaseUnit === 'gram'
      ? `Weight (${saleUnitDef.shortLabel})`
      : selectedItemBaseUnit === 'liter' || selectedItemBaseUnit === 'ml'
        ? `Volume (${saleUnitDef.shortLabel})`
        : `Quantity (${saleUnitDef.shortLabel})`;

  return (
    <section
      aria-label="Item Search and Smart Billing"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-[#0F294A]">Item Search &amp; Smart Billing</h2>
        {supportsCameraScanner && (
          <button
            type="button"
            onClick={() => setIsScannerOpen(true)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0F294A] transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Camera className="h-3.5 w-3.5" />
            <span>Scan Camera</span>
          </button>
        )}
      </div>

      {/* Unified Item Search / Barcode Input */}
      <div className="relative">
        <label htmlFor="sales-item-search" className="sr-only">
          Search item by name or scan barcode
        </label>
        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          ref={searchInputRef}
          id="sales-item-search"
          type="text"
          value={searchText}
          onChange={(e) => {
            setSearchText(e.target.value);
            setLookupMessage(null);
          }}
          onKeyDown={handleSearchKeyDown}
          placeholder="Search item by name or scan barcode (press Enter on barcode)..."
          className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-20 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#0F294A] focus:ring-2 focus:ring-[#0F294A]/15 focus:outline-none"
        />
        <div className="absolute top-1/2 right-2.5 flex -translate-y-1/2 items-center gap-1">
          {searchText && (
            <button
              type="button"
              onClick={() => {
                setSearchText('');
                setLookupMessage(null);
              }}
              aria-label="Clear search"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <span
            title="Barcode Scanner Ready"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400"
          >
            <ScanBarcode className="h-4 w-4" />
          </span>
        </div>
      </div>

      {lookupMessage && (
        <p className="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-red-600" role="status">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{lookupMessage}</span>
        </p>
      )}

      {/* Product Display: Search Results (All Products) OR Top 6 Best-Selling Items */}
      {items.length === 0 ? (
        <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
          No items available in Items Management yet. Add items in Items Management first to start billing.
        </div>
      ) : hasSearchQuery ? (
        <div className="mt-4">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">
              Search Results ({matchingItems.length})
            </span>
          </div>
          {matchingItems.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-600">
              No matching item found for &ldquo;{searchText}&rdquo;.
            </div>
          ) : (
            <div className="grid max-h-72 grid-cols-1 gap-2 overflow-y-auto pr-0.5 sm:grid-cols-2 lg:grid-cols-3">
              {matchingItems.map((item) => {
                const unitDef = getUnitDefinition(getItemUnitType(item));
                const limit = getLowStockLimit(item);
                const isOut = item.quantity <= 0;
                const isLow = !isOut && item.quantity <= limit;
                const isSelected = item.id === selectedItemId;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectItem(item)}
                    className={`flex items-center gap-3 rounded-lg border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F294A] ${
                      isSelected
                        ? 'border-[#0F294A] bg-[#0F294A]/5'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {item.photo ? (
                      <img
                        src={item.photo}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="h-10 w-10 shrink-0 rounded-md border border-slate-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-[#0F294A]/70">
                        <Package className="h-4 w-4" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900">{item.name}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-600">
                        <span className="font-mono font-semibold tabular-nums text-[#0F294A]">
                          {formatPKR(item.price)}/{unitDef.shortLabel}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span
                          className={`font-mono tabular-nums ${
                            isOut ? 'font-semibold text-red-600' : isLow ? 'font-semibold text-amber-700' : ''
                          }`}
                        >
                          {formatQuantity(item.quantity)} {unitDef.shortLabel}
                        </span>
                      </div>
                      {item.barcode && (
                        <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
                          Barcode: {item.barcode}
                        </p>
                      )}
                      {isOut && <p className="mt-0.5 text-[11px] font-semibold text-red-600">Out of Stock</p>}
                      {isLow && <p className="mt-0.5 text-[11px] font-semibold text-amber-700">Low Stock</p>}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="mt-4">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">
              Top 6 Best-Selling Items
            </span>
            <span className="text-[11px] text-slate-500">
              Ranked by completed sales · Search above for all {items.length} products
            </span>
          </div>
          {topBestSellingItems.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-center text-xs text-slate-600">
              No completed sales recorded yet. Search above by item name or barcode to select any product.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {topBestSellingItems.map(({ item, netSoldQuantity, unitLabel }) => {
                const unitDef = getUnitDefinition(getItemUnitType(item));
                const limit = getLowStockLimit(item);
                const isOut = item.quantity <= 0;
                const isLow = !isOut && item.quantity <= limit;
                const isSelected = item.id === selectedItemId;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectItem(item)}
                    className={`flex items-center gap-3 rounded-lg border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F294A] ${
                      isSelected
                        ? 'border-[#0F294A] bg-[#0F294A]/5'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {item.photo ? (
                      <img
                        src={item.photo}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="h-10 w-10 shrink-0 rounded-md border border-slate-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-[#0F294A]/70">
                        <Package className="h-4 w-4" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900">{item.name}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-600">
                        <span className="font-mono font-semibold tabular-nums text-[#0F294A]">
                          {formatPKR(item.price)}/{unitDef.shortLabel}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span
                          className={`font-mono tabular-nums ${
                            isOut ? 'font-semibold text-red-600' : isLow ? 'font-semibold text-amber-700' : ''
                          }`}
                        >
                          {formatQuantity(item.quantity)} {unitDef.shortLabel}
                        </span>
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                        Sold: {formatQuantity(netSoldQuantity)} {unitLabel}
                      </p>
                      {isOut && <p className="mt-0.5 text-[11px] font-semibold text-red-600">Out of Stock</p>}
                      {isLow && <p className="mt-0.5 text-[11px] font-semibold text-amber-700">Low Stock</p>}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Active Item Smart Billing Controls */}
      {selectedItem && (
        <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
          <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h3 className="text-base font-semibold text-slate-900">{selectedItem.name}</h3>
                {selectedItem.barcode && (
                  <span className="font-mono text-xs text-slate-500">Barcode: {selectedItem.barcode}</span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                <span>
                  Price:{' '}
                  <span className="font-mono font-semibold tabular-nums text-[#0F294A]">
                    {formatPKR(selectedItem.price)} / {baseUnitDef.shortLabel}
                  </span>
                </span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span>
                  Available Stock:{' '}
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {formatQuantity(remainingAvailableStock)} {baseUnitDef.shortLabel}
                  </span>
                </span>
                {selectedItem.quantity <= 0 && (
                  <span className="inline-flex items-center gap-1 font-semibold text-red-600">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Out of Stock
                  </span>
                )}
                {selectedItem.quantity > 0 && selectedItem.quantity <= getLowStockLimit(selectedItem) && (
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Low Stock (Limit: {getLowStockLimit(selectedItem)} {baseUnitDef.shortLabel})
                  </span>
                )}
              </div>
            </div>

            {/* Allowed Sale Unit Toggle (strictly restricted to convertible family) */}
            {allowedUnits.length > 1 ? (
              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 self-start">
                {allowedUnits.map((unitOpt) => (
                  <button
                    key={unitOpt}
                    type="button"
                    onClick={() => handleSaleUnitChange(unitOpt)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      saleUnit === unitOpt
                        ? 'bg-[#0F294A] text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {getUnitDefinition(unitOpt).shortLabel}
                  </button>
                ))}
              </div>
            ) : (
              <span className="self-start rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F294A] whitespace-nowrap">
                Unit: {baseUnitDef.shortLabel}
              </span>
            )}
          </div>

          {/* Billing Calculation Inputs */}
          {!isConvertibleDualMode ? (
            <div className="mt-4 grid grid-cols-1 items-end gap-4 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <label htmlFor="billing-unit-qty" className="mb-1.5 block text-xs font-medium text-slate-700">
                  {quantityFieldLabel}
                </label>
                <input
                  id="billing-unit-qty"
                  type="number"
                  min="0.001"
                  step={selectedItemBaseUnit === 'piece' ? '1' : 'any'}
                  value={quantityInput}
                  onChange={(e) => handleQuantityChange(e.target.value)}
                  placeholder="e.g., 1, 5, 10"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 focus:border-[#0F294A] focus:ring-2 focus:ring-[#0F294A]/15 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-4">
                <span className="mb-1.5 block text-xs font-medium text-slate-700">Calculated Total</span>
                <div className="flex h-[42px] items-center rounded-lg border border-slate-200 bg-white px-3.5 font-mono text-sm font-semibold tabular-nums text-[#0F294A]">
                  {computedPreview?.valid ? formatPKR(computedPreview.totalPrice) : 'PKR 0'}
                </div>
              </div>

              <div className="sm:col-span-3">
                <button
                  type="button"
                  onClick={handleAddClick}
                  disabled={remainingAvailableStock <= 0}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#0F294A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#173A67] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add to Cart</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-12">
                <div className="sm:col-span-4">
                  <label htmlFor="billing-unit-qty" className="mb-1.5 block text-xs font-medium text-slate-700">
                    {quantityFieldLabel}
                  </label>
                  <input
                    id="billing-unit-qty"
                    type="number"
                    min="0.001"
                    step={saleUnit === 'gram' || saleUnit === 'ml' || saleUnit === 'piece' ? '1' : '0.001'}
                    value={quantityInput}
                    onChange={(e) => handleQuantityChange(e.target.value)}
                    placeholder={
                      saleUnit === 'gram' || saleUnit === 'ml'
                        ? 'e.g., 500'
                        : saleUnit === 'piece'
                          ? 'e.g., 6'
                          : 'e.g., 1.5'
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 focus:border-[#0F294A] focus:ring-2 focus:ring-[#0F294A]/15 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-5">
                  <label htmlFor="billing-amount-input" className="mb-1.5 block text-xs font-medium text-slate-700">
                    Amount (PKR) — Auto-calculates {saleUnitDef.shortLabel}
                  </label>
                  <div className="flex items-center overflow-hidden rounded-lg border border-slate-300 bg-white focus-within:border-[#0F294A] focus-within:ring-2 focus-within:ring-[#0F294A]/15">
                    <span className="border-r border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-[#0F294A]">
                      PKR
                    </span>
                    <input
                      id="billing-amount-input"
                      type="number"
                      min="0.01"
                      step="any"
                      value={amountInput}
                      onChange={(e) => handleAmountChange(e.target.value)}
                      placeholder="e.g., 30"
                      className="w-full bg-transparent px-3 py-2.5 font-mono text-sm tabular-nums text-slate-900 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="sm:col-span-3">
                  <button
                    type="button"
                    onClick={handleAddClick}
                    disabled={remainingAvailableStock <= 0}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#0F294A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#173A67] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Add to Cart</span>
                  </button>
                </div>
              </div>

              {computedPreview?.valid && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                  <span>
                    Calculated Measure:{' '}
                    <span className="font-mono font-semibold tabular-nums text-slate-900">
                      {formatConvertedEquivalence(
                        computedPreview.soldQuantity,
                        saleUnit,
                        computedPreview.stockQuantity,
                        selectedItemBaseUnit,
                      )}
                    </span>
                  </span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span>
                    Line Total:{' '}
                    <span className="font-mono font-semibold tabular-nums text-[#0F294A]">
                      {formatPKR(computedPreview.totalPrice)}
                    </span>
                  </span>
                </div>
              )}
            </div>
          )}

          {billingError && (
            <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-red-600" role="alert">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{billingError}</span>
            </p>
          )}
        </div>
      )}

      {/* Optional Native Camera Scanner Modal */}
      {isScannerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Camera Barcode Scanner"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#0F294A]">Scan Item Barcode</h3>
              <button
                type="button"
                onClick={stopCameraScanner}
                aria-label="Close camera scanner"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {scannerError ? (
              <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{scannerError}</p>
            ) : (
              <video ref={videoRef} playsInline muted className="aspect-video w-full rounded-lg bg-slate-900 object-cover" />
            )}
          </div>
        </div>
      )}
    </section>
  );
}
