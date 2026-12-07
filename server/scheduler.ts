import crypto from 'node:crypto';
import { db, nowIso } from './db.ts';
import { classifyExpiry } from './expiry.ts';

interface UserSettingRow {
  user_id: string;
  timezone: string;
  remind_days: string;
  in_app_notifications: number;
  family_alert_sharing: number;
  full_name: string;
}

interface ProductRow {
  id: string;
  user_id: string;
  name: string;
  quantity: number;
  unit: string;
  expiry_date: string | null;
  storage_location: string;
}

export function evaluateNotificationsForUser(userId: string): void {
  const userRow = db
    .prepare(
      `SELECT u.id as user_id, u.full_name, s.timezone, s.remind_days, s.in_app_notifications, s.family_alert_sharing
       FROM users u
       JOIN user_settings s ON s.user_id = u.id
       WHERE u.id = ?`
    )
    .get(userId) as UserSettingRow | undefined;

  if (!userRow || !userRow.in_app_notifications) return;

  let remindDays: number[] = [7, 3, 1, 0];
  try {
    const parsed = JSON.parse(userRow.remind_days);
    if (Array.isArray(parsed)) {
      remindDays = parsed.filter((n) => typeof n === 'number');
    }
  } catch {
    // default
  }

  const products = db
    .prepare(
      `SELECT id, user_id, name, quantity, unit, expiry_date, storage_location
       FROM products
       WHERE user_id = ? AND status = 'active'`
    )
    .all(userId) as unknown as ProductRow[];

  const insertNotif = db.prepare(
    `INSERT OR IGNORE INTO notifications (id, user_id, product_id, type, title, message, dedupe_key, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
  );

  const familyRecipients = userRow.family_alert_sharing
    ? (db
        .prepare(
          `SELECT DISTINCT fm.user_id
           FROM family_groups fg
           JOIN family_memberships fm ON fm.family_group_id = fg.id
           WHERE fg.owner_user_id = ? AND fm.user_id != ?`
        )
        .all(userId, userId) as Array<{ user_id: string }>)
    : [];

  const now = nowIso();
  const weekBucket = now.slice(0, 10);

  for (const product of products) {
    if (product.quantity <= 1 && product.quantity > 0) {
      const lowKey = `low:${product.id}:${weekBucket}`;
      insertNotif.run(
        crypto.randomUUID(),
        userId,
        product.id,
        'low_stock',
        `Low stock: ${product.name}`,
        `${product.name} has ${product.quantity} ${product.unit} left in ${product.storage_location}.`,
        lowKey,
        now
      );
    }

    if (!product.expiry_date) continue;
    const expiry = classifyExpiry(product.expiry_date, userRow.timezone);
    if (expiry.daysRemaining === null) continue;

    let bucket: string | null = null;
    let type = 'system';
    let title = '';
    let message = '';

    if (expiry.daysRemaining < 0) {
      bucket = 'expired';
      type = 'expired';
      title = `Expired: ${product.name}`;
      message = `${product.name} passed its expiry date (${product.expiry_date}). Inspect and discard safely.`;
    } else if (expiry.daysRemaining === 0 && remindDays.includes(0)) {
      bucket = 'd0';
      type = 'expiry_today';
      title = `Expiring today: ${product.name}`;
      message = `${product.name} in ${product.storage_location} expires today (${product.expiry_date}).`;
    } else if (expiry.daysRemaining === 1 && remindDays.includes(1)) {
      bucket = 'd1';
      type = 'expiry_1d';
      title = `Expires tomorrow: ${product.name}`;
      message = `${product.name} expires in 1 day (${product.expiry_date}). Plan to use it soon.`;
    } else if (expiry.daysRemaining > 1 && expiry.daysRemaining <= 3 && remindDays.includes(3)) {
      bucket = 'd3';
      type = 'expiry_3d';
      title = `Expiring in ${expiry.daysRemaining} days: ${product.name}`;
      message = `${product.name} expires on ${product.expiry_date} (${product.storage_location}).`;
    } else if (expiry.daysRemaining > 3 && expiry.daysRemaining <= 7 && remindDays.includes(7)) {
      bucket = 'd7';
      type = 'expiry_7d';
      title = `Upcoming expiry (${expiry.daysRemaining}d): ${product.name}`;
      message = `${product.name} is scheduled to expire on ${product.expiry_date}.`;
    }

    if (!bucket) continue;

    const dedupeKey = `${product.id}:${bucket}:${product.expiry_date}`;
    insertNotif.run(
      crypto.randomUUID(),
      userId,
      product.id,
      type,
      title,
      message,
      dedupeKey,
      now
    );

    if (familyRecipients.length > 0 && (bucket === 'expired' || bucket === 'd0' || bucket === 'd1')) {
      for (const recipient of familyRecipients) {
        insertNotif.run(
          crypto.randomUUID(),
          recipient.user_id,
          product.id,
          'family_alert',
          `Family Care Alert · ${userRow.full_name}`,
          `${product.name} (${expiry.label}) in ${userRow.full_name}'s ${product.storage_location}.`,
          `fam:${userId}:${dedupeKey}`,
          now
        );
      }
    }
  }
}

export function evaluateAllUsersNotifications(): void {
  const users = db.prepare(`SELECT id FROM users`).all() as Array<{ id: string }>;
  for (const u of users) {
    try {
      evaluateNotificationsForUser(u.id);
    } catch (err) {
      console.error('Notification scheduler error for user', u.id, err);
    }
  }
}

let schedulerTimer: NodeJS.Timeout | null = null;

export function startNotificationScheduler(): void {
  if (schedulerTimer) return;
  evaluateAllUsersNotifications();
  schedulerTimer = setInterval(() => {
    evaluateAllUsersNotifications();
  }, 60_000);
  if (typeof schedulerTimer.unref === 'function') {
    schedulerTimer.unref();
  }
}
