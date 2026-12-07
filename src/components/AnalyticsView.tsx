import React, { useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import { Download, FileSpreadsheet, Info } from 'lucide-react';
import { apiRequest, downloadWithAuth } from '../api.ts';
import { formatMoney } from '../i18n.ts';
import type { AnalyticsData } from '../types.ts';

interface AnalyticsViewProps {
  activeOwnerId: string;
  activeOwnerName: string;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  activeOwnerId,
  activeOwnerName,
}) => {
  const [period, setPeriod] = useState<'weekly' | 'monthly' | 'yearly'>('monthly');
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const res = await apiRequest<AnalyticsData>(
          `/api/analytics?ownerId=${encodeURIComponent(activeOwnerId)}&period=${period}`
        );
        if (!cancelled) setData(res);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [activeOwnerId, period]);

  const exportCsv = async () => {
    await downloadWithAuth(
      `/api/analytics/export/csv?ownerId=${encodeURIComponent(activeOwnerId)}`,
      `freshness-report-${period}.csv`
    );
  };

  const exportPdf = () => {
    if (!data) return;
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text('Freshness Pocket Keeper — Inventory Report', 14, 20);
    doc.setFontSize(11);
    doc.text(`Household: ${activeOwnerName} · Report Period: ${period.toUpperCase()}`, 14, 29);
    doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 36);

    doc.setFontSize(12);
    doc.text('Summary Metrics (Calculated from Database Records)', 14, 48);
    doc.setFontSize(10);
    const lines = [
      `Total Products Managed: ${data.summary.totalManaged}`,
      `Active Products: ${data.summary.activeProducts}`,
      `Nearing Expiry (0-7 days): ${data.summary.nearingExpiry}`,
      `Expired / Discarded: ${data.summary.expiredProducts}`,
      `Products Saved from Expiry: ${data.summary.savedFromExpiry}`,
      ...(data.pricesVisible
        ? [
            `Estimated Money Saved: ${formatMoney(data.summary.estimatedMoneySaved, data.currency)}`,
            `Estimated Waste Value: ${formatMoney(data.summary.estimatedWasteValue, data.currency)}`,
          ]
        : ['Price metrics hidden by household privacy settings']),
    ];
    lines.forEach((line, i) => doc.text(line, 14, 56 + i * 7));

    doc.setFontSize(9);
    const wrappedNote = doc.splitTextToSize(`Methodology: ${data.methodologyNote}`, 180);
    doc.text(wrappedNote, 14, 112);

    if (data.categoryDistribution.length > 0) {
      doc.setFontSize(12);
      doc.text('Category Breakdown', 14, 134);
      doc.setFontSize(10);
      data.categoryDistribution.forEach((c, idx) => {
        doc.text(`${c.category}: ${c.count} item(s)`, 14, 142 + idx * 6);
      });
    }

    doc.save(`freshness-report-${period}.pdf`);
  };

  const maxTrend = Math.max(
    1,
    ...(data?.monthlyTrends.map((t) => Math.max(t.added, t.saved, t.wasted)) || [1])
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-zinc-100">
            Analytics &amp; Waste Reduction
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Transparent metrics computed exclusively from recorded inventory actions for {activeOwnerName}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-zinc-800">
            {(['weekly', 'monthly', 'yearly'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg capitalize cursor-pointer ${
                  period === p
                    ? 'bg-white dark:bg-zinc-900 text-slate-900 dark:text-zinc-100 shadow-xs'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void exportCsv()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            Export CSV
          </button>

          <button
            type="button"
            onClick={exportPdf}
            disabled={!data}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Export PDF
          </button>
        </div>
      </div>

      {loading || !data ? (
        <div className="py-12 text-center text-sm text-slate-500">Computing analytics...</div>
      ) : (
        <>
          <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 text-xs text-slate-600 dark:text-zinc-400">
            <Info className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>{data.methodologyNote}</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            {[
              { label: 'Total Managed', val: String(data.summary.totalManaged) },
              { label: 'Nearing Expiry', val: String(data.summary.nearingExpiry) },
              { label: 'Expired / Discarded', val: String(data.summary.expiredProducts) },
              { label: 'Saved from Expiry', val: String(data.summary.savedFromExpiry) },
              {
                label: 'Money Saved',
                val: data.pricesVisible
                  ? formatMoney(data.summary.estimatedMoneySaved, data.currency)
                  : 'Private',
              },
              {
                label: 'Waste Value',
                val: data.pricesVisible
                  ? formatMoney(data.summary.estimatedWasteValue, data.currency)
                  : 'Private',
              },
            ].map((k) => (
              <div
                key={k.label}
                className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4"
              >
                <div className="text-xs text-slate-500 dark:text-zinc-400">{k.label}</div>
                <div className="mt-1.5 font-display text-xl font-bold tabular-nums text-slate-900 dark:text-zinc-100">
                  {k.val}
                </div>
              </div>
            ))}
          </div>

          {/* Monthly Trend Interactive Chart + Category & Location Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-zinc-100 mb-4">
                Monthly Inventory &amp; Waste Reduction Trends
              </h2>
              {data.monthlyTrends.length === 0 ? (
                <p className="text-sm text-slate-500 py-8">No monthly activity data yet.</p>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-4 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-xs bg-slate-400" /> Added
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" /> Saved
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" /> Expired/Wasted
                    </span>
                  </div>
                  <div className="grid grid-cols-6 gap-3 items-end h-44 pt-4">
                    {data.monthlyTrends.map((t) => (
                      <div key={t.month} className="flex flex-col items-center gap-2 h-full justify-end">
                        <div className="flex items-end gap-1 h-32 w-full justify-center">
                          <div
                            title={`Added: ${t.added}`}
                            className="w-2.5 rounded-t bg-slate-400 dark:bg-zinc-500"
                            style={{ height: `${Math.max(4, (t.added / maxTrend) * 100)}%` }}
                          />
                          <div
                            title={`Saved: ${t.saved}`}
                            className="w-2.5 rounded-t bg-emerald-600"
                            style={{ height: `${Math.max(4, (t.saved / maxTrend) * 100)}%` }}
                          />
                          <div
                            title={`Wasted: ${t.wasted}`}
                            className="w-2.5 rounded-t bg-rose-500"
                            style={{ height: `${Math.max(4, (t.wasted / maxTrend) * 100)}%` }}
                          />
                        </div>
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums">{t.month}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-zinc-100 mb-3">
                  By Category
                </h2>
                {data.categoryDistribution.length === 0 ? (
                  <p className="text-xs text-slate-500">No active items.</p>
                ) : (
                  <div className="space-y-2.5 text-xs">
                    {data.categoryDistribution.map((c) => (
                      <div key={c.category} className="flex justify-between">
                        <span className="text-slate-600 dark:text-zinc-300 truncate">{c.category}</span>
                        <span className="font-mono font-semibold tabular-nums">{c.count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-zinc-100 mb-3">
                  By Storage Location
                </h2>
                {data.locationDistribution.length === 0 ? (
                  <p className="text-xs text-slate-500">No active items.</p>
                ) : (
                  <div className="space-y-2.5 text-xs">
                    {data.locationDistribution.map((l) => (
                      <div key={l.location} className="flex justify-between">
                        <span className="text-slate-600 dark:text-zinc-300 truncate">{l.location}</span>
                        <span className="font-mono font-semibold tabular-nums">{l.count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Family Inventory Comparison */}
          {data.familyComparison.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 overflow-x-auto">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-zinc-100 mb-4">
                Family Inventory Comparison
              </h2>
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-zinc-800 text-xs text-slate-500 dark:text-zinc-400">
                    <th className="py-2 pr-4 font-medium">Household</th>
                    <th className="py-2 px-4 text-right font-medium">Active Items</th>
                    <th className="py-2 px-4 text-right font-medium">Safe</th>
                    <th className="py-2 px-4 text-right font-medium">Urgent (0–7d)</th>
                    <th className="py-2 pl-4 text-right font-medium">Expired</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {data.familyComparison.map((fc) => (
                    <tr key={fc.ownerUserId}>
                      <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-zinc-100">
                        {fc.fullName}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{fc.totalActive}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        {fc.safeCount}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                        {fc.urgentCount}
                      </td>
                      <td className="py-2.5 pl-4 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400">
                        {fc.expiredCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
};
