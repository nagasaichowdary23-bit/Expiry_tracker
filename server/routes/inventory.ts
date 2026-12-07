import crypto from 'node:crypto';
import { Router } from 'express';
import { db, nowIso } from '../db.ts';
import { requireAuth, type AuthRequest } from '../auth.ts';
import { logActivity, resolveInventoryAccess } from '../access.ts';
import { classifyExpiry, getTodayInTimezone } from '../expiry.ts';
import { isValidImageUrl } from '../security.ts';
import { evaluateNotificationsForUser } from '../scheduler.ts';

export const inventoryRouter = Router();
inventoryRouter.use(requireAuth);

export const VALID_CATEGORIES = [
  'Fruits',
  'Vegetables',
  'Dairy',
  'Meat and seafood',
  'Packaged food',
  'Beverages',
  'Medicines',
  'Cosmetics',
  'Personal care',
  'Household products',
  'Other',
];

export const VALID_LOCATIONS = [
  'Refrigerator',
  'Freezer',
  'Kitchen',
  'Pantry',
  'Medicine cabinet',
  'Bathroom',
  'Storage room',
  'Other',
];

interface RawProduct {
  id: string;
  user_id: string;
  name: string;
  brand: string | null;
  category: string;
  quantity: number;
  unit: string;
  barcode: string | null;
  image_url: string | null;
  manufacturing_date: string | null;
  purchase_date: string | null;
  expiry_date: string | null;
  purchase_price: number | null;
  currency: string;
  storage_location: string;
  description: string | null;
  notes: string | null;
  status: string;
  consumed_at: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

function formatProduct(row: RawProduct, timezone: string, includePrice: boolean, includeNotes: boolean) {
  const expiry = classifyExpiry(row.expiry_date, timezone);
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    brand: row.brand,
    category: row.category,
    quantity: row.quantity,
    unit: row.unit,
    barcode: row.barcode,
    imageUrl: row.image_url,
    manufacturingDate: row.manufacturing_date,
    purchaseDate: row.purchase_date,
    expiryDate: row.expiry_date,
    purchasePrice: includePrice ? row.purchase_price : null,
    currency: row.currency,
    storageLocation: row.storage_location,
    description: row.description,
    notes: includeNotes ? row.notes : null,
    status: row.status,
    consumedAt: row.consumed_at,
    deletedAt: row.deleted_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    expiry,
    isLowStock: row.status === 'active' && row.quantity <= 1 && row.quantity > 0,
  };
}

inventoryRouter.get('/', (req: AuthRequest, res) => {
  const user = req.authUser!;
  const targetOwnerId = typeof req.query.ownerId === 'string' && req.query.ownerId ? req.query.ownerId : user.id;
  const access = resolveInventoryAccess(user.id, targetOwnerId);

  if (!access) {
    res.status(403).json({ error: 'You do not have permission to view this inventory.' });
    return;
  }

  evaluateNotificationsForUser(access.ownerUserId);

  const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'active';
  const categoryFilter = typeof req.query.category === 'string' ? req.query.category : '';
  const locationFilter = typeof req.query.location === 'string' ? req.query.location : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'expiry_asc';

  const rows = db
    .prepare(`SELECT * FROM products WHERE user_id = ?`)
    .all(access.ownerUserId) as unknown as RawProduct[];

  const includePrice = access.role === 'owner' || access.ownerSettings.privacySharePrices;
  const includeNotes = access.role === 'owner' || access.ownerSettings.privacyShareNotes;

  let items = rows.map((r) => formatProduct(r, access.ownerSettings.timezone, includePrice, includeNotes));

  if (statusFilter !== 'all') {
    items = items.filter((item) => item.status === statusFilter);
  }
  if (categoryFilter) {
    items = items.filter((item) => item.category === categoryFilter);
  }
  if (locationFilter) {
    items = items.filter((item) => item.storageLocation === locationFilter);
  }
  if (search) {
    items = items.filter(
      (item) =>
        item.name.toLowerCase().includes(search) ||
        (item.brand && item.brand.toLowerCase().includes(search)) ||
        item.category.toLowerCase().includes(search) ||
        item.storageLocation.toLowerCase().includes(search) ||
        (item.barcode && item.barcode.includes(search))
    );
  }

  items.sort((a, b) => {
    if (sort === 'name_asc') return a.name.localeCompare(b.name);
    if (sort === 'newest') return b.createdAt.localeCompare(a.createdAt);
    if (sort === 'quantity_asc') return a.quantity - b.quantity;
    // expiry_asc default: expired & soonest first, missing at bottom
    const da = a.expiry.daysRemaining ?? 99999;
    const dbVal = b.expiry.daysRemaining ?? 99999;
    return da - dbVal;
  });

  res.json({
    owner: {
      id: access.ownerUserId,
      fullName: access.ownerName,
      accountId: access.ownerAccountId,
      timezone: access.ownerSettings.timezone,
      currency: access.ownerSettings.currency,
    },
    accessRole: access.role,
    items,
  });
});

