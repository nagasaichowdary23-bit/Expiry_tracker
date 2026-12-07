import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, Globe, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../api.ts';
import { formatDatePreference, formatTimestampInTz } from '../i18n.ts';
import type { FamilyGroup, ParentCareData, UserProfile } from '../types.ts';

interface ParentCareViewProps {
  user: UserProfile;
  viewerTimezone: string;
  dateFormat: string;
  groups: FamilyGroup[];
  selectedParentId: string;
  onSelectParentId: (id: string) => void;
  onSelectProduct: (id: string) => void;
}

export const ParentCareView: React.FC<ParentCareViewProps> = ({
  user,
  viewerTimezone,
  dateFormat,
  groups,
  selectedParentId,
  onSelectParentId,
  onSelectProduct,
}) => {
  const [data, setData] = useState<ParentCareData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const monitoredChoices = React.useMemo(() => {
    const map = new Map<string, { id: string; label: string }>();
    for (const g of groups) {
      map.set(g.ownerUserId, {
        id: g.ownerUserId,
        label:
          g.ownerUserId === user.id
            ? `${g.ownerName} (My Household · ${g.name})`
            : `${g.ownerName} (${g.name})`,
      });
    }
    if (!map.has(user.id)) {
      map.set(user.id, { id: user.id, label: `${user.fullName} (My Household)` });
    }
    return Array.from(map.values());
  }, [groups, user.id, user.fullName]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiRequest<ParentCareData>(
          `/api/family/parent-care/${encodeURIComponent(selectedParentId)}`
        );
        if (!cancelled) setData(res);
      } catch (err: unknown) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load Parent Care report.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [selectedParentId]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-zinc-100">
            Parent Care Dashboard
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Monitor family household health remotely with dual-timezone clarity and factual weekly summaries.
          </p>
        </div>

        <select
          value={selectedParentId}
          onChange={(e) => onSelectParentId(e.target.value)}
          className="rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2 text-sm font-medium"
        >
          {monitoredChoices.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-10 text-center text-sm text-slate-500">
          Calculating live Parent Care status...
        </div>
      ) : error || !data ? (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-6 text-sm text-rose-800 dark:text-rose-200">
          {error || 'No data available.'}
        </div>
      ) : (
        <>
          {/* Status Banner: GREEN / YELLOW / RED */}
          <div
            className={`rounded-2xl border p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
              data.statusIndicator === 'GREEN'
                ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-950 dark:text-emerald-100'
                : data.statusIndicator === 'YELLOW'
                  ? 'border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 text-amber-950 dark:text-amber-100'
                  : 'border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 text-rose-950 dark:text-rose-100'
            }`}
          >
            <div className="flex items-start gap-3.5">
              {data.statusIndicator === 'GREEN' ? (
                <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0 mt-0.5" />
              ) : data.statusIndicator === 'YELLOW' ? (
                <AlertCircle className="h-6 w-6 text-amber-600 shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert className="h-6 w-6 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="text-xs font-bold tracking-wide uppercase">
                  Status: {data.statusIndicator} · {data.parent.fullName} ({data.parent.accountId})
                </div>
                <p className="mt-1 font-display text-lg font-bold">{data.statusReason}</p>
                <p className="mt-1 text-sm opacity-90">{data.weeklySummaryText}</p>
              </div>
            </div>

            <div className="text-xs shrink-0 space-y-1 font-mono tabular-nums">
              <div className="flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5" />
                Parent TZ: {data.parent.timezone}
              </div>
              <div>Your TZ: {viewerTimezone}</div>
              <div>Role: {data.viewerRole}</div>
            </div>
          </div>

          {/* Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            {[
              { label: 'Total Products', val: data.metrics.totalProducts },
              { label: 'Safe Items', val: data.metrics.safeCount },
              { label: 'Nearing Expiry', val: data.metrics.nearingExpiryCount },
              { label: 'Expired', val: data.metrics.expiredCount },
              { label: 'Missing Expiry Info', val: data.metrics.missingExpiryCount },
              { label: 'Weekly Updates', val: data.metrics.weeklyUpdatesCount },
            ].map((m) => (
              <div
                key={m.label}
                className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4"
              >
                <div className="text-xs text-slate-500 dark:text-zinc-400">{m.label}</div>
                <div className="mt-1.5 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-zinc-100">
                  {m.val}
                </div>
              </div>
            ))}
          </div>

          {/* Last update dual timezone strip */}
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-zinc-400">
            <div>
              <strong>Reminder Alert Sharing:</strong>{' '}
              {data.parent.familyAlertSharing ? 'Enabled by parent' : 'Disabled by parent'}
            </div>
            <div className="font-mono tabular-nums">
              Last inventory update:{' '}
              {data.metrics.lastInventoryUpdate
                ? `${formatTimestampInTz(data.metrics.lastInventoryUpdate, viewerTimezone)} (Your time) · ${formatTimestampInTz(
                    data.metrics.lastInventoryUpdate,
                    data.parent.timezone
                  )} (${data.parent.timezone})`
                : 'No updates recorded yet'}
            </div>
          </div>

          {/* Urgent Items + Recently Added + Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-zinc-100 mb-4">
                Items Needing Attention ({data.urgentItems.length})
              </h2>
              {data.urgentItems.length === 0 ? (
                <p className="text-sm text-slate-500 py-4">No urgent or expired items at this time.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {data.urgentItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectProduct(item.id)}
                      className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-zinc-800/50 rounded-lg px-2 -mx-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100 truncate">
                          {item.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-zinc-400">
                          {item.category} · {item.storageLocation} · {item.quantity} {item.unit}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-semibold tabular-nums shrink-0 ${
                          item.expiry.status === 'expired'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {item.expiry.label}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-zinc-100 mb-4 flex items-center gap-2">
                <Clock className="h-4 w-4 text-slate-400" />
                Recent Household Activity
              </h2>
              {data.recentActivities.length === 0 ? (
                <p className="text-sm text-slate-500 py-4">No activity recorded yet.</p>
              ) : (
                <div className="space-y-3">
                  {data.recentActivities.map((act) => (
                    <div
                      key={act.id}
                      className="pb-3 border-b border-slate-100 dark:border-zinc-800 last:border-0 text-xs"
                    >
                      <div className="text-slate-800 dark:text-zinc-200 font-medium">{act.summary}</div>
                      <div className="mt-1 font-mono text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                        Local: {formatTimestampInTz(act.createdAt, viewerTimezone)} · Origin ({act.originTimezone}):{' '}
                        {formatTimestampInTz(act.createdAt, act.originTimezone)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Recently Added */}
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-zinc-100 mb-4">
              Recently Added by {data.parent.fullName}
            </h2>
            {data.recentlyAdded.length === 0 ? (
              <p className="text-sm text-slate-500">No items added yet.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {data.recentlyAdded.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectProduct(item.id)}
                    className="text-left rounded-xl border border-slate-200 dark:border-zinc-800 p-3.5 hover:border-emerald-400 cursor-pointer"
                  >
                    <div className="text-xs text-slate-500 truncate">{item.storageLocation}</div>
                    <div className="mt-1 font-semibold text-sm text-slate-900 dark:text-zinc-100 truncate">
                      {item.name}
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
                      Exp: {formatDatePreference(item.expiryDate, dateFormat)}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
