import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response, NextFunction } from 'express';
import { getApp, getApps, initializeApp, type App as FirebaseAdminApp } from 'firebase-admin/app';
import { getAuth as getFirebaseAdminAuth } from 'firebase-admin/auth';
import { db, nowIso } from './db.ts';
import {
  generateAccountIdCandidate,
  generateRecoveryCode,
  generateSessionToken,
  hashSecret,
  sha256,
  verifySecret,
} from './security.ts';
import { isValidTimezone } from './expiry.ts';

function getFirebaseProjectId(): string | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as { projectId?: string };
    if (!raw.projectId || raw.projectId === 'remixed-project-id') return null;
    return raw.projectId;
  } catch {
    return null;
  }
}

function getFirebaseAdminApp(): FirebaseAdminApp | null {
  const projectId = getFirebaseProjectId();
  if (!projectId) return null;
  if (getApps().length > 0) return getApp();
  return initializeApp({ projectId });
}

export interface AuthenticatedUser {
  id: string;
  accountId: string;
  fullName: string;
  email: string | null;
  recoveryEmail: string | null;
  avatarUrl: string | null;
  authProvider: 'password' | 'google';
  isCreator: boolean;
  createdAt: string;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
  sessionTokenHash?: string;
}

const SESSION_DAYS = 7;

function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    result[key] = decodeURIComponent(val);
  }
  return result;
}

function setSessionCookie(req: Request, res: Response, token: string, expiresAt: Date): void {
  const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
  if (isSecure) {
    res.cookie('fpk_session', token, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      partitioned: true,
      expires: expiresAt,
      path: '/',
    });
  } else {
    res.cookie('fpk_session', token, {
      httpOnly: true,
      sameSite: 'lax',
      expires: expiresAt,
      path: '/',
    });
  }
}

