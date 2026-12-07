import { Router } from 'express';
import { db } from '../db.ts';
import { requireAuth, type AuthRequest, getUserSettings } from '../auth.ts';
import { evaluateNotificationsForUser } from '../scheduler.ts';

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get('/', (req: AuthRequest, res) => {
  const user = req.authUser!;
  evaluateNotificationsForUser(user.id);

  const rows = db
    .prepare(
      `SELECT id, product_id, type, title, message, is_read, created_at
       FROM notifications
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 100`
    )
    .all(user.id) as Array<{
    id: string;
    product_id: string | null;
    type: string;
    title: string;
    message: string;
    is_read: number;
    created_at: string;
  }>;

  const settings = getUserSettings(user.id);
  const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER);

  res.json({
    notifications: rows.map((r) => ({
      id: r.id,
      productId: r.product_id,
      type: r.type,
      title: r.title,
      message: r.message,
      isRead: Boolean(r.is_read),
      createdAt: r.created_at,
    })),
    unreadCount: rows.filter((r) => !r.is_read).length,
    capabilities: {
      inAppActive: Boolean(settings?.inAppNotifications),
      emailConfigured: smtpConfigured,
    },
  });
});

notificationsRouter.put('/:id/read', (req: AuthRequest, res) => {
  const user = req.authUser!;
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`).run(req.params.id, user.id);
  res.json({ success: true });
});

notificationsRouter.put('/read-all', (req: AuthRequest, res) => {
  const user = req.authUser!;
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ?`).run(user.id);
  res.json({ success: true });
});

notificationsRouter.post('/refresh', (req: AuthRequest, res) => {
  const user = req.authUser!;
  evaluateNotificationsForUser(user.id);
  res.json({ success: true });
});
