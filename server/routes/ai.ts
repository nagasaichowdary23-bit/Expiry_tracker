import crypto from 'node:crypto';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { Router } from 'express';
import { db, nowIso } from '../db.ts';
import { requireAuth, type AuthRequest } from '../auth.ts';
import { resolveInventoryAccess } from '../access.ts';
import { classifyExpiry } from '../expiry.ts';

export const aiRouter = Router();

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildInventoryContext(ownerUserId: string, timezone: string) {
  const products = db
    .prepare(
      `SELECT id, name, brand, category, quantity, unit, expiry_date, storage_location, notes
       FROM products
       WHERE user_id = ? AND status = 'active'
       ORDER BY expiry_date ASC`
    )
    .all(ownerUserId) as Array<{
    id: string;
    name: string;
    brand: string | null;
    category: string;
    quantity: number;
    unit: string;
    expiry_date: string | null;
    storage_location: string;
    notes: string | null;
  }>;

  const annotated = products.map((p) => {
    const exp = classifyExpiry(p.expiry_date, timezone);
    return {
      name: p.name,
      brand: p.brand,
      category: p.category,
      quantity: p.quantity,
      unit: p.unit,
      storageLocation: p.storage_location,
      expiryDate: p.expiry_date,
      daysRemaining: exp.daysRemaining,
      status: exp.status,
      isLowStock: p.quantity <= 1 && p.quantity > 0,
    };
  });

  return annotated;
}

const SYSTEM_INSTRUCTION = `You are Freshness AI, the personal smart kitchen, medicine safety, and household inventory assistant inside Freshness Pocket Keeper.

STRICT SAFETY & ACCURACY RULES:
1. GROUND TRUTH ONLY: You will receive the user's exact database inventory JSON. NEVER invent, guess, or fabricate products, quantities, brands, or expiry dates that are not present in that JSON. If the inventory is empty, clearly state that no active products are recorded yet and suggest adding items.
2. NEVER RECOMMEND UNSAFE OR EXPIRED ITEMS: If any product has status "expired" (daysRemaining < 0), you MUST clearly warn the user NOT to consume or use it, and advise inspecting and discarding it safely. Never include expired food or expired medicines in recipe suggestions or "use first" meal plans.
3. CAUTION ON NON-EXPIRED PERISHABLES: Remind users when appropriate to visually inspect perishable items (fresh produce, dairy, meat) and follow storage/medical instructions—do not treat an unpassed expiry date as a guarantee of safety if stored improperly.
4. PRACTICAL, WARM, CONCISE STYLE: Give clear, structured, actionable recommendations using plain language (bulleted lists, clear headings). Mention exact product names, quantities, storage locations, and days remaining from the JSON.
5. CAPABILITIES: Help users prioritize what to use first, plan recipes using available non-expired ingredients, spot items expiring this week, build shopping lists for low-stock items, organize storage locations, reduce household waste, and summarize weekly inventory health.`;

aiRouter.get('/history', requireAuth, (req: AuthRequest, res) => {
  const user = req.authUser!;
  const rows = db
    .prepare(
      `SELECT id, role, content, created_at
       FROM ai_conversations
       WHERE user_id = ?
       ORDER BY created_at ASC
       LIMIT 60`
    )
    .all(user.id) as Array<{ id: string; role: string; content: string; created_at: string }>;

  res.json({
    messages: rows.map((r) => ({
      id: r.id,
      role: r.role,
      content: r.content,
      createdAt: r.created_at,
    })),
  });
});

aiRouter.delete('/history', requireAuth, (req: AuthRequest, res) => {
  const user = req.authUser!;
  db.prepare(`DELETE FROM ai_conversations WHERE user_id = ?`).run(user.id);
  res.json({ success: true });
});

