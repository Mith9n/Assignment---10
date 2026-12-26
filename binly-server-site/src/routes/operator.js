import { Router } from 'express';
import { z } from 'zod';
import { CollectionRequest, RecyclingCenter } from '../db.js';
import { requireAuth, requireRole, asyncHandler } from '../middleware/auth.js';
import { notify, notifyAdmins, parsePagination, escapeRegex } from '../utils/helpers.js';

const router = Router();
router.use(requireAuth, requireRole('operator'));

const round2 = (n) => Math.round(n * 100) / 100;

async function ownedRequest(req, res) {
  const doc = await CollectionRequest.findById(req.params.id).catch(() => null);
  if (!doc) {
    res.status(404).json({ error: 'Request not found' });
    return null;
  }
  if (doc.assignedOperatorId !== req.user.id) {
    res.status(403).json({ error: 'This request is not assigned to you' });
    return null;
  }
  return doc;
}

// Dashboard overview
router.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    const match = { assignedOperatorId: req.user.id };
    const [statusAgg, weightAgg, categoryAgg, recent] = await Promise.all([
      CollectionRequest.aggregate([{ $match: match }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
      CollectionRequest.aggregate([
        { $match: { ...match, status: { $in: ['COLLECTED', 'AWAITING_PAYMENT', 'PAID', 'COMPLETED'] } } },
        { $unwind: '$items' },
        { $group: { _id: null, estimated: { $sum: '$items.estimatedWeight' }, actual: { $sum: { $ifNull: ['$items.actualWeight', 0] } } } },
      ]),
      CollectionRequest.aggregate([
        { $match: { ...match, status: { $in: ['COLLECTED', 'AWAITING_PAYMENT', 'PAID', 'COMPLETED'] } } },
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.categoryName',
            weight: { $sum: { $ifNull: ['$items.actualWeight', 0] } },
            requests: { $addToSet: '$_id' },
          },
        },
        { $project: { name: '$_id', weight: { $round: ['$weight', 2] }, requests: { $size: '$requests' } } },
        { $sort: { weight: -1 } },
      ]),
      CollectionRequest.find(match).sort({ updatedAt: -1 }).limit(5).lean(),
    ]);
    const byStatus = {};
    let total = 0;
    for (const s of statusAgg) {
      byStatus[s._id] = s.count;
      total += s.count;
    }
    res.json({
      stats: {
        totalAssigned: total,
        newAssigned: byStatus.APPROVED || 0,
        scheduledPickups: byStatus.SCHEDULED || 0,
        collected: (byStatus.COLLECTED || 0) + (byStatus.AWAITING_PAYMENT || 0) + (byStatus.PAID || 0) + (byStatus.COMPLETED || 0),
        awaitingPayment: byStatus.AWAITING_PAYMENT || 0,
        completed: byStatus.COMPLETED || 0,
        totalCollectedWeight: round2(weightAgg[0]?.actual || 0),
      },
      statusOverview: byStatus,
      categoryDistribution: categoryAgg,
      recent,
    });
  })
);

// My assigned requests
router.get(
  '/requests',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query);
    const { search = '', status = '', sort = 'newest' } = req.query;
    const filter = { assignedOperatorId: req.user.id };
    if (status && status !== 'ALL') filter.status = status;
    if (search) {
      const rx = escapeRegex(search);
      filter.$or = [{ requestNumber: { $regex: rx, $options: 'i' } }, { customerName: { $regex: rx, $options: 'i' } }];
    }
    const sortMap = { newest: { createdAt: -1 }, oldest: { createdAt: 1 }, pickup: { scheduledDate: 1 } };
    const [items, total] = await Promise.all([
      CollectionRequest.find(filter).sort(sortMap[sort] || sortMap.newest).skip(skip).limit(limit).lean(),
      CollectionRequest.countDocuments(filter),
    ]);
    res.json({ items, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) });
  })
);

// Recycling queue (paid requests assigned to me)
router.get(
  '/recycling',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query);
    const { search = '', status = 'ALL' } = req.query;
    const filter = { assignedOperatorId: req.user.id, status: { $in: ['PAID', 'COMPLETED'] } };
    if (status === 'PENDING') {
      filter.status = 'PAID';
      filter['items.processingStatus'] = 'PENDING';
    } else if (status === 'PROCESSED') {
      filter.status = 'PAID';
      filter['items.processingStatus'] = { $ne: 'PENDING' };
    } else if (status === 'COMPLETED') {
      filter.status = 'COMPLETED';
    }
    if (search) {
      const rx = escapeRegex(search);
      filter.$or = [{ requestNumber: { $regex: rx, $options: 'i' } }, { customerName: { $regex: rx, $options: 'i' } }];
    }
    const [items, total] = await Promise.all([
      CollectionRequest.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(limit).lean(),
      CollectionRequest.countDocuments(filter),
    ]);
    res.json({ items, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) });
  })
);

