import { Router } from 'express';
import { requireAuth } from '../auth.ts';

export const barcodeRouter = Router();
barcodeRouter.use(requireAuth);

function mapCategory(tags: string[] = []): string {
  const joined = tags.join(' ').toLowerCase();
  if (joined.includes('dairy') || joined.includes('milk') || joined.includes('yogurt') || joined.includes('cheese')) {
    return 'Dairy';
  }
  if (joined.includes('fruit')) return 'Fruits';
  if (joined.includes('vegetable') || joined.includes('salad')) return 'Vegetables';
  if (joined.includes('meat') || joined.includes('fish') || joined.includes('seafood') || joined.includes('poultry')) {
    return 'Meat and seafood';
  }
  if (joined.includes('beverage') || joined.includes('drink') || joined.includes('juice') || joined.includes('water')) {
    return 'Beverages';
  }
  if (joined.includes('medicine') || joined.includes('vitamin') || joined.includes('supplement')) {
    return 'Medicines';
  }
  if (joined.includes('cosmetic') || joined.includes('makeup') || joined.includes('skincare')) {
    return 'Cosmetics';
  }
  if (joined.includes('snack') || joined.includes('cereal') || joined.includes('pasta') || joined.includes('food')) {
    return 'Packaged food';
  }
  return 'Other';
}

barcodeRouter.get('/:code', async (req, res) => {
  const code = String(req.params.code || '').trim();
  if (!/^[A-Za-z0-9]{6,20}$/.test(code)) {
    res.status(400).json({ error: 'Barcode must be 6–20 alphanumeric digits.' });
    return;
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);
    const upstream = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json`, {
      headers: { 'User-Agent': 'FreshnessPocketKeeper/1.0 (inventory-lookup)' },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!upstream.ok) {
      res.status(404).json({
        found: false,
        barcode: code,
        message: 'Product not found in external barcode database. You can fill details manually.',
      });
      return;
    }

    const data = (await upstream.json()) as {
      status?: number;
      product?: {
        product_name?: string;
        brands?: string;
        categories_tags?: string[];
        quantity?: string;
        image_front_small_url?: string;
        image_url?: string;
        ingredients_text?: string;
      };
    };

    if (data.status !== 1 || !data.product) {
      res.status(404).json({
        found: false,
        barcode: code,
        message: 'Product not found in Open Food Facts. Enter product details manually.',
      });
      return;
    }

    const p = data.product;
    const rawImg = p.image_front_small_url || p.image_url || null;
    const safeImage = rawImg && rawImg.startsWith('https://') ? rawImg : null;

    res.json({
      found: true,
      barcode: code,
      name: p.product_name || '',
      brand: p.brands ? p.brands.split(',')[0].trim() : '',
      category: mapCategory(p.categories_tags || []),
      quantityNote: p.quantity || '',
      imageUrl: safeImage,
      description: p.ingredients_text ? p.ingredients_text.slice(0, 300) : '',
      expiryNote:
        'External barcode databases do not store batch expiry dates. Please verify and enter the expiry date printed on the package.',
    });
  } catch (err) {
    console.error('Barcode lookup error:', err);
    res.status(502).json({
      found: false,
      barcode: code,
      message: 'Barcode database unreachable right now. Please enter details manually.',
    });
  }
});
