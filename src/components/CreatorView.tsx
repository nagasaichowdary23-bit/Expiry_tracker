import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Link2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { apiRequest } from '../api.ts';
import { formatTimestampInTz } from '../i18n.ts';
import type { CreatorOverview, CreatorStatus, UserProfile } from '../types.ts';

interface CreatorViewProps {
  user: UserProfile;
  timezone: string;
  creatorStatus: CreatorStatus;
  onCreatorClaimed: () => Promise<void>;
}

export const CreatorView: React.FC<CreatorViewProps> = ({
  user,
  timezone,
  creatorStatus,
  onCreatorClaimed,
}) => {
  const [overview, setOverview] = useState<CreatorOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [passcode, setPasscode] = useState('');
  const [claiming, setClaiming] = useState(false);

  const [linkLabel, setLinkLabel] = useState('');
  const [creatingLink, setCreatingLink] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    if (!user.isCreator) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<CreatorOverview>('/api/creator/overview');
      setOverview(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load creator insights.');
    } finally {
      setLoading(false);
    }
  }, [user.isCreator]);

  useEffect(() => {
    if (!user.isCreator) return;
    void loadOverview();
    const timer = window.setInterval(() => {
      void loadOverview();
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [user.isCreator, loadOverview]);

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setClaiming(true);
    setError(null);
    try {
      await apiRequest('/api/creator/claim', {
        method: 'POST',
        body: JSON.stringify(creatorStatus.passcodeRequired ? { passcode } : {}),
      });
      await onCreatorClaimed();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to claim creator access.');
    } finally {
      setClaiming(false);
    }
  };

  const handleCreateLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingLink(true);
    setError(null);
    try {
      await apiRequest('/api/creator/links', {
        method: 'POST',
        body: JSON.stringify({ label: linkLabel.trim() || 'Member Sign-Up Link' }),
      });
      setLinkLabel('');
      await loadOverview();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not generate link.');
    } finally {
      setCreatingLink(false);
    }
  };

  const handleToggleLink = async (id: string, currentActive: boolean) => {
    try {
      await apiRequest(`/api/creator/links/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !currentActive }),
      });
      await loadOverview();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not update link.');
    }
  };

  const handleDeleteLink = async (id: string) => {
    try {
      await apiRequest(`/api/creator/links/${id}`, { method: 'DELETE' });
      await loadOverview();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not delete link.');
    }
  };

  const copyUrl = async (url: string, key: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  if (!user.isCreator) {
    if (creatorStatus.hasCreator && !creatorStatus.passcodeRequired) {
      return (
        <div className="max-w-xl mx-auto rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center space-y-3">
          <ShieldCheck className="h-8 w-8 text-slate-400 mx-auto" />
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-zinc-100">
            Creator Access Restricted
          </h1>
          <p className="text-sm text-slate-600 dark:text-zinc-400">
            Creator Insights is already claimed by the platform creator account. Sign in with the creator Account ID to view logged-in members and generate links.
          </p>
        </div>
      );
    }

    return (
      <div className="max-w-lg mx-auto rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-8 space-y-5">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 p-2.5 text-emerald-700 dark:text-emerald-400">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-zinc-100">
              Claim Creator Access
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
              {creatorStatus.passcodeRequired
                ? 'Enter your configured creator passcode to unlock live member session tracking and link generation.'
                : 'No creator account has been assigned yet. Claim one-time creator access for this account to view live logged-in members and generate shareable links.'}
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-3 text-sm text-rose-800 dark:text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleClaim} className="space-y-4">
          {creatorStatus.passcodeRequired && (
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-zinc-200 mb-1.5">
                Creator Passcode
              </label>
              <input
                type="password"
                required
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Enter creator passcode"
                className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={claiming}
            className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
          >
            {claiming ? 'Verifying...' : 'Unlock Creator Insights'}
          </button>
        </form>
      </div>
    );
  }

  const origin = window.location.origin;
  const creatorDirectUrl = `${origin}/?creator=1`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-zinc-100">
            Creator Insights
          </h1>
          <p className="text-sm text-slate-600 dark:text-zinc-400">
            See how many members are currently logged in and generate shareable links.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh Live Count
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-3 text-sm text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {/* Live Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-zinc-400">
            <span>Currently Logged-In Members</span>
            <UserCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-slate-900 dark:text-zinc-100 tabular-nums">
            {overview?.loggedInMembersCount ?? '—'}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
            Distinct members with active unexpired sessions
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-zinc-400">
            <span>Active Sessions</span>
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-slate-900 dark:text-zinc-100 tabular-nums">
            {overview?.activeSessionsCount ?? '—'}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
            Total signed-in browser/device sessions
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-zinc-400">
            <span>Total Registered Members</span>
            <Users className="h-4 w-4 text-slate-500 dark:text-zinc-400" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-slate-900 dark:text-zinc-100 tabular-nums">
            {overview?.totalRegisteredMembers ?? '—'}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
            All accounts created in this workspace
          </p>
        </div>
      </div>

      {/* Shareable Links */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-200 dark:border-zinc-800">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
              <Link2 className="h-5 w-5 text-emerald-600" />
              Shareable Links
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
              Generate member sign-up links (6-character password supported) or copy your direct Creator Insights link.
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2">
            <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 shrink-0">
              Creator Panel Link:
            </span>
            <code className="font-mono text-xs text-slate-800 dark:text-zinc-200 truncate max-w-[220px] sm:max-w-xs">
              {creatorDirectUrl}
            </code>
            <button
              type="button"
              onClick={() => void copyUrl(creatorDirectUrl, 'creator-direct')}
              className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-700 cursor-pointer shrink-0"
            >
              {copiedId === 'creator-direct' ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </>
              )}
            </button>
          </div>
        </div>

        <form onSubmit={handleCreateLink} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={linkLabel}
            onChange={(e) => setLinkLabel(e.target.value)}
            maxLength={80}
            placeholder="Link label (e.g. Family Members, Team Invite)"
            className="flex-1 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-zinc-100"
          />
          <button
            type="submit"
            disabled={creatingLink}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer shrink-0"
          >
            <Plus className="h-4 w-4" />
            {creatingLink ? 'Generating...' : 'Generate Member Link'}
          </button>
        </form>

        {overview && overview.links.length > 0 ? (
          <div className="divide-y divide-slate-200 dark:divide-zinc-800 border border-slate-200 dark:border-zinc-800 rounded-xl overflow-hidden">
            {overview.links.map((link) => {
              const joinUrl = `${origin}/?join=${encodeURIComponent(link.code)}`;
              return (
                <div
                  key={link.id}
                  className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white dark:bg-zinc-900"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
                        {link.label}
                      </span>
                      <span className="font-mono text-xs text-slate-500 dark:text-zinc-400">
                        {link.code}
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          link.isActive
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-zinc-500'
                        }`}
                      >
                        {link.isActive ? 'Active' : 'Paused'}
                      </span>
                      <span className="text-xs text-slate-600 dark:text-zinc-300 tabular-nums">
                        {link.usesCount} sign-up(s)
                      </span>
                    </div>
                    <div className="font-mono text-xs text-slate-500 dark:text-zinc-400 truncate">
                      {joinUrl}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void copyUrl(joinUrl, link.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      {copiedId === link.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Copied Link
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy Link
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleLink(link.id, link.isActive)}
                      className="rounded-lg border border-slate-200 dark:border-zinc-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      {link.isActive ? 'Pause' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteLink(link.id)}
                      aria-label={`Delete link ${link.label}`}
                      className="rounded-lg border border-slate-200 dark:border-zinc-700 p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            No member sign-up links generated yet. Create one above to share with members.
          </p>
        )}
      </div>

      {/* Currently Logged-In Members */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100">
            Currently Logged-In Members
          </h2>
          <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {overview?.loggedInMembers.length ?? 0} active
          </span>
        </div>

        {overview && overview.loggedInMembers.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-zinc-800 text-xs text-slate-500 dark:text-zinc-400">
                <tr>
                  <th className="py-2.5 pr-4 font-semibold">Member</th>
                  <th className="py-2.5 pr-4 font-semibold">Account ID</th>
                  <th className="py-2.5 pr-4 font-semibold">Active Sessions</th>
                  <th className="py-2.5 pr-4 font-semibold">Joined Via</th>
                  <th className="py-2.5 font-semibold">Last Sign-In</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                {overview.loggedInMembers.map((m) => (
                  <tr key={m.id}>
                    <td className="py-3 pr-4 font-medium text-slate-900 dark:text-zinc-100">
                      {m.fullName}
                      {m.isCreator && (
                        <span className="ml-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          (Creator)
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-600 dark:text-zinc-300">
                      {m.accountId}
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs tabular-nums text-slate-700 dark:text-zinc-300">
                      {m.sessionCount}
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-500 dark:text-zinc-400">
                      {m.joinedViaLinkCode || 'Direct'}
                    </td>
                    <td className="py-3 text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                      {formatTimestampInTz(m.lastSignInAt, timezone)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-slate-500 dark:text-zinc-400">No members are currently signed in.</p>
        )}
      </div>

      {/* All Registered Members */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100">
            All Registered Members
          </h2>
          <span className="font-mono text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
            {overview?.totalRegisteredMembers ?? 0} total
          </span>
        </div>

        {overview && overview.allMembers.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-zinc-800 text-xs text-slate-500 dark:text-zinc-400">
                <tr>
                  <th className="py-2.5 pr-4 font-semibold">Member</th>
                  <th className="py-2.5 pr-4 font-semibold">Account ID</th>
                  <th className="py-2.5 pr-4 font-semibold">Session Status</th>
                  <th className="py-2.5 pr-4 font-semibold">Joined Via</th>
                  <th className="py-2.5 font-semibold">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                {overview.allMembers.map((m) => (
                  <tr key={m.id}>
                    <td className="py-3 pr-4 font-medium text-slate-900 dark:text-zinc-100">
                      {m.fullName}
                      {m.isCreator && (
                        <span className="ml-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          (Creator)
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-600 dark:text-zinc-300">
                      {m.accountId}
                    </td>
                    <td className="py-3 pr-4 text-xs font-semibold">
                      {m.isLoggedIn ? (
                        <span className="text-emerald-700 dark:text-emerald-400">
                          Logged in ({m.activeSessions})
                        </span>
                      ) : (
                        <span className="text-slate-500 dark:text-zinc-500">Signed out</span>
                      )}
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-500 dark:text-zinc-400">
                      {m.joinedViaLinkCode || 'Direct'}
                    </td>
                    <td className="py-3 text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                      {formatTimestampInTz(m.createdAt, timezone)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-slate-500 dark:text-zinc-400">No members registered yet.</p>
        )}
      </div>
    </div>
  );
};
