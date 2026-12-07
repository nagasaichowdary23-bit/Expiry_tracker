import { Router } from 'express';
import { db } from '../db.ts';
import { requireAuth, type AuthRequest } from '../auth.ts';
import { resolveInventoryAccess } from '../access.ts';
import { classifyExpiry } from '../expiry.ts';

export const analyticsRouter = Router();
analyticsRouter.use(requireAuth);

analyticsRouter.get('/', (req: AuthRequest, res) => {
  const user = req.authUser!;
  const targetOwnerId = typeof req.query.ownerId === 'string' && req.query.ownerId ? req.query.ownerId : user.id;
  const period = req.query.period === 'weekly' || req.query.period === 'yearly' ? req.query.period : 'monthly';

  const access = resolveInventoryAccess(user.id, targetOwnerId);
  if (!access) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  const daysWindow = period === 'weekly' ? 7 : period === 'yearly' ? 365 : 30;
  const cutoffIso = new Date(Date.now() - daysWindow * 86_400_000).toISOString();

  const allProducts = db
    .prepare(`SELECT * FROM products WHERE user_id = ? AND status != 'deleted'`)
    .all(access.ownerUserId) as Array<{
    id: string;
    name: string;
    category: string;
    quantity: number;
    unit: string;
    expiry_date: string | null;
    purchase_price: number | null;
    storage_location: string;
    status: string;
    consumed_at: string | null;
    created_at: string;
    updated_at: string;
  }>;

  const tz = access.ownerSettings.timezone;
  const includePrices = access.role === 'owner' || access.ownerSettings.privacySharePrices;

  let activeCount = 0;
  let nearingExpiryCount = 0;
  let expiredActiveCount = 0;
  let savedFromExpiryCount = 0;
  let estimatedMoneySaved = 0;
  let expiredWasteCount = 0;
  let estimatedWasteValue = 0;

  const categoryCounts: Record<string, number> = {};
  const locationCounts: Record<string, number> = {};
  const monthlyTrends: Record<string, { added: number; saved: number; wasted: number }> = {};

  const ensureMonth = (iso: string) => {
    const ym = iso.slice(0, 7);
    if (!monthlyTrends[ym]) {
      monthlyTrends[ym] = { added: 0, saved: 0, wasted: 0 };
    }
    return monthlyTrends[ym];
  };

  for (const p of allProducts) {
    ensureMonth(p.created_at).added += 1;

    if (p.status === 'active') {
      activeCount++;
      categoryCounts[p.category] = (categoryCounts[p.category] || 0) + 1;
      locationCounts[p.storage_location] = (locationCounts[p.storage_location] || 0) + 1;

      const exp = classifyExpiry(p.expiry_date, tz);
      if (exp.status === 'expired') {
        expiredActiveCount++;
      } else if (
        exp.status === 'expiring_today' ||
        exp.status === 'expiring_very_soon' ||
        exp.status === 'expiring_soon'
      ) {
        nearingExpiryCount++;
      }
    } else if (p.status === 'consumed' && p.updated_at >= cutoffIso) {
      // Transparent rule: Product saved = consumed before or on expiry date (or tracked without expiry)
      let wasBeforeExpiry = true;
      if (p.expiry_date && p.consumed_at) {
        wasBeforeExpiry = p.consumed_at.slice(0, 10) <= p.expiry_date;
      }
      if (wasBeforeExpiry) {
        savedFromExpiryCount++;
        ensureMonth(p.consumed_at || p.updated_at).saved += 1;
        if (includePrices && p.purchase_price) {
          estimatedMoneySaved += p.purchase_price;
        }
      }
    } else if (p.status === 'expired_discarded' && p.updated_at >= cutoffIso) {
      expiredWasteCount++;
      ensureMonth(p.updated_at).wasted += 1;
      if (includePrices && p.purchase_price) {
        estimatedWasteValue += p.purchase_price;
      }
    }
  }

  // Family comparisons across groups user belongs to
  const familyGroups = db
    .prepare(
      `SELECT DISTINCT fg.owner_user_id, u.full_name, s.timezone
       FROM family_memberships fm
       JOIN family_groups fg ON fg.id = fm.family_group_id
       JOIN users u ON u.id = fg.owner_user_id
       JOIN user_settings s ON s.user_id = u.id
       WHERE fm.user_id = ?`
    )
    .all(user.id) as Array<{ owner_user_id: string; full_name: string; timezone: string }>;

  const familyComparison = familyGroups.map((fg) => {
    const prods = db
      .prepare(`SELECT expiry_date, status FROM products WHERE user_id = ? AND status = 'active'`)
      .all(fg.owner_user_id) as Array<{ expiry_date: string | null; status: string }>;
    let safe = 0;
    let urgent = 0;
    let expired = 0;
    for (const pr of prods) {
      const c = classifyExpiry(pr.expiry_date, fg.timezone);
      if (c.status === 'expired') expired++;
      else if (c.status === 'expiring_today' || c.status === 'expiring_very_soon' || c.status === 'expiring_soon')
        urgent++;
      else safe++;
    }
    return {
      ownerUserId: fg.owner_user_id,
      fullName: fg.full_name,
      totalActive: prods.length,
      safeCount: safe,
      urgentCount: urgent,
      expiredCount: expired,
    };
  });

  const sortedTrends = Object.entries(monthlyTrends)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([month, data]) => ({ month, ...data }));

  res.json({
    period,
    currency: access.ownerSettings.currency,
    pricesVisible: includePrices,
    summary: {
      totalManaged: allProducts.length,
      activeProducts: activeCount,
      nearingExpiry: nearingExpiryCount,
      expiredProducts: expiredActiveCount + expiredWasteCount,
      savedFromExpiry: savedFromExpiryCount,
      estimatedMoneySaved: Number(estimatedMoneySaved.toFixed(2)),
      estimatedWasteValue: Number(estimatedWasteValue.toFixed(2)),
    },
    methodologyNote:
      'Products saved counts items marked Used/Consumed on or before their expiry date during the selected window. Estimated money saved sums actual purchase prices recorded on those saved items.',
    categoryDistribution: Object.entries(categoryCounts)
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count),
    locationDistribution: Object.entries(locationCounts)
      .map(([location, count]) => ({ location, count }))
      .sort((a, b) => b.count - a.count),
    monthlyTrends: sortedTrends,
    familyComparison,
  });
});

