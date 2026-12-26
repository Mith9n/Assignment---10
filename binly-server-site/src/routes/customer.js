import { Router } from 'express';
import { z } from 'zod';
import { Category, Area, CollectionRequest, Payment } from '../db.js';
import { requireAuth, requireRole, asyncHandler } from '../middleware/auth.js';
import { notify, notifyAdmins, generateRequestNumber, parsePagination, escapeRegex, COLLECTABLE } from '../utils/helpers.js';

const router = Router();
router.use(requireAuth, requireRole('customer'));

const createSchema = z.object({
  items: z
    .array(
      z.object({
        categoryId: z.string().min(1),
        estimatedWeight: z.coerce.number().positive('Estimated weight must be greater than 0'),
        description: z.string().optional().default(''),
        image: z.string().optional().default(''),
      })
    )
    .min(1, 'Select at least one waste category')
    .superRefine((items, ctx) => {
      const seen = new Set();
      items.forEach((item, index) => {
        if (seen.has(item.categoryId)) {
          ctx.addIssue({
            code: 'custom',
            message: 'Select each waste category only once',
            path: [index, 'categoryId'],
          });
        }
        seen.add(item.categoryId);
      });
    }),
  areaId: z.string().min(1, 'Select a service area'),
  address: z.string().trim().min(5, 'Pickup address is required'),
  preferredDate: z.string().min(1, 'Preferred pickup date is required'),
  preferredTimeSlot: z.string().trim().min(1, 'Preferred time slot is required'),
  instructions: z.string().optional().default(''),
});

const round2 = (n) => Math.round(n * 100) / 100;
const cancelSchema = z.object({ reason: z.string().trim().max(300).optional() }).strict();

// Create a collection request
router.post(
  '/requests',
  asyncHandler(async (req, res) => {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid request data' });
    }
    const data = parsed.data;

    const date = new Date(data.preferredDate);
    if (Number.isNaN(date.getTime())) return res.status(400).json({ error: 'Invalid pickup date' });
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (date < today) return res.status(400).json({ error: 'Pickup date cannot be in the past' });

    const area = await Area.findOne({ _id: data.areaId, active: true }).catch(() => null);
    if (!area) return res.status(400).json({ error: 'Selected service area is not available' });

    const ids = [...new Set(data.items.map((i) => i.categoryId))];
    const categories = await Category.find({ _id: { $in: ids }, active: true }).lean();
    if (categories.length !== ids.length) {
      return res.status(400).json({ error: 'One or more selected categories are not available' });
    }
    const catMap = new Map(categories.map((c) => [String(c._id), c]));

    const items = data.items.map((i) => {
      const c = catMap.get(i.categoryId);
      return {
        categoryId: i.categoryId,
        categoryName: c.name,
        categoryImage: c.image,
        pricePerKg: c.pricePerKg,
        estimatedWeight: round2(i.estimatedWeight),
        description: i.description || '',
        image: i.image || '',
      };
    });
    const estimatedFee = round2(items.reduce((sum, i) => sum + i.estimatedWeight * i.pricePerKg, 0));
    const requestNumber = await generateRequestNumber();

    const doc = await CollectionRequest.create({
      requestNumber,
      customerId: req.user.id,
      customerName: req.user.name,
      customerEmail: req.user.email,
      customerPhone: req.user.phone,
      items,
      areaId: data.areaId,
      areaName: `${area.name}, ${area.city}`,
      address: data.address,
      city: area.city,
      preferredDate: date,
      preferredTimeSlot: data.preferredTimeSlot,
      instructions: data.instructions || '',
      status: 'REQUESTED',
      paymentStatus: 'UNPAID',
      estimatedFee,
      timeline: [{ status: 'REQUESTED', note: 'Request submitted' }],
    });

    await notifyAdmins({
      title: 'New collection request',
      message: `${req.user.name} submitted ${requestNumber}`,
      type: 'request',
      link: `/admin/requests/${doc._id}`,
    });

    res.status(201).json(doc);
  })
);

// My requests (search, filter, sort, pagination)
router.get(
  '/requests',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query);
    const { search = '', status = '', sort = 'newest' } = req.query;
    const filter = { customerId: req.user.id };
    if (status && status !== 'ALL') filter.status = status;
    if (search) filter.requestNumber = { $regex: escapeRegex(search), $options: 'i' };

    const sortMap = {
      newest: { createdAt: -1 },
      oldest: { createdAt: 1 },
      pickup: { preferredDate: 1 },
      amount: { finalFee: -1 },
    };
    const [items, total] = await Promise.all([
      CollectionRequest.find(filter).sort(sortMap[sort] || sortMap.newest).skip(skip).limit(limit).lean(),
      CollectionRequest.countDocuments(filter),
    ]);
    res.json({ items, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) });
  })
);

// Single request (owner only)
router.get(
  '/requests/:id',
  asyncHandler(async (req, res) => {
    const doc = await CollectionRequest.findById(req.params.id).lean().catch(() => null);
    if (!doc) return res.status(404).json({ error: 'Request not found' });
    if (doc.customerId !== req.user.id) return res.status(403).json({ error: 'Access denied' });
    res.json(doc);
  })
);

// Cancel request
router.post(
  '/requests/:id/cancel',
  asyncHandler(async (req, res) => {
    const parsed = cancelSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const doc = await CollectionRequest.findById(req.params.id).catch(() => null);
    if (!doc) return res.status(404).json({ error: 'Request not found' });
    if (doc.customerId !== req.user.id) return res.status(403).json({ error: 'Access denied' });
    if (!COLLECTABLE.includes(doc.status)) {
      return res.status(400).json({ error: 'This request can no longer be cancelled' });
    }
    doc.status = 'CANCELLED';
    doc.cancelReason = parsed.data.reason || 'Cancelled by customer';
    doc.timeline.push({ status: 'CANCELLED', note: doc.cancelReason });
    await doc.save();
    if (doc.assignedOperatorId) {
      await notify(doc.assignedOperatorId, {
        title: 'Request cancelled',
        message: `${doc.requestNumber} was cancelled by the customer`,
        type: 'request',
        link: `/operator/requests/${doc._id}`,
      });
    }
    res.json(doc);
  })
);

// Customer dashboard overview
router.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    const match = { customerId: req.user.id };
    const [statusAgg, wasteAgg, payAgg, recent] = await Promise.all([
      CollectionRequest.aggregate([{ $match: match }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
      CollectionRequest.aggregate([
        { $match: { ...match, status: { $in: ['COLLECTED', 'AWAITING_PAYMENT', 'PAID', 'COMPLETED'] } } },
        { $unwind: '$items' },
        { $group: { _id: null, total: { $sum: { $ifNull: ['$items.actualWeight', 0] } } } },
      ]),
      Payment.aggregate([
        { $match: { customerId: req.user.id, status: 'PAID' } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      CollectionRequest.find(match).sort({ createdAt: -1 }).limit(5).lean(),
    ]);

    const byStatus = {};
    let total = 0;
    for (const s of statusAgg) {
      byStatus[s._id] = s.count;
      total += s.count;
    }
    res.json({
      stats: {
        totalRequests: total,
        pendingRequests: byStatus.REQUESTED || 0,
        scheduledPickups: byStatus.SCHEDULED || 0,
        completedCollections: byStatus.COMPLETED || 0,
        totalWasteCollected: round2(wasteAgg[0]?.total || 0),
        totalAmountPaid: round2(payAgg[0]?.total || 0),
      },
      statusOverview: byStatus,
      recent,
    });
  })
);

export default router;
