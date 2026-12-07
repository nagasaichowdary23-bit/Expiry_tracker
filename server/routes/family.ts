import crypto from 'node:crypto';
import { Router } from 'express';
import { db, nowIso } from '../db.ts';
import { requireAuth, type AuthRequest } from '../auth.ts';
import { logActivity, resolveInventoryAccess } from '../access.ts';
import { classifyExpiry } from '../expiry.ts';
import { generateInviteCode, generateInviteToken } from '../security.ts';

export const familyRouter = Router();
familyRouter.use(requireAuth);

familyRouter.get('/groups', (req: AuthRequest, res) => {
  const user = req.authUser!;

  const groups = db
    .prepare(
      `SELECT fg.*, fm.role as my_role, fm.relationship_label as my_relationship,
              u.full_name as owner_name, u.account_id as owner_account_id
       FROM family_groups fg
       JOIN family_memberships fm ON fm.family_group_id = fg.id AND fm.user_id = ?
       JOIN users u ON u.id = fg.owner_user_id
       ORDER BY fg.created_at DESC`
    )
    .all(user.id) as Array<{
    id: string;
    owner_user_id: string;
    name: string;
    group_type: string;
    description: string | null;
    created_at: string;
    my_role: string;
    my_relationship: string | null;
    owner_name: string;
    owner_account_id: string;
  }>;

  const enriched = groups.map((g) => {
    const members = db
      .prepare(
        `SELECT fm.id, fm.user_id, fm.role, fm.relationship_label, fm.is_parent_monitored, fm.joined_at,
                u.full_name, u.account_id, s.timezone, s.currency
         FROM family_memberships fm
         JOIN users u ON u.id = fm.user_id
         JOIN user_settings s ON s.user_id = fm.user_id
         WHERE fm.family_group_id = ?
         ORDER BY CASE fm.role WHEN 'owner' THEN 0 WHEN 'manager' THEN 1 ELSE 2 END, fm.joined_at ASC`
      )
      .all(g.id) as Array<{
      id: string;
      user_id: string;
      role: string;
      relationship_label: string | null;
      is_parent_monitored: number;
      joined_at: string;
      full_name: string;
      account_id: string;
      timezone: string;
      currency: string;
    }>;

    const invitations =
      g.owner_user_id === user.id
        ? (db
            .prepare(
              `SELECT id, invite_code, invite_token, default_role, relationship_label, status, expires_at, created_at
               FROM family_invitations
               WHERE family_group_id = ? AND status = 'pending'
               ORDER BY created_at DESC`
            )
            .all(g.id) as Array<Record<string, unknown>>)
        : [];

    return {
      id: g.id,
      ownerUserId: g.owner_user_id,
      ownerName: g.owner_name,
      ownerAccountId: g.owner_account_id,
      name: g.name,
      groupType: g.group_type,
      description: g.description,
      createdAt: g.created_at,
      myRole: g.my_role,
      myRelationship: g.my_relationship,
      members: members.map((m) => ({
        id: m.id,
        userId: m.user_id,
        fullName: m.full_name,
        accountId: m.account_id,
        role: m.role,
        relationshipLabel: m.relationship_label,
        isParentMonitored: Boolean(m.is_parent_monitored),
        timezone: m.timezone,
        currency: m.currency,
        joinedAt: m.joined_at,
      })),
      invitations: invitations.map((inv) => ({
        id: inv.id,
        inviteCode: inv.invite_code,
        inviteToken: inv.invite_token,
        defaultRole: inv.default_role,
        relationshipLabel: inv.relationship_label,
        status: inv.status,
        expiresAt: inv.expires_at,
        createdAt: inv.created_at,
      })),
    };
  });

  res.json({ groups: enriched });
});

