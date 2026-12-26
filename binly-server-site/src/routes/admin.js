import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { User, Category, Area, RecyclingCenter, CollectionRequest, Payment } from '../db.js';
import { requireAuth, requireRole, asyncHandler } from '../middleware/auth.js';
import { notify, parsePagination, escapeRegex } from '../utils/helpers.js';

const router = Router();
router.use(requireAuth, requireRole('admin'));

const round2 = (n) => Math.round(n * 100) / 100;

/* ------------------------------- Dashboard ------------------------------- */
router.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    const [
      customers,
      operators,
      statusAgg,
      wasteAgg,
      revenueAgg,
      monthlyRequests,
      monthlyRevenue,
      categoryDist,
      areaStats,
      centerPerf,
    ] = await Promise.all([
      User.countDocuments({ role: 'customer' }),
      User.countDocuments({ role: 'operator' }),
      CollectionRequest.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      CollectionRequest.aggregate([
        { $match: { status: { $in: ['COLLECTED', 'AWAITING_PAYMENT', 'PAID', 'COMPLETED'] } } },
        { $unwind: '$items' },
        {
          $group: {
            _id: null,
            collected: { $sum: { $ifNull: ['$items.actualWeight', 0] } },
            recycled: { $sum: { $ifNull: ['$items.recyclableWeight', 0] } },
            nonRecycled: { $sum: { $ifNull: ['$items.nonRecyclableWeight', 0] } },
          },
        },
      ]),
      Payment.aggregate([{ $match: { status: 'PAID' } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
      CollectionRequest.aggregate([
        {
          $group: {
            _id: { y: { $year: '$createdAt' }, m: { $month: '$createdAt' } },
            count: { $sum: 1 },
          },
        },
        { $sort: { '_id.y': -1, '_id.m': -1 } },
        { $limit: 24 },
        { $sort: { '_id.y': 1, '_id.m': 1 } },
      ]),
      Payment.aggregate([
        { $match: { status: 'PAID' } },
        {
          $group: {
            _id: { y: { $year: '$paidAt' }, m: { $month: '$paidAt' } },
            total: { $sum: '$amount' },
          },
        },
        { $sort: { '_id.y': -1, '_id.m': -1 } },
        { $limit: 24 },
        { $sort: { '_id.y': 1, '_id.m': 1 } },
      ]),
      CollectionRequest.aggregate([
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.categoryName',
            weight: { $sum: { $ifNull: ['$items.actualWeight', 0] } },
            requests: { $sum: 1 },
          },
        },
        { $sort: { weight: -1 } },
      ]),
      CollectionRequest.aggregate([
        { $project: { areaName: 1, weight: { $sum: '$items.estimatedWeight' } } },
        { $group: { _id: '$areaName', requests: { $sum: 1 }, weight: { $sum: '$weight' } } },
        { $sort: { requests: -1 } },
        { $limit: 10 },
      ]),
      CollectionRequest.aggregate([
        { $unwind: '$items' },
        { $match: { 'items.processingStatus': 'PROCESSED' } },
        {
          $group: {
            _id: { $ifNull: ['$items.recyclingCenterName', ''] },
            recycled: { $sum: { $ifNull: ['$items.recyclableWeight', 0] } },
            nonRecycled: { $sum: { $ifNull: ['$items.nonRecyclableWeight', 0] } },
            items: { $sum: 1 },
          },
        },
        { $sort: { recycled: -1 } },
      ]),
    ]);

    const byStatus = {};
    let totalRequests = 0;
    for (const s of statusAgg) {
      byStatus[s._id] = s.count;
      totalRequests += s.count;
    }
    const w = wasteAgg[0] || { collected: 0, recycled: 0, nonRecycled: 0 };
    const monthName = (id) => `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][(id.m || 1) - 1]} ${id.y}`;

    res.json({
      stats: {
        totalCustomers: customers,
        totalOperators: operators,
        totalRequests,
        pendingRequests: (byStatus.REQUESTED || 0) + (byStatus.APPROVED || 0),
        scheduledPickups: byStatus.SCHEDULED || 0,
        completedRequests: byStatus.COMPLETED || 0,
        totalWasteCollected: round2(w.collected),
        totalRecycledWaste: round2(w.recycled),
        totalRevenue: round2(revenueAgg[0]?.total || 0),
      },
      statusDistribution: Object.entries(byStatus).map(([name, value]) => ({ name, value })),
      monthlyRequests: monthlyRequests.map((m) => ({ month: monthName(m._id), count: m.count })),
      monthlyRevenue: monthlyRevenue.map((m) => ({ month: monthName(m._id), revenue: round2(m.total) })),
      categoryDistribution: categoryDist.map((c) => ({ name: c._id || 'Unknown', weight: round2(c.weight), requests: c.requests })),
      recycledVsNon: [
        { name: 'Recycled', value: round2(w.recycled) },
        { name: 'Non-recyclable', value: round2(w.nonRecycled) },
        { name: 'Not processed', value: round2(Math.max(0, w.collected - w.recycled - w.nonRecycled)) },
      ],
      areaStats,
      centerPerformance: centerPerf.map((c) => ({ name: c._id || 'Unassigned', recycled: round2(c.recycled), nonRecycled: round2(c.nonRecycled), items: c.items })),
    });
  })
);

