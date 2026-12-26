import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import Stripe from 'stripe';
import { CollectionRequest, Payment } from '../db.js';
import { requireAuth, requireRole, asyncHandler } from '../middleware/auth.js';
import { notify, notifyAdmins, parsePagination } from '../utils/helpers.js';

const router = Router();
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || '');
const CLIENT_URL = (process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/+$/, '');
const round2 = (n) => Math.round(n * 100) / 100;
const CHECKOUT_LOCK_MS = 60_000;

/**
 * Save the single successful payment for a request.
 *
 * The partial unique index on { requestId, status: 'PAID' } is the final guard:
 * if a second paid session ever reaches this point, the duplicate row is rejected
 * and the existing successful payment is returned instead.
 */
async function savePaidPayment({ doc, session, sessionId, amount, transactionId, method, customerId }) {
  const fields = {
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
  };

  try {
    return await Payment.findOneAndUpdate(
      { sessionId },
      { $set: fields },
      { upsert: true, new: true }
    );
  } catch (err) {
    if (err?.code !== 11000) throw err;

    const existingPaid = await Payment.findOne({ requestId: String(doc._id), status: 'PAID' }).lean();
    if (!existingPaid) throw err;

    // A different session already owns the successful payment for this request.
    // Mark this attempt as a duplicate/failed charge rather than creating a second PAID record.
    if (existingPaid.sessionId !== sessionId) {
      await Payment.updateOne(
        { sessionId, status: { $ne: 'PAID' } },
        {
          $set: {
            status: 'FAILED',
            gatewayResponse: {
              payment_status: session.payment_status,
              duplicate_of: existingPaid.sessionId || String(existingPaid._id),
            },
          },
        }
      );
      console.error(
        `Duplicate paid Stripe checkout session ${sessionId} for request ${doc.requestNumber}; existing payment ${existingPaid._id}`
      );
    }
    return existingPaid;
  }
}

/**
 * Expire older open Checkout Sessions for a request before creating a new one.
 * If an earlier session already completed, verify it first so the customer is not charged twice.
 */
async function expirePendingCheckouts(requestId) {
  const pending = await Payment.find({ requestId, status: 'PENDING' }).select({ sessionId: 1 }).lean();
  for (const p of pending) {
    if (!p.sessionId) continue;
    try {
      await stripe.checkout.sessions.expire(p.sessionId);
    } catch {
      try {
        const oldSession = await stripe.checkout.sessions.retrieve(p.sessionId);
        if (oldSession.status === 'complete' && oldSession.payment_status === 'paid') {
          await verifyAndFulfill(p.sessionId).catch((err) => {
            console.error(`Could not verify completed checkout session ${p.sessionId}:`, err.message);
          });
        }
      } catch {
        // Session is missing, already expired, or no longer accessible.
      }
    }
  }
  await Payment.updateMany({ requestId, status: 'PENDING' }, { $set: { status: 'FAILED' } });
}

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

  if (session.payment_status !== 'paid') {
    // Mark the attempt as failed so the customer can retry, but never downgrade a PAID payment.
    await Payment.updateOne(
      { sessionId, status: { $ne: 'PAID' } },
      { $set: { status: 'FAILED', gatewayResponse: { payment_status: session.payment_status } } }
    );
    if (doc.paymentStatus === 'PAID') {
      return { paid: true, alreadyProcessed: true, requestId: String(doc._id), requestNumber: doc.requestNumber };
    }
    return { paid: false, reason: 'Payment was not completed', requestId: String(doc._id) };
  }

  const amount = round2((session.amount_total || 0) / 100);
  if (Math.abs(amount - doc.finalFee) > 0.01) throw new Error('Paid amount does not match final fee');

  const transactionId = typeof session.payment_intent === 'string' ? session.payment_intent : session.id;
  const method = session.payment_method_types?.[0] || 'card';

  // Atomically claim the AWAITING_PAYMENT -> PAID transition. Only one session can win,
  // even when the Stripe webhook and the browser /verify callback arrive together.
  let claimed = null;
  if (doc.paymentStatus !== 'PAID' && doc.status === 'AWAITING_PAYMENT') {
    claimed = await CollectionRequest.findOneAndUpdate(
      {
        _id: doc._id,
        customerId,
        status: 'AWAITING_PAYMENT',
        paymentStatus: { $ne: 'PAID' },
        finalFee: doc.finalFee,
      },
      {
        $set: { paymentStatus: 'PAID', status: 'PAID' },
        $push: { timeline: { status: 'PAID', note: `Payment verified (${transactionId})` } },
      },
      { new: true }
    );
  }

  if (!claimed) {
    const current = await CollectionRequest.findById(doc._id).catch(() => null);
    if (!current) throw new Error('Collection request not found');
    if (current.paymentStatus !== 'PAID') {
      throw new Error(current.status === 'AWAITING_PAYMENT'
        ? 'Could not update payment status. Please retry.'
        : 'Request is not awaiting payment');
    }

    const existingPaid = await Payment.findOne({ requestId: String(current._id), status: 'PAID' }).lean();
    if (existingPaid) {
      if (existingPaid.sessionId && existingPaid.sessionId !== sessionId) {
        console.error(
          `Duplicate paid Stripe checkout session ${sessionId} for request ${current.requestNumber}; existing payment ${existingPaid._id}`
        );
      }
      return {
        paid: true,
        alreadyProcessed: true,
        requestId: String(current._id),
        requestNumber: current.requestNumber,
      };
    }

    // Recover from a crash after the request was marked PAID but before the payment row was saved.
    await savePaidPayment({
      doc: current,
      session,
      sessionId,
      amount,
      transactionId,
      method,
      customerId,
    });
    return {
      paid: true,
      alreadyProcessed: true,
      requestId: String(current._id),
      requestNumber: current.requestNumber,
    };
  }

  await savePaidPayment({
    doc: claimed,
    session,
    sessionId,
    amount,
    transactionId,
    method,
    customerId,
  });

  await notify(claimed.customerId, {
    title: 'Payment completed',
    message: `Payment of $${amount.toFixed(2)} for ${claimed.requestNumber} was verified.`,
    type: 'payment',
    link: `/dashboard/payments`,
  });
  if (claimed.assignedOperatorId) {
    await notify(claimed.assignedOperatorId, {
      title: 'Payment received',
      message: `${claimed.requestNumber} is paid. Record recycling for the collected waste.`,
      type: 'payment',
      link: `/operator/recycling`,
    });
  }
  await notifyAdmins({
    title: 'Payment completed',
    message: `${claimed.customerName || 'A customer'} paid $${amount.toFixed(2)} for ${claimed.requestNumber}.`,
    type: 'payment',
    link: `/admin/requests/${claimed._id}`,
  });
  return { paid: true, requestId: String(claimed._id), requestNumber: claimed.requestNumber, amount };
}

