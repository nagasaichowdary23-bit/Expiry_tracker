import crypto from 'node:crypto';
import { db, nowIso } from './db.ts';
import { getUserSettings } from './auth.ts';

export type FamilyRole = 'owner' | 'manager' | 'viewer';

export interface InventoryAccessResult {
  role: FamilyRole;
  ownerUserId: string;
  ownerName: string;
  ownerAccountId: string;
  ownerSettings: NonNullable<ReturnType<typeof getUserSettings>>;
  groupId?: string;
  groupName?: string;
}

export function resolveInventoryAccess(
  requesterUserId: string,
  targetOwnerUserId: string
): InventoryAccessResult | null {
  const owner = db
    .prepare(`SELECT id, full_name, account_id FROM users WHERE id = ?`)
    .get(targetOwnerUserId) as { id: string; full_name: string; account_id: string } | undefined;

  if (!owner) return null;
  const ownerSettings = getUserSettings(owner.id);
  if (!ownerSettings) return null;

  if (requesterUserId === owner.id) {
    return {
      role: 'owner',
      ownerUserId: owner.id,
      ownerName: owner.full_name,
      ownerAccountId: owner.account_id,
      ownerSettings,
    };
  }

  const membership = db
    .prepare(
      `SELECT fm.role, fg.id as group_id, fg.name as group_name
       FROM family_memberships fm
       JOIN family_groups fg ON fg.id = fm.family_group_id
       WHERE fg.owner_user_id = ? AND fm.user_id = ?
       ORDER BY CASE fm.role WHEN 'manager' THEN 1 WHEN 'viewer' THEN 2 ELSE 3 END
       LIMIT 1`
    )
    .get(owner.id, requesterUserId) as
    | { role: FamilyRole; group_id: string; group_name: string }
    | undefined;

  if (!membership) return null;

  return {
    role: membership.role,
    ownerUserId: owner.id,
    ownerName: owner.full_name,
    ownerAccountId: owner.account_id,
    ownerSettings,
    groupId: membership.group_id,
    groupName: membership.group_name,
  };
}

export function logActivity(params: {
  ownerUserId: string;
  actorUserId: string;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
  originTimezone?: string;
}): void {
  db.prepare(
    `INSERT INTO activity_logs (id, user_id, actor_user_id, action, entity_type, entity_id, summary, origin_timezone, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    params.ownerUserId,
    params.actorUserId,
    params.action,
    params.entityType,
    params.entityId || null,
    params.summary,
    params.originTimezone || 'UTC',
    nowIso()
  );
}