/* ------------------------------- Categories ------------------------------ */
const categorySchema = z.object({
  name: z.string().trim().min(2, 'Category name is required'),
  description: z.string().trim().min(5, 'Description is required'),
  image: z.string().min(1, 'Category image is required'),
  pricePerKg: z.coerce.number().min(0, 'Price must be 0 or more'),
  examples: z.union([z.array(z.string()), z.string()]).optional().default([]),
  active: z.boolean().optional().default(true),
});

const normalizeExamples = (ex) =>
  Array.isArray(ex)
    ? ex.map((s) => s.trim()).filter(Boolean)
    : String(ex || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

router.get(
  '/categories',
  asyncHandler(async (req, res) => {
    const { search = '', status = 'ALL' } = req.query;
    const filter = {};
    if (status === 'ACTIVE') filter.active = true;
    if (status === 'INACTIVE') filter.active = false;
    if (search) filter.name = { $regex: escapeRegex(search), $options: 'i' };
    const items = await Category.find(filter).sort({ createdAt: -1 }).lean();
    res.json({ items, total: items.length });
  })
);

router.get(
  '/categories/:id',
  asyncHandler(async (req, res) => {
    const cat = await Category.findById(req.params.id).lean().catch(() => null);
    if (!cat) return res.status(404).json({ error: 'Category not found' });
    res.json(cat);
  })
);

router.post(
  '/categories',
  asyncHandler(async (req, res) => {
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const data = { ...parsed.data, examples: normalizeExamples(parsed.data.examples) };
    const exists = await Category.findOne({ name: data.name });
    if (exists) return res.status(409).json({ error: 'A category with this name already exists' });
    const cat = await Category.create(data);
    res.status(201).json(cat);
  })
);

router.put(
  '/categories/:id',
  asyncHandler(async (req, res) => {
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const data = { ...parsed.data, examples: normalizeExamples(parsed.data.examples) };
    const cat = await Category.findByIdAndUpdate(req.params.id, data, { new: true }).catch(() => null);
    if (!cat) return res.status(404).json({ error: 'Category not found' });
    res.json(cat);
  })
);

router.delete(
  '/categories/:id',
  asyncHandler(async (req, res) => {
    const cat = await Category.findById(req.params.id).catch(() => null);
    if (!cat) return res.status(404).json({ error: 'Category not found' });
    const used = await CollectionRequest.exists({ 'items.categoryId': String(cat._id) });
    if (used) {
      cat.active = false;
      await cat.save();
      return res.json({ deactivated: true, message: 'Category is used in collection records, so it was deactivated instead of deleted.', category: cat });
    }
    await cat.deleteOne();
    res.json({ deleted: true, message: 'Category deleted' });
  })
);

/* ------------------------------- Operators ------------------------------- */
const operatorSchema = z.object({
  name: z.string().trim().min(2, 'Full name is required'),
  email: z.string().trim().email('Valid email is required'),
  phone: z.string().trim().min(6, 'Phone number is required'),
  password: z.string().min(8, 'Temporary password must be at least 8 characters'),
});

router.get(
  '/operators',
  asyncHandler(async (req, res) => {
    const { search = '', status = 'ALL' } = req.query;
    const filter = { role: 'operator' };
    if (status === 'ACTIVE') filter.active = { $ne: false };
    if (status === 'INACTIVE') filter.active = false;
    if (search) {
      const rx = escapeRegex(search);
      filter.$or = [{ name: { $regex: rx, $options: 'i' } }, { email: { $regex: rx, $options: 'i' } }];
    }
    const operators = await User.find(filter).sort({ createdAt: -1 }).lean();
    const stats = await CollectionRequest.aggregate([
      { $match: { assignedOperatorId: { $in: operators.map((o) => String(o._id)) } } },
      {
        $group: {
          _id: '$assignedOperatorId',
          assigned: { $sum: 1 },
          completed: { $sum: { $cond: [{ $eq: ['$status', 'COMPLETED'] }, 1, 0] } },
          active: { $sum: { $cond: [{ $in: ['$status', ['APPROVED', 'SCHEDULED', 'COLLECTED', 'AWAITING_PAYMENT']] }, 1, 0] } },
        },
      },
    ]);
    const statMap = new Map(stats.map((s) => [s._id, s]));
    const items = operators.map((o) => ({
      id: String(o._id),
      name: o.name,
      email: o.email,
      phone: o.phone || '',
      role: o.role,
      active: o.active !== false,
      image: o.image || '',
      createdAt: o.createdAt,
      stats: {
        assigned: statMap.get(String(o._id))?.assigned || 0,
        completed: statMap.get(String(o._id))?.completed || 0,
        active: statMap.get(String(o._id))?.active || 0,
      },
    }));
    res.json({ items, total: items.length });
  })
);

router.get(
  '/operators/:id',
  asyncHandler(async (req, res) => {
    const o = await User.findOne({ _id: req.params.id, role: 'operator' }).lean().catch(() => null);
    if (!o) return res.status(404).json({ error: 'Operator not found' });
    const [requests, statsAgg] = await Promise.all([
      CollectionRequest.find({ assignedOperatorId: String(o._id) }).sort({ createdAt: -1 }).limit(20).lean(),
      CollectionRequest.aggregate([
        { $match: { assignedOperatorId: String(o._id) } },
        {
          $group: {
            _id: null,
            assigned: { $sum: 1 },
            completed: { $sum: { $cond: [{ $eq: ['$status', 'COMPLETED'] }, 1, 0] } },
            active: { $sum: { $cond: [{ $in: ['$status', ['APPROVED', 'SCHEDULED', 'COLLECTED', 'AWAITING_PAYMENT']] }, 1, 0] } },
          },
        },
      ]),
    ]);
    const st = statsAgg[0] || {};
    res.json({
      id: String(o._id),
      name: o.name,
      email: o.email,
      phone: o.phone || '',
      active: o.active !== false,
      image: o.image || '',
      createdAt: o.createdAt,
      stats: {
        assigned: st.assigned || 0,
        completed: st.completed || 0,
        active: st.active || 0,
      },
      requests,
    });
  })
);

async function createAuthUser(payload) {
  const url = `${(process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/+$/, '')}/api/internal/users`;
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-internal-secret': process.env.INTERNAL_SECRET || '' },
    body: JSON.stringify(payload),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Failed to create account');
  return data;
}

router.post(
  '/operators',
  asyncHandler(async (req, res) => {
    const parsed = operatorSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const email = parsed.data.email.toLowerCase();
    const exists = await User.findOne({ email }).lean();
    if (exists) return res.status(409).json({ error: 'An account with this email already exists' });

    let created;
    try {
      created = await createAuthUser({
        name: parsed.data.name,
        email,
        password: parsed.data.password,
        phone: parsed.data.phone,
        role: 'operator',
      });
    } catch (e) {
      return res.status(502).json({ error: e.message });
    }
    const user = await User.findByIdAndUpdate(
      created.id,
      { role: 'operator', phone: parsed.data.phone, active: true },
      { new: true }
    ).lean();
    res.status(201).json({
      id: String(user._id),
      name: user.name,
      email: user.email,
      phone: user.phone,
      active: user.active !== false,
      role: user.role,
    });
  })
);

router.patch(
  '/operators/:id',
  asyncHandler(async (req, res) => {
    const { name, phone, active } = req.body || {};
    const update = {};
    if (typeof name === 'string' && name.trim().length >= 2) update.name = name.trim();
    if (typeof phone === 'string') update.phone = phone.trim();
    if (typeof active === 'boolean') update.active = active;
    if (!Object.keys(update).length) return res.status(400).json({ error: 'Nothing to update' });
    const o = await User.findOneAndUpdate({ _id: req.params.id, role: 'operator' }, update, { new: true }).catch(() => null);
    if (!o) return res.status(404).json({ error: 'Operator not found' });
    res.json({ id: String(o._id), name: o.name, email: o.email, phone: o.phone || '', active: o.active !== false });
  })
);

router.delete(
  '/operators/:id',
  asyncHandler(async (req, res) => {
    const o = await User.findOne({ _id: req.params.id, role: 'operator' }).catch(() => null);
    if (!o) return res.status(404).json({ error: 'Operator not found' });
    const used = await CollectionRequest.exists({ assignedOperatorId: String(o._id) });
    if (used) {
      o.active = false;
      await o.save();
      return res.json({ deactivated: true, message: 'Operator has collection records, so the account was deactivated instead of deleted.' });
    }
    const db = mongoose.connection.db;
    const userRef = { $in: [String(o._id), o._id] };
    await db.collection('session').deleteMany({ userId: userRef });
    await db.collection('account').deleteMany({ userId: userRef });
    await o.deleteOne();
    res.json({ deleted: true, message: 'Operator deleted' });
  })
);

/* --------------------------------- Areas --------------------------------- */
const areaSchema = z.object({
  name: z.string().trim().min(2, 'Area name is required'),
  city: z.string().trim().min(2, 'City or district is required'),
  description: z.string().trim().optional().default(''),
  active: z.boolean().optional().default(true),
});

router.get(
  '/areas',
  asyncHandler(async (req, res) => {
    const { search = '', status = 'ALL' } = req.query;
    const filter = {};
    if (status === 'ACTIVE') filter.active = true;
    if (status === 'INACTIVE') filter.active = false;
    if (search) {
      const rx = escapeRegex(search);
      filter.$or = [{ name: { $regex: rx, $options: 'i' } }, { city: { $regex: rx, $options: 'i' } }];
    }
    const items = await Area.find(filter).sort({ createdAt: -1 }).lean();
    res.json({ items, total: items.length });
  })
);

router.post(
  '/areas',
  asyncHandler(async (req, res) => {
    const parsed = areaSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const area = await Area.create(parsed.data);
    res.status(201).json(area);
  })
);

router.put(
  '/areas/:id',
  asyncHandler(async (req, res) => {
    const parsed = areaSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const area = await Area.findByIdAndUpdate(req.params.id, parsed.data, { new: true }).catch(() => null);
    if (!area) return res.status(404).json({ error: 'Area not found' });
    res.json(area);
  })
);

router.delete(
  '/areas/:id',
  asyncHandler(async (req, res) => {
    const area = await Area.findById(req.params.id).catch(() => null);
    if (!area) return res.status(404).json({ error: 'Area not found' });
    const used = await CollectionRequest.exists({ areaId: String(area._id) });
    if (used) return res.status(409).json({ error: 'Area is used in collection records. Deactivate it instead.' });
    await area.deleteOne();
    res.json({ deleted: true, message: 'Area deleted' });
  })
);

/* --------------------------- Recycling centers --------------------------- */
router.get(
  '/recycling-centers',
  asyncHandler(async (req, res) => {
    const items = await RecyclingCenter.find().sort({ name: 1 }).lean();
    res.json({ items, total: items.length });
  })
);
router.post(
  '/recycling-centers',
  asyncHandler(async (req, res) => {
    const { name, address = '', active = true } = req.body || {};
    if (!name || String(name).trim().length < 2) return res.status(400).json({ error: 'Center name is required' });
    const c = await RecyclingCenter.create({ name: String(name).trim(), address, active: !!active });
    res.status(201).json(c);
  })
);
router.put(
  '/recycling-centers/:id',
  asyncHandler(async (req, res) => {
    const { name, address = '', active = true } = req.body || {};
    if (!name || String(name).trim().length < 2) return res.status(400).json({ error: 'Center name is required' });
    const c = await RecyclingCenter.findByIdAndUpdate(req.params.id, { name: String(name).trim(), address, active: !!active }, { new: true }).catch(() => null);
    if (!c) return res.status(404).json({ error: 'Center not found' });
    res.json(c);
  })
);
router.delete(
  '/recycling-centers/:id',
  asyncHandler(async (req, res) => {
    const c = await RecyclingCenter.findByIdAndDelete(req.params.id).catch(() => null);
    if (!c) return res.status(404).json({ error: 'Center not found' });
    res.json({ deleted: true });
  })
);

/* ---------------------------- Collection requests ---------------------------- */
router.get(
  '/requests',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query);
    const { search = '', status = 'ALL', paymentStatus = 'ALL', operatorId = '', sort = 'newest' } = req.query;
    const filter = {};
    if (status && status !== 'ALL') filter.status = status;
    if (paymentStatus && paymentStatus !== 'ALL') filter.paymentStatus = paymentStatus;
    if (operatorId) filter.assignedOperatorId = operatorId;
    if (search) {
      const rx = escapeRegex(search);
      filter.$or = [
        { requestNumber: { $regex: rx, $options: 'i' } },
        { customerName: { $regex: rx, $options: 'i' } },
        { customerEmail: { $regex: rx, $options: 'i' } },
      ];
    }
    const sortMap = { newest: { createdAt: -1 }, oldest: { createdAt: 1 }, pickup: { preferredDate: 1 }, fee: { finalFee: -1 } };
    const [items, total] = await Promise.all([
      CollectionRequest.find(filter).sort(sortMap[sort] || sortMap.newest).skip(skip).limit(limit).lean(),
      CollectionRequest.countDocuments(filter),
    ]);
    res.json({ items, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) });
  })
);