familyRouter.post('/groups', (req: AuthRequest, res) => {
  const user = req.authUser!;
  const { name, groupType, description, isParentCare } = req.body ?? {};
  const cleanName = typeof name === 'string' ? name.trim() : '';
  if (cleanName.length < 2 || cleanName.length > 80) {
    res.status(400).json({ error: 'Family group name must be between 2 and 80 characters.' });
    return;
  }

  const type = groupType === 'parent_care' || isParentCare ? 'parent_care' : 'family';
  const groupId = crypto.randomUUID();
  const now = nowIso();

  db.prepare(
    `INSERT INTO family_groups (id, owner_user_id, name, group_type, description, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    groupId,
    user.id,
    cleanName,
    type,
    typeof description === 'string' ? description.trim().slice(0, 300) || null : null,
    now
  );

  db.prepare(
    `INSERT INTO family_memberships (id, family_group_id, user_id, role, relationship_label, is_parent_monitored, joined_at)
     VALUES (?, ?, ?, 'owner', ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    groupId,
    user.id,
    type === 'parent_care' ? 'Parent / Care Recipient' : 'Owner',
    type === 'parent_care' ? 1 : 0,
    now
  );

  // Create a shared shopping list for this family group
  db.prepare(
    `INSERT INTO shopping_lists (id, owner_user_id, family_group_id, name, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(crypto.randomUUID(), user.id, groupId, `${cleanName} Shopping List`, now);

  logActivity({
    ownerUserId: user.id,
    actorUserId: user.id,
    action: 'family_group_created',
    entityType: 'family_group',
    entityId: groupId,
    summary: `${user.fullName} created family group "${cleanName}".`,
  });

  res.status(201).json({ id: groupId, name: cleanName, groupType: type });
});

familyRouter.post('/groups/:groupId/invitations', (req: AuthRequest, res) => {
  const user = req.authUser!;
  const group = db
    .prepare(`SELECT * FROM family_groups WHERE id = ?`)
    .get(req.params.groupId) as { id: string; owner_user_id: string; name: string } | undefined;

  if (!group) {
    res.status(404).json({ error: 'Family group not found.' });
    return;
  }
  if (group.owner_user_id !== user.id) {
    res.status(403).json({ error: 'Only the group owner can create invitations.' });
    return;
  }

  const { defaultRole, relationshipLabel } = req.body ?? {};
  // Default permission for invited family members MUST be viewer unless explicitly set to manager
  const role = defaultRole === 'manager' ? 'manager' : 'viewer';
  const inviteId = crypto.randomUUID();
  const inviteCode = generateInviteCode();
  const inviteToken = generateInviteToken();
  const now = nowIso();
  const expiresAt = new Date(Date.now() + 7 * 86_400_000).toISOString();

  db.prepare(
    `INSERT INTO family_invitations (
      id, family_group_id, invited_by_user_id, invite_code, invite_token,
      default_role, relationship_label, status, expires_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
  ).run(
    inviteId,
    group.id,
    user.id,
    inviteCode,
    inviteToken,
    role,
    typeof relationshipLabel === 'string' ? relationshipLabel.trim().slice(0, 50) || null : null,
    expiresAt,
    now
  );

  res.status(201).json({
    id: inviteId,
    inviteCode,
    inviteToken,
    defaultRole: role,
    expiresAt,
  });
});

familyRouter.post('/invitations/accept', (req: AuthRequest, res) => {
  const user = req.authUser!;
  const { codeOrToken, relationshipLabel } = req.body ?? {};
  const raw = typeof codeOrToken === 'string' ? codeOrToken.trim() : '';

  if (!raw) {
    res.status(400).json({ error: 'Please provide an invitation code or link token.' });
    return;
  }

  // Extract token if full URL was pasted
  let extracted = raw;
  try {
    if (raw.startsWith('http://') || raw.startsWith('https://')) {
      const parsed = new URL(raw);
      const tokenParam = parsed.searchParams.get('invite');
      if (tokenParam) extracted = tokenParam;
    }
  } catch {
    // keep raw
  }

  const invitation = db
    .prepare(
      `SELECT fi.*, fg.name as group_name, fg.owner_user_id, u.full_name as owner_name
       FROM family_invitations fi
       JOIN family_groups fg ON fg.id = fi.family_group_id
       JOIN users u ON u.id = fg.owner_user_id
       WHERE UPPER(fi.invite_code) = ? OR fi.invite_token = ?`
    )
    .get(extracted.toUpperCase(), extracted) as
    | {
        id: string;
        family_group_id: string;
        default_role: string;
        relationship_label: string | null;
        status: string;
        expires_at: string;
        group_name: string;
        owner_user_id: string;
        owner_name: string;
      }
    | undefined;

  if (!invitation) {
    res.status(404).json({ error: 'Invitation code or token not found.' });
    return;
  }
  if (invitation.status !== 'pending') {
    res.status(400).json({ error: `This invitation is already ${invitation.status}.` });
    return;
  }
  if (new Date(invitation.expires_at).getTime() <= Date.now()) {
    db.prepare(`UPDATE family_invitations SET status = 'expired' WHERE id = ?`).run(invitation.id);
    res.status(400).json({ error: 'This invitation has expired.' });
    return;
  }

  const existingMember = db
    .prepare(`SELECT id FROM family_memberships WHERE family_group_id = ? AND user_id = ?`)
    .get(invitation.family_group_id, user.id);

  if (existingMember) {
    res.status(400).json({ error: 'You are already a member of this family group.' });
    return;
  }

  const now = nowIso();
  const rel =
    typeof relationshipLabel === 'string' && relationshipLabel.trim()
      ? relationshipLabel.trim().slice(0, 50)
      : invitation.relationship_label || 'Family Member';

  db.prepare(
    `INSERT INTO family_memberships (id, family_group_id, user_id, role, relationship_label, is_parent_monitored, joined_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`
  ).run(crypto.randomUUID(), invitation.family_group_id, user.id, invitation.default_role, rel, now);

  db.prepare(`UPDATE family_invitations SET status = 'accepted' WHERE id = ?`).run(invitation.id);

  db.prepare(
    `INSERT OR IGNORE INTO notifications (id, user_id, type, title, message, dedupe_key, is_read, created_at)
     VALUES (?, ?, 'family_alert', ?, ?, ?, 0, ?)`
  ).run(
    crypto.randomUUID(),
    invitation.owner_user_id,
    'Family member joined',
    `${user.fullName} joined "${invitation.group_name}" with ${invitation.default_role} permission.`,
    `join:${invitation.id}:${user.id}`,
    now
  );

  logActivity({
    ownerUserId: invitation.owner_user_id,
    actorUserId: user.id,
    action: 'family_member_joined',
    entityType: 'family_group',
    entityId: invitation.family_group_id,
    summary: `${user.fullName} joined "${invitation.group_name}" as ${invitation.default_role}.`,
  });

  res.json({
    success: true,
    groupId: invitation.family_group_id,
    groupName: invitation.group_name,
    ownerName: invitation.owner_name,
    role: invitation.default_role,
  });
});

familyRouter.put('/groups/:groupId/members/:memberId', (req: AuthRequest, res) => {
  const user = req.authUser!;
  const group = db
    .prepare(`SELECT * FROM family_groups WHERE id = ?`)
    .get(req.params.groupId) as { id: string; owner_user_id: string } | undefined;

  if (!group || group.owner_user_id !== user.id) {
    res.status(403).json({ error: 'Only the group owner can manage member permissions.' });
    return;
  }

  const member = db
    .prepare(`SELECT * FROM family_memberships WHERE id = ? AND family_group_id = ?`)
    .get(req.params.memberId, group.id) as { id: string; user_id: string; role: string } | undefined;

  if (!member) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }
  if (member.user_id === group.owner_user_id) {
    res.status(400).json({ error: 'Owner permissions cannot be downgraded.' });
    return;
  }

  const { role, relationshipLabel } = req.body ?? {};
  const nextRole = role === 'manager' ? 'manager' : role === 'viewer' ? 'viewer' : member.role;
  const nextRel =
    typeof relationshipLabel === 'string' ? relationshipLabel.trim().slice(0, 50) || null : undefined;

  if (nextRel !== undefined) {
    db.prepare(`UPDATE family_memberships SET role = ?, relationship_label = ? WHERE id = ?`).run(
      nextRole,
      nextRel,
      member.id
    );
  } else {
    db.prepare(`UPDATE family_memberships SET role = ? WHERE id = ?`).run(nextRole, member.id);
  }

  res.json({ success: true, role: nextRole });
});

familyRouter.delete('/groups/:groupId/members/:memberId', (req: AuthRequest, res) => {
  const user = req.authUser!;
  const group = db
    .prepare(`SELECT * FROM family_groups WHERE id = ?`)
    .get(req.params.groupId) as { id: string; owner_user_id: string; name: string } | undefined;

  if (!group) {
    res.status(404).json({ error: 'Group not found.' });
    return;
  }

  const member = db
    .prepare(`SELECT * FROM family_memberships WHERE id = ? AND family_group_id = ?`)
    .get(req.params.memberId, group.id) as { id: string; user_id: string; role: string } | undefined;

  if (!member) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }

  if (member.user_id === group.owner_user_id) {
    res.status(400).json({ error: 'The group owner cannot be removed.' });
    return;
  }

  if (group.owner_user_id !== user.id && member.user_id !== user.id) {
    res.status(403).json({ error: 'Permission denied.' });
    return;
  }

  db.prepare(`DELETE FROM family_memberships WHERE id = ?`).run(member.id);
  logActivity({
    ownerUserId: group.owner_user_id,
    actorUserId: user.id,
    action: 'family_member_removed',
    entityType: 'family_group',
    entityId: group.id,
    summary: `Removed member access from "${group.name}".`,
  });

  res.json({ success: true });
});

