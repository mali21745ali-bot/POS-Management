import type { PosItem } from '../types/item';
import type {
  CartItem,
  HeldSaleRecord,
  SaleItemRecord,
  SaleRecord,
  SalesReturnItemRecord,
  SalesReturnRecord,
} from '../types/sale';
import { roundStockQuantity } from './units';

const DB_NAME = 'pos_items_management_db';
const DB_VERSION = 2;
const STORE_ITEMS = 'items';
const STORE_SALES = 'sales';
const STORE_HELD_SALES = 'heldSales';
const STORE_RETURNS = 'salesReturns';
const STORE_META = 'meta';

const LOCAL_STORAGE_KEY = 'pos_items_management_fallback';
const LS_SALES_KEY = 'pos_sales_records_fallback';
const LS_HELD_KEY = 'pos_held_sales_fallback';
const LS_RETURNS_KEY = 'pos_sales_returns_fallback';
const LS_BILL_SEQ_KEY = 'pos_bill_sequence_fallback';

export const DEFAULT_LOW_STOCK_LIMIT = 5;

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function roundWeightKg(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

export function getLocalDateString(timestamp: number): string {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatSaleDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('en-PK', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

export function formatSaleTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString('en-PK', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function getLowStockLimit(item: PosItem): number {
  return typeof item.lowStockLimit === 'number' && Number.isFinite(item.lowStockLimit) && item.lowStockLimit >= 0
    ? item.lowStockLimit
    : DEFAULT_LOW_STOCK_LIMIT;
}

function isIndexedDBAvailable(): boolean {
  try {
    return typeof window !== 'undefined' && 'indexedDB' in window && window.indexedDB !== null;
  } catch {
    return false;
  }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_ITEMS)) {
        db.createObjectStore(STORE_ITEMS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SALES)) {
        const salesStore = db.createObjectStore(STORE_SALES, { keyPath: 'id' });
        salesStore.createIndex('billNumber', 'billNumber', { unique: true });
        salesStore.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_HELD_SALES)) {
        db.createObjectStore(STORE_HELD_SALES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_RETURNS)) {
        const returnsStore = db.createObjectStore(STORE_RETURNS, { keyPath: 'id' });
        returnsStore.createIndex('billNumber', 'billNumber', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore localStorage quota errors when IndexedDB is primary storage
  }
}

function formatBillNumber(sequence: number): string {
  return `INV-${String(sequence).padStart(4, '0')}`;
}

function parseBillSequence(billNumber: string): number {
  const match = /^INV-(\d+)$/i.exec(billNumber.trim());
  return match ? Number(match[1]) : 0;
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

// ─── Items CRUD (Existing Items Management) ──────────────────────────────────

export async function loadItems(): Promise<PosItem[]> {
  if (!isIndexedDBAvailable()) {
    return readLocalJson<PosItem[]>(LOCAL_STORAGE_KEY, []).sort((a, b) => b.createdAt - a.createdAt);
  }

  try {
    const db = await openDatabase();
    return await new Promise<PosItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_ITEMS, 'readonly');
      const store = tx.objectStore(STORE_ITEMS);
      const req = store.getAll();

      req.onsuccess = () => {
        const results = Array.isArray(req.result) ? (req.result as PosItem[]) : [];
        results.sort((a, b) => b.createdAt - a.createdAt);
        resolve(results);
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to read items'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    return readLocalJson<PosItem[]>(LOCAL_STORAGE_KEY, []).sort((a, b) => b.createdAt - a.createdAt);
  }
}

export async function saveItemRecord(item: PosItem): Promise<void> {
  if (!isIndexedDBAvailable()) {
    const current = readLocalJson<PosItem[]>(LOCAL_STORAGE_KEY, []);
    const index = current.findIndex((existing) => existing.id === item.id);
    if (index >= 0) {
      current[index] = item;
    } else {
      current.unshift(item);
    }
    writeLocalJson(LOCAL_STORAGE_KEY, current);
    return;
  }

  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_ITEMS, 'readwrite');
      const store = tx.objectStore(STORE_ITEMS);
      const req = store.put(item);

      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error('Failed to save item'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    const current = readLocalJson<PosItem[]>(LOCAL_STORAGE_KEY, []);
    const index = current.findIndex((existing) => existing.id === item.id);
    if (index >= 0) {
      current[index] = item;
    } else {
      current.unshift(item);
    }
    writeLocalJson(LOCAL_STORAGE_KEY, current);
  }
}

export async function deleteItemRecord(id: string): Promise<void> {
  if (!isIndexedDBAvailable()) {
    const current = readLocalJson<PosItem[]>(LOCAL_STORAGE_KEY, []).filter((item) => item.id !== id);
    writeLocalJson(LOCAL_STORAGE_KEY, current);
    return;
  }

  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_ITEMS, 'readwrite');
      const store = tx.objectStore(STORE_ITEMS);
      const req = store.delete(id);

      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error('Failed to delete item'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    const current = readLocalJson<PosItem[]>(LOCAL_STORAGE_KEY, []).filter((item) => item.id !== id);
    writeLocalJson(LOCAL_STORAGE_KEY, current);
  }
}

// ─── Sales, Held Sales & Returns Persistence ─────────────────────────────────

export async function loadSales(): Promise<SaleRecord[]> {
  if (!isIndexedDBAvailable()) {
    return readLocalJson<SaleRecord[]>(LS_SALES_KEY, []).sort((a, b) => b.createdAt - a.createdAt);
  }

  try {
    const db = await openDatabase();
    return await new Promise<SaleRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_SALES, 'readonly');
      const req = tx.objectStore(STORE_SALES).getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? (req.result as SaleRecord[]) : [];
        list.sort((a, b) => b.createdAt - a.createdAt);
        resolve(list);
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to load sales'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    return readLocalJson<SaleRecord[]>(LS_SALES_KEY, []).sort((a, b) => b.createdAt - a.createdAt);
  }
}

