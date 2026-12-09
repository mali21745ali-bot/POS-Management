/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Plus, Search, ShoppingCart, X } from 'lucide-react';
import { DeleteConfirmModal } from './components/DeleteConfirmModal';
import { ItemModal } from './components/ItemModal';
import { ItemsList } from './components/ItemsList';
import { DashboardPage } from './components/dashboard/DashboardPage';
import { SalesManagementPage } from './components/sales/SalesManagementPage';
import type { PosItem } from './types/item';
import { deleteItemRecord, loadItems, saveItemRecord } from './utils/storage';

interface StatusNotice {
  id: number;
  message: string;
}

type ActivePage = 'dashboard' | 'items' | 'sales';

export default function App() {
  const [activePage, setActivePage] = useState<ActivePage>('dashboard');
  const [items, setItems] = useState<PosItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PosItem | null>(null);

  const [deletingItem, setDeletingItem] = useState<PosItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [notice, setNotice] = useState<StatusNotice | null>(null);

  useEffect(() => {
    let active = true;
    loadItems()
      .then((loaded) => {
        if (active) {
          setItems(loaded);
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => {
      setNotice(null);
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const showSuccess = (message: string) => {
    setNotice({ id: Date.now(), message });
  };

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return items;
    return items.filter((item) => {
      const nameMatch = item.name.toLowerCase().includes(query);
      const barcodeMatch = item.barcode ? item.barcode.toLowerCase().includes(query) : false;
      return nameMatch || barcodeMatch;
    });
  }, [items, searchQuery]);

  const openAddModal = () => {
    setEditingItem(null);
    setIsItemModalOpen(true);
  };

  const openEditModal = (item: PosItem) => {
    setEditingItem(item);
    setIsItemModalOpen(true);
  };

  const closeItemModal = () => {
    setIsItemModalOpen(false);
    setEditingItem(null);
  };

  const handleSaveItem = async (values: {
    name: string;
    quantity: number;
    unitType: NonNullable<PosItem['unitType']>;
    price: number;
    lowStockLimit: number;
    barcode?: string;
    photo: string | null;
  }) => {
    const now = Date.now();

    if (editingItem) {
      const updatedItem: PosItem = {
        ...editingItem,
        name: values.name,
        quantity: values.quantity,
        unitType: values.unitType,
        price: values.price,
        lowStockLimit: values.lowStockLimit,
        photo: values.photo,
        updatedAt: now,
      };
      if (values.barcode) {
        updatedItem.barcode = values.barcode;
      } else {
        delete updatedItem.barcode;
      }

      await saveItemRecord(updatedItem);
      setItems((prev) => prev.map((item) => (item.id === updatedItem.id ? updatedItem : item)));
      closeItemModal();
      showSuccess(`"${updatedItem.name}" updated successfully.`);
    } else {
      const newId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `item_${now}_${Math.random().toString(36).slice(2, 8)}`;

      const newItem: PosItem = {
        id: newId,
        name: values.name,
        quantity: values.quantity,
        unitType: values.unitType,
        price: values.price,
        lowStockLimit: values.lowStockLimit,
        photo: values.photo,
        createdAt: now,
        updatedAt: now,
      };
      if (values.barcode) {
        newItem.barcode = values.barcode;
      }

      await saveItemRecord(newItem);
      setItems((prev) => [newItem, ...prev]);
      closeItemModal();
      showSuccess(`"${newItem.name}" added successfully.`);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    setIsDeleting(true);
    try {
      const target = deletingItem;
      await deleteItemRecord(target.id);
      setItems((prev) => prev.filter((item) => item.id !== target.id));
      setDeletingItem(null);
      showSuccess(`"${target.name}" deleted successfully.`);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Minimal 3-Page Switcher + Consistent Compact Sales Management Button */}
      <nav
        aria-label="POS Pages"
        className="border-b border-slate-200 bg-white print:hidden"
      >
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActivePage('dashboard')}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activePage === 'dashboard'
                  ? 'bg-[#0F294A] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-[#0F294A]'
              }`}
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => setActivePage('items')}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activePage === 'items'
                  ? 'bg-[#0F294A] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-[#0F294A]'
              }`}
            >
              Items Management
            </button>
          </div>

          <button
            type="button"
            onClick={() => setActivePage('sales')}
            aria-label="Open Sales Management"
            className={`ml-auto inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activePage === 'sales'
                ? 'border-[#0F294A] bg-[#0F294A] text-white'
                : 'border-[#0F294A]/35 bg-white text-[#0F294A] hover:border-[#0F294A] hover:bg-[#0F294A]/5'
            }`}
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            <span>Sales Management</span>
          </button>
        </div>
      </nav>

      {activePage === 'dashboard' ? (
        <DashboardPage items={items} />
      ) : activePage === 'sales' ? (
        <SalesManagementPage items={items} onItemsUpdated={setItems} />
      ) : (
        <>
          <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8 print:hidden">
            {/* Header Bar: Page Title + Add Item Button */}
            <header className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-center sm:justify-between">
              <h1 className="text-2xl font-bold tracking-tight text-[#0F294A] sm:text-3xl">Items Management</h1>
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#0F294A] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#173A67] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F294A] whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span>Add Item</span>
              </button>
            </header>

            {/* Success Message Banner */}
            {notice && (
              <div
                role="status"
                aria-live="polite"
                className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
              >
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                  <span>{notice.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setNotice(null)}
                  aria-label="Dismiss notification"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-emerald-700 transition-colors hover:bg-emerald-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Search Item Bar */}
            <section className="mt-6 mb-6" aria-label="Search Items">
              <div className="relative max-w-md">
                <label htmlFor="search-item-input" className="sr-only">
                  Search Item
                </label>
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="search-item-input"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search item by name or barcode..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-10 pl-10 text-sm text-slate-900 placeholder:text-slate-400 shadow-2xs transition-colors focus:border-[#0F294A] focus:ring-2 focus:ring-[#0F294A]/15 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute top-1/2 right-2.5 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </section>

            {/* Items List */}
            <main>
              <ItemsList
                items={filteredItems}
                totalCount={items.length}
                searchQuery={searchQuery}
                isLoading={isLoading}
                onAddClick={openAddModal}
                onClearSearch={() => setSearchQuery('')}
                onEdit={openEditModal}
                onDelete={(item) => setDeletingItem(item)}
              />
            </main>
          </div>

          {/* Add / Edit Item Popup */}
          <ItemModal
            isOpen={isItemModalOpen}
            editingItem={editingItem}
            existingItems={items}
            onClose={closeItemModal}
            onSave={handleSaveItem}
          />

          {/* Delete Confirmation Popup */}
          <DeleteConfirmModal
            item={deletingItem}
            isDeleting={isDeleting}
            onCancel={() => setDeletingItem(null)}
            onConfirm={handleConfirmDelete}
          />
        </>
      )}
    </div>
  );
}
