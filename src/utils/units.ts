export type ItemUnitType =
  | 'piece'
  | 'kg'
  | 'gram'
  | 'liter'
  | 'ml'
  | 'dozen'
  | 'pack'
  | 'box'
  | 'bottle';

export interface UnitDefinition {
  value: ItemUnitType;
  dropdownLabel: string;
  shortLabel: string;
  symbol: string;
}

export const ITEM_UNIT_OPTIONS: readonly UnitDefinition[] = [
  { value: 'piece', dropdownLabel: 'Piece (عدد)', shortLabel: 'Piece', symbol: 'pc' },
  { value: 'kg', dropdownLabel: 'KG (Kilogram)', shortLabel: 'KG', symbol: 'KG' },
  { value: 'gram', dropdownLabel: 'Gram (g)', shortLabel: 'Gram', symbol: 'g' },
  { value: 'liter', dropdownLabel: 'Liter (L)', shortLabel: 'Liter', symbol: 'L' },
  { value: 'ml', dropdownLabel: 'ML (Milliliter)', shortLabel: 'ML', symbol: 'ML' },
  { value: 'dozen', dropdownLabel: 'Dozen', shortLabel: 'Dozen', symbol: 'Dozen' },
  { value: 'pack', dropdownLabel: 'Pack', shortLabel: 'Pack', symbol: 'Pack' },
  { value: 'box', dropdownLabel: 'Box', shortLabel: 'Box', symbol: 'Box' },
  { value: 'bottle', dropdownLabel: 'Bottle', shortLabel: 'Bottle', symbol: 'Bottle' },
] as const;

const UNIT_MAP: Record<ItemUnitType, UnitDefinition> = ITEM_UNIT_OPTIONS.reduce(
  (acc, def) => {
    acc[def.value] = def;
    return acc;
  },
  {} as Record<ItemUnitType, UnitDefinition>,
);

export function normalizeItemUnitType(unit?: string | null): ItemUnitType | null {
  if (!unit) return null;
  const cleaned = unit.trim().toLowerCase();
  if (cleaned in UNIT_MAP) {
    return cleaned as ItemUnitType;
  }
  switch (cleaned) {
    case 'pieces':
    case 'pc':
    case 'pcs':
      return 'piece';
    case 'kilogram':
    case 'kilograms':
    case 'kgs':
      return 'kg';
    case 'g':
    case 'grams':
      return 'gram';
    case 'l':
    case 'liters':
    case 'litre':
    case 'litres':
      return 'liter';
    case 'milliliter':
    case 'milliliters':
    case 'mls':
      return 'ml';
    case 'dozens':
    case 'dz':
      return 'dozen';
    case 'packs':
      return 'pack';
    case 'boxes':
      return 'box';
    case 'bottles':
      return 'bottle';
    default:
      return null;
  }
}

export function getUnitDefinition(unit?: ItemUnitType | string): UnitDefinition {
  const normalized = normalizeItemUnitType(unit);
  if (normalized) {
    return UNIT_MAP[normalized];
  }
  return UNIT_MAP.piece;
}

export function getItemUnitType(item: { unitType?: ItemUnitType | string }): ItemUnitType {
  return normalizeItemUnitType(item.unitType) ?? 'piece';
}

/**
 * Returns the billing units allowed for a given inventory Unit Type.
 * Only convertible families (KG<->Gram, Liter<->ML, Dozen<->Piece) allow switching;
 * Piece, Pack, Box, and Bottle strictly use their own selected unit.
 */
export function getAllowedSaleUnits(itemUnit: ItemUnitType): ItemUnitType[] {
  switch (itemUnit) {
    case 'kg':
      return ['kg', 'gram'];
    case 'gram':
      return ['gram', 'kg'];
    case 'liter':
      return ['liter', 'ml'];
    case 'ml':
      return ['ml', 'liter'];
    case 'dozen':
      return ['dozen', 'piece'];
    case 'piece':
    case 'pack':
    case 'box':
    case 'bottle':
      return [itemUnit];
  }
}

/**
 * Returns true if the unit supports Amount-to-Quantity / Quantity-to-Amount dual billing
 * (e.g. KG/Gram, Liter/ML, Dozen).
 */
export function supportsAmountToQuantityBilling(itemUnit: ItemUnitType): boolean {
  return itemUnit === 'kg' || itemUnit === 'gram' || itemUnit === 'liter' || itemUnit === 'ml' || itemUnit === 'dozen';
}

/**
 * Conversion factor from `fromUnit` into `toUnit`.
 * Example: convertQuantity(500, 'ml', 'liter') === 0.5
 * Example: convertQuantity(6, 'piece', 'dozen') === 0.5
 * Example: convertQuantity(0.3, 'kg', 'gram') === 300
 */
export function convertQuantityBetweenUnits(
  quantity: number,
  fromUnit: ItemUnitType,
  toUnit: ItemUnitType,
): number {
  if (fromUnit === toUnit) return quantity;

  // Mass: 1 KG = 1000 Gram
  if (fromUnit === 'gram' && toUnit === 'kg') return quantity / 1000;
  if (fromUnit === 'kg' && toUnit === 'gram') return quantity * 1000;

  // Volume: 1 Liter = 1000 ML
  if (fromUnit === 'ml' && toUnit === 'liter') return quantity / 1000;
  if (fromUnit === 'liter' && toUnit === 'ml') return quantity * 1000;

  // Count: 1 Dozen = 12 Pieces
  if (fromUnit === 'piece' && toUnit === 'dozen') return quantity / 12;
  if (fromUnit === 'dozen' && toUnit === 'piece') return quantity * 12;

  return quantity;
}

export function roundStockQuantity(value: number): number {
  return Math.round((value + Number.EPSILON) * 1_000_000) / 1_000_000;
}

export function formatConvertedEquivalence(
  soldQty: number,
  soldUnit: ItemUnitType,
  stockQty: number,
  stockUnit: ItemUnitType,
): string {
  const soldDef = getUnitDefinition(soldUnit);
  const stockDef = getUnitDefinition(stockUnit);

  const fmt = (n: number, maxDecimals = 3) =>
    n.toLocaleString('en-PK', {
      minimumFractionDigits: 0,
      maximumFractionDigits: maxDecimals,
    });

  if (soldUnit === stockUnit) {
    return `${fmt(soldQty)} ${soldDef.shortLabel}`;
  }
  return `${fmt(soldQty)} ${soldDef.shortLabel} (${fmt(stockQty, 4)} ${stockDef.shortLabel})`;
}