export async function loadHeldSales(): Promise<HeldSaleRecord[]> {
  if (!isIndexedDBAvailable()) {
    return readLocalJson<HeldSaleRecord[]>(LS_HELD_KEY, []).sort((a, b) => b.createdAt - a.createdAt);
  }

  try {
    const db = await openDatabase();
    return await new Promise<HeldSaleRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_HELD_SALES, 'readonly');
      const req = tx.objectStore(STORE_HELD_SALES).getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? (req.result as HeldSaleRecord[]) : [];
        list.sort((a, b) => b.createdAt - a.createdAt);
        resolve(list);
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to load held sales'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    return readLocalJson<HeldSaleRecord[]>(LS_HELD_KEY, []).sort((a, b) => b.createdAt - a.createdAt);
  }
}

export async function saveHeldSaleRecord(heldSale: HeldSaleRecord): Promise<void> {
  if (!isIndexedDBAvailable()) {
    const current = readLocalJson<HeldSaleRecord[]>(LS_HELD_KEY, []);
    const idx = current.findIndex((h) => h.id === heldSale.id);
    if (idx >= 0) current[idx] = heldSale;
    else current.unshift(heldSale);
    writeLocalJson(LS_HELD_KEY, current);
    return;
  }

  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_HELD_SALES, 'readwrite');
      const req = tx.objectStore(STORE_HELD_SALES).put(heldSale);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error('Failed to save held sale'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    const current = readLocalJson<HeldSaleRecord[]>(LS_HELD_KEY, []);
    const idx = current.findIndex((h) => h.id === heldSale.id);
    if (idx >= 0) current[idx] = heldSale;
    else current.unshift(heldSale);
    writeLocalJson(LS_HELD_KEY, current);
  }
}

export async function deleteHeldSaleRecord(id: string): Promise<void> {
  if (!isIndexedDBAvailable()) {
    const current = readLocalJson<HeldSaleRecord[]>(LS_HELD_KEY, []).filter((h) => h.id !== id);
    writeLocalJson(LS_HELD_KEY, current);
    return;
  }

  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_HELD_SALES, 'readwrite');
      const req = tx.objectStore(STORE_HELD_SALES).delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error('Failed to delete held sale'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    const current = readLocalJson<HeldSaleRecord[]>(LS_HELD_KEY, []).filter((h) => h.id !== id);
    writeLocalJson(LS_HELD_KEY, current);
  }
}

