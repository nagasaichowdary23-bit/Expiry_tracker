import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const dataDir = path.resolve(process.cwd(), 'data');
export const uploadsDir = path.join(dataDir, 'uploads');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'freshness.db');
export const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    recovery_code_hash TEXT NOT NULL,
    recovery_email TEXT,
    avatar_url TEXT,
    google_uid TEXT,
    email TEXT,
    auth_provider TEXT NOT NULL DEFAULT 'password',
    is_creator INTEGER NOT NULL DEFAULT 0,
    joined_via_link_code TEXT,
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    locked_until TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_users_account_id ON users(account_id);

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    user_agent TEXT,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);

  CREATE TABLE IF NOT EXISTS user_settings (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    theme TEXT NOT NULL DEFAULT 'light',
    language TEXT NOT NULL DEFAULT 'en',
    currency TEXT NOT NULL DEFAULT 'USD',
    timezone TEXT NOT NULL DEFAULT 'UTC',
    date_format TEXT NOT NULL DEFAULT 'YYYY-MM-DD',
    remind_days TEXT NOT NULL DEFAULT '[7,3,1,0]',
    in_app_notifications INTEGER NOT NULL DEFAULT 1,
    browser_push_enabled INTEGER NOT NULL DEFAULT 0,
    email_notifications_enabled INTEGER NOT NULL DEFAULT 0,
    family_alert_sharing INTEGER NOT NULL DEFAULT 1,
    privacy_share_prices INTEGER NOT NULL DEFAULT 0,
    privacy_share_notes INTEGER NOT NULL DEFAULT 1,
    onboarding_completed INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    brand TEXT,
    category TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 1,
    unit TEXT NOT NULL DEFAULT 'pcs',
    barcode TEXT,
    image_url TEXT,
    manufacturing_date TEXT,
    purchase_date TEXT,
    expiry_date TEXT,
    purchase_price REAL,
    currency TEXT NOT NULL DEFAULT 'USD',
    storage_location TEXT NOT NULL DEFAULT 'Pantry',
    description TEXT,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    consumed_at TEXT,
    deleted_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_products_user_status ON products(user_id, status);
  CREATE INDEX IF NOT EXISTS idx_products_expiry ON products(expiry_date);

  CREATE TABLE IF NOT EXISTS product_history (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    action TEXT NOT NULL,
    details TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_product_history_product ON product_history(product_id);

  CREATE TABLE IF NOT EXISTS family_groups (
    id TEXT PRIMARY KEY,
    owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    group_type TEXT NOT NULL DEFAULT 'family',
    description TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS family_memberships (
    id TEXT PRIMARY KEY,
    family_group_id TEXT NOT NULL REFERENCES family_groups(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'viewer',
    relationship_label TEXT,
    is_parent_monitored INTEGER NOT NULL DEFAULT 0,
    joined_at TEXT NOT NULL,
    UNIQUE(family_group_id, user_id)
  );

  CREATE INDEX IF NOT EXISTS idx_family_memberships_user ON family_memberships(user_id);

  CREATE TABLE IF NOT EXISTS family_invitations (
    id TEXT PRIMARY KEY,
    family_group_id TEXT NOT NULL REFERENCES family_groups(id) ON DELETE CASCADE,
    invited_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    invite_code TEXT NOT NULL UNIQUE,
    invite_token TEXT NOT NULL UNIQUE,
    default_role TEXT NOT NULL DEFAULT 'viewer',
    relationship_label TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    dedupe_key TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    UNIQUE(user_id, dedupe_key)
  );

  CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, is_read);

  CREATE TABLE IF NOT EXISTS shopping_lists (
    id TEXT PRIMARY KEY,
    owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    family_group_id TEXT REFERENCES family_groups(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS shopping_items (
    id TEXT PRIMARY KEY,
    list_id TEXT NOT NULL REFERENCES shopping_lists(id) ON DELETE CASCADE,
    added_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Other',
    quantity REAL NOT NULL DEFAULT 1,
    unit TEXT NOT NULL DEFAULT 'pcs',
    priority TEXT NOT NULL DEFAULT 'medium',
    estimated_price REAL,
    storage_location TEXT NOT NULL DEFAULT 'Pantry',
    is_purchased INTEGER NOT NULL DEFAULT 0,
    converted_to_product_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS activity_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    actor_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT,
    summary TEXT NOT NULL,
    origin_timezone TEXT NOT NULL DEFAULT 'UTC',
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_activity_user ON activity_logs(user_id, created_at);

  CREATE TABLE IF NOT EXISTS ai_conversations (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_ai_user ON ai_conversations(user_id, created_at);

  CREATE TABLE IF NOT EXISTS feedback_messages (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    contact TEXT,
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'contact',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS creator_links (
    id TEXT PRIMARY KEY,
    creator_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code TEXT NOT NULL UNIQUE,
    label TEXT,
    uses_count INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_creator_links_code ON creator_links(code);
`);

// Safe migrations for existing SQLite databases
const userColumns = db.prepare(`PRAGMA table_info(users)`).all() as Array<{ name: string }>;
if (!userColumns.some((col) => col.name === 'is_creator')) {
  db.exec(`ALTER TABLE users ADD COLUMN is_creator INTEGER NOT NULL DEFAULT 0`);
}
if (!userColumns.some((col) => col.name === 'joined_via_link_code')) {
  db.exec(`ALTER TABLE users ADD COLUMN joined_via_link_code TEXT`);
}
if (!userColumns.some((col) => col.name === 'google_uid')) {
  db.exec(`ALTER TABLE users ADD COLUMN google_uid TEXT`);
}
if (!userColumns.some((col) => col.name === 'email')) {
  db.exec(`ALTER TABLE users ADD COLUMN email TEXT`);
}
if (!userColumns.some((col) => col.name === 'auth_provider')) {
  db.exec(`ALTER TABLE users ADD COLUMN auth_provider TEXT NOT NULL DEFAULT 'password'`);
}
db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_uid ON users(google_uid) WHERE google_uid IS NOT NULL;`);

export function nowIso(): string {
  return new Date().toISOString();
}
