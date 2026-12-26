import { Router } from 'express';
import { GoogleGenAI } from '@google/genai';
import { Category } from '../db.js';
import { asyncHandler } from '../middleware/auth.js';

const router = Router();

// Simple per-IP rate limit for the public chat widget.
const hits = new Map();
function chatRateLimit(req, res, next) {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const list = (hits.get(key) || []).filter((t) => now - t < 5 * 60 * 1000);
  if (list.length >= 20) {
    return res.status(429).json({ error: 'Too many messages. Please wait a few minutes and try again.' });
  }
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) hits.clear();
  next();
}

const SYSTEM_INSTRUCTION = `You are Binly Assistant, a friendly waste management and recycling expert for the Binly platform.
You help people understand waste categories (plastic, paper, glass, metal, organic, e-waste and similar), suggest which category their waste belongs to, explain how materials are recycled, explain which waste Binly accepts, explain waste reduction tips, and guide customers through the collection request process.

How Binly works:
1. Customer selects one or more waste categories and enters estimated weights in kilograms.
2. Customer enters pickup address, chooses an active service area, preferred date and time slot, then submits the request.
3. Admin reviews the request, approves it and assigns an operator.
4. The operator confirms the pickup schedule and collects the waste.
5. The operator records actual weights. The final fee is calculated as the sum of actual weight x price per kg for each category.
6. Customer pays the final fee online through Stripe.
7. The operator records recyclable and non-recyclable weights and marks the request completed.

Rules:
- Only give general recycling guidance and platform process guidance.
- Never invent collection records, request numbers, payment details, prices, or platform statistics. If asked about a specific request, payment, or account, tell the user to check the relevant page in their dashboard.
- Keep answers short, clear, and practical. Use simple numbered or dash lists when helpful.
- Use plain text only. Do not use markdown symbols such as **, #, or backticks.
- If a question is not about waste, recycling, or Binly, politely say you can only help with waste management and recycling topics.`;

router.post(
  '/chat',
  chatRateLimit,
  asyncHandler(async (req, res) => {
    const { messages } = req.body || {};
    if (!Array.isArray(messages) || !messages.length) {
      return res.status(400).json({ error: 'Send at least one message' });
    }
    const clean = messages
      .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .slice(-20)
      .map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content.slice(0, 4000) }] }));
    if (!clean.length || clean[clean.length - 1].role !== 'user') {
      return res.status(400).json({ error: 'Last message must come from the user' });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(503).json({
        error: 'The AI assistant is not configured yet. Add GEMINI_API_KEY to the server .env file and restart the server.',
      });
    }

    try {
      const categories = await Category.find({ active: true }, { name: 1, pricePerKg: 1, examples: 1 }).lean();
      const catText = categories.length
        ? `Currently active Binly categories: ${categories
            .map((c) => `${c.name}${c.examples?.length ? ` (e.g. ${c.examples.join(', ')})` : ''}`)
            .join('; ')}.`
        : 'No categories are configured yet.';
      const ai = new GoogleGenAI({ apiKey });
      const response = await ai.models.generateContent({
        model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
        contents: clean,
        config: { systemInstruction: `${SYSTEM_INSTRUCTION}\n${catText}`, temperature: 0.6, maxOutputTokens: 700 },
      });
      const text = response.text?.trim();
      if (!text) return res.status(502).json({ error: 'The AI assistant returned an empty answer. Please try again.' });
      res.json({ reply: text });
    } catch (err) {
      console.error('AI error:', err?.message);
      const msg = String(err?.message || '');
      if (/API key|not valid|PERMISSION_DENIED|401|403/i.test(msg)) {
        return res.status(502).json({ error: 'The AI service rejected the API key. Check GEMINI_API_KEY on the server.' });
      }
      if (/quota|RESOURCE_EXHAUSTED|429/i.test(msg)) {
        return res.status(429).json({ error: 'The AI service is busy right now. Please try again in a moment.' });
      }
      res.status(502).json({ error: 'The AI assistant is unavailable right now. Please try again.' });
    }
  })
);

export default router;