export async function loadSalesReturns(): Promise<SalesReturnRecord[]> {
  if (!isIndexedDBAvailable()) {
    return readLocalJson<SalesReturnRecord[]>(LS_RETURNS_KEY, []).sort((a, b) => b.createdAt - a.createdAt);
  }

  try {
    const db = await openDatabase();
    return await new Promise<SalesReturnRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_RETURNS, 'readonly');
      const req = tx.objectStore(STORE_RETURNS).getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? (req.result as SalesReturnRecord[]) : [];
        list.sort((a, b) => b.createdAt - a.createdAt);
        resolve(list);
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to load sales returns'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    return readLocalJson<SalesReturnRecord[]>(LS_RETURNS_KEY, []).sort((a, b) => b.createdAt - a.createdAt);
  }
}

// ─── Atomic Sale Completion Transaction ──────────────────────────────────────

export interface CompleteSaleParams {
  cartItems: CartItem[];
  discount: number;
  cashReceived: number;
  customerName: string;
  customerMobile: string;
  reopenedHeldSaleId: string | null;
}

export interface CompleteSaleResult {
  sale: SaleRecord;
  updatedItems: PosItem[];
}

export async function completeSaleTransaction(params: CompleteSaleParams): Promise<CompleteSaleResult> {
  const { cartItems, discount, cashReceived, customerName, customerMobile, reopenedHeldSaleId } = params;

  if (cartItems.length === 0) {
    throw new Error('Cannot complete sale with an empty cart.');
  }

  const subtotal = roundCurrency(cartItems.reduce((sum, item) => sum + item.totalPrice, 0));
  const cleanDiscount = roundCurrency(discount);
  if (!Number.isFinite(cleanDiscount) || cleanDiscount < 0 || cleanDiscount > subtotal) {
    throw new Error('Invalid discount amount.');
  }

  const grandTotal = roundCurrency(subtotal - cleanDiscount);
  const cleanCash = roundCurrency(cashReceived);
  if (!Number.isFinite(cleanCash) || cleanCash < grandTotal) {
    throw new Error('Cash received cannot be less than the Grand Total.');
  }
  const changeReturn = roundCurrency(cleanCash - grandTotal);

  const now = Date.now();
  const saleItems: SaleItemRecord[] = cartItems.map((c) => ({
    itemId: c.itemId,
    itemName: c.itemName,
    unitMode: c.unitMode,
    itemUnitType: c.itemUnitType,
    soldQuantity: c.soldQuantity,
    stockQuantity: c.stockQuantity,
    weightKg: c.weightKg,
    weightGrams: c.weightGrams,
    unitPrice: c.unitPrice,
    totalPrice: c.totalPrice,
    returnedQuantity: 0,
  }));

  // Group required stock deduction by itemId so multiple cart lines of same item validate combined stock
  const requiredByItemId = new Map<string, number>();
  for (const line of cartItems) {
    const prev = requiredByItemId.get(line.itemId) ?? 0;
    requiredByItemId.set(line.itemId, prev + line.stockQuantity);
  }

  if (!isIndexedDBAvailable()) {
    const items = readLocalJson<PosItem[]>(LOCAL_STORAGE_KEY, []);
    const sales = readLocalJson<SaleRecord[]>(LS_SALES_KEY, []);
    let seq = readLocalJson<number>(LS_BILL_SEQ_KEY, 0);
    for (const s of sales) {
      seq = Math.max(seq, parseBillSequence(s.billNumber));
    }

    const updatedItemsMap = new Map<string, PosItem>();
    for (const [itemId, needed] of requiredByItemId.entries()) {
      const target = items.find((i) => i.id === itemId);
      if (!target) {
        throw new Error('One or more items in the cart no longer exist.');
      }
      if (target.quantity + 1e-6 < needed) {
        throw new Error(`Insufficient stock for "${target.name}". Available: ${formatQuantity(target.quantity)}.`);
      }
      const nextQty = Math.max(0, roundStockQuantity(target.quantity - needed));
      updatedItemsMap.set(itemId, { ...target, quantity: nextQty, updatedAt: now });
    }

    const nextItems = items.map((i) => updatedItemsMap.get(i.id) ?? i);
    seq += 1;
    const billNumber = formatBillNumber(seq);
    const sale: SaleRecord = {
      id: generateId('sale'),
      billNumber,
      createdAt: now,
      saleDate: getLocalDateString(now),
      customerName: customerName.trim(),
      customerMobile: customerMobile.trim(),
      items: saleItems,
      subtotal,
      discount: cleanDiscount,
      grandTotal,
      cashReceived: cleanCash,
      changeReturn,
      status: 'Completed',
    };

    writeLocalJson(LOCAL_STORAGE_KEY, nextItems);
    writeLocalJson(LS_BILL_SEQ_KEY, seq);
    writeLocalJson(LS_SALES_KEY, [sale, ...sales]);
    if (reopenedHeldSaleId) {
      const held = readLocalJson<HeldSaleRecord[]>(LS_HELD_KEY, []).filter((h) => h.id !== reopenedHeldSaleId);
      writeLocalJson(LS_HELD_KEY, held);
    }
    return { sale, updatedItems: nextItems.sort((a, b) => b.createdAt - a.createdAt) };
  }

  const db = await openDatabase();
  try {
    return await new Promise<CompleteSaleResult>((resolve, reject) => {
      const tx = db.transaction([STORE_ITEMS, STORE_SALES, STORE_HELD_SALES, STORE_META], 'readwrite');
      const itemsStore = tx.objectStore(STORE_ITEMS);
      const salesStore = tx.objectStore(STORE_SALES);
      const heldStore = tx.objectStore(STORE_HELD_SALES);
      const metaStore = tx.objectStore(STORE_META);

      let completedResult: CompleteSaleResult | null = null;

      tx.oncomplete = () => {
        if (completedResult) {
          resolve(completedResult);
        } else {
          reject(new Error('Transaction completed without result.'));
        }
      };
      tx.onerror = () => reject(tx.error ?? new Error('Sale transaction failed.'));
      tx.onabort = () => reject(tx.error ?? new Error('Sale transaction was aborted.'));

      (async () => {
        try {
          // 1. Validate & deduct stock atomically
          const itemIds = Array.from(requiredByItemId.keys());
          for (const itemId of itemIds) {
            const needed = requiredByItemId.get(itemId) ?? 0;
            const currentItem = (await requestToPromise(itemsStore.get(itemId))) as PosItem | undefined;
            if (!currentItem) {
              throw new Error('An item in the cart could not be found in inventory.');
            }
            if (currentItem.quantity + 1e-6 < needed) {
              throw new Error(
                `Insufficient stock for "${currentItem.name}". Available: ${formatQuantity(currentItem.quantity)}.`,
              );
            }
            const nextQty = Math.max(0, roundStockQuantity(currentItem.quantity - needed));
            await requestToPromise(
              itemsStore.put({
                ...currentItem,
                quantity: nextQty,
                updatedAt: now,
              } satisfies PosItem),
            );
          }

          // 2. Generate guaranteed unique sequential Bill Number
          const metaEntry = (await requestToPromise(metaStore.get('billCounter'))) as
            | { key: string; value: number }
            | undefined;
          const existingSales = (await requestToPromise(salesStore.getAll())) as SaleRecord[];
          let maxSeq = metaEntry?.value ?? 0;
          for (const existing of existingSales) {
            maxSeq = Math.max(maxSeq, parseBillSequence(existing.billNumber));
          }
          const nextSeq = maxSeq + 1;
          const billNumber = formatBillNumber(nextSeq);
          await requestToPromise(metaStore.put({ key: 'billCounter', value: nextSeq }));

          // 3. Save completed sale record
          const sale: SaleRecord = {
            id: generateId('sale'),
            billNumber,
            createdAt: now,
            saleDate: getLocalDateString(now),
            customerName: customerName.trim(),
            customerMobile: customerMobile.trim(),
            items: saleItems,
            subtotal,
            discount: cleanDiscount,
            grandTotal,
            cashReceived: cleanCash,
            changeReturn,
            status: 'Completed',
          };
          await requestToPromise(salesStore.add(sale));

          // 4. Remove reopened held sale if applicable
          if (reopenedHeldSaleId) {
            await requestToPromise(heldStore.delete(reopenedHeldSaleId));
          }

          // 5. Read back refreshed items list
          const allItems = (await requestToPromise(itemsStore.getAll())) as PosItem[];
          allItems.sort((a, b) => b.createdAt - a.createdAt);

          completedResult = { sale, updatedItems: allItems };
        } catch (err) {
          try {
            tx.abort();
          } catch {
            // ignore abort error
          }
          reject(err instanceof Error ? err : new Error('Failed to complete sale.'));
        }
      })();
    });
  } finally {
    db.close();
  }
}

