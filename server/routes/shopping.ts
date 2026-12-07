import crypto from 'node:crypto';
import { Router } from 'express';
import { db, nowIso } from '../db.ts';
import { requireAuth, type AuthRequest } from '../auth.ts';
import { logActivity, resolveInventoryAccess } from '../access.ts';
import { VALID_CATEGORIES, VALID_LOCATIONS } from './inventory.ts';

export const shoppingRouter = Router();
shoppingRouter.use(requireAuth);

function canAccessList(userId: string, listId: string) {
  const list = db
    .prepare(`SELECT * FROM shopping_lists WHERE id = ?`)
    .get(listId) as { id: string; owner_user_id: string; family_group_id: string | null; name: string } | undefined;
  if (!list) return null;

  if (list.owner_user_id === userId) {
    return { list, role: 'owner' as const };
  }
  if (list.family_group_id) {
    const member = db
      .prepare(`SELECT role FROM family_memberships WHERE family_group_id = ? AND user_id = ?`)
      .get(list.family_group_id, userId) as { role: 'owner' | 'manager' | 'viewer' } | undefined;
    if (member) {
      return { list, role: member.role };
    }
  }
  return null;
}

shoppingRouter.get('/lists', (req: AuthRequest, res) => {
  const user = req.authUser!;
  const lists = db
    .prepare(
      `SELECT DISTINCT sl.*, fg.name as family_group_name
       FROM shopping_lists sl
       LEFT JOIN family_groups fg ON fg.id = sl.family_group_id
       LEFT JOIN family_memberships fm ON fm.family_group_id = sl.family_group_id AND fm.user_id = ?
       WHERE sl.owner_user_id = ? OR fm.user_id = ?
       ORDER BY sl.created_at ASC`
    )
    .all(user.id, user.id, user.id) as Array<{
    id: string;
    owner_user_id: string;
    family_group_id: string | null;
    family_group_name: string | null;
    name: string;
    created_at: string;
  }>;

  const enriched = lists.map((l) => {
    const items = db
      .prepare(
        `SELECT si.*, u.full_name as added_by_name
         FROM shopping_items si
         JOIN users u ON u.id = si.added_by_user_id
         WHERE si.list_id = ?
         ORDER BY si.is_purchased ASC,
           CASE si.priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END,
           si.created_at DESC`
      )
      .all(l.id) as Array<Record<string, unknown>>;

    return {
      id: l.id,
      ownerUserId: l.owner_user_id,
      familyGroupId: l.family_group_id,
      familyGroupName: l.family_group_name,
      name: l.name,
      createdAt: l.created_at,
      items: items.map((it) => ({
        id: it.id,
        listId: it.list_id,
        addedByUserId: it.added_by_user_id,
        addedByName: it.added_by_name,
        name: it.name,
        category: it.category,
        quantity: it.quantity,
        unit: it.unit,
        priority: it.priority,
        estimatedPrice: it.estimated_price,
        storageLocation: it.storage_location,
        isPurchased: Boolean(it.is_purchased),
        convertedToProductId: it.converted_to_product_id,
        createdAt: it.created_at,
        updatedAt: it.updated_at,
      })),
    };
  });

  // Low-stock suggestions from user's active inventory
  const lowStock = db
    .prepare(
      `SELECT id, name, category, quantity, unit, storage_location
       FROM products
       WHERE user_id = ? AND status = 'active' AND quantity <= 1
       ORDER BY quantity ASC, name ASC`
    )
    .all(user.id) as Array<{
    id: string;
    name: string;
    category: string;
    quantity: number;
    unit: string;
    storage_location: string;
  }>;

  res.json({
    lists: enriched,
    lowStockSuggestions: lowStock.map((p) => ({
      productId: p.id,
      name: p.name,
      category: p.category,
      currentQuantity: p.quantity,
      unit: p.unit,
      storageLocation: p.storage_location,
    })),
  });
});