// Single assigned request
router.get(
  '/requests/:id',
  asyncHandler(async (req, res) => {
    const doc = await ownedRequest(req, res);
    if (!doc) return;
    res.json(doc);
  })
);

// Step 2: confirm pickup schedule
const scheduleSchema = z.object({
  scheduledDate: z.string().min(1, 'Pickup date is required'),
  scheduledTimeSlot: z.string().trim().min(1, 'Time slot is required'),
});

router.patch(
  '/requests/:id/schedule',
  asyncHandler(async (req, res) => {
    const doc = await ownedRequest(req, res);
    if (!doc) return;
    if (!['APPROVED', 'SCHEDULED'].includes(doc.status)) {
      return res.status(400).json({ error: 'Schedule can only be confirmed for approved requests' });
    }
    const parsed = scheduleSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const date = new Date(parsed.data.scheduledDate);
    if (Number.isNaN(date.getTime())) return res.status(400).json({ error: 'Invalid pickup date' });
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (date < today) return res.status(400).json({ error: 'Pickup date cannot be in the past' });

    const wasScheduled = doc.status === 'SCHEDULED';
    doc.scheduledDate = date;
    doc.scheduledTimeSlot = parsed.data.scheduledTimeSlot;
    doc.status = 'SCHEDULED';
    doc.timeline.push({
      status: 'SCHEDULED',
      note: wasScheduled ? 'Pickup schedule updated' : `Pickup scheduled for ${parsed.data.scheduledTimeSlot}`,
    });
    await doc.save();
    await notify(doc.customerId, {
      title: 'Pickup scheduled',
      message: `${doc.requestNumber} pickup is scheduled on ${date.toDateString()} (${doc.scheduledTimeSlot})`,
      type: 'schedule',
      link: `/dashboard/requests/${doc._id}`,
    });
    res.json(doc);
  })
);

// Step 3: record actual waste collection + final fee
const collectSchema = z.object({
  items: z
    .array(
      z.object({
        itemId: z.string().min(1),
        actualWeight: z.coerce.number().min(0, 'Actual weight cannot be negative'),
      })
    )
    .min(1)
    .superRefine((items, ctx) => {
      const seen = new Set();
      items.forEach((item, index) => {
        if (seen.has(item.itemId)) {
          ctx.addIssue({ code: 'custom', message: 'Each waste item can be recorded only once', path: [index, 'itemId'] });
        }
        seen.add(item.itemId);
      });
    }),
  collectionNotes: z.string().optional().default(''),
  collectionProof: z.string().optional().default(''),
  collectedAt: z.string().optional(),
});

router.post(
  '/requests/:id/collect',
  asyncHandler(async (req, res) => {
    const doc = await ownedRequest(req, res);
    if (!doc) return;
    if (!['SCHEDULED', 'COLLECTED'].includes(doc.status)) {
      return res.status(400).json({ error: 'Confirm the pickup schedule before recording collection' });
    }
    if (doc.paymentStatus === 'PAID') return res.status(400).json({ error: 'This request is already paid' });
    const parsed = collectSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

    let totalActual = 0;
    for (const entry of parsed.data.items) {
      const item = doc.items.id(entry.itemId);
      if (!item) return res.status(400).json({ error: 'Invalid item in collection data' });
      item.actualWeight = round2(entry.actualWeight);
      totalActual += item.actualWeight;
    }
    // Every category must have a recorded actual weight
    const missing = doc.items.some((i) => i.actualWeight === null || i.actualWeight === undefined || Number.isNaN(i.actualWeight));
    if (missing) return res.status(400).json({ error: 'Record actual weight for every waste category' });
    if (totalActual <= 0) return res.status(400).json({ error: 'Total collected weight must be greater than 0' });

    // Backend calculates final fee from saved unit prices only
    const finalFee = round2(doc.items.reduce((sum, i) => sum + i.actualWeight * i.pricePerKg, 0));

    doc.finalFee = finalFee;
    doc.collectionNotes = parsed.data.collectionNotes || '';
    doc.collectionProof = parsed.data.collectionProof || '';
    doc.collectedAt = parsed.data.collectedAt ? new Date(parsed.data.collectedAt) : new Date();
    doc.status = 'AWAITING_PAYMENT';
    doc.timeline.push({ status: 'COLLECTED', note: 'Waste collected and weighed' });
    doc.timeline.push({ status: 'AWAITING_PAYMENT', note: `Final fee calculated: $${finalFee.toFixed(2)}` });
    await doc.save();
    await notify(doc.customerId, {
      title: 'Waste collected',
      message: `${doc.requestNumber} was collected. Final fee is $${finalFee.toFixed(2)}. Please complete payment.`,
      type: 'payment',
      link: `/dashboard/requests/${doc._id}`,
    });
    res.json(doc);
  })
);