inventoryRouter.get('/:id', (req: AuthRequest, res) => {
  const user = req.authUser!;
  const row = db.prepare(`SELECT * FROM products WHERE id = ?`).get(req.params.id) as RawProduct | undefined;
  if (!row) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }

  const access = resolveInventoryAccess(user.id, row.user_id);
  if (!access) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  const includePrice = access.role === 'owner' || access.ownerSettings.privacySharePrices;
  const includeNotes = access.role === 'owner' || access.ownerSettings.privacyShareNotes;

  const history = db
    .prepare(
      `SELECT ph.*, u.full_name as actor_name
       FROM product_history ph
       JOIN users u ON u.id = ph.user_id
       WHERE ph.product_id = ?
       ORDER BY ph.created_at DESC`
    )
    .all(row.id) as Array<{
    id: string;
    action: string;
    details: string;
    created_at: string;
    actor_name: string;
  }>;

  res.json({
    product: formatProduct(row, access.ownerSettings.timezone, includePrice, includeNotes),
    accessRole: access.role,
    history,
  });
});

inventoryRouter.post('/', (req: AuthRequest, res) => {
  const user = req.authUser!;
  const targetOwnerId = typeof req.body?.ownerId === 'string' && req.body.ownerId ? req.body.ownerId : user.id;
  const access = resolveInventoryAccess(user.id, targetOwnerId);

  if (!access || (access.role !== 'owner' && access.role !== 'manager')) {
    res.status(403).json({ error: 'You do not have permission to add products to this inventory.' });
    return;
  }

  const body = req.body ?? {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name || name.length > 120) {
    res.status(400).json({ error: 'Product name is required (max 120 characters).' });
    return;
  }

  const category = VALID_CATEGORIES.includes(body.category) ? body.category : 'Other';
  const storageLocation = VALID_LOCATIONS.includes(body.storageLocation) ? body.storageLocation : 'Pantry';
  const quantity = Number(body.quantity);
  if (Number.isNaN(quantity) || quantity < 0 || quantity > 100000) {
    res.status(400).json({ error: 'Quantity must be a valid non-negative number.' });
    return;
  }
  const unit = typeof body.unit === 'string' && body.unit.trim() ? body.unit.trim().slice(0, 24) : 'pcs';
  const imageUrl = typeof body.imageUrl === 'string' && body.imageUrl.trim() ? body.imageUrl.trim() : null;
  if (!isValidImageUrl(imageUrl)) {
    res.status(400).json({ error: 'Invalid image URL.' });
    return;
  }

  const purchasePrice =
    body.purchasePrice !== undefined && body.purchasePrice !== null && body.purchasePrice !== ''
      ? Number(body.purchasePrice)
      : null;
  if (purchasePrice !== null && (Number.isNaN(purchasePrice) || purchasePrice < 0)) {
    res.status(400).json({ error: 'Purchase price must be a non-negative number.' });
    return;
  }

  const id = crypto.randomUUID();
  const now = nowIso();
  const currency =
    typeof body.currency === 'string' && body.currency.trim()
      ? body.currency.trim().toUpperCase().slice(0, 6)
      : access.ownerSettings.currency;

  db.prepare(
    `INSERT INTO products (
      id, user_id, name, brand, category, quantity, unit, barcode, image_url,
      manufacturing_date, purchase_date, expiry_date, purchase_price, currency,
      storage_location, description, notes, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`
  ).run(
    id,
    access.ownerUserId,
    name,
    typeof body.brand === 'string' ? body.brand.trim().slice(0, 80) || null : null,
    category,
    quantity,
    unit,
    typeof body.barcode === 'string' ? body.barcode.trim().slice(0, 40) || null : null,
    imageUrl,
    typeof body.manufacturingDate === 'string' && body.manufacturingDate ? body.manufacturingDate : null,
    typeof body.purchaseDate === 'string' && body.purchaseDate ? body.purchaseDate : null,
    typeof body.expiryDate === 'string' && body.expiryDate ? body.expiryDate : null,
    purchasePrice,
    currency,
    storageLocation,
    typeof body.description === 'string' ? body.description.trim().slice(0, 500) || null : null,
    typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) || null : null,
    now,
    now
  );

  db.prepare(
    `INSERT INTO product_history (id, product_id, user_id, action, details, created_at)
     VALUES (?, ?, ?, 'created', ?, ?)`
  ).run(crypto.randomUUID(), id, user.id, `Added ${quantity} ${unit} of ${name} to ${storageLocation}.`, now);

  logActivity({
    ownerUserId: access.ownerUserId,
    actorUserId: user.id,
    action: 'product_added',
    entityType: 'product',
    entityId: id,
    summary: `${user.fullName} added ${name} (${quantity} ${unit}) to ${storageLocation}.`,
    originTimezone: access.ownerSettings.timezone,
  });

  evaluateNotificationsForUser(access.ownerUserId);

  const created = db.prepare(`SELECT * FROM products WHERE id = ?`).get(id) as unknown as RawProduct;
  res.status(201).json({
    product: formatProduct(created, access.ownerSettings.timezone, true, true),
  });
});

