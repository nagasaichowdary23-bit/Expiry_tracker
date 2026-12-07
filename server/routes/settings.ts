import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { db, nowIso, uploadsDir } from '../db.ts';
import { requireAuth, getUserSettings, type AuthRequest } from '../auth.ts';
import { isValidTimezone } from '../expiry.ts';
import { resolveInventoryAccess } from '../access.ts';

export const settingsRouter = Router();

function detectImageType(buf: Buffer): { ext: string; mime: string } | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { ext: 'png', mime: 'image/png' };
  }
  // WEBP: RIFF....WEBP
  if (
    buf.slice(0, 4).toString('ascii') === 'RIFF' &&
    buf.slice(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

settingsRouter.get('/uploads/:filename', (req, res) => {
  const safeName = path.basename(req.params.filename);
  if (!/^[a-f0-9-]+\.(jpg|png|webp)$/.test(safeName)) {
    res.status(400).json({ error: 'Invalid filename.' });
    return;
  }
  const resolved = path.resolve(uploadsDir, safeName);
  if (!resolved.startsWith(uploadsDir + path.sep)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  if (!fs.existsSync(resolved)) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  res.sendFile(resolved);
});

settingsRouter.post('/upload', requireAuth, (req: AuthRequest, res) => {
  const { dataUrl } = req.body ?? {};
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    res.status(400).json({ error: 'Invalid image payload.' });
    return;
  }
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    res.status(400).json({ error: 'Malformed image data URL.' });
    return;
  }
  const base64 = dataUrl.slice(commaIdx + 1);
  const buf = Buffer.from(base64, 'base64');
  if (buf.length > 2 * 1024 * 1024) {
    res.status(400).json({ error: 'Image must be 2 MB or smaller.' });
    return;
  }
  const detected = detectImageType(buf);
  if (!detected) {
    res.status(400).json({ error: 'Only PNG, JPEG, and WebP images are allowed.' });
    return;
  }

  const filename = `${crypto.randomUUID()}.${detected.ext}`;
  const targetPath = path.resolve(uploadsDir, filename);
  if (!targetPath.startsWith(uploadsDir + path.sep)) {
    res.status(400).json({ error: 'Invalid file destination.' });
    return;
  }
  fs.writeFileSync(targetPath, buf);
  res.status(201).json({ url: `/api/uploads/${filename}` });
});

settingsRouter.get('/settings', requireAuth, (req: AuthRequest, res) => {
  const user = req.authUser!;
  res.json({
    user,
    settings: getUserSettings(user.id),
  });
});

settingsRouter.put('/settings', requireAuth, (req: AuthRequest, res) => {
  const user = req.authUser!;
  const body = req.body ?? {};

  if (typeof body.fullName === 'string' && body.fullName.trim().length >= 2) {
    db.prepare(`UPDATE users SET full_name = ?, updated_at = ? WHERE id = ?`).run(
      body.fullName.trim().slice(0, 80),
      nowIso(),
      user.id
    );
  }
  if (typeof body.avatarUrl === 'string' && (body.avatarUrl === '' || body.avatarUrl.startsWith('/api/uploads/'))) {
    db.prepare(`UPDATE users SET avatar_url = ?, updated_at = ? WHERE id = ?`).run(
      body.avatarUrl || null,
      nowIso(),
      user.id
    );
  }

  const current = getUserSettings(user.id);
  if (!current) {
    res.status(404).json({ error: 'Settings not found.' });
    return;
  }

  const theme = body.theme === 'dark' || body.theme === 'light' ? body.theme : current.theme;
  const language = ['en', 'hi', 'es', 'fr'].includes(body.language) ? body.language : current.language;
  const currency = ['USD', 'INR', 'GBP', 'CAD', 'AUD', 'EUR'].includes(body.currency)
    ? body.currency
    : current.currency;
  const timezone = typeof body.timezone === 'string' && isValidTimezone(body.timezone) ? body.timezone : current.timezone;
  const dateFormat = ['YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY'].includes(body.dateFormat)
    ? body.dateFormat
    : current.dateFormat;

  const remindDays = Array.isArray(body.remindDays)
    ? body.remindDays.filter((n: unknown) => typeof n === 'number' && [7, 3, 1, 0].includes(n))
    : current.remindDays;

  const inAppNotifications =
    body.inAppNotifications !== undefined ? (body.inAppNotifications ? 1 : 0) : current.inAppNotifications ? 1 : 0;
  const browserPushEnabled =
    body.browserPushEnabled !== undefined ? (body.browserPushEnabled ? 1 : 0) : current.browserPushEnabled ? 1 : 0;
  const emailNotificationsEnabled =
    body.emailNotificationsEnabled !== undefined
      ? body.emailNotificationsEnabled
        ? 1
        : 0
      : current.emailNotificationsEnabled
        ? 1
        : 0;
  const familyAlertSharing =
    body.familyAlertSharing !== undefined ? (body.familyAlertSharing ? 1 : 0) : current.familyAlertSharing ? 1 : 0;
  const privacySharePrices =
    body.privacySharePrices !== undefined ? (body.privacySharePrices ? 1 : 0) : current.privacySharePrices ? 1 : 0;
  const privacyShareNotes =
    body.privacyShareNotes !== undefined ? (body.privacyShareNotes ? 1 : 0) : current.privacyShareNotes ? 1 : 0;
  const onboardingCompleted =
    body.onboardingCompleted !== undefined ? (body.onboardingCompleted ? 1 : 0) : current.onboardingCompleted ? 1 : 0;

  db.prepare(
    `UPDATE user_settings SET
      theme = ?, language = ?, currency = ?, timezone = ?, date_format = ?,
      remind_days = ?, in_app_notifications = ?, browser_push_enabled = ?,
      email_notifications_enabled = ?, family_alert_sharing = ?,
      privacy_share_prices = ?, privacy_share_notes = ?, onboarding_completed = ?
     WHERE user_id = ?`
  ).run(
    theme,
    language,
    currency,
    timezone,
    dateFormat,
    JSON.stringify(remindDays),
    inAppNotifications,
    browserPushEnabled,
    emailNotificationsEnabled,
    familyAlertSharing,
    privacySharePrices,
    privacyShareNotes,
    onboardingCompleted,
    user.id
  );

  const refreshedUser = db
    .prepare(`SELECT id, account_id, full_name, recovery_email, avatar_url, created_at FROM users WHERE id = ?`)
    .get(user.id) as Record<string, unknown>;

  res.json({
    user: {
      id: refreshedUser.id,
      accountId: refreshedUser.account_id,
      fullName: refreshedUser.full_name,
      recoveryEmail: refreshedUser.recovery_email,
      avatarUrl: refreshedUser.avatar_url,
      createdAt: refreshedUser.created_at,
    },
    settings: getUserSettings(user.id),
  });
});

settingsRouter.get('/activity', requireAuth, (req: AuthRequest, res) => {
  const user = req.authUser!;
  const targetOwnerId = typeof req.query.ownerId === 'string' && req.query.ownerId ? req.query.ownerId : user.id;
  const access = resolveInventoryAccess(user.id, targetOwnerId);
  if (!access) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  const rows = db
    .prepare(
      `SELECT al.id, al.action, al.entity_type, al.entity_id, al.summary, al.origin_timezone, al.created_at,
              u.full_name as actor_name
       FROM activity_logs al
       JOIN users u ON u.id = al.actor_user_id
       WHERE al.user_id = ?
       ORDER BY al.created_at DESC
       LIMIT 40`
    )
    .all(access.ownerUserId) as Array<Record<string, unknown>>;

  res.json({
    activities: rows.map((r) => ({
      id: r.id,
      action: r.action,
      entityType: r.entity_type,
      entityId: r.entity_id,
      summary: r.summary,
      actorName: r.actor_name,
      originTimezone: r.origin_timezone,
      createdAt: r.created_at,
    })),
  });
});

settingsRouter.get('/export-data', requireAuth, (req: AuthRequest, res) => {
  const user = req.authUser!;
  const settings = getUserSettings(user.id);
  const products = db.prepare(`SELECT * FROM products WHERE user_id = ?`).all(user.id);
  const notifications = db.prepare(`SELECT * FROM notifications WHERE user_id = ?`).all(user.id);
  const shoppingLists = db.prepare(`SELECT * FROM shopping_lists WHERE owner_user_id = ?`).all(user.id);
  const activities = db.prepare(`SELECT * FROM activity_logs WHERE user_id = ?`).all(user.id);

  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="freshness-backup-${user.accountId}.json"`);
  res.send(
    JSON.stringify(
      {
        exportedAt: nowIso(),
        account: user,
        settings,
        products,
        notifications,
        shoppingLists,
        activities,
      },
      null,
      2
    )
  );
});

settingsRouter.post('/support', (req, res) => {
  const { name, contact, subject, message, type } = req.body ?? {};
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanSubject = typeof subject === 'string' ? subject.trim() : 'General Inquiry';
  const cleanMsg = typeof message === 'string' ? message.trim() : '';

  if (cleanName.length < 2 || cleanMsg.length < 5) {
    res.status(400).json({ error: 'Please provide your name and a message (at least 5 characters).' });
    return;
  }

  db.prepare(
    `INSERT INTO feedback_messages (id, name, contact, subject, message, type, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    cleanName.slice(0, 80),
    typeof contact === 'string' ? contact.trim().slice(0, 120) || null : null,
    cleanSubject.slice(0, 120),
    cleanMsg.slice(0, 2000),
    type === 'feedback' ? 'feedback' : 'contact',
    nowIso()
  );

  res.status(201).json({
    success: true,
    message: 'Thank you! Your message has been recorded in our support inbox.',
  });
});