aiRouter.post('/chat', requireAuth, async (req: AuthRequest, res) => {
  const user = req.authUser!;
  const { message, targetOwnerId } = req.body ?? {};
  const promptText = typeof message === 'string' ? message.trim() : '';

  if (!promptText || promptText.length > 2000) {
    res.status(400).json({ error: 'Please enter a message (max 2000 characters).' });
    return;
  }

  const ownerId = typeof targetOwnerId === 'string' && targetOwnerId ? targetOwnerId : user.id;
  const access = resolveInventoryAccess(user.id, ownerId);
  if (!access) {
    res.status(403).json({ error: 'You do not have permission to analyze this inventory.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Freshness AI requires GEMINI_API_KEY to be configured in Settings > Secrets.',
    });
    return;
  }

  const inventory = buildInventoryContext(access.ownerUserId, access.ownerSettings.timezone);
  const recentHistory = db
    .prepare(
      `SELECT role, content FROM ai_conversations WHERE user_id = ? ORDER BY created_at DESC LIMIT 8`
    )
    .all(user.id) as Array<{ role: string; content: string }>;
  recentHistory.reverse();

  const userMsgId = crypto.randomUUID();
  const userTime = nowIso();
  db.prepare(
    `INSERT INTO ai_conversations (id, user_id, role, content, created_at) VALUES (?, ?, 'user', ?, ?)`
  ).run(userMsgId, user.id, promptText, userTime);

  const conversationSnippet = recentHistory
    .map((m) => `${m.role === 'user' ? 'User' : 'Freshness AI'}: ${m.content}`)
    .join('\n');

  const fullPrompt = `Context Owner: ${access.ownerName} (Timezone: ${access.ownerSettings.timezone}, Today: ${new Date().toISOString().slice(0, 10)})
Actual Database Inventory (${inventory.length} active items):
${JSON.stringify(inventory, null, 2)}

${conversationSnippet ? `Recent Conversation:\n${conversationSnippet}\n\n` : ''}Current User Question: ${promptText}`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: fullPrompt,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const replyText = (response.text || 'I could not generate a response right now. Please try again.').trim();
    const assistantMsgId = crypto.randomUUID();
    const assistantTime = nowIso();

    db.prepare(
      `INSERT INTO ai_conversations (id, user_id, role, content, created_at) VALUES (?, ?, 'assistant', ?, ?)`
    ).run(assistantMsgId, user.id, replyText, assistantTime);

    res.json({
      userMessage: { id: userMsgId, role: 'user', content: promptText, createdAt: userTime },
      assistantMessage: { id: assistantMsgId, role: 'assistant', content: replyText, createdAt: assistantTime },
    });
  } catch (err: unknown) {
    console.error('Freshness AI error:', err);
    const errMsg = err instanceof Error ? err.message : 'AI service error';
    res.status(502).json({
      error: `Freshness AI could not complete the request: ${errMsg}`,
    });
  }
});

aiRouter.get('/recommendations', requireAuth, async (req: AuthRequest, res) => {
  const user = req.authUser!;
  const targetOwnerId = typeof req.query.ownerId === 'string' && req.query.ownerId ? req.query.ownerId : user.id;
  const access = resolveInventoryAccess(user.id, targetOwnerId);
  if (!access) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  const inventory = buildInventoryContext(access.ownerUserId, access.ownerSettings.timezone);
  if (inventory.length === 0) {
    res.json({
      source: 'inventory_empty',
      recommendations: [
        'Your inventory is currently empty. Add products manually or scan a barcode to unlock Freshness AI meal plans and expiry prioritization.',
      ],
    });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    // Deterministic factual fallback ONLY if key is missing — clearly labeled
    const urgent = inventory.filter((i) => i.daysRemaining !== null && i.daysRemaining >= 0 && i.daysRemaining <= 3);
    const expired = inventory.filter((i) => i.status === 'expired');
    const tips: string[] = [];
    if (expired.length > 0) {
      tips.push(`Safely discard ${expired.length} expired item(s): ${expired.map((e) => e.name).join(', ')}.`);
    }
    if (urgent.length > 0) {
      tips.push(`Prioritize using soon: ${urgent.map((u) => `${u.name} (${u.daysRemaining}d left)`).join(', ')}.`);
    }
    res.json({ source: 'rule_summary', recommendations: tips.length ? tips : ['All tracked items are currently safe.'] });
    return;
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Inventory JSON:\n${JSON.stringify(inventory)}\n\nGive 3 short, concrete bullet-point recommendations (1 sentence each) based strictly on this inventory: what to use first, any expired items to discard safely, and a quick storage or shopping tip. Output plain text lines separated by newline without markdown bolding.`,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    const lines = (response.text || '')
      .split('\n')
      .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter(Boolean)
      .slice(0, 4);

    res.json({ source: 'gemini', recommendations: lines });
  } catch (err) {
    console.error('AI recommendations error:', err);
    res.status(502).json({ error: 'Failed to load AI recommendations.' });
  }
});
