import crypto from 'node:crypto';
import express from 'express';
import { requireAuth, type AuthRequest } from '../auth.ts';
import { db, nowIso } from '../db.ts';

export const creatorRouter = express.Router();

creatorRouter.use(requireAuth);

function constantTimeMatch(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

creatorRouter.get('/status', (req: AuthRequest, res) => {
  const user = req.authUser!;
  const row = db.prepare(`SELECT COUNT(*) as cnt FROM users WHERE is_creator = 1`).get() as { cnt: number };
  const passcodeRequired = Boolean(process.env.CREATOR_PASSCODE && process.env.CREATOR_PASSCODE.trim().length > 0);
  res.json({
    isCreator: user.isCreator,
    hasCreator: row.cnt > 0,
    passcodeRequired,
  });
});

creatorRouter.post('/claim', (req: AuthRequest, res) => {
  const user = req.authUser!;
  const envPasscode = process.env.CREATOR_PASSCODE?.trim();

  if (envPasscode) {
    const provided = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!provided || !constantTimeMatch(provided, envPasscode)) {
      res.status(403).json({ error: 'Invalid creator passcode.' });
      return;
    }
    db.prepare(`UPDATE users SET is_creator = 1, updated_at = ? WHERE id = ?`).run(nowIso(), user.id);
    res.json({ success: true, isCreator: true });
    return;
  }

  // Atomic one-time claim when CREATOR_PASSCODE is not configured
  try {
    db.exec('BEGIN IMMEDIATE');
    const row = db.prepare(`SELECT COUNT(*) as cnt FROM users WHERE is_creator = 1`).get() as { cnt: number };
    if (row.cnt > 0 && !user.isCreator) {
      db.exec('ROLLBACK');
      res.status(403).json({ error: 'Creator access has already been claimed by another account.' });
      return;
    }
    db.prepare(`UPDATE users SET is_creator = 1, updated_at = ? WHERE id = ?`).run(nowIso(), user.id);
    db.exec('COMMIT');
    res.json({ success: true, isCreator: true });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback failure
    }
    console.error('Creator claim error:', err);
    res.status(500).json({ error: 'Unable to claim creator access.' });
  }
});

creatorRouter.get('/overview', (req: AuthRequest, res) => {
  const user = req.authUser!;
  if (!user.isCreator) {
    res.status(403).json({ error: 'Creator access required.' });
    return;
  }

  const now = nowIso();
  // Clean up expired sessions so live counts reflect active sessions accurately
  db.prepare(`DELETE FROM sessions WHERE expires_at <= ?`).run(now);

  const totalUsersRow = db.prepare(`SELECT COUNT(*) as cnt FROM users`).get() as { cnt: number };
  const loggedInRow = db
    .prepare(`SELECT COUNT(DISTINCT user_id) as cnt FROM sessions WHERE expires_at > ?`)
    .get(now) as { cnt: number };
  const activeSessionsRow = db
    .prepare(`SELECT COUNT(*) as cnt FROM sessions WHERE expires_at > ?`)
    .get(now) as { cnt: number };

  const loggedInMembers = db
    .prepare(
      `SELECT
         u.id,
         u.account_id,
         u.full_name,
         u.is_creator,
         u.joined_via_link_code,
         u.created_at,
         COUNT(s.token_hash) as session_count,
         MAX(s.created_at) as last_sign_in_at,
         MAX(s.expires_at) as latest_expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.expires_at > ?
       GROUP BY u.id
       ORDER BY last_sign_in_at DESC`
    )
    .all(now) as Array<{
    id: string;
    account_id: string;
    full_name: string;
    is_creator: number;
    joined_via_link_code: string | null;
    created_at: string;
    session_count: number;
    last_sign_in_at: string;
    latest_expires_at: string;
  }>;

  const allMembers = db
    .prepare(
      `SELECT
         u.id,
         u.account_id,
         u.full_name,
         u.is_creator,
         u.joined_via_link_code,
         u.created_at,
         (
           SELECT COUNT(*)
           FROM sessions s
           WHERE s.user_id = u.id AND s.expires_at > ?
         ) as active_sessions
       FROM users u
       ORDER BY u.created_at DESC
       LIMIT 200`
    )
    .all(now) as Array<{
    id: string;
    account_id: string;
    full_name: string;
    is_creator: number;
    joined_via_link_code: string | null;
    created_at: string;
    active_sessions: number;
  }>;

  const links = db
    .prepare(
      `SELECT id, code, label, uses_count, is_active, created_at
       FROM creator_links
       WHERE creator_user_id = ?
       ORDER BY created_at DESC`
    )
    .all(user.id) as Array<{
    id: string;
    code: string;
    label: string | null;
    uses_count: number;
    is_active: number;
    created_at: string;
  }>;

  res.json({
    totalRegisteredMembers: totalUsersRow.cnt,
    loggedInMembersCount: loggedInRow.cnt,
    activeSessionsCount: activeSessionsRow.cnt,
    loggedInMembers: loggedInMembers.map((m) => ({
      id: m.id,
      accountId: m.account_id,
      fullName: m.full_name,
      isCreator: Boolean(m.is_creator),
      joinedViaLinkCode: m.joined_via_link_code,
      sessionCount: m.session_count,
      lastSignInAt: m.last_sign_in_at,
      expiresAt: m.latest_expires_at,
      createdAt: m.created_at,
    })),
    allMembers: allMembers.map((m) => ({
      id: m.id,
      accountId: m.account_id,
      fullName: m.full_name,
      isCreator: Boolean(m.is_creator),
      joinedViaLinkCode: m.joined_via_link_code,
      isLoggedIn: m.active_sessions > 0,
      activeSessions: m.active_sessions,
      createdAt: m.created_at,
    })),
    links: links.map((l) => ({
      id: l.id,
      code: l.code,
      label: l.label || 'Member Sign-Up Link',
      usesCount: l.uses_count,
      isActive: Boolean(l.is_active),
      createdAt: l.created_at,
    })),
  });
});