router.get(
  '/requests/:id',
  asyncHandler(async (req, res) => {
    const doc = await CollectionRequest.findById(req.params.id).lean().catch(() => null);
    if (!doc) return res.status(404).json({ error: 'Request not found' });
    const payments = await Payment.find({ requestId: String(doc._id) }).sort({ createdAt: -1 }).lean();
    const operators = await User.find({ role: 'operator', active: { $ne: false } }, { name: 1, email: 1, phone: 1 }).lean();
    res.json({ ...doc, payments, operators });
  })
);

router.post(
  '/requests/:id/approve',
  asyncHandler(async (req, res) => {
    const { operatorId } = req.body || {};
    const doc = await CollectionRequest.findById(req.params.id).catch(() => null);
    if (!doc) return res.status(404).json({ error: 'Request not found' });
    if (doc.status !== 'REQUESTED') return res.status(400).json({ error: 'Only new requests can be approved' });
    if (!operatorId) return res.status(400).json({ error: 'Select an operator to assign' });
    const operator = await User.findOne({ _id: operatorId, role: 'operator', active: { $ne: false } }).catch(() => null);
    if (!operator) return res.status(400).json({ error: 'Selected operator is not active' });

    doc.assignedOperatorId = String(operator._id);
    doc.assignedOperatorName = operator.name;
    doc.assignedOperatorPhone = operator.phone || '';
    doc.status = 'APPROVED';
    doc.timeline.push({ status: 'APPROVED', note: `Approved and assigned to ${operator.name}` });
    await doc.save();

    await notify(doc.customerId, {
      title: 'Request approved',
      message: `${doc.requestNumber} was approved. Operator ${operator.name} will contact you to schedule pickup.`,
      type: 'approved',
      link: `/dashboard/requests/${doc._id}`,
    });
    await notify(String(operator._id), {
      title: 'New assigned request',
      message: `You were assigned to ${doc.requestNumber} (${doc.areaName})`,
      type: 'assigned',
      link: `/operator/requests/${doc._id}`,
    });
    res.json(doc);
  })
);

