import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PRODUCT_CATEGORIES, STORAGE_LOCATIONS, formatDatePreference } from '../i18n.ts';
import type { Product } from '../types.ts';

interface ExpiryCalendarViewProps {
  products: Product[];
  dateFormat: string;
  onSelectProduct: (id: string) => void;
}

export const ExpiryCalendarView: React.FC<ExpiryCalendarViewProps> = ({
  products,
  dateFormat,
  onSelectProduct,
}) => {
  const [viewMode, setViewMode] = useState<'monthly' | 'weekly'>('monthly');
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [categoryFilter, setCategoryFilter] = useState('');
  const [locationFilter, setLocationFilter] = useState('');

  const datedProducts = useMemo(() => {
    return products.filter((p) => {
      if (p.status !== 'active' || !p.expiryDate) return false;
      if (categoryFilter && p.category !== categoryFilter) return false;
      if (locationFilter && p.storageLocation !== locationFilter) return false;
      return true;
    });
  }, [products, categoryFilter, locationFilter]);

  const byDate = useMemo(() => {
    const map = new Map<string, Product[]>();
    for (const p of datedProducts) {
      if (!p.expiryDate) continue;
      const arr = map.get(p.expiryDate) || [];
      arr.push(p);
      map.set(p.expiryDate, arr);
    }
    return map;
  }, [datedProducts]);

  const year = cursorDate.getFullYear();
  const month = cursorDate.getMonth();

  const monthDays = useMemo(() => {
    const firstDay = new Date(year, month, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ ymd: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push({ ymd: null, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const ymd = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ ymd, dayNum: d });
    }
    return cells;
  }, [year, month]);

  const weekDays = useMemo(() => {
    const base = new Date(`${selectedDate}T00:00:00`);
    const dayOfWeek = base.getDay();
    const start = new Date(base);
    start.setDate(base.getDate() - dayOfWeek);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      return { ymd, label: d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) };
    });
  }, [selectedDate]);

  const shiftPeriod = (dir: -1 | 1) => {
    if (viewMode === 'monthly') {
      setCursorDate(new Date(year, month + dir, 1));
    } else {
      const d = new Date(`${selectedDate}T00:00:00`);
      d.setDate(d.getDate() + dir * 7);
      setSelectedDate(
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      );
      setCursorDate(d);
    }
  };

  const selectedItems = byDate.get(selectedDate) || [];

  const getCellTone = (items: Product[]) => {
    if (items.some((i) => i.expiry.status === 'expired')) {
      return 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200';
    }
    if (
      items.some(
        (i) => i.expiry.status === 'expiring_today' || i.expiry.status === 'expiring_very_soon'
      )
    ) {
      return 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-200';
    }
    return 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-zinc-100">
            Expiry Calendar
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Click any date to inspect expiring or expired products.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-zinc-800 self-start">
          <button
            type="button"
            onClick={() => setViewMode('monthly')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
              viewMode === 'monthly'
                ? 'bg-white dark:bg-zinc-900 text-slate-900 dark:text-zinc-100 shadow-xs'
                : 'text-slate-600 dark:text-zinc-400'
            }`}
          >
            Monthly View
          </button>
          <button
            type="button"
            onClick={() => setViewMode('weekly')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
              viewMode === 'weekly'
                ? 'bg-white dark:bg-zinc-900 text-slate-900 dark:text-zinc-100 shadow-xs'
                : 'text-slate-600 dark:text-zinc-400'
            }`}
          >
            Weekly View
          </button>
        </div>
      </div>

      {/* Filters & Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => shiftPeriod(-1)}
            aria-label="Previous"
            className="rounded-lg border border-slate-200 dark:border-zinc-700 p-2 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="font-display font-semibold text-sm sm:text-base px-2 min-w-[160px] text-center">
            {cursorDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
          </span>
          <button
            type="button"
            onClick={() => shiftPeriod(1)}
            aria-label="Next"
            className="rounded-lg border border-slate-200 dark:border-zinc-700 p-2 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-1.5 text-xs"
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
            className="rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-1.5 text-xs"
          >
            <option value="">All Locations</option>
            {STORAGE_LOCATIONS.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
          {viewMode === 'monthly' ? (
            <>
              <div className="grid grid-cols-7 gap-2 text-center text-xs font-medium text-slate-500 dark:text-zinc-400 mb-2">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d}>{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-2">
                {monthDays.map((cell, idx) => {
                  if (!cell.ymd) {
                    return <div key={`empty-${idx}`} className="h-20 rounded-xl bg-slate-50/40 dark:bg-zinc-950/30" />;
                  }
                  const items = byDate.get(cell.ymd) || [];
                  const isSelected = cell.ymd === selectedDate;
                  return (
                    <button
                      key={cell.ymd}
                      type="button"
                      onClick={() => setSelectedDate(cell.ymd!)}
                      className={`h-20 rounded-xl border p-2 text-left flex flex-col justify-between transition-colors cursor-pointer ${
                        items.length > 0
                          ? getCellTone(items)
                          : 'border-slate-200 dark:border-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-800/50'
                      } ${isSelected ? 'ring-2 ring-emerald-600' : ''}`}
                    >
                      <span className="font-mono text-xs font-semibold tabular-nums">{cell.dayNum}</span>
                      {items.length > 0 && (
                        <span className="text-[11px] font-semibold tabular-nums truncate">
                          {items.length} item{items.length > 1 ? 's' : ''}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="space-y-3">
              {weekDays.map((wd) => {
                const items = byDate.get(wd.ymd) || [];
                const isSelected = wd.ymd === selectedDate;
                return (
                  <div
                    key={wd.ymd}
                    onClick={() => setSelectedDate(wd.ymd)}
                    className={`rounded-xl border p-4 cursor-pointer transition-colors ${
                      items.length > 0
                        ? getCellTone(items)
                        : 'border-slate-200 dark:border-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-800/50'
                    } ${isSelected ? 'ring-2 ring-emerald-600' : ''}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display font-semibold text-sm">{wd.label}</span>
                      <span className="font-mono text-xs tabular-nums">
                        {items.length} expiring
                      </span>
                    </div>
                    {items.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2 text-xs">
                        {items.map((it) => (
                          <span key={it.id} className="underline">
                            {it.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Date Drawer */}
        <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-zinc-100">
            {formatDatePreference(selectedDate, dateFormat)}
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
            {selectedItems.length} product(s) scheduled on this date
          </p>

          <div className="mt-4 space-y-3">
            {selectedItems.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-zinc-400 py-6">
                No products expire on this date.
              </p>
            ) : (
              selectedItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectProduct(item.id)}
                  className="w-full text-left rounded-xl border border-slate-200 dark:border-zinc-800 p-3.5 hover:border-emerald-400 transition-colors cursor-pointer"
                >
                  <div className="text-xs text-slate-500 dark:text-zinc-400">
                    {item.category} · {item.storageLocation}
                  </div>
                  <div className="mt-1 font-display text-sm font-semibold text-slate-900 dark:text-zinc-100">
                    {item.name}
                  </div>
                  <div className="mt-1 text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {item.expiry.label}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