// ─── Cancel Sale Transaction (No Stock Deduction) ────────────────────────────

export async function cancelSaleTransaction(params: {
  cartItems: CartItem[];
  discount: number;
  customerName: string;
  customerMobile: string;
  reopenedHeldSaleId: string | null;
}): Promise<SaleRecord> {
  const { cartItems, discount, customerName, customerMobile, reopenedHeldSaleId } = params;
  const now = Date.now();
  const subtotal = roundCurrency(cartItems.reduce((sum, item) => sum + item.totalPrice, 0));
  const cleanDiscount = Math.min(subtotal, Math.max(0, roundCurrency(discount)));
  const grandTotal = roundCurrency(subtotal - cleanDiscount);

  const saleItems: SaleItemRecord[] = cartItems.map((c) => ({
    itemId: c.itemId,
    itemName: c.itemName,
    unitMode: c.unitMode,
    itemUnitType: c.itemUnitType,
    soldQuantity: c.soldQuantity,
    stockQuantity: c.stockQuantity,
    weightKg: c.weightKg,
    weightGrams: c.weightGrams,
    unitPrice: c.unitPrice,
    totalPrice: c.totalPrice,
    returnedQuantity: 0,
  }));

  if (!isIndexedDBAvailable()) {
    const sales = readLocalJson<SaleRecord[]>(LS_SALES_KEY, []);
    let seq = readLocalJson<number>(LS_BILL_SEQ_KEY, 0);
    for (const s of sales) {
      seq = Math.max(seq, parseBillSequence(s.billNumber));
    }
    seq += 1;
    const cancelledSale: SaleRecord = {
      id: generateId('sale'),
      billNumber: formatBillNumber(seq),
      createdAt: now,
      saleDate: getLocalDateString(now),
      customerName: customerName.trim(),
      customerMobile: customerMobile.trim(),
      items: saleItems,
      subtotal,
      discount: cleanDiscount,
      grandTotal,
      cashReceived: 0,
      changeReturn: 0,
      status: 'Cancelled',
    };
    writeLocalJson(LS_BILL_SEQ_KEY, seq);
    writeLocalJson(LS_SALES_KEY, [cancelledSale, ...sales]);
    if (reopenedHeldSaleId) {
      const held = readLocalJson<HeldSaleRecord[]>(LS_HELD_KEY, []).filter((h) => h.id !== reopenedHeldSaleId);
      writeLocalJson(LS_HELD_KEY, held);
    }
    return cancelledSale;
  }

  const db = await openDatabase();
  try {
    return await new Promise<SaleRecord>((resolve, reject) => {
      const tx = db.transaction([STORE_SALES, STORE_HELD_SALES, STORE_META], 'readwrite');
      const salesStore = tx.objectStore(STORE_SALES);
      const heldStore = tx.objectStore(STORE_HELD_SALES);
      const metaStore = tx.objectStore(STORE_META);

      let resultSale: SaleRecord | null = null;
      tx.oncomplete = () => {
        if (resultSale) resolve(resultSale);
        else reject(new Error('Cancel sale transaction failed.'));
      };
      tx.onerror = () => reject(tx.error ?? new Error('Cancel sale transaction failed.'));
      tx.onabort = () => reject(tx.error ?? new Error('Cancel sale transaction aborted.'));

      (async () => {
        try {
          const metaEntry = (await requestToPromise(metaStore.get('billCounter'))) as
            | { key: string; value: number }
            | undefined;
          const existingSales = (await requestToPromise(salesStore.getAll())) as SaleRecord[];
          let maxSeq = metaEntry?.value ?? 0;
          for (const existing of existingSales) {
            maxSeq = Math.max(maxSeq, parseBillSequence(existing.billNumber));
          }
          const nextSeq = maxSeq + 1;
          await requestToPromise(metaStore.put({ key: 'billCounter', value: nextSeq }));

          const cancelledSale: SaleRecord = {
            id: generateId('sale'),
            billNumber: formatBillNumber(nextSeq),
            createdAt: now,
            saleDate: getLocalDateString(now),
            customerName: customerName.trim(),
            customerMobile: customerMobile.trim(),
            items: saleItems,
            subtotal,
            discount: cleanDiscount,
            grandTotal,
            cashReceived: 0,
            changeReturn: 0,
            status: 'Cancelled',
          };
          await requestToPromise(salesStore.add(cancelledSale));

          if (reopenedHeldSaleId) {
            await requestToPromise(heldStore.delete(reopenedHeldSaleId));
          }
          resultSale = cancelledSale;
        } catch (err) {
          try {
            tx.abort();
          } catch {
            // ignore
          }
          reject(err instanceof Error ? err : new Error('Failed to cancel sale.'));
        }
      })();
    });
  } finally {
    db.close();
  }
}

