import { Router } from 'express';
import { z } from 'zod';
import { Category, Area, RecyclingCenter, Notification, User } from '../db.js';
import { requireAuth, asyncHandler } from '../middleware/auth.js';

const router = Router();
const profileSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    phone: z.string().trim().max(30).optional(),
    image: z.string().max(2048).optional(),
  })
  .strict();

// Public: active waste categories
router.get(
  '/categories',
  asyncHandler(async (req, res) => {
    const categories = await Category.find({ active: true }).sort({ name: 1 }).lean();
    res.json(categories);
  })
);

// Public: active service areas
router.get(
  '/areas',
  asyncHandler(async (req, res) => {
    const areas = await Area.find({ active: true }).sort({ name: 1 }).lean();
    res.json(areas);
  })
);

// Authenticated: active recycling centers
router.get(
  '/recycling-centers',
  requireAuth,
  asyncHandler(async (req, res) => {
    const centers = await RecyclingCenter.find({ active: true }).sort({ name: 1 }).lean();
    res.json(centers);
  })
);

// Current user profile
router.get('/me', requireAuth, (req, res) => res.json(req.user));

router.patch(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const update = parsed.data;
    if (!Object.keys(update).length) return res.status(400).json({ error: 'Nothing to update' });
    const user = await User.findByIdAndUpdate(req.user.id, update, { new: true }).lean();
    res.json({
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone || '',
      image: user.image || '',
      createdAt: user.createdAt,
    });
  })
);

// Notifications
router.get(
  '/notifications',
  requireAuth,
  asyncHandler(async (req, res) => {
    const [items, unread] = await Promise.all([
      Notification.find({ userId: req.user.id }).sort({ createdAt: -1 }).limit(50).lean(),
      Notification.countDocuments({ userId: req.user.id, read: false }),
    ]);
    res.json({ items, unread });
  })
);

router.patch(
  '/notifications/read-all',
  requireAuth,
  asyncHandler(async (req, res) => {
    await Notification.updateMany({ userId: req.user.id, read: false }, { read: true });
    res.json({ ok: true });
  })
);

router.patch(
  '/notifications/:id/read',
  requireAuth,
  asyncHandler(async (req, res) => {
    const result = await Notification.updateOne({ _id: req.params.id, userId: req.user.id }, { read: true });
    if (!result.matchedCount) return res.status(404).json({ error: 'Notification not found' });
    res.json({ ok: true });
  })
);

export default router;
