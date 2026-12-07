import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  Package,
  Plus,
  Sparkles,
  Users,
} from 'lucide-react';
import { apiRequest } from '../api.ts';
import { formatDatePreference, formatTimestampInTz } from '../i18n.ts';
import type {
  ActivityEntry,
  FamilyGroup,
  FamilyRole,
  Product,
  UserProfile,
  UserSettings,
} from '../types.ts';

interface DashboardViewProps {
  user: UserProfile;
  settings: UserSettings;
  activeOwnerId: string;
  activeOwnerName: string;
  accessRole: FamilyRole;
  products: Product[];
  familyGroups: FamilyGroup[];
  loading: boolean;
  onAddProduct: () => void;
  onOpenScanner: () => void;
  onSelectProduct: (id: string) => void;
  onNavigate: (tab: string) => void;
  onRefresh: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  user,
  settings,
  activeOwnerId,
  activeOwnerName,
  accessRole,
  products,
  familyGroups,
  loading,
  onAddProduct,
  onOpenScanner,
  onSelectProduct,
  onNavigate,
  onRefresh,
}) => {
  const [aiRecs, setAiRecs] = useState<string[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [activities, setActivities] = useState<ActivityEntry[]>([]);
  const [seeding, setSeeding] = useState(false);

  const activeProducts = products.filter((p) => p.status === 'active');
  const safeCount = activeProducts.filter((p) => p.expiry.status === 'safe').length;
  const expiringTodayCount = activeProducts.filter((p) => p.expiry.status === 'expiring_today').length;
  const expiring3dCount = activeProducts.filter(
    (p) => p.expiry.daysRemaining !== null && p.expiry.daysRemaining >= 0 && p.expiry.daysRemaining <= 3
  ).length;
  const expiring7dCount = activeProducts.filter(
    (p) => p.expiry.daysRemaining !== null && p.expiry.daysRemaining >= 0 && p.expiry.daysRemaining <= 7
  ).length;
  const expiredCount = activeProducts.filter((p) => p.expiry.status === 'expired').length;
  const lowStockCount = activeProducts.filter((p) => p.isLowStock).length;

  useEffect(() => {
    let cancelled = false;
    const loadExtras = async () => {
      setAiLoading(true);
      try {
        const [recRes, actRes] = await Promise.all([
          apiRequest<{ recommendations: string[] }>(
            `/api/ai/recommendations?ownerId=${encodeURIComponent(activeOwnerId)}`
          ).catch(() => ({ recommendations: [] })),
          apiRequest<{ activities: ActivityEntry[] }>(
            `/api/activity?ownerId=${encodeURIComponent(activeOwnerId)}`
          ).catch(() => ({ activities: [] })),
        ]);
        if (!cancelled) {
          setAiRecs(recRes.recommendations || []);
          setActivities(actRes.activities || []);
        }
      } finally {
        if (!cancelled) setAiLoading(false);
      }
    };
    void loadExtras();
    return () => {
      cancelled = true;
    };
  }, [activeOwnerId, products.length]);

  const handleLoadStarter = async () => {
    setSeeding(true);
    try {
      await apiRequest('/api/products/seed-sample', { method: 'POST' });
      onRefresh();
    } finally {
      setSeeding(false);
    }
  };

  const recentlyAdded = [...activeProducts]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5);

  const upcomingTimeline = activeProducts
    .filter((p) => p.expiry.daysRemaining !== null)
    .sort((a, b) => (a.expiry.daysRemaining ?? 999) - (b.expiry.daysRemaining ?? 999))
    .slice(0, 6);

  const canAdd = accessRole === 'owner' || accessRole === 'manager';

  // Category distribution for interactive bar visualization
  const catMap = new Map<string, number>();
  for (const p of activeProducts) {
    catMap.set(p.category, (catMap.get(p.category) || 0) + 1);
  }
  const catBars = Array.from(catMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);
  const maxCat = Math.max(1, ...catBars.map(([, c]) => c));

  return (
    <div className="space-y-8">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
            Account ID: <span className="font-mono">{user.accountId}</span>
            {activeOwnerId !== user.id ? ` · Viewing ${activeOwnerName} (${accessRole})` : ''}
          </p>
          <h1 className="mt-1 font-display text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 dark:text-zinc-100">
            Welcome back, {user.fullName}
          </h1>
        </div>

        {canAdd && (
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onOpenScanner}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 text-sm font-medium text-slate-800 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="h-4 w-4 text-emerald-600" />
              Scan Barcode
            </button>
            <button
              type="button"
              onClick={onAddProduct}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add Product
            </button>
          </div>
        )}
      </div>

      {/* Empty State Helper */}
      {!loading && activeProducts.length === 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center">
          <Package className="h-10 w-10 text-emerald-600 mx-auto" />
          <h2 className="mt-3 font-display text-xl font-bold text-slate-900 dark:text-zinc-100">
            Your inventory is ready for your first product
          </h2>
          <p className="mt-2 max-w-md mx-auto text-sm text-slate-600 dark:text-zinc-400">
            Add groceries, medicines, or cosmetics manually, scan a barcode, or load a starter household set to explore reminders and Freshness AI right away.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {canAdd && (
              <>
                <button
                  type="button"
                  onClick={onAddProduct}
                  className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  Log First Product
                </button>
                <button
                  type="button"
                  onClick={onOpenScanner}
                  className="rounded-xl border border-slate-200 dark:border-zinc-700 px-5 py-2.5 text-sm font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  Scan Barcode
                </button>
              </>
            )}
            {activeOwnerId === user.id && (
              <button
                type="button"
                disabled={seeding}
                onClick={handleLoadStarter}
                className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 px-5 py-2.5 text-sm font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 cursor-pointer"
              >
                {seeding ? 'Adding items...' : 'Add Starter Household Items'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Real Database Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3.5">
        {[
          { label: 'Total Active', val: activeProducts.length, tone: 'text-slate-900 dark:text-zinc-100' },
          { label: 'Safe (>7d)', val: safeCount, tone: 'text-emerald-700 dark:text-emerald-400' },
          { label: 'Expiring Today', val: expiringTodayCount, tone: 'text-amber-700 dark:text-amber-400' },
          { label: 'Within 3 Days', val: expiring3dCount, tone: 'text-orange-700 dark:text-orange-400' },
          { label: 'Within 7 Days', val: expiring7dCount, tone: 'text-amber-700 dark:text-amber-400' },
          { label: 'Expired', val: expiredCount, tone: 'text-rose-700 dark:text-rose-400' },
          { label: 'Low Stock', val: lowStockCount, tone: 'text-slate-800 dark:text-zinc-200' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4"
          >
            <div className="text-xs text-slate-500 dark:text-zinc-400 truncate">{kpi.label}</div>
            <div className={`mt-1.5 font-display text-2xl font-bold tabular-nums ${kpi.tone}`}>
              {loading ? '—' : kpi.val}
            </div>
          </div>
        ))}
      </div>

      {/* Main Grid: Upcoming Timeline + Freshness AI + Health Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Upcoming Expiry Timeline */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-zinc-100">
              Upcoming Expiry Timeline
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              Open Calendar
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {upcomingTimeline.length === 0 ? (
            <p className="py-8 text-sm text-slate-500 dark:text-zinc-400">
              No dated products yet. Add expiry dates to see your prioritized timeline.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-zinc-800">
              {upcomingTimeline.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectProduct(item.id)}
                  className="w-full py-3 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-zinc-800/50 rounded-lg px-2 -mx-2 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100 truncate">
                      {item.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-zinc-400">
                      {item.storageLocation} · {item.quantity} {item.unit} ·{' '}
                      <span className="font-mono tabular-nums">
                        {formatDatePreference(item.expiryDate, settings.dateFormat)}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                      item.expiry.status === 'expired'
                        ? 'text-rose-600 dark:text-rose-400'
                        : item.expiry.status === 'expiring_today' ||
                            item.expiry.status === 'expiring_very_soon'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {item.expiry.label}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Smart Freshness AI Recommendations */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-emerald-600" />
                Freshness AI Insights
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('ai')}
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                Ask Freshness AI
              </button>
            </div>

            {aiLoading ? (
              <div className="space-y-2.5">
                <div className="h-4 bg-slate-100 dark:bg-zinc-800 rounded w-5/6" />
                <div className="h-4 bg-slate-100 dark:bg-zinc-800 rounded w-4/6" />
                <div className="h-4 bg-slate-100 dark:bg-zinc-800 rounded w-3/4" />
              </div>
            ) : (
              <ul className="space-y-3 text-sm text-slate-700 dark:text-zinc-300">
                {aiRecs.map((rec, i) => (
                  <li key={i} className="flex items-start gap-2.5 leading-relaxed">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-1" />
                    <span>{rec}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-zinc-800">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400 mb-2">
              <span>Safe Inventory Ratio</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-zinc-100">
                {activeProducts.length > 0
                  ? `${Math.round((safeCount / activeProducts.length) * 100)}%`
                  : '0%'}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
              <div
                className="h-full bg-emerald-600 transition-all"
                style={{
                  width: `${
                    activeProducts.length > 0 ? Math.round((safeCount / activeProducts.length) * 100) : 0
                  }%`,
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Grid: Category Breakdown Chart + Recently Added + Recent Activity & Family Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-zinc-100 mb-4">
            Inventory by Category
          </h2>
          {catBars.length === 0 ? (
            <p className="text-xs text-slate-500">No active categories to display yet.</p>
          ) : (
            <div className="space-y-3">
              {catBars.map(([cat, count]) => (
                <div key={cat}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-700 dark:text-zinc-300 truncate">{cat}</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-zinc-100">
                      {count}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 rounded-full"
                      style={{ width: `${(count / maxCat) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-zinc-100">
              Recently Added
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              View All
            </button>
          </div>
          {recentlyAdded.length === 0 ? (
            <p className="text-xs text-slate-500">No products recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {recentlyAdded.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectProduct(p.id)}
                  className="w-full text-left flex items-center justify-between gap-2 text-xs hover:bg-slate-50 dark:hover:bg-zinc-800/50 p-1.5 -mx-1.5 rounded-lg cursor-pointer"
                >
                  <span className="font-medium text-slate-900 dark:text-zinc-100 truncate">{p.name}</span>
                  <span className="text-slate-500 dark:text-zinc-400 shrink-0">{p.storageLocation}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-5">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                <Users className="h-4 w-4 text-emerald-600" />
                Family Connect
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('family')}
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                Manage
              </button>
            </div>
            {familyGroups.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Not connected to a family group yet. Share an invite code or join a parent&apos;s household.
              </p>
            ) : (
              <div className="space-y-2 text-xs">
                {familyGroups.slice(0, 3).map((g) => (
                  <div key={g.id} className="flex items-center justify-between">
                    <span className="font-medium text-slate-800 dark:text-zinc-200 truncate">{g.name}</span>
                    <span className="text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                      {g.members.length} members · {g.myRole}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-zinc-800">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-zinc-100 mb-2.5 flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              Recent Activity
            </h3>
            {activities.length === 0 ? (
              <p className="text-xs text-slate-500">No activity recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {activities.slice(0, 4).map((a) => (
                  <div key={a.id} className="text-xs text-slate-600 dark:text-zinc-400">
                    <p className="line-clamp-1 text-slate-800 dark:text-zinc-200">{a.summary}</p>
                    <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {formatTimestampInTz(a.createdAt, settings.timezone)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {expiredCount > 0 && (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-4 text-sm text-rose-900 dark:text-rose-200">
          <div className="flex items-center gap-3">
            <AlertCircle className="h-5 w-5 text-rose-600 shrink-0" />
            <span>
              <strong>{expiredCount}</strong> item(s) in active inventory have passed their expiry date. Inspect and discard them safely.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="text-xs font-semibold underline shrink-0 cursor-pointer"
          >
            Review Items
          </button>
        </div>
      )}
    </div>
  );
};