router.post(
  '/requests/:id/reject',
  asyncHandler(async (req, res) => {
    const reason = String(req.body?.reason || '').trim();
    if (reason.length < 3) return res.status(400).json({ error: 'Rejection reason is required' });
    const doc = await CollectionRequest.findById(req.params.id).catch(() => null);
    if (!doc) return res.status(404).json({ error: 'Request not found' });
    if (!['REQUESTED', 'APPROVED', 'SCHEDULED'].includes(doc.status)) {
      return res.status(400).json({ error: 'This request can no longer be rejected' });
    }
    doc.status = 'REJECTED';
    doc.rejectionReason = reason.slice(0, 500);
    doc.timeline.push({ status: 'REJECTED', note: doc.rejectionReason });
    await doc.save();
    await notify(doc.customerId, {
      title: 'Request rejected',
      message: `${doc.requestNumber} was rejected: ${doc.rejectionReason}`,
      type: 'rejected',
      link: `/dashboard/requests/${doc._id}`,
    });
    if (doc.assignedOperatorId) {
      await notify(doc.assignedOperatorId, {
        title: 'Request rejected',
        message: `${doc.requestNumber} was rejected by admin`,
        type: 'rejected',
        link: `/operator/requests/${doc._id}`,
      });
    }
    res.json(doc);
  })
);