analyticsRouter.get('/export/csv', (req: AuthRequest, res) => {
  const user = req.authUser!;
  const targetOwnerId = typeof req.query.ownerId === 'string' && req.query.ownerId ? req.query.ownerId : user.id;
  const access = resolveInventoryAccess(user.id, targetOwnerId);
  if (!access) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  const rows = db
    .prepare(`SELECT * FROM products WHERE user_id = ? AND status != 'deleted' ORDER BY created_at DESC`)
    .all(access.ownerUserId) as Array<Record<string, unknown>>;

  const includePrices = access.role === 'owner' || access.ownerSettings.privacySharePrices;
  const escapeCsv = (val: unknown) => {
    const str = val === null || val === undefined ? '' : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };

  const headers = [
    'Name',
    'Brand',
    'Category',
    'Quantity',
    'Unit',
    'Storage Location',
    'Expiry Date',
    'Status',
    'Expiry Classification',
    ...(includePrices ? ['Purchase Price', 'Currency'] : []),
  ];

  const lines = [headers.map(escapeCsv).join(',')];
  for (const r of rows) {
    const exp = classifyExpiry(r.expiry_date as string | null, access.ownerSettings.timezone);
    const cols = [
      r.name,
      r.brand,
      r.category,
      r.quantity,
      r.unit,
      r.storage_location,
      r.expiry_date || '',
      r.status,
      exp.label,
      ...(includePrices ? [r.purchase_price ?? '', r.currency] : []),
    ];
    lines.push(cols.map(escapeCsv).join(','));
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="freshness-inventory-${access.ownerAccountId}.csv"`);
  res.send(lines.join('\n'));
});
