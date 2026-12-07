import React, { useMemo, useState } from 'react';
import { Archive, Camera, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import { apiRequest } from '../api.ts';
import { PRODUCT_CATEGORIES, STORAGE_LOCATIONS, formatDatePreference, formatMoney } from '../i18n.ts';
import type { FamilyRole, Product } from '../types.ts';
import { ProductImage } from './BrandMark.tsx';

interface InventoryViewProps {
  products: Product[];
  accessRole: FamilyRole;
  dateFormat: string;
  onAddProduct: () => void;
  onOpenScanner: () => void;
  onSelectProduct: (id: string) => void;
  onEditProduct: (product: Product) => void;
  onRefresh: () => void;
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  products,
  accessRole,
  dateFormat,
  onAddProduct,
  onOpenScanner,
  onSelectProduct,
  onEditProduct,
  onRefresh,
}) => {
  const [tab, setTab] = useState<'active' | 'expired' | 'archived' | 'deleted'>('active');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [sortBy, setSortBy] = useState<'expiry_asc' | 'name_asc' | 'newest' | 'quantity_asc'>('expiry_asc');
  const [busyId, setBusyId] = useState<string | null>(null);

  const canModify = accessRole === 'owner' || accessRole === 'manager';
  const canDelete = accessRole === 'owner';

  const filtered = useMemo(() => {
    let list = products.filter((p) => {
      if (tab === 'active') return p.status === 'active';
      if (tab === 'expired') return (p.status === 'active' && p.expiry.status === 'expired') || p.status === 'expired_discarded';
      if (tab === 'archived') return p.status === 'archived';
      return p.status === 'deleted';
    });

    if (categoryFilter) list = list.filter((p) => p.category === categoryFilter);
    if (locationFilter) list = list.filter((p) => p.storageLocation === locationFilter);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.brand && p.brand.toLowerCase().includes(q)) ||
          p.category.toLowerCase().includes(q) ||
          p.storageLocation.toLowerCase().includes(q) ||
          (p.barcode && p.barcode.includes(q))
      );
    }

    list.sort((a, b) => {
      if (sortBy === 'name_asc') return a.name.localeCompare(b.name);
      if (sortBy === 'newest') return b.createdAt.localeCompare(a.createdAt);
      if (sortBy === 'quantity_asc') return a.quantity - b.quantity;
      return (a.expiry.daysRemaining ?? 99999) - (b.expiry.daysRemaining ?? 99999);
    });
    return list;
  }, [products, tab, categoryFilter, locationFilter, search, sortBy]);

  const adjustQty = async (p: Product, delta: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setBusyId(p.id);
    try {
      await apiRequest(`/api/products/${p.id}`, {
        method: 'PUT',
        body: JSON.stringify({ quantity: Math.max(0, Number((p.quantity + delta).toFixed(2))) }),
      });
      onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleRestore = async (p: Product, e: React.MouseEvent) => {
    e.stopPropagation();
    setBusyId(p.id);
    try {
      await apiRequest(`/api/products/${p.id}/restore`, { method: 'POST' });
      onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (p: Product, permanent: boolean, e: React.MouseEvent) => {
    e.stopPropagation();
    setBusyId(p.id);
    try {
      await apiRequest(`/api/products/${p.id}?permanent=${permanent ? 'true' : 'false'}`, {
        method: 'DELETE',
      });
      onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const activeCount = products.filter((p) => p.status === 'active').length;
  const expiredTabCount = products.filter(
    (p) => (p.status === 'active' && p.expiry.status === 'expired') || p.status === 'expired_discarded'
  ).length;
  const archivedCount = products.filter((p) => p.status === 'archived').length;
  const deletedCount = products.filter((p) => p.status === 'deleted').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-zinc-100">
            Product Inventory
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Organize items across storage locations, monitor live expiry dates, and update quantities.
          </p>
        </div>

        {canModify && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onOpenScanner}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 text-sm font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="h-4 w-4 text-emerald-600" />
              Scan Barcode
            </button>
            <button
              type="button"
              onClick={onAddProduct}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add Product
            </button>
          </div>
        )}
      </div>

      {/* Segmented Status Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-zinc-800">
          {[
            { id: 'active' as const, label: `Active (${activeCount})` },
            { id: 'expired' as const, label: `Expired (${expiredTabCount})` },
            { id: 'archived' as const, label: `Archived (${archivedCount})` },
            { id: 'deleted' as const, label: `Recently Deleted (${deletedCount})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                tab === t.id
                  ? 'bg-white dark:bg-zinc-900 text-slate-900 dark:text-zinc-100 shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Search & Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, brand, barcode..."
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 pl-10 pr-3.5 py-2 text-sm"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2 text-sm"
        >
          <option value="">All Categories</option>
          {PRODUCT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={locationFilter}
          onChange={(e) => setLocationFilter(e.target.value)}
          className="rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2 text-sm"
        >
          <option value="">All Storage Locations</option>
          {STORAGE_LOCATIONS.map((loc) => (
            <option key={loc} value={loc}>
              {loc}
            </option>
          ))}
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2 text-sm"
        >
          <option value="expiry_asc">Sort: Soonest Expiry</option>
          <option value="name_asc">Sort: Name (A–Z)</option>
          <option value="newest">Sort: Recently Added</option>
          <option value="quantity_asc">Sort: Lowest Quantity</option>
        </select>
      </div>

      {/* Product Cards Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-10 text-center text-sm text-slate-500 dark:text-zinc-400">
          No matching products in this view.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((p) => (
            <div
              key={p.id}
              onClick={() => onSelectProduct(p.id)}
              className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden hover:border-emerald-300 dark:hover:border-emerald-800 transition-colors cursor-pointer flex flex-col"
            >
              <div className="h-40 w-full overflow-hidden border-b border-slate-100 dark:border-zinc-800">
                <ProductImage
                  src={p.imageUrl}
                  alt={p.name}
                  fallbackLabel={`${p.name} · ${p.category}`}
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                    {p.category} · {p.storageLocation}
                    {p.brand ? ` · ${p.brand}` : ''}
                  </p>
                  <h3 className="mt-1 font-display text-base font-bold text-slate-900 dark:text-zinc-100 truncate">
                    {p.name}
                  </h3>
                  <p
                    className={`mt-1.5 text-xs font-semibold tabular-nums ${
                      p.expiry.status === 'expired'
                        ? 'text-rose-600 dark:text-rose-400'
                        : p.expiry.status === 'expiring_today' ||
                            p.expiry.status === 'expiring_very_soon'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {p.expiry.label}
                  </p>
                  <div className="mt-2 flex items-center gap-3 text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                    <span>Exp: {formatDatePreference(p.expiryDate, dateFormat)}</span>
                    {p.purchasePrice !== null && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{formatMoney(p.purchasePrice, p.currency)}</span>
                      </>
                    )}
                    {p.isLowStock && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-amber-700 dark:text-amber-400">Low stock</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                  {canModify && p.status === 'active' ? (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 px-1.5 py-0.5 text-xs"
                    >
                      <button
                        type="button"
                        disabled={busyId === p.id}
                        onClick={(e) => void adjustQty(p, -1, e)}
                        className="px-1.5 py-0.5 font-bold hover:bg-slate-100 dark:hover:bg-zinc-800 rounded cursor-pointer"
                      >
                        -
                      </button>
                      <span className="px-1.5 font-mono tabular-nums font-semibold">
                        {p.quantity} {p.unit}
                      </span>
                      <button
                        type="button"
                        disabled={busyId === p.id}
                        onClick={(e) => void adjustQty(p, 1, e)}
                        className="px-1.5 py-0.5 font-bold hover:bg-slate-100 dark:hover:bg-zinc-800 rounded cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  ) : (
                    <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-zinc-400">
                      {p.quantity} {p.unit}
                    </span>
                  )}

                  <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    {canModify && p.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => onEditProduct(p)}
                        className="rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        Edit
                      </button>
                    )}
                    {canDelete && (p.status === 'deleted' || p.status === 'archived') && (
                      <button
                        type="button"
                        disabled={busyId === p.id}
                        onClick={(e) => void handleRestore(p, e)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Restore
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        disabled={busyId === p.id}
                        aria-label={p.status === 'deleted' ? 'Permanently delete' : 'Move to recently deleted'}
                        onClick={(e) => void handleDelete(p, p.status === 'deleted', e)}
                        className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      >
                        {p.status === 'archived' ? <Archive className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