// ─── Atomic Sales Return Transaction ─────────────────────────────────────────

export interface ReturnLineRequest {
  itemIndex: number;
  returnQuantity: number;
}

export interface ProcessReturnResult {
  returnRecord: SalesReturnRecord;
  updatedSale: SaleRecord;
  updatedItems: PosItem[];
}

export async function processSalesReturnTransaction(params: {
  saleId: string;
  lines: ReturnLineRequest[];
}): Promise<ProcessReturnResult> {
  const { saleId, lines } = params;
  const nonZeroLines = lines.filter((l) => l.returnQuantity > 0);
  if (nonZeroLines.length === 0) {
    throw new Error('Enter a valid return quantity for at least one item.');
  }

  const now = Date.now();

  const buildUpdatedSaleAndReturn = (
    sale: SaleRecord,
  ): {
    updatedSale: SaleRecord;
    returnItems: SalesReturnItemRecord[];
    totalReturnAmount: number;
    restoreByItemId: Map<string, number>;
  } => {
    if (sale.status === 'Cancelled') {
      throw new Error('Cannot return items from a cancelled sale.');
    }

    const nextSaleItems = sale.items.map((item) => ({ ...item }));
    const returnItems: SalesReturnItemRecord[] = [];
    const restoreByItemId = new Map<string, number>();

    for (const req of nonZeroLines) {
      const targetLine = nextSaleItems[req.itemIndex];
      if (!targetLine) {
        throw new Error('Invalid item selected for return.');
      }
      const alreadyReturned = targetLine.returnedQuantity ?? 0;
      const remaining = roundStockQuantity(targetLine.stockQuantity - alreadyReturned);
      const qtyToReturn = roundStockQuantity(req.returnQuantity);

      if (!Number.isFinite(qtyToReturn) || qtyToReturn <= 0) {
        throw new Error(`Invalid return quantity for "${targetLine.itemName}".`);
      }
      if (qtyToReturn > remaining + 1e-6) {
        throw new Error(
          `Return quantity for "${targetLine.itemName}" cannot exceed remaining sold quantity (${formatQuantity(remaining)}).`,
        );
      }

      const lineReturnAmount =
        Math.abs(qtyToReturn - targetLine.stockQuantity) < 1e-6 && alreadyReturned === 0
          ? targetLine.totalPrice
          : roundCurrency(qtyToReturn * targetLine.unitPrice);

      targetLine.returnedQuantity = roundStockQuantity(alreadyReturned + qtyToReturn);
      returnItems.push({
        itemId: targetLine.itemId,
        itemName: targetLine.itemName,
        unitMode: targetLine.unitMode,
        itemUnitType: targetLine.itemUnitType,
        returnedQuantity: qtyToReturn,
        unitPrice: targetLine.unitPrice,
        returnAmount: lineReturnAmount,
      });

      const prevRestore = restoreByItemId.get(targetLine.itemId) ?? 0;
      restoreByItemId.set(targetLine.itemId, roundStockQuantity(prevRestore + qtyToReturn));
    }

    const allReturned = nextSaleItems.every((item) => (item.returnedQuantity ?? 0) + 1e-6 >= item.stockQuantity);
    const updatedSale: SaleRecord = {
      ...sale,
      items: nextSaleItems,
      status: allReturned ? 'Returned' : 'Partial Return',
    };
    const totalReturnAmount = roundCurrency(returnItems.reduce((sum, r) => sum + r.returnAmount, 0));

    return { updatedSale, returnItems, totalReturnAmount, restoreByItemId };
  };

  if (!isIndexedDBAvailable()) {
    const sales = readLocalJson<SaleRecord[]>(LS_SALES_KEY, []);
    const saleIndex = sales.findIndex((s) => s.id === saleId);
    if (saleIndex < 0) throw new Error('Original sale record not found.');

    const { updatedSale, returnItems, totalReturnAmount, restoreByItemId } = buildUpdatedSaleAndReturn(
      sales[saleIndex],
    );
    const items = readLocalJson<PosItem[]>(LOCAL_STORAGE_KEY, []);
    const nextItems = items.map((item) => {
      const addQty = restoreByItemId.get(item.id);
      if (!addQty) return item;
      return {
        ...item,
        quantity: roundStockQuantity(item.quantity + addQty),
        updatedAt: now,
      };
    });

    const returnRecord: SalesReturnRecord = {
      id: generateId('ret'),
      saleId: updatedSale.id,
      billNumber: updatedSale.billNumber,
      createdAt: now,
      items: returnItems,
      totalReturnAmount,
    };

    const nextSales = [...sales];
    nextSales[saleIndex] = updatedSale;
    const returns = readLocalJson<SalesReturnRecord[]>(LS_RETURNS_KEY, []);

    writeLocalJson(LOCAL_STORAGE_KEY, nextItems);
    writeLocalJson(LS_SALES_KEY, nextSales);
    writeLocalJson(LS_RETURNS_KEY, [returnRecord, ...returns]);

    return {
      returnRecord,
      updatedSale,
      updatedItems: nextItems.sort((a, b) => b.createdAt - a.createdAt),
    };
  }

  const db = await openDatabase();
  try {
    return await new Promise<ProcessReturnResult>((resolve, reject) => {
      const tx = db.transaction([STORE_ITEMS, STORE_SALES, STORE_RETURNS], 'readwrite');
      const itemsStore = tx.objectStore(STORE_ITEMS);
      const salesStore = tx.objectStore(STORE_SALES);
      const returnsStore = tx.objectStore(STORE_RETURNS);

      let result: ProcessReturnResult | null = null;
      tx.oncomplete = () => {
        if (result) resolve(result);
        else reject(new Error('Sales return transaction failed.'));
      };
      tx.onerror = () => reject(tx.error ?? new Error('Sales return transaction failed.'));
      tx.onabort = () => reject(tx.error ?? new Error('Sales return transaction aborted.'));

      (async () => {
        try {
          const originalSale = (await requestToPromise(salesStore.get(saleId))) as SaleRecord | undefined;
          if (!originalSale) {
            throw new Error('Original sale record not found.');
          }

          const { updatedSale, returnItems, totalReturnAmount, restoreByItemId } =
            buildUpdatedSaleAndReturn(originalSale);

          // Restore stock for each returned item
          for (const [itemId, restoreQty] of restoreByItemId.entries()) {
            const currentItem = (await requestToPromise(itemsStore.get(itemId))) as PosItem | undefined;
            if (currentItem) {
              await requestToPromise(
                itemsStore.put({
                  ...currentItem,
                  quantity: roundStockQuantity(currentItem.quantity + restoreQty),
                  updatedAt: now,
                } satisfies PosItem),
              );
            }
          }

          // Update original sale (preserving it in Sales History)
          await requestToPromise(salesStore.put(updatedSale));

          // Save return record
          const returnRecord: SalesReturnRecord = {
            id: generateId('ret'),
            saleId: updatedSale.id,
            billNumber: updatedSale.billNumber,
            createdAt: now,
            items: returnItems,
            totalReturnAmount,
          };
          await requestToPromise(returnsStore.add(returnRecord));

          const allItems = (await requestToPromise(itemsStore.getAll())) as PosItem[];
          allItems.sort((a, b) => b.createdAt - a.createdAt);

          result = { returnRecord, updatedSale, updatedItems: allItems };
        } catch (err) {
          try {
            tx.abort();
          } catch {
            // ignore
          }
          reject(err instanceof Error ? err : new Error('Failed to process sales return.'));
        }
      })();
    });
  } finally {
    db.close();
  }
}

// ─── Formatting & Image Utilities ────────────────────────────────────────────

export function formatPKR(amount: number): string {
  const hasDecimals = Math.abs(amount % 1) > 0.0001;
  return `PKR ${amount.toLocaleString('en-PK', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function formatQuantity(qty: number): string {
  const hasDecimals = Math.abs(qty % 1) > 0.0001;
  return qty.toLocaleString('en-PK', {
    minimumFractionDigits: 0,
    maximumFractionDigits: hasDecimals ? 3 : 0,
  });
}

export function readImageFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('Could not read the selected image file.'));
        return;
      }

      if (file.size <= 400 * 1024) {
        resolve(result);
        return;
      }

      const img = new Image();
      img.onload = () => {
        const maxSide = 800;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          if (width > height) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          } else {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const outputType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        resolve(canvas.toDataURL(outputType, 0.86));
      };
      img.onerror = () => resolve(result);
      img.src = result;
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}