/* ----------------------------- Customer routes ---------------------------- */

// Create a Stripe Checkout session for a request in AWAITING_PAYMENT
router.post(
  '/checkout',
  requireAuth,
  requireRole('customer'),
  asyncHandler(async (req, res) => {
    const { requestId: bodyRequestId } = req.body || {};
    const doc = await CollectionRequest.findById(bodyRequestId).catch(() => null);
    if (!doc) return res.status(404).json({ error: 'Request not found' });
    if (doc.customerId !== req.user.id) return res.status(403).json({ error: 'Access denied' });
    if (doc.paymentStatus === 'PAID') return res.status(400).json({ error: 'This request is already paid' });
    if (doc.status !== 'AWAITING_PAYMENT') return res.status(400).json({ error: 'This request is not awaiting payment' });
    if (!doc.finalFee || doc.finalFee <= 0) return res.status(400).json({ error: 'Final fee is not available' });

    const requestId = String(doc._id);
    const lockId = randomUUID();
    const now = new Date();
    const locked = await CollectionRequest.findOneAndUpdate(
      {
        _id: doc._id,
        customerId: req.user.id,
        status: 'AWAITING_PAYMENT',
        paymentStatus: { $ne: 'PAID' },
        $or: [{ checkoutLockedUntil: null }, { checkoutLockedUntil: { $lte: now } }],
      },
      { $set: { checkoutLockId: lockId, checkoutLockedUntil: new Date(now.getTime() + CHECKOUT_LOCK_MS) } },
      { new: true }
    ).catch(() => null);
    if (!locked) {
      return res.status(409).json({ error: 'A checkout is already in progress or this request is no longer awaiting payment. Please refresh and try again.' });
    }

    try {
      // Expire any earlier pending Checkout Session so an old tab cannot charge the customer twice.
      await expirePendingCheckouts(requestId);

      const latest = await CollectionRequest.findById(requestId).select('status paymentStatus').lean();
      if (!latest || latest.paymentStatus === 'PAID' || latest.status !== 'AWAITING_PAYMENT') {
        return res.status(409).json({ error: 'This request is no longer awaiting payment.' });
      }

      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        line_items: [
          {
            price_data: {
              currency: 'usd',
              product_data: { name: `Binly waste collection ${locked.requestNumber}` },
              unit_amount: Math.round(locked.finalFee * 100),
            },
            quantity: 1,
          },
        ],
        metadata: { requestId, customerId: req.user.id, requestNumber: locked.requestNumber },
        success_url: `${CLIENT_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${CLIENT_URL}/payment/cancelled?requestId=${requestId}`,
      });

      let payment;
      try {
        payment = await Payment.create({
          requestId,
          requestNumber: locked.requestNumber,
          customerId: req.user.id,
          customerName: locked.customerName,
          amount: locked.finalFee,
          currency: 'usd',
          sessionId: session.id,
          status: 'PENDING',
        });
      } catch (err) {
        await stripe.checkout.sessions.expire(session.id).catch(() => {});
        throw err;
      }

      // Only publish PENDING if this checkout still owns the lock and the request is still unpaid.
      const marked = await CollectionRequest.updateOne(
        {
          _id: locked._id,
          checkoutLockId: lockId,
          status: 'AWAITING_PAYMENT',
          paymentStatus: { $ne: 'PAID' },
        },
        { $set: { paymentStatus: 'PENDING' } }
      );
      if (!marked.matchedCount) {
        await Payment.updateOne({ _id: payment._id }, { $set: { status: 'FAILED' } });
        await stripe.checkout.sessions.expire(session.id).catch(() => {});
        return res.status(409).json({ error: 'This request is no longer awaiting payment.' });
      }

      res.json({ url: session.url, sessionId: session.id });
    } finally {
      await CollectionRequest.updateOne(
        { _id: locked._id, checkoutLockId: lockId },
        { $set: { checkoutLockId: '', checkoutLockedUntil: null } }
      ).catch(() => {});
    }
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
    await CollectionRequest.updateOne(
      { _id: doc._id, paymentStatus: { $ne: 'PAID' } },
      { $set: { paymentStatus: 'FAILED' } }
    );
    await Payment.updateMany({ requestId: String(doc._id), status: 'PENDING' }, { $set: { status: 'FAILED' } });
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