// Step 7: recycling records
const recyclingSchema = z.object({
  items: z
    .array(
      z.object({
        itemId: z.string().min(1),
        recyclableWeight: z.coerce.number().min(0),
        nonRecyclableWeight: z.coerce.number().min(0),
        recyclingCenterId: z.string().optional().default(''),
        processingNotes: z.string().optional().default(''),
      })
    )
    .min(1)
    .superRefine((items, ctx) => {
      const seen = new Set();
      items.forEach((item, index) => {
        if (seen.has(item.itemId)) {
          ctx.addIssue({ code: 'custom', message: 'Each waste item can be processed only once', path: [index, 'itemId'] });
        }
        seen.add(item.itemId);
      });
    }),
});

router.post(
  '/requests/:id/recycling',
  asyncHandler(async (req, res) => {
    const doc = await ownedRequest(req, res);
    if (!doc) return;
    if (doc.status !== 'PAID' && doc.status !== 'COMPLETED') {
      return res.status(400).json({ error: 'Recycling can be recorded only after payment is verified' });
    }
    const parsed = recyclingSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

    const centers = await RecyclingCenter.find({ active: true }).lean();
    const centerMap = new Map(centers.map((c) => [String(c._id), c.name]));

    for (const entry of parsed.data.items) {
      const item = doc.items.id(entry.itemId);
      if (!item) return res.status(400).json({ error: 'Invalid item in recycling data' });
      const rec = round2(entry.recyclableWeight);
      const non = round2(entry.nonRecyclableWeight);
      const actual = round2(item.actualWeight || 0);
      if (Math.abs(rec + non - actual) > 0.01) {
        return res.status(400).json({
          error: `${item.categoryName}: recyclable + non-recyclable (${round2(rec + non)} kg) must equal collected weight (${actual} kg)`,
        });
      }
      if (entry.recyclingCenterId && !centerMap.has(entry.recyclingCenterId)) {
        return res.status(400).json({ error: 'Selected recycling center is not active' });
      }
      item.recyclableWeight = rec;
      item.nonRecyclableWeight = non;
      item.recyclingCenterId = entry.recyclingCenterId || '';
      item.recyclingCenterName = centerMap.get(entry.recyclingCenterId) || '';
      item.processingNotes = entry.processingNotes || '';
      item.processingStatus = 'PROCESSED';
    }
    doc.timeline.push({ status: 'PROCESSING', note: 'Recycling data recorded' });
    await doc.save();
    res.json(doc);
  })
);

// Step 8: complete request
router.post(
  '/requests/:id/complete',
  asyncHandler(async (req, res) => {
    const doc = await ownedRequest(req, res);
    if (!doc) return;
    if (doc.status === 'COMPLETED') return res.json(doc);
    if (doc.status !== 'PAID') return res.status(400).json({ error: 'Only paid requests can be completed' });
    if (doc.items.some((i) => i.processingStatus !== 'PROCESSED')) {
      return res.status(400).json({ error: 'Record recycling for every waste category first' });
    }
    doc.status = 'COMPLETED';
    doc.timeline.push({ status: 'COMPLETED', note: 'Waste processing finished' });
    await doc.save();
    await notify(doc.customerId, {
      title: 'Recycling completed',
      message: `${doc.requestNumber} is completed. Recycling summary is now available.`,
      type: 'completed',
      link: `/dashboard/requests/${doc._id}`,
    });
    await notifyAdmins({
      title: 'Request completed',
      message: `${doc.requestNumber} was completed by ${req.user.name}`,
      type: 'completed',
      link: `/admin/requests/${doc._id}`,
    });
    res.json(doc);
  })
);

export default router;
