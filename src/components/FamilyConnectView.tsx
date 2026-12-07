import React, { useState } from 'react';
import { Check, Copy, Link2, Plus, Shield, Trash2, UserPlus, Users } from 'lucide-react';
import { apiRequest } from '../api.ts';
import type { FamilyGroup, FamilyRole, UserProfile } from '../types.ts';

interface FamilyConnectViewProps {
  user: UserProfile;
  groups: FamilyGroup[];
  activeOwnerId: string;
  onRefreshGroups: () => void;
  onSwitchInventory: (ownerId: string) => void;
  onOpenParentCare: (ownerId: string) => void;
}

export const FamilyConnectView: React.FC<FamilyConnectViewProps> = ({
  user,
  groups,
  activeOwnerId,
  onRefreshGroups,
  onSwitchInventory,
  onOpenParentCare,
}) => {
  const [groupName, setGroupName] = useState('');
  const [groupType, setGroupType] = useState<'family' | 'parent_care'>('parent_care');
  const [creating, setCreating] = useState(false);

  const [joinCode, setJoinCode] = useState('');
  const [joinRel, setJoinRel] = useState('');
  const [joining, setJoining] = useState(false);

  const [inviteRole, setInviteRole] = useState<FamilyRole>('viewer');
  const [inviteRel, setInviteRel] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const copyVal = async (val: string, key: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) return;
    setError(null);
    setStatusMsg(null);
    setCreating(true);
    try {
      await apiRequest('/api/family/groups', {
        method: 'POST',
        body: JSON.stringify({
          name: groupName.trim(),
          groupType,
          isParentCare: groupType === 'parent_care',
        }),
      });
      setGroupName('');
      setStatusMsg('Family group created.');
      onRefreshGroups();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create group.');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setError(null);
    setStatusMsg(null);
    setJoining(true);
    try {
      const res = await apiRequest<{ groupName: string; ownerName: string; role: string }>(
        '/api/family/invitations/accept',
        {
          method: 'POST',
          body: JSON.stringify({
            codeOrToken: joinCode.trim(),
            relationshipLabel: joinRel.trim() || undefined,
          }),
        }
      );
      setJoinCode('');
      setJoinRel('');
      setStatusMsg(`Joined "${res.groupName}" (${res.ownerName}) as ${res.role}.`);
      onRefreshGroups();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not accept invitation.');
    } finally {
      setJoining(false);
    }
  };

  const generateInvite = async (groupId: string) => {
    setError(null);
    try {
      await apiRequest(`/api/family/groups/${groupId}/invitations`, {
        method: 'POST',
        body: JSON.stringify({
          defaultRole: inviteRole,
          relationshipLabel: inviteRel.trim() || undefined,
        }),
      });
      setInviteRel('');
      onRefreshGroups();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create invitation.');
    }
  };

  const updateMemberRole = async (groupId: string, memberId: string, role: FamilyRole) => {
    await apiRequest(`/api/family/groups/${groupId}/members/${memberId}`, {
      method: 'PUT',
      body: JSON.stringify({ role }),
    });
    onRefreshGroups();
  };

  const revokeMember = async (groupId: string, memberId: string) => {
    await apiRequest(`/api/family/groups/${groupId}/members/${memberId}`, { method: 'DELETE' });
    onRefreshGroups();
  };

  const revokeInvitation = async (inviteId: string) => {
    await apiRequest(`/api/family/invitations/${inviteId}`, { method: 'DELETE' });
    onRefreshGroups();
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-zinc-100">
          Family Connect &amp; Global Care
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
          Share inventory access securely across borders using invitation codes or links—without sharing your password.
        </p>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-3.5 text-sm text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 p-3.5 text-sm text-emerald-900 dark:text-emerald-200">
          {statusMsg}
        </div>
      )}

      {/* Create & Join Forms */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleCreateGroup}
          className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
            <Users className="h-5 w-5 text-emerald-600" />
            Create a Family or Parent Care Group
          </h2>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
              Group Name
            </label>
            <input
              type="text"
              required
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="e.g. Mom & Dad Home (Bengaluru)"
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
              Group Purpose
            </label>
            <select
              value={groupType}
              onChange={(e) => setGroupType(e.target.value as 'family' | 'parent_care')}
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm"
            >
              <option value="parent_care">Parent Care Monitoring (Share my inventory with family)</option>
              <option value="family">General Family Household Group</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            {creating ? 'Creating...' : 'Create Group'}
          </button>
        </form>

        <form
          onSubmit={handleJoinGroup}
          className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-emerald-600" />
            Accept a Family Invitation
          </h2>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
              Invitation Code or Link
            </label>
            <input
              type="text"
              required
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="FPK-FAM-XXXXXX or paste invite URL"
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 font-mono text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
              Your Relationship Label (Optional)
            </label>
            <input
              type="text"
              value={joinRel}
              onChange={(e) => setJoinRel(e.target.value)}
              placeholder="e.g. Daughter (Seattle), Son (London)"
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={joining}
            className="rounded-xl bg-slate-900 dark:bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 dark:hover:bg-emerald-700 cursor-pointer"
          >
            {joining ? 'Joining...' : 'Accept Invitation'}
          </button>
        </form>
      </div>

      {/* Connected Family Groups */}
      <div className="space-y-5">
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100">
          Connected Family Inventories ({groups.length})
        </h2>

        {groups.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center text-sm text-slate-500">
            No family groups yet. Create one above to invite family members, or paste an invite code you received.
          </div>
        ) : (
          groups.map((g) => {
            const isOwner = g.ownerUserId === user.id;
            return (
              <div
                key={g.id}
                className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-6"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-zinc-800">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      {g.groupType === 'parent_care' ? 'Parent Care Group' : 'Family Group'} · Owner:{' '}
                      {g.ownerName} ({g.ownerAccountId}) · Your Role: <strong>{g.myRole}</strong>
                    </p>
                    <h3 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-zinc-100">
                      {g.name}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onOpenParentCare(g.ownerUserId)}
                      className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 cursor-pointer"
                    >
                      Open Parent Care Dashboard
                    </button>
                    <button
                      type="button"
                      onClick={() => onSwitchInventory(g.ownerUserId)}
                      className={`rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                        activeOwnerId === g.ownerUserId
                          ? 'bg-emerald-600 text-white'
                          : 'border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {activeOwnerId === g.ownerUserId ? 'Active Inventory' : 'View Inventory'}
                    </button>
                  </div>
                </div>

                {/* Members */}
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400 mb-3">
                    Members ({g.members.length})
                  </h4>
                  <div className="divide-y divide-slate-100 dark:divide-zinc-800">
                    {g.members.map((m) => (
                      <div
                        key={m.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                            {m.fullName}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-zinc-400">
                            <span className="font-mono">{m.accountId}</span> · {m.timezone} · {m.currency}
                            {m.relationshipLabel ? ` · ${m.relationshipLabel}` : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {isOwner && m.userId !== g.ownerUserId ? (
                            <>
                              <select
                                value={m.role}
                                onChange={(e) =>
                                  void updateMemberRole(g.id, m.id, e.target.value as FamilyRole)
                                }
                                className="rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2.5 py-1 text-xs font-medium"
                              >
                                <option value="viewer">Viewer (Read-Only)</option>
                                <option value="manager">Manager (Can Edit)</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => void revokeMember(g.id, m.id)}
                                aria-label="Revoke access"
                                className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 capitalize">
                              <Shield className="h-3.5 w-3.5" />
                              {m.role}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Owner Invitation Generator */}
                {isOwner && (
                  <div className="pt-4 border-t border-slate-100 dark:border-zinc-800 space-y-4">
                    <div className="flex flex-wrap items-end gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1">
                          Default Role (Viewer recommended)
                        </label>
                        <select
                          value={inviteRole}
                          onChange={(e) => setInviteRole(e.target.value as FamilyRole)}
                          className="rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-xs"
                        >
                          <option value="viewer">Viewer (Default · Read-Only)</option>
                          <option value="manager">Manager (Can add/edit items)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1">
                          Label (Optional)
                        </label>
                        <input
                          type="text"
                          value={inviteRel}
                          onChange={(e) => setInviteRel(e.target.value)}
                          placeholder="e.g. Son in USA"
                          className="rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-xs"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => void generateInvite(g.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                        Generate Invite Link &amp; Code
                      </button>
                    </div>

                    {g.invitations.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                          Active Pending Invitations
                        </div>
                        {g.invitations.map((inv) => {
                          const shareUrl = `${window.location.origin}/?invite=${inv.inviteToken}`;
                          return (
                            <div
                              key={inv.id}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 p-3 text-xs"
                            >
                              <div>
                                <span className="font-mono font-semibold text-slate-900 dark:text-zinc-100">
                                  {inv.inviteCode}
                                </span>
                                <span className="ml-2 text-slate-500">
                                  Role: {inv.defaultRole}
                                  {inv.relationshipLabel ? ` · ${inv.relationshipLabel}` : ''}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => void copyVal(inv.inviteCode, `code-${inv.id}`)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1 hover:bg-slate-100 cursor-pointer"
                                >
                                  {copiedId === `code-${inv.id}` ? (
                                    <Check className="h-3 w-3 text-emerald-600" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                  Copy Code
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void copyVal(shareUrl, `link-${inv.id}`)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1 hover:bg-slate-100 cursor-pointer"
                                >
                                  {copiedId === `link-${inv.id}` ? (
                                    <Check className="h-3 w-3 text-emerald-600" />
                                  ) : (
                                    <Link2 className="h-3 w-3" />
                                  )}
                                  Copy Link
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void revokeInvitation(inv.id)}
                                  className="text-rose-600 hover:underline px-1.5 cursor-pointer"
                                >
                                  Revoke
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