shoppingRouter.post('/lists/:listId/items', (req: AuthRequest, res) => {
  const user = req.authUser!;
  const access = canAccessList(user.id, req.params.listId);
  if (!access) {
    res.status(403).json({ error: 'You do not have access to this shopping list.' });
    return;
  }
  if (access.role === 'viewer') {
    res.status(403).json({ error: 'Viewers cannot add items to a shared shopping list.' });
    return;
  }

  const body = req.body ?? {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name || name.length > 120) {
    res.status(400).json({ error: 'Item name is required.' });
    return;
  }

  const quantity = Number(body.quantity ?? 1);
  if (Number.isNaN(quantity) || quantity <= 0) {
    res.status(400).json({ error: 'Quantity must be positive.' });
    return;
  }

  const category = VALID_CATEGORIES.includes(body.category) ? body.category : 'Other';
  const storageLocation = VALID_LOCATIONS.includes(body.storageLocation) ? body.storageLocation : 'Pantry';
  const priority = ['high', 'medium', 'low'].includes(body.priority) ? body.priority : 'medium';
  const unit = typeof body.unit === 'string' && body.unit.trim() ? body.unit.trim().slice(0, 20) : 'pcs';
  const estimatedPrice =
    body.estimatedPrice !== undefined && body.estimatedPrice !== null && body.estimatedPrice !== ''
      ? Number(body.estimatedPrice)
      : null;

  const id = crypto.randomUUID();
  const now = nowIso();

  db.prepare(
    `INSERT INTO shopping_items (
      id, list_id, added_by_user_id, name, category, quantity, unit, priority,
      estimated_price, storage_location, is_purchased, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
  ).run(id, access.list.id, user.id, name, category, quantity, unit, priority, estimatedPrice, storageLocation, now, now);

  res.status(201).json({
    item: {
      id,
      listId: access.list.id,
      addedByUserId: user.id,
      addedByName: user.fullName,
      name,
      category,
      quantity,
      unit,
      priority,
      estimatedPrice,
      storageLocation,
      isPurchased: false,
      convertedToProductId: null,
      createdAt: now,
      updatedAt: now,
    },
  });
});

interface RawShoppingItem {
  id: string;
  list_id: string;
  added_by_user_id: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  priority: string;
  estimated_price: number | null;
  storage_location: string;
  is_purchased: number;
  converted_to_product_id: string | null;
  created_at: string;
  updated_at: string;
}

shoppingRouter.put('/items/:itemId', (req: AuthRequest, res) => {
  const user = req.authUser!;
  const item = db.prepare(`SELECT * FROM shopping_items WHERE id = ?`).get(req.params.itemId) as
    | RawShoppingItem
    | undefined;
  if (!item) {
    res.status(404).json({ error: 'Shopping item not found.' });
    return;
  }
  const access = canAccessList(user.id, item.list_id);
  if (!access || access.role === 'viewer') {
    res.status(403).json({ error: 'You do not have permission to edit this item.' });
    return;
  }

  const body = req.body ?? {};
  const nextName = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : item.name;
  const nextQty = body.quantity !== undefined ? Number(body.quantity) : item.quantity;
  const nextPriority = ['high', 'medium', 'low'].includes(body.priority) ? String(body.priority) : item.priority;
  const nextCategory = VALID_CATEGORIES.includes(body.category) ? String(body.category) : item.category;
  const nextLocation = VALID_LOCATIONS.includes(body.storageLocation)
    ? String(body.storageLocation)
    : item.storage_location;
  const nextUnit = typeof body.unit === 'string' && body.unit.trim() ? body.unit.trim() : item.unit;
  const nextPurchased = body.isPurchased !== undefined ? (body.isPurchased ? 1 : 0) : item.is_purchased;
  const now = nowIso();

  db.prepare(
    `UPDATE shopping_items SET
      name = ?, category = ?, quantity = ?, unit = ?, priority = ?,
      storage_location = ?, is_purchased = ?, updated_at = ?
     WHERE id = ?`
  ).run(nextName, nextCategory, nextQty, nextUnit, nextPriority, nextLocation, nextPurchased, now, item.id);

  res.json({ success: true });
});

shoppingRouter.post('/items/:itemId/convert', (req: AuthRequest, res) => {
  const user = req.authUser!;
  const item = db.prepare(`SELECT * FROM shopping_items WHERE id = ?`).get(req.params.itemId) as
    | RawShoppingItem
    | undefined;
  if (!item) {
    res.status(404).json({ error: 'Shopping item not found.' });
    return;
  }

  const access = canAccessList(user.id, item.list_id);
  if (!access || access.role === 'viewer') {
    res.status(403).json({ error: 'Permission denied.' });
    return;
  }

  const targetOwnerId = access.list.owner_user_id;
  const invAccess = resolveInventoryAccess(user.id, targetOwnerId);
  if (!invAccess || invAccess.role === 'viewer') {
    res.status(403).json({ error: 'You cannot add products to this inventory.' });
    return;
  }

  const { expiryDate, purchasePrice, storageLocation } = req.body ?? {};
  const productId = crypto.randomUUID();
  const now = nowIso();
  const todayStr = now.slice(0, 10);

  db.prepare(
    `INSERT INTO products (
      id, user_id, name, category, quantity, unit, purchase_date, expiry_date,
      purchase_price, currency, storage_location, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`
  ).run(
    productId,
    targetOwnerId,
    item.name,
    item.category,
    item.quantity,
    item.unit,
    todayStr,
    typeof expiryDate === 'string' && expiryDate ? expiryDate : null,
    purchasePrice !== undefined && purchasePrice !== null && purchasePrice !== ''
      ? Number(purchasePrice)
      : item.estimated_price,
    invAccess.ownerSettings.currency,
    VALID_LOCATIONS.includes(storageLocation) ? String(storageLocation) : item.storage_location,
    now,
    now
  );

  db.prepare(
    `INSERT INTO product_history (id, product_id, user_id, action, details, created_at)
     VALUES (?, ?, ?, 'created', 'Converted from purchased shopping list item.', ?)`
  ).run(crypto.randomUUID(), productId, user.id, now);

  db.prepare(`UPDATE shopping_items SET is_purchased = 1, converted_to_product_id = ?, updated_at = ? WHERE id = ?`).run(
    productId,
    now,
    item.id
  );

  logActivity({
    ownerUserId: targetOwnerId,
    actorUserId: user.id,
    action: 'shopping_converted',
    entityType: 'product',
    entityId: productId,
    summary: `${user.fullName} moved purchased "${item.name}" into inventory.`,
    originTimezone: invAccess.ownerSettings.timezone,
  });

  res.status(201).json({ productId });
});

shoppingRouter.delete('/items/:itemId', (req: AuthRequest, res) => {
  const user = req.authUser!;
  const item = db.prepare(`SELECT * FROM shopping_items WHERE id = ?`).get(req.params.itemId) as
    | RawShoppingItem
    | undefined;
  if (!item) {
    res.status(404).json({ error: 'Shopping item not found.' });
    return;
  }
  const access = canAccessList(user.id, item.list_id);
  if (!access || access.role === 'viewer') {
    res.status(403).json({ error: 'Permission denied.' });
    return;
  }
  db.prepare(`DELETE FROM shopping_items WHERE id = ?`).run(item.id);
  res.json({ success: true });
});