export function clearSessionCookie(req: Request, res: Response): void {
  const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.clearCookie('fpk_session', {
    httpOnly: true,
    secure: isSecure,
    sameSite: isSecure ? 'none' : 'lax',
    path: '/',
  });
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  let rawToken: string | undefined;
  let fromCookie = false;

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    rawToken = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookieHeader(req.headers.cookie);
    if (cookies.fpk_session) {
      rawToken = cookies.fpk_session;
      fromCookie = true;
    }
  }

  if (!rawToken) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  // CSRF defense when cookie-authenticated on state-changing routes
  if (fromCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const origin = req.headers.origin;
    const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
    const customHdr = req.headers['x-requested-with'];
    if (!customHdr && origin && host) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== host) {
          res.status(403).json({ error: 'Cross-origin request rejected.' });
          return;
        }
      } catch {
        res.status(403).json({ error: 'Invalid request origin.' });
        return;
      }
    }
  }

  const tokenHash = sha256(rawToken);
  const row = db
    .prepare(
      `SELECT s.token_hash, s.expires_at, u.id, u.account_id, u.full_name, u.email, u.recovery_email, u.avatar_url, u.auth_provider, u.is_creator, u.created_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as
    | {
        token_hash: string;
        expires_at: string;
        id: string;
        account_id: string;
        full_name: string;
        email: string | null;
        recovery_email: string | null;
        avatar_url: string | null;
        auth_provider: string | null;
        is_creator: number;
        created_at: string;
      }
    | undefined;

  if (!row) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }

  req.authUser = {
    id: row.id,
    accountId: row.account_id,
    fullName: row.full_name,
    email: row.email ?? null,
    recoveryEmail: row.recovery_email,
    avatarUrl: row.avatar_url,
    authProvider: row.auth_provider === 'google' ? 'google' : 'password',
    isCreator: Boolean(row.is_creator),
    createdAt: row.created_at,
  };
  req.sessionTokenHash = row.token_hash;
  next();
}

export function getUserSettings(userId: string) {
  const row = db.prepare(`SELECT * FROM user_settings WHERE user_id = ?`).get(userId) as
    | Record<string, unknown>
    | undefined;
  if (!row) return null;
  let remindDays = [7, 3, 1, 0];
  try {
    const parsed = JSON.parse(String(row.remind_days || '[7,3,1,0]'));
    if (Array.isArray(parsed)) remindDays = parsed;
  } catch {
    // default
  }
  return {
    theme: row.theme as 'light' | 'dark',
    language: row.language as string,
    currency: row.currency as string,
    timezone: row.timezone as string,
    dateFormat: row.date_format as string,
    remindDays,
    inAppNotifications: Boolean(row.in_app_notifications),
    browserPushEnabled: Boolean(row.browser_push_enabled),
    emailNotificationsEnabled: Boolean(row.email_notifications_enabled),
    familyAlertSharing: Boolean(row.family_alert_sharing),
    privacySharePrices: Boolean(row.privacy_share_prices),
    privacyShareNotes: Boolean(row.privacy_share_notes),
    onboardingCompleted: Boolean(row.onboarding_completed),
  };
}

export function registerHandler(req: Request, res: Response): void {
  const { fullName, password, confirmPassword, timezone, currency, language, joinRef } = req.body ?? {};
  const cleanName = typeof fullName === 'string' ? fullName.trim() : '';

  if (cleanName.length < 2 || cleanName.length > 80) {
    res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
    res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Password and confirm password do not match.' });
    return;
  }

  let accountId = generateAccountIdCandidate();
  for (let i = 0; i < 10; i++) {
    const existing = db.prepare(`SELECT id FROM users WHERE account_id = ?`).get(accountId);
    if (!existing) break;
    accountId = generateAccountIdCandidate();
  }

  const userId = crypto.randomUUID();
  const recoveryCode = generateRecoveryCode();
  const passwordHash = hashSecret(password);
  const recoveryCodeHash = hashSecret(recoveryCode);
  const now = nowIso();

  const safeTz = typeof timezone === 'string' && isValidTimezone(timezone) ? timezone : 'UTC';
  const safeCurrency =
    typeof currency === 'string' && ['USD', 'INR', 'GBP', 'CAD', 'AUD', 'EUR'].includes(currency)
      ? currency
      : 'USD';
  const safeLang =
    typeof language === 'string' && ['en', 'hi', 'es', 'fr'].includes(language) ? language : 'en';

  const cleanJoinRef = typeof joinRef === 'string' ? joinRef.trim().toUpperCase() : '';
  let matchedLink: { id: string; code: string } | undefined;
  if (cleanJoinRef) {
    matchedLink = db
      .prepare(`SELECT id, code FROM creator_links WHERE UPPER(code) = ? AND is_active = 1`)
      .get(cleanJoinRef) as { id: string; code: string } | undefined;
  }

  const creatorRow = db.prepare(`SELECT COUNT(*) as cnt FROM users WHERE is_creator = 1`).get() as { cnt: number };
  const totalUsersRow = db.prepare(`SELECT COUNT(*) as cnt FROM users`).get() as { cnt: number };
  const envPasscodeSet = Boolean(process.env.CREATOR_PASSCODE && process.env.CREATOR_PASSCODE.trim().length > 0);
  const isCreatorInt =
    creatorRow.cnt === 0 && totalUsersRow.cnt === 0 && !cleanJoinRef && !envPasscodeSet ? 1 : 0;

  db.prepare(
    `INSERT INTO users (id, account_id, full_name, password_hash, recovery_code_hash, is_creator, joined_via_link_code, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    userId,
    accountId,
    cleanName,
    passwordHash,
    recoveryCodeHash,
    isCreatorInt,
    matchedLink ? matchedLink.code : null,
    now,
    now
  );

  if (matchedLink) {
    db.prepare(`UPDATE creator_links SET uses_count = uses_count + 1 WHERE id = ?`).run(matchedLink.id);
  }

  db.prepare(
    `INSERT INTO user_settings (user_id, timezone, currency, language)
     VALUES (?, ?, ?, ?)`
  ).run(userId, safeTz, safeCurrency, safeLang);

  db.prepare(
    `INSERT INTO shopping_lists (id, owner_user_id, name, created_at)
     VALUES (?, ?, ?, ?)`
  ).run(crypto.randomUUID(), userId, 'Household Shopping List', now);

  db.prepare(
    `INSERT INTO activity_logs (id, user_id, actor_user_id, action, entity_type, entity_id, summary, origin_timezone, created_at)
     VALUES (?, ?, ?, 'account_created', 'user', ?, ?, ?, ?)`
  ).run(crypto.randomUUID(), userId, userId, userId, `Created Freshness Pocket Keeper account (${accountId}).`, safeTz, now);

  const sessionToken = generateSessionToken();
  const tokenHash = sha256(sessionToken);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);

  db.prepare(
    `INSERT INTO sessions (token_hash, user_id, expires_at, user_agent, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(tokenHash, userId, expiresAt.toISOString(), String(req.headers['user-agent'] || ''), now);

  setSessionCookie(req, res, sessionToken, expiresAt);

  res.status(201).json({
    accountId,
    recoveryCode,
    sessionToken,
    user: {
      id: userId,
      accountId,
      fullName: cleanName,
      email: null,
      recoveryEmail: null,
      avatarUrl: null,
      authProvider: 'password',
      isCreator: Boolean(isCreatorInt),
      createdAt: now,
    },
    settings: getUserSettings(userId),
  });
}

export function loginHandler(req: Request, res: Response): void {
  const { accountId, password } = req.body ?? {};
  const cleanId = typeof accountId === 'string' ? accountId.trim().toUpperCase() : '';

  if (!cleanId || typeof password !== 'string' || !password) {
    res.status(400).json({ error: 'Account ID and password are required.' });
    return;
  }

  const user = db
    .prepare(`SELECT * FROM users WHERE UPPER(account_id) = ?`)
    .get(cleanId) as
    | {
        id: string;
        account_id: string;
        full_name: string;
        password_hash: string;
        email: string | null;
        recovery_email: string | null;
        avatar_url: string | null;
        auth_provider: string | null;
        is_creator: number;
        failed_attempts: number;
        locked_until: string | null;
        created_at: string;
      }
    | undefined;

  if (!user) {
    res.status(401).json({ error: 'Invalid Account ID or password.' });
    return;
  }

  if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
    const mins = Math.ceil((new Date(user.locked_until).getTime() - Date.now()) / 60000);
    res.status(429).json({
      error: `Account temporarily locked after repeated failed attempts. Try again in ${mins} minute(s) or use Account Recovery.`,
    });
    return;
  }

  if (!verifySecret(password, user.password_hash)) {
    const nextAttempts = (user.failed_attempts || 0) + 1;
    const lockedUntil = nextAttempts >= 5 ? new Date(Date.now() + 10 * 60_000).toISOString() : null;
    db.prepare(`UPDATE users SET failed_attempts = ?, locked_until = ?, updated_at = ? WHERE id = ?`).run(
      nextAttempts,
      lockedUntil,
      nowIso(),
      user.id
    );
    const remaining = Math.max(0, 5 - nextAttempts);
    res.status(401).json({
      error:
        remaining > 0
          ? `Invalid Account ID or password. ${remaining} attempt(s) remaining before temporary lock.`
          : 'Too many failed attempts. Account locked for 10 minutes.',
    });
    return;
  }

  db.prepare(`UPDATE users SET failed_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = ?`).run(
    nowIso(),
    user.id
  );

  const sessionToken = generateSessionToken();
  const tokenHash = sha256(sessionToken);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  const now = nowIso();

  db.prepare(
    `INSERT INTO sessions (token_hash, user_id, expires_at, user_agent, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(tokenHash, user.id, expiresAt.toISOString(), String(req.headers['user-agent'] || ''), now);

  setSessionCookie(req, res, sessionToken, expiresAt);

  res.json({
    sessionToken,
    user: {
      id: user.id,
      accountId: user.account_id,
      fullName: user.full_name,
      email: user.email ?? null,
      recoveryEmail: user.recovery_email,
      avatarUrl: user.avatar_url,
      authProvider: user.auth_provider === 'google' ? 'google' : 'password',
      isCreator: Boolean(user.is_creator),
      createdAt: user.created_at,
    },
    settings: getUserSettings(user.id),
  });
}

export async function googleLoginHandler(req: Request, res: Response): Promise<void> {
  const { idToken, timezone, currency, language, joinRef } = req.body ?? {};
  if (typeof idToken !== 'string' || !idToken.trim()) {
    res.status(400).json({ error: 'Google ID token is required.' });
    return;
  }

  const adminApp = getFirebaseAdminApp();
  if (!adminApp) {
    res.status(503).json({ error: 'Google Sign-In is not configured on this server.' });
    return;
  }

  let decoded: {
    uid: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  };
  try {
    decoded = await getFirebaseAdminAuth(adminApp).verifyIdToken(idToken.trim());
  } catch (err) {
    console.error('Firebase ID token verification failed:', err);
    res.status(401).json({ error: 'Google authentication could not be verified. Please try again.' });
    return;
  }

  if (!decoded.uid) {
    res.status(401).json({ error: 'Invalid Google credential.' });
    return;
  }
  if (decoded.email && decoded.email_verified === false) {
    res.status(401).json({ error: 'Please use a verified Google email address.' });
    return;
  }

  const now = nowIso();
  const cleanEmail = decoded.email ? decoded.email.trim().toLowerCase() : null;
  const fallbackName = cleanEmail ? cleanEmail.split('@')[0] : 'Freshness Member';
  const cleanName = (decoded.name?.trim() || fallbackName).slice(0, 80);
  const avatar = decoded.picture || null;

  let existing = db
    .prepare(`SELECT * FROM users WHERE google_uid = ?`)
    .get(decoded.uid) as
    | {
        id: string;
        account_id: string;
        full_name: string;
        email: string | null;
        recovery_email: string | null;
        avatar_url: string | null;
        auth_provider: string | null;
        is_creator: number;
        created_at: string;
      }
    | undefined;

  let isNewUser = false;

  if (!existing) {
    isNewUser = true;
    let accountId = generateAccountIdCandidate();
    for (let i = 0; i < 10; i++) {
      const taken = db.prepare(`SELECT id FROM users WHERE account_id = ?`).get(accountId);
      if (!taken) break;
      accountId = generateAccountIdCandidate();
    }

    const userId = crypto.randomUUID();
    const randomInternalSecret = crypto.randomBytes(32).toString('hex');
    const recoveryCode = generateRecoveryCode();
    const passwordHash = hashSecret(randomInternalSecret);
    const recoveryCodeHash = hashSecret(recoveryCode);

    const safeTz = typeof timezone === 'string' && isValidTimezone(timezone) ? timezone : 'UTC';
    const safeCurrency =
      typeof currency === 'string' && ['USD', 'INR', 'GBP', 'CAD', 'AUD', 'EUR'].includes(currency)
        ? currency
        : 'USD';
    const safeLang =
      typeof language === 'string' && ['en', 'hi', 'es', 'fr'].includes(language) ? language : 'en';

    const cleanJoinRef = typeof joinRef === 'string' ? joinRef.trim().toUpperCase() : '';
    let matchedLink: { id: string; code: string } | undefined;
    if (cleanJoinRef) {
      matchedLink = db
        .prepare(`SELECT id, code FROM creator_links WHERE UPPER(code) = ? AND is_active = 1`)
        .get(cleanJoinRef) as { id: string; code: string } | undefined;
    }

    const creatorRow = db.prepare(`SELECT COUNT(*) as cnt FROM users WHERE is_creator = 1`).get() as { cnt: number };
    const totalUsersRow = db.prepare(`SELECT COUNT(*) as cnt FROM users`).get() as { cnt: number };
    const envPasscodeSet = Boolean(process.env.CREATOR_PASSCODE && process.env.CREATOR_PASSCODE.trim().length > 0);
    const isCreatorInt =
      creatorRow.cnt === 0 && totalUsersRow.cnt === 0 && !cleanJoinRef && !envPasscodeSet ? 1 : 0;

    db.prepare(
      `INSERT INTO users (id, account_id, full_name, password_hash, recovery_code_hash, recovery_email, avatar_url, google_uid, email, auth_provider, is_creator, joined_via_link_code, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'google', ?, ?, ?, ?)`
    ).run(
      userId,
      accountId,
      cleanName,
      passwordHash,
      recoveryCodeHash,
      cleanEmail,
      avatar,
      decoded.uid,
      cleanEmail,
      isCreatorInt,
      matchedLink ? matchedLink.code : null,
      now,
      now
    );

    if (matchedLink) {
      db.prepare(`UPDATE creator_links SET uses_count = uses_count + 1 WHERE id = ?`).run(matchedLink.id);
    }

    db.prepare(
      `INSERT INTO user_settings (user_id, timezone, currency, language)
       VALUES (?, ?, ?, ?)`
    ).run(userId, safeTz, safeCurrency, safeLang);

    db.prepare(
      `INSERT INTO shopping_lists (id, owner_user_id, name, created_at)
       VALUES (?, ?, ?, ?)`
    ).run(crypto.randomUUID(), userId, 'Household Shopping List', now);

    db.prepare(
      `INSERT INTO activity_logs (id, user_id, actor_user_id, action, entity_type, entity_id, summary, origin_timezone, created_at)
       VALUES (?, ?, ?, 'account_created', 'user', ?, ?, ?, ?)`
    ).run(
      crypto.randomUUID(),
      userId,
      userId,
      userId,
      `Created Freshness Pocket Keeper account via Google (${accountId}).`,
      safeTz,
      now
    );

    existing = {
      id: userId,
      account_id: accountId,
      full_name: cleanName,
      email: cleanEmail,
      recovery_email: cleanEmail,
      avatar_url: avatar,
      auth_provider: 'google',
      is_creator: isCreatorInt,
      created_at: now,
    };
  } else {
    db.prepare(
      `UPDATE users SET email = COALESCE(?, email), avatar_url = COALESCE(?, avatar_url), updated_at = ? WHERE id = ?`
    ).run(cleanEmail, avatar, now, existing.id);
  }

  const sessionToken = generateSessionToken();
  const tokenHash = sha256(sessionToken);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);

  db.prepare(
    `INSERT INTO sessions (token_hash, user_id, expires_at, user_agent, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(tokenHash, existing.id, expiresAt.toISOString(), String(req.headers['user-agent'] || ''), now);

  setSessionCookie(req, res, sessionToken, expiresAt);

  res.json({
    sessionToken,
    isNewUser,
    user: {
      id: existing.id,
      accountId: existing.account_id,
      fullName: existing.full_name,
      email: existing.email ?? cleanEmail,
      recoveryEmail: existing.recovery_email,
      avatarUrl: existing.avatar_url ?? avatar,
      authProvider: 'google',
      isCreator: Boolean(existing.is_creator),
      createdAt: existing.created_at,
    },
    settings: getUserSettings(existing.id),
  });
}

export function logoutHandler(req: AuthRequest, res: Response): void {
  if (req.sessionTokenHash) {
    db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(req.sessionTokenHash);
  }
  clearSessionCookie(req, res);
  res.json({ success: true });
}

export function recoverAccountHandler(req: Request, res: Response): void {
  const { accountId, recoveryCode, recoveryEmail, newPassword, confirmPassword } = req.body ?? {};
  const cleanId = typeof accountId === 'string' ? accountId.trim().toUpperCase() : '';
  const cleanCode = typeof recoveryCode === 'string' ? recoveryCode.trim().toUpperCase() : '';

  if (!cleanId || !cleanCode) {
    res.status(400).json({ error: 'Account ID and Recovery Code are required.' });
    return;
  }
  if (typeof newPassword !== 'string' || newPassword.length < 6 || newPassword.length > 128) {
    res.status(400).json({ error: 'New password must be between 6 and 128 characters.' });
    return;
  }
  if (newPassword !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }

  const user = db
    .prepare(`SELECT id, recovery_code_hash, recovery_email FROM users WHERE UPPER(account_id) = ?`)
    .get(cleanId) as
    | { id: string; recovery_code_hash: string; recovery_email: string | null }
    | undefined;

  if (!user || !verifySecret(cleanCode, user.recovery_code_hash)) {
    res.status(401).json({ error: 'Account ID or Recovery Code is invalid.' });
    return;
  }

  if (user.recovery_email && typeof recoveryEmail === 'string' && recoveryEmail.trim()) {
    if (user.recovery_email.toLowerCase() !== recoveryEmail.trim().toLowerCase()) {
      res.status(401).json({ error: 'Configured recovery email does not match.' });
      return;
    }
  }

  const newRecoveryCode = generateRecoveryCode();
  const newPasswordHash = hashSecret(newPassword);
  const newRecoveryHash = hashSecret(newRecoveryCode);
  const now = nowIso();

  db.prepare(
    `UPDATE users SET password_hash = ?, recovery_code_hash = ?, failed_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = ?`
  ).run(newPasswordHash, newRecoveryHash, now, user.id);

  // Invalidate existing sessions after password reset
  db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(user.id);

  res.json({
    success: true,
    newRecoveryCode,
    message: 'Password reset successfully. Please save your new Recovery Code and sign in.',
  });
}

export function changePasswordHandler(req: AuthRequest, res: Response): void {
  if (!req.authUser) return;
  const { currentPassword, newPassword, confirmPassword } = req.body ?? {};
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
    res.status(400).json({ error: 'Current and new passwords are required.' });
    return;
  }
  if (newPassword.length < 6 || newPassword.length > 128) {
    res.status(400).json({ error: 'New password must be between 6 and 128 characters.' });
    return;
  }
  if (newPassword !== confirmPassword) {
    res.status(400).json({ error: 'New password and confirmation do not match.' });
    return;
  }

  const row = db.prepare(`SELECT password_hash FROM users WHERE id = ?`).get(req.authUser.id) as {
    password_hash: string;
  };
  if (!verifySecret(currentPassword, row.password_hash)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }

  db.prepare(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`).run(
    hashSecret(newPassword),
    nowIso(),
    req.authUser.id
  );
  res.json({ success: true });
}