inventoryRouter.put('/:id', (req: AuthRequest, res) => {
  const user = req.authUser!;
  const existing = db.prepare(`SELECT * FROM products WHERE id = ?`).get(req.params.id) as RawProduct | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }

  const access = resolveInventoryAccess(user.id, existing.user_id);
  if (!access || (access.role !== 'owner' && access.role !== 'manager')) {
    res.status(403).json({ error: 'Only owners or managers can edit this product.' });
    return;
  }

  const body = req.body ?? {};
  const nextName = typeof body.name === 'string' ? body.name.trim() : existing.name;
  if (!nextName) {
    res.status(400).json({ error: 'Product name cannot be empty.' });
    return;
  }

  const nextQty = body.quantity !== undefined ? Number(body.quantity) : existing.quantity;
  if (Number.isNaN(nextQty) || nextQty < 0) {
    res.status(400).json({ error: 'Invalid quantity.' });
    return;
  }

  const nextImageUrl =
    body.imageUrl !== undefined
      ? typeof body.imageUrl === 'string' && body.imageUrl.trim()
        ? body.imageUrl.trim()
        : null
      : existing.image_url;
  if (!isValidImageUrl(nextImageUrl)) {
    res.status(400).json({ error: 'Invalid image URL.' });
    return;
  }

  const nextStatus =
    typeof body.status === 'string' && ['active', 'consumed', 'expired_discarded', 'archived'].includes(body.status)
      ? body.status
      : existing.status;

  const now = nowIso();
  const consumedAt = nextStatus === 'consumed' && existing.status !== 'consumed' ? now : existing.consumed_at;

  const nextPrice =
    body.purchasePrice !== undefined
      ? body.purchasePrice === null || body.purchasePrice === ''
        ? null
        : Number(body.purchasePrice)
      : existing.purchase_price;

  db.prepare(
    `UPDATE products SET
      name = ?, brand = ?, category = ?, quantity = ?, unit = ?, barcode = ?, image_url = ?,
      manufacturing_date = ?, purchase_date = ?, expiry_date = ?, purchase_price = ?,
      storage_location = ?, description = ?, notes = ?, status = ?, consumed_at = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    nextName,
    body.brand !== undefined ? (typeof body.brand === 'string' ? body.brand.trim() || null : null) : existing.brand,
    body.category && VALID_CATEGORIES.includes(body.category) ? body.category : existing.category,
    nextQty,
    typeof body.unit === 'string' && body.unit.trim() ? body.unit.trim().slice(0, 24) : existing.unit,
    body.barcode !== undefined ? (typeof body.barcode === 'string' ? body.barcode.trim() || null : null) : existing.barcode,
    nextImageUrl,
    body.manufacturingDate !== undefined ? body.manufacturingDate || null : existing.manufacturing_date,
    body.purchaseDate !== undefined ? body.purchaseDate || null : existing.purchase_date,
    body.expiryDate !== undefined ? body.expiryDate || null : existing.expiry_date,
    nextPrice,
    body.storageLocation && VALID_LOCATIONS.includes(body.storageLocation)
      ? body.storageLocation
      : existing.storage_location,
    body.description !== undefined
      ? typeof body.description === 'string'
        ? body.description.trim() || null
        : null
      : existing.description,
    body.notes !== undefined ? (typeof body.notes === 'string' ? body.notes.trim() || null : null) : existing.notes,
    nextStatus,
    consumedAt,
    now,
    existing.id
  );

  let actionType = 'updated';
  let details = `Updated details for ${nextName}.`;
  if (nextStatus === 'consumed' && existing.status !== 'consumed') {
    actionType = 'consumed';
    details = `Marked ${nextName} as used / consumed.`;
  } else if (nextStatus === 'expired_discarded' && existing.status !== 'expired_discarded') {
    actionType = 'expired_discarded';
    details = `Marked ${nextName} as expired / discarded.`;
  } else if (nextStatus === 'archived' && existing.status !== 'archived') {
    actionType = 'archived';
    details = `Archived ${nextName}.`;
  } else if (nextQty !== existing.quantity) {
    actionType = 'quantity_changed';
    details = `Changed quantity from ${existing.quantity} to ${nextQty} ${existing.unit}.`;
  }

  db.prepare(
    `INSERT INTO product_history (id, product_id, user_id, action, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(crypto.randomUUID(), existing.id, user.id, actionType, details, now);

  logActivity({
    ownerUserId: access.ownerUserId,
    actorUserId: user.id,
    action: `product_${actionType}`,
    entityType: 'product',
    entityId: existing.id,
    summary: `${user.fullName}: ${details}`,
    originTimezone: access.ownerSettings.timezone,
  });

  evaluateNotificationsForUser(access.ownerUserId);

  const updated = db.prepare(`SELECT * FROM products WHERE id = ?`).get(existing.id) as unknown as RawProduct;
  res.json({
    product: formatProduct(updated, access.ownerSettings.timezone, true, true),
  });
});

inventoryRouter.delete('/:id', (req: AuthRequest, res) => {
  const user = req.authUser!;
  const existing = db.prepare(`SELECT * FROM products WHERE id = ?`).get(req.params.id) as RawProduct | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }

  const access = resolveInventoryAccess(user.id, existing.user_id);
  if (!access || access.role !== 'owner') {
    res.status(403).json({ error: 'Only the inventory owner can delete products.' });
    return;
  }

  const permanent = req.query.permanent === 'true';
  const now = nowIso();

  if (permanent || existing.status === 'deleted') {
    db.prepare(`DELETE FROM products WHERE id = ?`).run(existing.id);
    logActivity({
      ownerUserId: access.ownerUserId,
      actorUserId: user.id,
      action: 'product_purged',
      entityType: 'product',
      entityId: existing.id,
      summary: `${user.fullName} permanently deleted ${existing.name}.`,
      originTimezone: access.ownerSettings.timezone,
    });
    res.json({ success: true, deletedPermanent: true });
    return;
  }

  db.prepare(`UPDATE products SET status = 'deleted', deleted_at = ?, updated_at = ? WHERE id = ?`).run(
    now,
    now,
    existing.id
  );
  db.prepare(
    `INSERT INTO product_history (id, product_id, user_id, action, details, created_at)
     VALUES (?, ?, ?, 'deleted', 'Moved to recently deleted items.', ?)`
  ).run(crypto.randomUUID(), existing.id, user.id, now);

  logActivity({
    ownerUserId: access.ownerUserId,
    actorUserId: user.id,
    action: 'product_deleted',
    entityType: 'product',
    entityId: existing.id,
    summary: `${user.fullName} moved ${existing.name} to recently deleted.`,
    originTimezone: access.ownerSettings.timezone,
  });

  res.json({ success: true, deletedPermanent: false });
});

