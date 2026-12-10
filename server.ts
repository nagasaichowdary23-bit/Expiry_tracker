import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  changePasswordHandler,
  deleteAccountHandler,
  getUserSettings,
  googleLoginHandler,
  loginHandler,
  logoutHandler,
  recoverAccountHandler,
  registerHandler,
  requireAuth,
  updateRecoverySettingsHandler,
  type AuthRequest,
} from './server/auth.ts';
import { createRateLimiter } from './server/security.ts';
import { startNotificationScheduler } from './server/scheduler.ts';
import { inventoryRouter } from './server/routes/inventory.ts';
import { familyRouter } from './server/routes/family.ts';
import { shoppingRouter } from './server/routes/shopping.ts';
import { notificationsRouter } from './server/routes/notifications.ts';
import { analyticsRouter } from './server/routes/analytics.ts';
import { aiRouter } from './server/routes/ai.ts';
import { barcodeRouter } from './server/routes/barcode.ts';
import { settingsRouter } from './server/routes/settings.ts';
import { creatorRouter } from './server/routes/creator.ts';
import { buildFreshnessPdfBuffer } from './server/pdf.ts';

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = Number(process.env.PORT) || 3000;

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  // Auth routes with rate limiting
  const authLimiter = createRateLimiter(15 * 60_000, 40);
  app.post('/api/auth/register', authLimiter, registerHandler);
  app.post('/api/auth/login', authLimiter, loginHandler);
  app.post('/api/auth/google', authLimiter, googleLoginHandler);
  app.post('/api/auth/recover', authLimiter, recoverAccountHandler);
  app.post('/api/auth/logout', requireAuth, logoutHandler);
  app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
    const user = req.authUser!;
    res.json({ user, settings: getUserSettings(user.id) });
  });
  app.put('/api/auth/password', requireAuth, changePasswordHandler);
  app.put('/api/auth/recovery-settings', requireAuth, updateRecoverySettingsHandler);
  app.delete('/api/auth/account', requireAuth, deleteAccountHandler);

  // Domain API routes
  app.use('/api/products', inventoryRouter);
  app.use('/api/family', familyRouter);
  app.use('/api/shopping', shoppingRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/analytics', analyticsRouter);
  app.use('/api/ai', aiRouter);
  app.use('/api/barcode', barcodeRouter);
  app.use('/api/creator', creatorRouter);
  app.use('/api', settingsRouter);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'Freshness Pocket Keeper' });
  });

  app.get('/api/download-html', (_req, res) => {
    const htmlPath = path.resolve(process.cwd(), 'public', 'freshness-pocket-keeper.html');
    if (!fs.existsSync(htmlPath)) {
      res.status(404).json({ error: 'Standalone HTML file not found.' });
      return;
    }
    res.download(htmlPath, 'freshness-pocket-keeper.html');
  });

  app.get('/api/download-github-index', (_req, res) => {
    const htmlPath = path.resolve(process.cwd(), 'public', 'freshness-pocket-keeper.html');
    if (!fs.existsSync(htmlPath)) {
      res.status(404).json({ error: 'GitHub Pages index.html file not found.' });
      return;
    }
    res.download(htmlPath, 'index.html');
  });

  app.get('/api/download-pdf', (_req, res) => {
    const pdfBuffer = buildFreshnessPdfBuffer();
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="freshness-pocket-keeper.pdf"');
    res.send(pdfBuffer);
  });

  // Start background notification scheduler
  startNotificationScheduler();

  // Vite integration (dev) or static dist serving (prod)
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer },
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Freshness Pocket Keeper listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