router.post(
  '/requests/:id/reassign',
  asyncHandler(async (req, res) => {
    const { operatorId } = req.body || {};
    const doc = await CollectionRequest.findById(req.params.id).catch(() => null);
    if (!doc) return res.status(404).json({ error: 'Request not found' });
    if (!['APPROVED', 'SCHEDULED'].includes(doc.status)) {
      return res.status(400).json({ error: 'Operator can be reassigned only before collection starts' });
    }
    const operator = await User.findOne({ _id: operatorId, role: 'operator', active: { $ne: false } }).catch(() => null);
    if (!operator) return res.status(400).json({ error: 'Selected operator is not active' });
    const previous = doc.assignedOperatorId;
    doc.assignedOperatorId = String(operator._id);
    doc.assignedOperatorName = operator.name;
    doc.assignedOperatorPhone = operator.phone || '';
    doc.timeline.push({ status: doc.status, note: `Reassigned to ${operator.name}` });
    await doc.save();
    await notify(String(operator._id), {
      title: 'New assigned request',
      message: `You were assigned to ${doc.requestNumber}`,
      type: 'assigned',
      link: `/operator/requests/${doc._id}`,
    });
    if (previous && previous !== String(operator._id)) {
      await notify(previous, {
        title: 'Request reassigned',
        message: `${doc.requestNumber} was reassigned to another operator`,
        type: 'assigned',
      });
    }
    await notify(doc.customerId, {
      title: 'Operator updated',
      message: `${doc.requestNumber} is now handled by ${operator.name}`,
      type: 'approved',
      link: `/dashboard/requests/${doc._id}`,
    });
    res.json(doc);
  })
);