familyRouter.delete('/invitations/:inviteId', (req: AuthRequest, res) => {
  const user = req.authUser!;
  const inv = db
    .prepare(
      `SELECT fi.id, fg.owner_user_id
       FROM family_invitations fi
       JOIN family_groups fg ON fg.id = fi.family_group_id
       WHERE fi.id = ?`
    )
    .get(req.params.inviteId) as { id: string; owner_user_id: string } | undefined;

  if (!inv || inv.owner_user_id !== user.id) {
    res.status(403).json({ error: 'Only the group owner can revoke invitations.' });
    return;
  }

  db.prepare(`UPDATE family_invitations SET status = 'revoked' WHERE id = ?`).run(inv.id);
  res.json({ success: true });
});

familyRouter.get('/parent-care/:ownerUserId', (req: AuthRequest, res) => {
  const user = req.authUser!;
  const access = resolveInventoryAccess(user.id, req.params.ownerUserId);

  if (!access) {
    res.status(403).json({ error: 'You do not have access to monitor this family member.' });
    return;
  }

  const products = db
    .prepare(`SELECT * FROM products WHERE user_id = ? AND status = 'active' ORDER BY created_at DESC`)
    .all(access.ownerUserId) as Array<{
    id: string;
    name: string;
    brand: string | null;
    category: string;
    quantity: number;
    unit: string;
    expiry_date: string | null;
    storage_location: string;
    created_at: string;
    updated_at: string;
  }>;

  const tz = access.ownerSettings.timezone;
  let safeCount = 0;
  let expiringSoonCount = 0;
  let urgentTodayCount = 0;
  let expiredCount = 0;
  let missingExpiryCount = 0;
  let lowStockCount = 0;

  const annotated = products.map((p) => {
    const expiry = classifyExpiry(p.expiry_date, tz);
    if (expiry.status === 'safe') safeCount++;
    else if (expiry.status === 'expiring_soon' || expiry.status === 'expiring_very_soon') expiringSoonCount++;
    else if (expiry.status === 'expiring_today') urgentTodayCount++;
    else if (expiry.status === 'expired') expiredCount++;
    else if (expiry.status === 'missing') missingExpiryCount++;

    if (p.quantity <= 1 && p.quantity > 0) lowStockCount++;

    return {
      id: p.id,
      name: p.name,
      brand: p.brand,
      category: p.category,
      quantity: p.quantity,
      unit: p.unit,
      expiryDate: p.expiry_date,
      storageLocation: p.storage_location,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
      expiry,
    };
  });

  let statusIndicator: 'GREEN' | 'YELLOW' | 'RED' = 'GREEN';
  let statusReason = 'Inventory is well-maintained with no expired or urgent items.';

  if (expiredCount > 0 || urgentTodayCount >= 2 || (products.length > 0 && missingExpiryCount / products.length > 0.4)) {
    statusIndicator = 'RED';
    const reasons: string[] = [];
    if (expiredCount > 0) reasons.push(`${expiredCount} expired item(s)`);
    if (urgentTodayCount > 0) reasons.push(`${urgentTodayCount} item(s) expiring today`);
    if (products.length > 0 && missingExpiryCount / products.length > 0.4) {
      reasons.push(`${missingExpiryCount} item(s) missing expiry dates`);
    }
    statusReason = `Urgent attention needed: ${reasons.join(', ')}.`;
  } else if (expiringSoonCount > 0 || urgentTodayCount > 0 || missingExpiryCount > 0) {
    statusIndicator = 'YELLOW';
    statusReason = `${expiringSoonCount + urgentTodayCount} item(s) nearing expiry and ${missingExpiryCount} missing expiry date(s).`;
  }

  const weekAgoIso = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const recentActivities = db
    .prepare(
      `SELECT al.id, al.action, al.summary, al.origin_timezone, al.created_at, u.full_name as actor_name
       FROM activity_logs al
       JOIN users u ON u.id = al.actor_user_id
       WHERE al.user_id = ?
       ORDER BY al.created_at DESC
       LIMIT 15`
    )
    .all(access.ownerUserId) as Array<{
    id: string;
    action: string;
    summary: string;
    origin_timezone: string;
    created_at: string;
    actor_name: string;
  }>;

  const weeklyUpdatesRow = db
    .prepare(`SELECT COUNT(*) as cnt FROM activity_logs WHERE user_id = ? AND created_at >= ?`)
    .get(access.ownerUserId, weekAgoIso) as { cnt: number };

  const lastUpdateRow = db
    .prepare(`SELECT MAX(updated_at) as last_update FROM products WHERE user_id = ?`)
    .get(access.ownerUserId) as { last_update: string | null };

  const nearCount = expiringSoonCount + urgentTodayCount;
  const weeklySummaryText =
    products.length === 0
      ? `${access.ownerName}'s inventory currently has no active products recorded.`
      : `${access.ownerName}'s inventory had ${weeklyUpdatesRow.cnt} recorded update(s) in the past 7 days. ${nearCount} product(s) are nearing expiry and ${expiredCount} product(s) have expired.`;

  res.json({
    parent: {
      id: access.ownerUserId,
      fullName: access.ownerName,
      accountId: access.ownerAccountId,
      timezone: access.ownerSettings.timezone,
      currency: access.ownerSettings.currency,
      familyAlertSharing: access.ownerSettings.familyAlertSharing,
    },
    viewerRole: access.role,
    statusIndicator,
    statusReason,
    metrics: {
      totalProducts: products.length,
      safeCount,
      nearingExpiryCount: nearCount,
      expiredCount,
      missingExpiryCount,
      lowStockCount,
      lastInventoryUpdate: lastUpdateRow.last_update,
      weeklyUpdatesCount: weeklyUpdatesRow.cnt,
    },
    weeklySummaryText,
    recentlyAdded: annotated.slice(0, 5),
    urgentItems: annotated
      .filter((p) => p.expiry.status === 'expired' || p.expiry.status === 'expiring_today' || p.expiry.status === 'expiring_very_soon' || p.expiry.status === 'expiring_soon')
      .sort((a, b) => (a.expiry.daysRemaining ?? 999) - (b.expiry.daysRemaining ?? 999)),
    recentActivities: recentActivities.map((a) => ({
      id: a.id,
      action: a.action,
      summary: a.summary,
      actorName: a.actor_name,
      originTimezone: a.origin_timezone,
      createdAt: a.created_at,
    })),
  });
});
