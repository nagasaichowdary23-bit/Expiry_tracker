import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck, RefreshCw } from 'lucide-react';
import { apiRequest } from '../api.ts';
import { formatTimestampInTz } from '../i18n.ts';
import type { NotificationItem, UserSettings } from '../types.ts';

interface NotificationsViewProps {
  settings: UserSettings;
  onSettingsUpdated: (settings: UserSettings) => void;
  onUnreadCountChanged: (count: number) => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  settings,
  onSettingsUpdated,
  onUnreadCountChanged,
}) => {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [emailConfigured, setEmailConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [browserPerm, setBrowserPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        notifications: NotificationItem[];
        unreadCount: number;
        capabilities: { inAppActive: boolean; emailConfigured: boolean };
      }>('/api/notifications');
      setItems(res.notifications);
      setEmailConfigured(res.capabilities.emailConfigured);
      onUnreadCountChanged(res.unreadCount);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const markRead = async (id: string) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'PUT' });
    await load();
  };

  const markAllRead = async () => {
    await apiRequest('/api/notifications/read-all', { method: 'PUT' });
    await load();
  };

  const toggleRemindDay = async (day: number) => {
    const next = settings.remindDays.includes(day)
      ? settings.remindDays.filter((d) => d !== day)
      : [...settings.remindDays, day].sort((a, b) => b - a);
    const res = await apiRequest<{ settings: UserSettings }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify({ remindDays: next }),
    });
    onSettingsUpdated(res.settings);
    await apiRequest('/api/notifications/refresh', { method: 'POST' });
    await load();
  };

  const toggleSetting = async (field: 'inAppNotifications' | 'browserPushEnabled' | 'familyAlertSharing', value: boolean) => {
    if (field === 'browserPushEnabled' && value && 'Notification' in window) {
      const perm = await Notification.requestPermission();
      setBrowserPerm(perm);
      if (perm === 'granted') {
        new Notification('Freshness Pocket Keeper', {
          body: 'Browser expiry notifications are now active on this device.',
        });
      }
    }
    const res = await apiRequest<{ settings: UserSettings }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify({ [field]: value }),
    });
    onSettingsUpdated(res.settings);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-zinc-100">
            Notification Centre
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Deduplicated backend reminders at 7, 3, 1, and 0 days before expiry, plus Family Connect alerts.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Check Now
          </button>
          <button
            type="button"
            onClick={() => void markAllRead()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Mark All Read
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Preferences Panel */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-zinc-100">
              Reminder Schedule
            </h2>
            <div className="space-y-2.5 text-sm">
              {[
                { day: 7, label: '7 days before expiry' },
                { day: 3, label: '3 days before expiry' },
                { day: 1, label: '1 day before expiry' },
                { day: 0, label: 'On expiry date' },
              ].map((opt) => (
                <label key={opt.day} className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-slate-700 dark:text-zinc-300">{opt.label}</span>
                  <input
                    type="checkbox"
                    checked={settings.remindDays.includes(opt.day)}
                    onChange={() => void toggleRemindDay(opt.day)}
                    className="h-4 w-4 accent-emerald-600"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3 text-sm">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-zinc-100">
              Delivery Channels
            </h2>
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-slate-700 dark:text-zinc-300">In-App Notifications</span>
              <input
                type="checkbox"
                checked={settings.inAppNotifications}
                onChange={(e) => void toggleSetting('inAppNotifications', e.target.checked)}
                className="h-4 w-4 accent-emerald-600"
              />
            </label>
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-slate-700 dark:text-zinc-300">
                Browser Push Alerts ({browserPerm})
              </span>
              <input
                type="checkbox"
                checked={settings.browserPushEnabled}
                onChange={(e) => void toggleSetting('browserPushEnabled', e.target.checked)}
                className="h-4 w-4 accent-emerald-600"
              />
            </label>
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-slate-700 dark:text-zinc-300">Share Urgent Alerts with Family</span>
              <input
                type="checkbox"
                checked={settings.familyAlertSharing}
                onChange={(e) => void toggleSetting('familyAlertSharing', e.target.checked)}
                className="h-4 w-4 accent-emerald-600"
              />
            </label>
            <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 text-xs text-slate-500 dark:text-zinc-400">
              Email notifications:{' '}
              {emailConfigured
                ? 'SMTP server configured'
                : 'Not enabled (no SMTP mail service configured on server)'}
            </div>
          </div>
        </div>

        {/* Notification Feed */}
        <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-zinc-100 mb-4">
            Notification History ({items.length})
          </h2>

          {loading ? (
            <p className="text-sm text-slate-500 py-8">Loading notifications...</p>
          ) : items.length === 0 ? (
            <div className="py-12 text-center">
              <Bell className="h-8 w-8 text-emerald-600 mx-auto mb-2" />
              <p className="text-sm text-slate-500">No notifications yet. You are all caught up.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-zinc-800">
              {items.map((n) => (
                <div
                  key={n.id}
                  className={`py-3.5 flex items-start justify-between gap-4 ${
                    n.isRead ? 'opacity-70' : ''
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                      {n.title}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-zinc-400">{n.message}</p>
                    <p className="mt-1 font-mono text-[11px] text-slate-400 tabular-nums">
                      {formatTimestampInTz(n.createdAt, settings.timezone)}
                    </p>
                  </div>
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => void markRead(n.id)}
                      className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline shrink-0 cursor-pointer"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