inventoryRouter.post('/:id/restore', (req: AuthRequest, res) => {
  const user = req.authUser!;
  const existing = db.prepare(`SELECT * FROM products WHERE id = ?`).get(req.params.id) as RawProduct | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }

  const access = resolveInventoryAccess(user.id, existing.user_id);
  if (!access || access.role !== 'owner') {
    res.status(403).json({ error: 'Only the owner can restore products.' });
    return;
  }

  const now = nowIso();
  db.prepare(`UPDATE products SET status = 'active', deleted_at = NULL, updated_at = ? WHERE id = ?`).run(
    now,
    existing.id
  );
  db.prepare(
    `INSERT INTO product_history (id, product_id, user_id, action, details, created_at)
     VALUES (?, ?, ?, 'restored', 'Restored back to active inventory.', ?)`
  ).run(crypto.randomUUID(), existing.id, user.id, now);

  logActivity({
    ownerUserId: access.ownerUserId,
    actorUserId: user.id,
    action: 'product_restored',
    entityType: 'product',
    entityId: existing.id,
    summary: `${user.fullName} restored ${existing.name} to active inventory.`,
    originTimezone: access.ownerSettings.timezone,
  });

  const restored = db.prepare(`SELECT * FROM products WHERE id = ?`).get(existing.id) as unknown as RawProduct;
  res.json({
    product: formatProduct(restored, access.ownerSettings.timezone, true, true),
  });
});