creatorRouter.post('/links', (req: AuthRequest, res) => {
  const user = req.authUser!;
  if (!user.isCreator) {
    res.status(403).json({ error: 'Creator access required.' });
    return;
  }

  const rawLabel = typeof req.body?.label === 'string' ? req.body.label.trim().slice(0, 80) : '';
  const label = rawLabel || 'Member Sign-Up Link';
  const code = `JOIN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const id = crypto.randomUUID();
  const now = nowIso();

  db.prepare(
    `INSERT INTO creator_links (id, creator_user_id, code, label, uses_count, is_active, created_at)
     VALUES (?, ?, ?, ?, 0, 1, ?)`
  ).run(id, user.id, code, label, now);

  res.status(201).json({
    link: {
      id,
      code,
      label,
      usesCount: 0,
      isActive: true,
      createdAt: now,
    },
  });
});

creatorRouter.patch('/links/:id', (req: AuthRequest, res) => {
  const user = req.authUser!;
  if (!user.isCreator) {
    res.status(403).json({ error: 'Creator access required.' });
    return;
  }

  const linkId = String(req.params.id || '');
  const existing = db
    .prepare(`SELECT id, is_active FROM creator_links WHERE id = ? AND creator_user_id = ?`)
    .get(linkId, user.id) as { id: string; is_active: number } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Link not found.' });
    return;
  }

  const nextActive = typeof req.body?.isActive === 'boolean' ? (req.body.isActive ? 1 : 0) : existing.is_active ? 0 : 1;
  db.prepare(`UPDATE creator_links SET is_active = ? WHERE id = ? AND creator_user_id = ?`).run(
    nextActive,
    linkId,
    user.id
  );

  res.json({ success: true, isActive: Boolean(nextActive) });
});

creatorRouter.delete('/links/:id', (req: AuthRequest, res) => {
  const user = req.authUser!;
  if (!user.isCreator) {
    res.status(403).json({ error: 'Creator access required.' });
    return;
  }

  const linkId = String(req.params.id || '');
  const info = db.prepare(`DELETE FROM creator_links WHERE id = ? AND creator_user_id = ?`).run(linkId, user.id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Link not found.' });
    return;
  }

  res.json({ success: true });
});
