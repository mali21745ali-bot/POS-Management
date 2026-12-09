import type { ItemUnitType } from '../utils/units';

export type UnitMode = ItemUnitType;

export interface CartItem {
  lineId: string;
  itemId: string;
  itemName: string;
  /** Sale unit chosen at billing time (e.g. 'gram', 'ml', 'piece', 'box') */
  unitMode: UnitMode;
  /** Inventory item's base stock unit (e.g. 'kg', 'liter', 'dozen', 'box') */
  itemUnitType: ItemUnitType;
  /** Quantity entered in unitMode (e.g. 300 for 300g, 500 for 500ML, 6 for 6 pieces) */
  soldQuantity: number;
  /** Equivalent quantity in itemUnitType deducted from inventory stock */
  stockQuantity: number;
  /** Legacy/convenience KG field when mass unit is used */
  weightKg: number | null;
  /** Legacy/convenience Gram field when mass unit is used */
  weightGrams: number | null;
  /** Inventory unit price in PKR (per itemUnitType) */
  unitPrice: number;
  /** Line total in PKR */
  totalPrice: number;
}

export type SaleStatus = 'Completed' | 'Partial Return' | 'Returned' | 'Cancelled';

export interface SaleItemRecord {
  itemId: string;
  itemName: string;
  unitMode: UnitMode;
  itemUnitType?: ItemUnitType;
  soldQuantity?: number;
  stockQuantity: number;
  weightKg: number | null;
  weightGrams: number | null;
  unitPrice: number;
  totalPrice: number;
  returnedQuantity: number;
}

export interface SaleRecord {
  id: string;
  billNumber: string;
  createdAt: number;
  saleDate: string;
  customerName: string;
  customerMobile: string;
  items: SaleItemRecord[];
  subtotal: number;
  discount: number;
  grandTotal: number;
  cashReceived: number;
  changeReturn: number;
  status: SaleStatus;
}

export interface HeldSaleRecord {
  id: string;
  createdAt: number;
  customerName: string;
  customerMobile: string;
  discount: number;
  items: CartItem[];
}

export interface SalesReturnItemRecord {
  itemId: string;
  itemName: string;
  unitMode: UnitMode;
  itemUnitType?: ItemUnitType;
  returnedQuantity: number;
  unitPrice: number;
  returnAmount: number;
}

export interface SalesReturnRecord {
  id: string;
  saleId: string;
  billNumber: string;
  createdAt: number;
  items: SalesReturnItemRecord[];
  totalReturnAmount: number;
}
