import React, { useState } from 'react';
import { Download, KeyRound, ShieldAlert, Upload } from 'lucide-react';
import { apiRequest, downloadWithAuth } from '../api.ts';
import { COMMON_TIMEZONES, SUPPORTED_CURRENCIES } from '../i18n.ts';
import type { UserProfile, UserSettings } from '../types.ts';

interface SettingsViewProps {
  user: UserProfile;
  settings: UserSettings;
  onUpdated: (user: UserProfile, settings: UserSettings) => void;
  onOpenOnboarding: () => void;
  onAccountDeleted: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  settings,
  onUpdated,
  onOpenOnboarding,
  onAccountDeleted,
}) => {
  const [fullName, setFullName] = useState(user.fullName);
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl || '');
  const [language, setLanguage] = useState(settings.language);
  const [currency, setCurrency] = useState(settings.currency);
  const [timezone, setTimezone] = useState(settings.timezone);
  const [dateFormat, setDateFormat] = useState(settings.dateFormat);
  const [theme, setTheme] = useState<'light' | 'dark'>(settings.theme);
  const [privacySharePrices, setPrivacySharePrices] = useState(settings.privacySharePrices);
  const [privacyShareNotes, setPrivacyShareNotes] = useState(settings.privacyShareNotes);
  const [familyAlertSharing, setFamilyAlertSharing] = useState(settings.familyAlertSharing);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [recoveryEmail, setRecoveryEmail] = useState(user.recoveryEmail || '');
  const [newRecoveryCode, setNewRecoveryCode] = useState<string | null>(null);

  const [feedbackSubject, setFeedbackSubject] = useState('App Feedback');
  const [feedbackMsg, setFeedbackMsg] = useState('');

  const [deletePwd, setDeletePwd] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSaveProfileAndPrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ user: UserProfile; settings: UserSettings }>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({
          fullName: fullName.trim(),
          avatarUrl,
          language,
          currency,
          timezone,
          dateFormat,
          theme,
          privacySharePrices,
          privacyShareNotes,
          familyAlertSharing,
        }),
      });
      onUpdated(res.user, res.settings);
      setStatusMsg('Profile, localization, and privacy settings saved.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save settings.');
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(file);
    });
    const res = await apiRequest<{ url: string }>('/api/upload', {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    });
    setAvatarUrl(res.url);
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await apiRequest('/api/auth/password', {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setStatusMsg('Password updated successfully.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Password change failed.');
    }
  };

  const handleRecoveryUpdate = async (regenerate: boolean) => {
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ recoveryEmail: string | null; newRecoveryCode: string | null }>(
        '/api/auth/recovery-settings',
        {
          method: 'PUT',
          body: JSON.stringify({ recoveryEmail, regenerateRecoveryCode: regenerate }),
        }
      );
      if (res.newRecoveryCode) {
        setNewRecoveryCode(res.newRecoveryCode);
      }
      setStatusMsg('Recovery preferences updated.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update recovery settings.');
    }
  };

  const handleSendFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ message: string }>('/api/support', {
        method: 'POST',
        body: JSON.stringify({
          name: user.fullName,
          contact: user.accountId,
          subject: feedbackSubject,
          message: feedbackMsg,
          type: 'feedback',
        }),
      });
      setFeedbackMsg('');
      setStatusMsg(res.message);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit feedback.');
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await apiRequest('/api/auth/account', {
        method: 'DELETE',
        body: JSON.stringify({ password: deletePwd }),
      });
      onAccountDeleted();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not delete account.');
    }
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-zinc-100">
          Profile &amp; Account Settings
        </h1>
        <p className="text-sm text-slate-500 dark:text-zinc-400">
          Manage your Account ID, regional preferences, recovery options, privacy, and data backup.
        </p>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 p-3.5 text-sm text-emerald-900 dark:text-emerald-200">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-3.5 text-sm text-rose-800 dark:text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Profile & Localization */}
      <form
        onSubmit={handleSaveProfileAndPrefs}
        className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-zinc-800">
          <div>
            <div className="text-xs text-slate-500 dark:text-zinc-400">Account ID</div>
            <div className="font-mono text-lg font-bold text-slate-900 dark:text-zinc-100">
              {user.accountId}
            </div>
          </div>
          <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-zinc-700 px-3.5 py-2 text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-zinc-800">
            <Upload className="h-3.5 w-3.5" />
            Upload Profile Image
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleAvatarUpload} className="sr-only" />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Theme</label>
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value as 'light' | 'dark')}
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm"
            >
              <option value="light">Light Mode</option>
              <option value="dark">Dark Mode</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Language</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm"
            >
              <option value="en">English</option>
              <option value="hi">हिन्दी (Hindi)</option>
              <option value="es">Español (Spanish)</option>
              <option value="fr">Français (French)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Currency</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Timezone</label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm"
            >
              {COMMON_TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Date Format</label>
            <select
              value={dateFormat}
              onChange={(e) => setDateFormat(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm"
            >
              <option value="YYYY-MM-DD">YYYY-MM-DD</option>
              <option value="DD/MM/YYYY">DD/MM/YYYY</option>
              <option value="MM/DD/YYYY">MM/DD/YYYY</option>
            </select>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-zinc-800 space-y-2.5 text-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Family Sharing Privacy Controls
          </div>
          <label className="flex items-center justify-between cursor-pointer">
            <span>Share product purchase prices with connected family members</span>
            <input
              type="checkbox"
              checked={privacySharePrices}
              onChange={(e) => setPrivacySharePrices(e.target.checked)}
              className="h-4 w-4 accent-emerald-600"
            />
          </label>
          <label className="flex items-center justify-between cursor-pointer">
            <span>Share personal product notes with connected family members</span>
            <input
              type="checkbox"
              checked={privacyShareNotes}
              onChange={(e) => setPrivacyShareNotes(e.target.checked)}
              className="h-4 w-4 accent-emerald-600"
            />
          </label>
          <label className="flex items-center justify-between cursor-pointer">
            <span>Send urgent expiry alerts to connected family viewers</span>
            <input
              type="checkbox"
              checked={familyAlertSharing}
              onChange={(e) => setFamilyAlertSharing(e.target.checked)}
              className="h-4 w-4 accent-emerald-600"
            />
          </label>
        </div>

        <button
          type="submit"
          className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
        >
          Save Preferences
        </button>
      </form>

      {/* Password & Recovery */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {user.authProvider === 'google' ? (
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-2.5">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-zinc-100">
              Google Sign-In Connected
            </h2>
            <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
              Your workspace signs in with your verified Google Account ({user.email || 'Connected'}). Your generated Account ID (<span className="font-mono font-semibold">{user.accountId}</span>) is also ready for Family Connect invitations.
            </p>
          </div>
        ) : (
        <form
          onSubmit={handlePasswordChange}
          className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-3"
        >
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-zinc-100">
            Change Password
          </h2>
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Current password"
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm"
          />
          <input
            type="password"
            required
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New password (min 6 chars)"
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm"
          />
          <input
            type="password"
            required
            minLength={6}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Confirm new password"
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-xl bg-slate-900 dark:bg-emerald-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            Update Password
          </button>
        </form>
        )}

        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-3">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-emerald-600" />
            Optional Recovery Settings
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Because sign-up collects no email or phone number, you can optionally configure a recovery email or rotate your Recovery Code here.
          </p>
          <input
            type="email"
            value={recoveryEmail}
            onChange={(e) => setRecoveryEmail(e.target.value)}
            placeholder="Optional recovery email"
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleRecoveryUpdate(false)}
              className="rounded-xl border border-slate-200 dark:border-zinc-700 px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              Save Email
            </button>
            <button
              type="button"
              onClick={() => void handleRecoveryUpdate(true)}
              className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Generate New Recovery Code
            </button>
          </div>
          {newRecoveryCode && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-3 text-xs">
              New Recovery Code: <strong className="font-mono">{newRecoveryCode}</strong>
            </div>
          )}
        </div>
      </div>

      {/* Help, Backup, Feedback */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-zinc-100">
            Data Backup &amp; Help Centre
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Download a complete JSON backup of your account, products, notifications, and shopping lists, or replay the onboarding guide.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() =>
                void downloadWithAuth('/api/export-data', `freshness-backup-${user.accountId}.json`)
              }
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-zinc-700 px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              <Download className="h-4 w-4 text-emerald-600" />
              Export Personal Data (JSON)
            </button>
            <button
              type="button"
              onClick={onOpenOnboarding}
              className="rounded-xl border border-slate-200 dark:border-zinc-700 px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Replay Onboarding Tutorial
            </button>
          </div>
        </div>

        <form
          onSubmit={handleSendFeedback}
          className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-3"
        >
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-zinc-100">
            Send Feedback or Support Request
          </h2>
          <input
            type="text"
            value={feedbackSubject}
            onChange={(e) => setFeedbackSubject(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm"
          />
          <textarea
            rows={2}
            required
            value={feedbackMsg}
            onChange={(e) => setFeedbackMsg(e.target.value)}
            placeholder="Share your feedback or question..."
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            Submit Feedback
          </button>
        </form>
      </div>

      {/* Delete Account */}
      <form
        onSubmit={handleDeleteAccount}
        className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 p-6 space-y-3"
      >
        <h2 className="font-display text-base font-bold text-rose-800 dark:text-rose-200 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4" />
          Delete Account Permanently
        </h2>
        <p className="text-xs text-rose-700 dark:text-rose-300">
          This permanently removes your account, inventory records, and family groups you own.
        </p>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type={user.authProvider === 'google' ? 'text' : 'password'}
            required
            value={deletePwd}
            onChange={(e) => setDeletePwd(e.target.value)}
            placeholder={
              user.authProvider === 'google'
                ? `Enter your Account ID (${user.accountId}) to confirm`
                : 'Enter password to confirm'
            }
            className="flex-1 rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-zinc-950 px-3.5 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
          >
            Delete My Account
          </button>
        </div>
      </form>
    </div>
  );
};