inventoryRouter.post('/seed-sample', (req: AuthRequest, res) => {
  const user = req.authUser!;
  const access = resolveInventoryAccess(user.id, user.id);
  if (!access) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }

  const todayStr = getTodayInTimezone(access.ownerSettings.timezone);
  const addDays = (offset: number) => {
    const d = new Date(`${todayStr}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + offset);
    return d.toISOString().slice(0, 10);
  };

  const samples = [
    {
      name: 'Organic Whole Milk',
      brand: 'MeadowPure',
      category: 'Dairy',
      quantity: 1,
      unit: 'L',
      expiryDate: addDays(1),
      purchaseDate: addDays(-5),
      purchasePrice: 3.8,
      storageLocation: 'Refrigerator',
      notes: 'Use for morning coffee or oatmeal first.',
    },
    {
      name: 'Fresh Baby Spinach',
      brand: 'GreenHarvest',
      category: 'Vegetables',
      quantity: 250,
      unit: 'g',
      expiryDate: addDays(0),
      purchaseDate: addDays(-4),
      purchasePrice: 2.9,
      storageLocation: 'Refrigerator',
      notes: 'Expiring today — inspect leaves before cooking.',
    },
    {
      name: 'Avocados (Hass)',
      brand: 'Local Farm',
      category: 'Fruits',
      quantity: 3,
      unit: 'pcs',
      expiryDate: addDays(3),
      purchaseDate: addDays(-2),
      purchasePrice: 4.5,
      storageLocation: 'Kitchen',
      notes: 'Ripening on counter.',
    },
    {
      name: 'Vitamin D3 2000 IU',
      brand: 'CareWell',
      category: 'Medicines',
      quantity: 1,
      unit: 'bottle',
      expiryDate: addDays(45),
      purchaseDate: addDays(-30),
      purchasePrice: 14.0,
      storageLocation: 'Medicine cabinet',
      notes: 'Daily morning supplement.',
    },
    {
      name: 'Greek Plain Yogurt',
      brand: 'Fage',
      category: 'Dairy',
      quantity: 500,
      unit: 'g',
      expiryDate: addDays(6),
      purchaseDate: addDays(-3),
      purchasePrice: 4.2,
      storageLocation: 'Refrigerator',
      notes: null,
    },
    {
      name: 'Basmati Rice Reserve',
      brand: 'Royal Harvest',
      category: 'Packaged food',
      quantity: 2,
      unit: 'kg',
      expiryDate: addDays(180),
      purchaseDate: addDays(-14),
      purchasePrice: 9.5,
      storageLocation: 'Pantry',
      notes: 'Stored in airtight glass jar.',
    },
  ];

  const now = nowIso();
  const insertProd = db.prepare(
    `INSERT INTO products (
      id, user_id, name, brand, category, quantity, unit, purchase_date, expiry_date,
      purchase_price, currency, storage_location, notes, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`
  );
  const insertHist = db.prepare(
    `INSERT INTO product_history (id, product_id, user_id, action, details, created_at)
     VALUES (?, ?, ?, 'created', ?, ?)`
  );

  for (const s of samples) {
    const id = crypto.randomUUID();
    insertProd.run(
      id,
      user.id,
      s.name,
      s.brand,
      s.category,
      s.quantity,
      s.unit,
      s.purchaseDate,
      s.expiryDate,
      s.purchasePrice,
      access.ownerSettings.currency,
      s.storageLocation,
      s.notes,
      now,
      now
    );
    insertHist.run(crypto.randomUUID(), id, user.id, `Added starter item ${s.name}.`, now);
  }

  logActivity({
    ownerUserId: user.id,
    actorUserId: user.id,
    action: 'sample_populated',
    entityType: 'inventory',
    summary: `${user.fullName} added ${samples.length} starter household items.`,
    originTimezone: access.ownerSettings.timezone,
  });

  evaluateNotificationsForUser(user.id);
  res.status(201).json({ count: samples.length });
});
