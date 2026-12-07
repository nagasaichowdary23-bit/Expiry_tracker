import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { apiRequest } from '../api.ts';
import { PRODUCT_CATEGORIES, STORAGE_LOCATIONS } from '../i18n.ts';
import type { LowStockSuggestion, ShoppingItem, ShoppingList } from '../types.ts';

interface ShoppingListViewProps {
  onInventoryChanged: () => void;
}

export const ShoppingListView: React.FC<ShoppingListViewProps> = ({ onInventoryChanged }) => {
  const [lists, setLists] = useState<ShoppingList[]>([]);
  const [selectedListId, setSelectedListId] = useState<string>('');
  const [lowStock, setLowStock] = useState<LowStockSuggestion[]>([]);
  const [groupByCat, setGroupByCat] = useState(true);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>('Dairy');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('pcs');
  const [priority, setPriority] = useState<'high' | 'medium' | 'low'>('medium');
  const [location, setLocation] = useState<string>('Refrigerator');
  const [adding, setAdding] = useState(false);

  const [convertingItem, setConvertingItem] = useState<ShoppingItem | null>(null);
  const [convertExpiry, setConvertExpiry] = useState('');
  const [convertPrice, setConvertPrice] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        lists: ShoppingList[];
        lowStockSuggestions: LowStockSuggestion[];
      }>('/api/shopping/lists');
      setLists(res.lists);
      setLowStock(res.lowStockSuggestions);
      if (res.lists.length > 0 && !res.lists.some((l) => l.id === selectedListId)) {
        setSelectedListId(res.lists[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const currentList = lists.find((l) => l.id === selectedListId) || lists[0];

  const addItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentList || !name.trim()) return;
    setError(null);
    setAdding(true);
    try {
      await apiRequest(`/api/shopping/lists/${currentList.id}/items`, {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          category,
          quantity: Number(quantity) || 1,
          unit: unit.trim() || 'pcs',
          priority,
          storageLocation: location,
        }),
      });
      setName('');
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to add item.');
    } finally {
      setAdding(false);
    }
  };

  const addLowStockSuggestion = async (s: LowStockSuggestion) => {
    if (!currentList) return;
    await apiRequest(`/api/shopping/lists/${currentList.id}/items`, {
      method: 'POST',
      body: JSON.stringify({
        name: s.name,
        category: s.category,
        quantity: 1,
        unit: s.unit,
        priority: 'high',
        storageLocation: s.storageLocation,
      }),
    });
    await load();
  };

  const togglePurchased = async (item: ShoppingItem) => {
    await apiRequest(`/api/shopping/items/${item.id}`, {
      method: 'PUT',
      body: JSON.stringify({ isPurchased: !item.isPurchased }),
    });
    await load();
  };

  const deleteItem = async (itemId: string) => {
    await apiRequest(`/api/shopping/items/${itemId}`, { method: 'DELETE' });
    await load();
  };

  const handleConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertingItem) return;
    await apiRequest(`/api/shopping/items/${convertingItem.id}/convert`, {
      method: 'POST',
      body: JSON.stringify({
        expiryDate: convertExpiry || null,
        purchasePrice: convertPrice ? Number(convertPrice) : null,
        storageLocation: convertingItem.storageLocation,
      }),
    });
    setConvertingItem(null);
    setConvertExpiry('');
    setConvertPrice('');
    onInventoryChanged();
    await load();
  };

  const groupedItems = React.useMemo(() => {
    if (!currentList) return [];
    if (!groupByCat) return [['All Items', currentList.items] as const];
    const map = new Map<string, ShoppingItem[]>();
    for (const item of currentList.items) {
      const arr = map.get(item.category) || [];
      arr.push(item);
      map.set(item.category, arr);
    }
    return Array.from(map.entries());
  }, [currentList, groupByCat]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-zinc-100">
            Smart Shopping List
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Manage personal or shared family lists, restock low items, and convert purchases directly into inventory.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {lists.length > 1 && (
            <select
              value={currentList?.id || ''}
              onChange={(e) => setSelectedListId(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-medium"
            >
              {lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} {l.familyGroupName ? `(Shared)` : ''}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => setGroupByCat(!groupByCat)}
            className="rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-medium cursor-pointer"
          >
            {groupByCat ? 'Grouped by Category' : 'Flat List'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-3 text-sm text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {/* Low Stock Suggestions */}
      {lowStock.length > 0 && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 p-5">
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-zinc-100 mb-3">
            Low-Stock Suggestions from Your Inventory
          </h2>
          <div className="flex flex-wrap gap-2">
            {lowStock.map((s) => (
              <button
                key={s.productId}
                type="button"
                onClick={() => void addLowStockSuggestion(s)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-zinc-200 hover:border-emerald-500 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 text-emerald-600" />
                {s.name} ({s.currentQuantity} {s.unit} left)
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Add Item Form */}
      <form
        onSubmit={addItem}
        className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3"
      >
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Item name..."
          className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-sm"
        >
          {PRODUCT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <input
            type="number"
            step="any"
            min="0.1"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className="w-20 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2.5 py-2 text-sm tabular-nums"
          />
          <input
            type="text"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            placeholder="unit"
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2.5 py-2 text-sm"
          />
        </div>
        <div className="flex gap-2">
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as 'high' | 'medium' | 'low')}
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2.5 py-2 text-sm"
          >
            <option value="high">High priority</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <select
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2.5 py-2 text-sm"
          >
            {STORAGE_LOCATIONS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          disabled={adding}
          className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
        >
          {adding ? 'Adding...' : 'Add Item'}
        </button>
      </form>

      {/* Items List */}
      {loading ? (
        <div className="py-10 text-center text-sm text-slate-500">Loading shopping list...</div>
      ) : !currentList || currentList.items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-10 text-center">
          <ShoppingCart className="h-8 w-8 text-emerald-600 mx-auto mb-2" />
          <p className="text-sm text-slate-500 dark:text-zinc-400">Your shopping list is empty.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {groupedItems.map(([groupTitle, items]) => (
            <div
              key={groupTitle}
              className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5"
            >
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-zinc-100 mb-3">
                {groupTitle} ({items.length})
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-zinc-800">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => void togglePurchased(item)}
                        aria-label="Toggle purchased"
                        className={`mt-0.5 h-5 w-5 rounded-md border flex items-center justify-center shrink-0 cursor-pointer ${
                          item.isPurchased
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-slate-300 dark:border-zinc-600'
                        }`}
                      >
                        {item.isPurchased && <Check className="h-3.5 w-3.5" />}
                      </button>
                      <div>
                        <div
                          className={`text-sm font-semibold ${
                            item.isPurchased
                              ? 'line-through text-slate-400 dark:text-zinc-500'
                              : 'text-slate-900 dark:text-zinc-100'
                          }`}
                        >
                          {item.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                          {item.quantity} {item.unit} · {item.storageLocation} · Priority: {item.priority} · Added by{' '}
                          {item.addedByName}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {!item.convertedToProductId ? (
                        <button
                          type="button"
                          onClick={() => setConvertingItem(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 cursor-pointer"
                        >
                          Move to Inventory
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      ) : (
                        <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          Added to Inventory
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => void deleteItem(item.id)}
                        aria-label="Delete item"
                        className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Convert to Inventory Modal */}
      {convertingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleConvert}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-6 space-y-4"
          >
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100">
              Move &ldquo;{convertingItem.name}&rdquo; to Inventory
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Enter the expiry date and purchase price from your receipt or package.
            </p>
            <div>
              <label className="block text-xs font-medium mb-1">Expiry Date (Optional)</label>
              <input
                type="date"
                value={convertExpiry}
                onChange={(e) => setConvertExpiry(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Purchase Price (Optional)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={convertPrice}
                onChange={(e) => setConvertPrice(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConvertingItem(null)}
                className="rounded-xl border border-slate-200 dark:border-zinc-700 px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
              >
                Convert &amp; Save
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
