import type { ItemUnitType } from '../utils/units';

export interface PosItem {
  id: string;
  name: string;
  quantity: number;
  unitType?: ItemUnitType;
  price: number;
  photo: string | null;
  barcode?: string;
  lowStockLimit?: number;
  createdAt: number;
  updatedAt: number;
}

export interface PosItemFormValues {
  name: string;
  quantity: string;
  unitType: ItemUnitType;
  price: string;
  lowStockLimit: string;
  barcode: string;
  photo: string | null;
}
