import { Router } from 'express';
import Stripe from 'stripe';
import { CollectionRequest, Payment } from '../db.js';
import { requireAuth, requireRole, asyncHandler } from '../middleware/auth.js';
import { notify, parsePagination } from '../utils/helpers.js';

const router = Router();
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || '');
const CLIENT_URL = (process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/+$/, '');
const round2 = (n) => Math.round(n * 100) / 100;

/**
 * Verify a Stripe checkout session on the server and mark the payment PAID.
 * Idempotent: repeated calls / webhooks never create a second successful payment.
 */
export async function verifyAndFulfill(sessionId, expectedCustomerId = null) {
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  const requestId = session.metadata?.requestId;
  const customerId = session.metadata?.customerId;
  if (!requestId || !customerId) throw new Error('Invalid payment session metadata');
  if (expectedCustomerId && customerId !== expectedCustomerId) throw new Error('Access denied');

  const doc = await CollectionRequest.findById(requestId).catch(() => null);
  if (!doc) throw new Error('Collection request not found');
  if (doc.customerId !== customerId) throw new Error('Payment session does not match request owner');

  // Already paid? Return success without creating another payment
  if (doc.paymentStatus === 'PAID') {
    return { paid: true, alreadyProcessed: true, requestId: String(doc._id), requestNumber: doc.requestNumber };
  }

  if (session.payment_status !== 'paid') {
    // Mark the attempt as failed so the customer can retry
    await Payment.updateOne(
      { sessionId },
      { $set: { status: 'FAILED', gatewayResponse: { payment_status: session.payment_status } } }
    );
    return { paid: false, reason: 'Payment was not completed', requestId: String(doc._id) };
  }

  const amount = round2((session.amount_total || 0) / 100);
  if (Math.abs(amount - doc.finalFee) > 0.01) throw new Error('Paid amount does not match final fee');
  if (doc.status !== 'AWAITING_PAYMENT') throw new Error('Request is not awaiting payment');

  const paidExists = await Payment.exists({ requestId: String(doc._id), status: 'PAID' });
  if (paidExists) return { paid: true, alreadyProcessed: true, requestId: String(doc._id), requestNumber: doc.requestNumber };

  const transactionId = typeof session.payment_intent === 'string' ? session.payment_intent : session.id;
  const method = session.payment_method_types?.[0] || 'card';

  await Payment.findOneAndUpdate(
    { sessionId },
    {
      $set: {
        requestId: String(doc._id),
        requestNumber: doc.requestNumber,
        customerId,
        customerName: doc.customerName,
        amount,
        currency: session.currency || 'usd',
        method,
        transactionId,
        sessionId,
        status: 'PAID',
        paidAt: new Date(),
        gatewayResponse: {
          payment_status: session.payment_status,
          amount_total: session.amount_total,
          currency: session.currency,
          payment_intent: transactionId,
        },
      },
    },
    { upsert: true, new: true }
  );

  doc.paymentStatus = 'PAID';
  doc.status = 'PAID';
  doc.timeline.push({ status: 'PAID', note: `Payment verified (${transactionId})` });
  await doc.save();

  await notify(doc.customerId, {
    title: 'Payment completed',
    message: `Payment of $${amount.toFixed(2)} for ${doc.requestNumber} was verified.`,
    type: 'payment',
    link: `/dashboard/payments`,
  });
  if (doc.assignedOperatorId) {
    await notify(doc.assignedOperatorId, {
      title: 'Payment received',
      message: `${doc.requestNumber} is paid. Record recycling for the collected waste.`,
      type: 'payment',
      link: `/operator/recycling`,
    });
  }
  return { paid: true, requestId: String(doc._id), requestNumber: doc.requestNumber, amount };
}

/* ----------------------------- Customer routes ---------------------------- */

// Create a Stripe Checkout session for a request in AWAITING_PAYMENT
router.post(
  '/checkout',
  requireAuth,
  requireRole('customer'),
  asyncHandler(async (req, res) => {
    const { requestId } = req.body || {};
    const doc = await CollectionRequest.findById(requestId).catch(() => null);
    if (!doc) return res.status(404).json({ error: 'Request not found' });
    if (doc.customerId !== req.user.id) return res.status(403).json({ error: 'Access denied' });
    if (doc.paymentStatus === 'PAID') return res.status(400).json({ error: 'This request is already paid' });
    if (doc.status !== 'AWAITING_PAYMENT') return res.status(400).json({ error: 'This request is not awaiting payment' });
    if (!doc.finalFee || doc.finalFee <= 0) return res.status(400).json({ error: 'Final fee is not available' });

    // Mark any earlier pending attempt as failed before starting a new session
    await Payment.updateMany({ requestId: String(doc._id), status: 'PENDING' }, { $set: { status: 'FAILED' } });

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: { name: `Binly waste collection ${doc.requestNumber}` },
            unit_amount: Math.round(doc.finalFee * 100),
          },
          quantity: 1,
        },
      ],
      metadata: { requestId: String(doc._id), customerId: req.user.id, requestNumber: doc.requestNumber },
      success_url: `${CLIENT_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${CLIENT_URL}/payment/cancelled?requestId=${doc._id}`,
    });

    await Payment.create({
      requestId: String(doc._id),
      requestNumber: doc.requestNumber,
      customerId: req.user.id,
      customerName: doc.customerName,
      amount: doc.finalFee,
      currency: 'usd',
      sessionId: session.id,
      status: 'PENDING',
    });
    doc.paymentStatus = 'PENDING';
    await doc.save();
    res.json({ url: session.url, sessionId: session.id });
  })
);

// Verify payment when the customer returns from Stripe
router.get(
  '/verify',
  requireAuth,
  asyncHandler(async (req, res) => {
    const sessionId = String(req.query.session_id || '');
    if (!sessionId) return res.status(400).json({ error: 'Missing session id' });
    try {
      const result = await verifyAndFulfill(sessionId, req.user.id);
      res.json(result);
    } catch (e) {
      res.status(400).json({ error: e.message || 'Unable to verify payment' });
    }
  })
);

// Mark a cancelled checkout attempt as FAILED (retry allowed)
router.post(
  '/cancel',
  requireAuth,
  requireRole('customer'),
  asyncHandler(async (req, res) => {
    const { requestId } = req.body || {};
    const doc = await CollectionRequest.findById(requestId).catch(() => null);
    if (!doc) return res.status(404).json({ error: 'Request not found' });
    if (doc.customerId !== req.user.id) return res.status(403).json({ error: 'Access denied' });
    if (doc.paymentStatus === 'PAID') return res.json({ ok: true });
    await Payment.updateMany({ requestId: String(doc._id), status: 'PENDING' }, { $set: { status: 'FAILED' } });
    doc.paymentStatus = 'FAILED';
    await doc.save();
    res.json({ ok: true });
  })
);

// My payments
router.get(
  '/my',
  requireAuth,
  requireRole('customer'),
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = { customerId: req.user.id, status: { $in: ['PAID', 'FAILED'] } };
    const [items, total] = await Promise.all([
      Payment.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Payment.countDocuments(filter),
    ]);
    res.json({ items, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) });
  })
);

/* -------------------------- Admin payment listing ------------------------- */
router.get(
  '/',
  requireAuth,
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query);
    const [items, total] = await Promise.all([
      Payment.find({}).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Payment.countDocuments(),
    ]);
    res.json({ items, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) });
  })
);

export default router;