export function updateRecoverySettingsHandler(req: AuthRequest, res: Response): void {
  if (!req.authUser) return;
  const { recoveryEmail, regenerateRecoveryCode } = req.body ?? {};
  let cleanEmail: string | null = null;
  if (typeof recoveryEmail === 'string' && recoveryEmail.trim()) {
    const trimmed = recoveryEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      res.status(400).json({ error: 'Please enter a valid email address or leave blank.' });
      return;
    }
    cleanEmail = trimmed;
  }

  let newRecoveryCode: string | null = null;
  if (regenerateRecoveryCode) {
    newRecoveryCode = generateRecoveryCode();
    db.prepare(`UPDATE users SET recovery_email = ?, recovery_code_hash = ?, updated_at = ? WHERE id = ?`).run(
      cleanEmail,
      hashSecret(newRecoveryCode),
      nowIso(),
      req.authUser.id
    );
  } else {
    db.prepare(`UPDATE users SET recovery_email = ?, updated_at = ? WHERE id = ?`).run(
      cleanEmail,
      nowIso(),
      req.authUser.id
    );
  }

  res.json({
    recoveryEmail: cleanEmail,
    newRecoveryCode,
  });
}

export function deleteAccountHandler(req: AuthRequest, res: Response): void {
  if (!req.authUser) return;
  const { password } = req.body ?? {};
  if (typeof password !== 'string' || !password.trim()) {
    res.status(400).json({ error: 'Please confirm deletion before continuing.' });
    return;
  }
  const row = db
    .prepare(`SELECT password_hash, auth_provider FROM users WHERE id = ?`)
    .get(req.authUser.id) as {
    password_hash: string;
    auth_provider: string | null;
  };
  const isGoogle = row.auth_provider === 'google';
  const confirmedByAccountId = isGoogle && password.trim().toUpperCase() === req.authUser.accountId;
  if (!confirmedByAccountId && !verifySecret(password, row.password_hash)) {
    res.status(401).json({
      error: isGoogle
        ? `Enter your Account ID (${req.authUser.accountId}) to confirm account deletion.`
        : 'Incorrect password.',
    });
    return;
  }

  db.prepare(`DELETE FROM users WHERE id = ?`).run(req.authUser.id);
  clearSessionCookie(req, res);
  res.json({ success: true });
}
