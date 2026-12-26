import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import Stripe from 'stripe';
import { connectDB } from './src/db.js';
import publicRoutes from './src/routes/public.js';
import customerRoutes from './src/routes/customer.js';
import operatorRoutes from './src/routes/operator.js';
import adminRoutes from './src/routes/admin.js';
import paymentRoutes, { verifyAndFulfill } from './src/routes/payments.js';
import aiRoutes from './src/routes/ai.js';
import uploadRoutes from './src/routes/upload.js';

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT) || 5000;
const CLIENT_URL = (process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/+$/, '');

const allowedOrigins = [CLIENT_URL, 'http://127.0.0.1:3000', 'http://localhost:3000'];
app.use(
  cors({
    origin: (origin, cb) => (!origin || allowedOrigins.includes(origin) ? cb(null, true) : cb(new Error('Not allowed by CORS'))),
    credentials: true,
  })
);

// Stripe webhook needs the raw request body, so it is mounted before express.json()
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || '');
app.post('/api/webhooks/stripe', express.raw({ type: 'application/json' }), async (req, res) => {
  let event;
  try {
    const sig = req.headers['stripe-signature'];
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!webhookSecret || !sig) throw new Error('Stripe webhook signature is not configured');
    event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }
  try {
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      const session = event.data.object;
      if (session.payment_status === 'paid') await verifyAndFulfill(session.id);
    }
    res.json({ received: true });
  } catch (err) {
    console.error('Webhook handling failed:', err.message);
    res.status(500).json({ error: err.message });
  }
});

app.use(express.json({ limit: '2mb' }));
app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));

app.get('/', (req, res) => res.json({ name: 'Binly API', status: 'running' }));
app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

app.use('/api', publicRoutes);
app.use('/api/customer', customerRoutes);
app.use('/api/operator', operatorRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/upload', uploadRoutes);

app.use((req, res) => res.status(404).json({ error: 'Endpoint not found' }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  if (err?.name === 'CastError') return res.status(400).json({ error: 'Invalid identifier' });
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

async function start() {
  await connectDB();
  app.listen(PORT, () => console.log(`Binly API running on http://localhost:${PORT}`));
}

start().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