router.post(
  '/requests/:id/cancel',
  asyncHandler(async (req, res) => {
    const doc = await CollectionRequest.findById(req.params.id).catch(() => null);
    if (!doc) return res.status(404).json({ error: 'Request not found' });
    if (!['REQUESTED', 'APPROVED', 'SCHEDULED'].includes(doc.status)) {
      return res.status(400).json({ error: 'Only requests before collection can be cancelled' });
    }
    doc.status = 'CANCELLED';
    doc.cancelReason = String(req.body?.reason || 'Cancelled by admin').slice(0, 300);
    doc.timeline.push({ status: 'CANCELLED', note: doc.cancelReason });
    await doc.save();
    await notify(doc.customerId, {
      title: 'Request cancelled',
      message: `${doc.requestNumber} was cancelled by admin: ${doc.cancelReason}`,
      type: 'cancelled',
      link: `/dashboard/requests/${doc._id}`,
    });
    if (doc.assignedOperatorId) {
      await notify(doc.assignedOperatorId, {
        title: 'Request cancelled',
        message: `${doc.requestNumber} was cancelled by admin`,
        type: 'cancelled',
        link: `/operator/requests/${doc._id}`,
      });
    }
    res.json(doc);
  })
);

router.delete(
  '/requests/:id',
  asyncHandler(async (req, res) => {
    const doc = await CollectionRequest.findById(req.params.id).catch(() => null);
    if (!doc) return res.status(404).json({ error: 'Request not found' });
    const hasRecord = ['COLLECTED', 'AWAITING_PAYMENT', 'PAID', 'COMPLETED'].includes(doc.status);
    const hasPayment = await Payment.exists({ requestId: String(doc._id) });
    if (hasRecord || hasPayment) {
      return res.status(409).json({ error: 'Requests with collection or payment records cannot be deleted' });
    }
    await doc.deleteOne();
    res.json({ deleted: true });
  })
);

export default router;
