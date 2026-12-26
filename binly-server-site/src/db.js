import mongoose from 'mongoose';

export async function connectDB(retries = 4) {
  const opts = {
    dbName: process.env.DB_NAME,
    serverSelectionTimeoutMS: 20000,
    connectTimeoutMS: 20000,
  };
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await mongoose.connect(process.env.MONGODB_URI, opts);
      console.log('MongoDB connected:', process.env.DB_NAME);
      return mongoose.connection;
    } catch (err) {
      console.error(`MongoDB connection attempt ${attempt}/${retries} failed: ${err.message}`);
      await mongoose.disconnect().catch(() => {});
      if (attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

const opts = { timestamps: true, versionKey: false };

// Better Auth "user" collection (read / light updates from Express)
const userSchema = new mongoose.Schema(
  {
    name: String,
    email: { type: String, index: true },
    emailVerified: Boolean,
    image: String,
    role: { type: String, default: 'customer' },
    phone: String,
    active: { type: Boolean, default: true },
  },
  { collection: 'user', timestamps: true, versionKey: false, strict: false }
);

const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    image: { type: String, required: true },
    pricePerKg: { type: Number, required: true, min: 0 },
    examples: { type: [String], default: [] },
    active: { type: Boolean, default: true },
  },
  opts
);

const areaSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    active: { type: Boolean, default: true },
  },
  opts
);

const recyclingCenterSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    address: { type: String, default: '' },
    active: { type: Boolean, default: true },
  },
  opts
);

const itemSchema = new mongoose.Schema(
  {
    categoryId: { type: String, required: true },
    categoryName: String,
    categoryImage: String,
    pricePerKg: { type: Number, required: true },
    estimatedWeight: { type: Number, required: true, min: 0 },
    description: { type: String, default: '' },
    image: { type: String, default: '' },
    actualWeight: { type: Number, default: null },
    recyclableWeight: { type: Number, default: null },
    nonRecyclableWeight: { type: Number, default: null },
    recyclingCenterId: { type: String, default: '' },
    recyclingCenterName: { type: String, default: '' },
    processingNotes: { type: String, default: '' },
    processingStatus: { type: String, enum: ['PENDING', 'PROCESSED'], default: 'PENDING' },
  },
  { _id: true }
);

const timelineSchema = new mongoose.Schema(
  { status: String, at: { type: Date, default: Date.now }, note: String },
  { _id: false }
);

const requestSchema = new mongoose.Schema(
  {
    requestNumber: { type: String, required: true, unique: true, index: true },
    customerId: { type: String, required: true, index: true },
    customerName: String,
    customerEmail: String,
    customerPhone: String,
    items: [itemSchema],
    areaId: { type: String, required: true },
    areaName: String,
    address: { type: String, required: true },
    city: { type: String, default: '' },
    preferredDate: { type: Date, required: true },
    preferredTimeSlot: { type: String, required: true },
    instructions: { type: String, default: '' },
    status: {
      type: String,
      enum: [
        'REQUESTED',
        'APPROVED',
        'REJECTED',
        'SCHEDULED',
        'COLLECTED',
        'AWAITING_PAYMENT',
        'PAID',
        'COMPLETED',
        'CANCELLED',
      ],
      default: 'REQUESTED',
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: ['UNPAID', 'PENDING', 'PAID', 'FAILED'],
      default: 'UNPAID',
    },
    estimatedFee: { type: Number, default: 0 },
    finalFee: { type: Number, default: 0 },
    assignedOperatorId: { type: String, default: '', index: true },
    assignedOperatorName: { type: String, default: '' },
    assignedOperatorPhone: { type: String, default: '' },
    scheduledDate: { type: Date, default: null },
    scheduledTimeSlot: { type: String, default: '' },
    collectionProof: { type: String, default: '' },
    collectionNotes: { type: String, default: '' },
    collectedAt: { type: Date, default: null },
    rejectionReason: { type: String, default: '' },
    cancelReason: { type: String, default: '' },
    // Internal short-lived lock preventing concurrent Stripe Checkout sessions for one request.
    checkoutLockId: { type: String, default: '', select: false },
    checkoutLockedUntil: { type: Date, default: null, select: false },
    timeline: [timelineSchema],
  },
  { timestamps: true, versionKey: false }
);

const paymentSchema = new mongoose.Schema(
  {
    requestId: { type: String, required: true, index: true },
    requestNumber: String,
    customerId: { type: String, required: true, index: true },
    customerName: String,
    amount: { type: Number, required: true },
    currency: { type: String, default: 'usd' },
    method: { type: String, default: 'card' },
    transactionId: { type: String, default: '', index: true },
    sessionId: { type: String, default: '', index: true },
    status: { type: String, enum: ['PENDING', 'PAID', 'FAILED'], default: 'PENDING', index: true },
    paidAt: { type: Date, default: null },
    gatewayResponse: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true, versionKey: false }
);

// At most one successful payment may ever exist for a collection request.
paymentSchema.index(
  { requestId: 1, status: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'PAID' },
    name: 'uniq_paid_payment_per_request',
  }
);

const notificationSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    title: { type: String, required: true },
    message: { type: String, default: '' },
    type: { type: String, default: 'info' },
    link: { type: String, default: '' },
    read: { type: Boolean, default: false },
  },
  { timestamps: true, versionKey: false }
);

export const User = mongoose.model('User', userSchema);
export const Category = mongoose.model('Category', categorySchema);
export const Area = mongoose.model('Area', areaSchema);
export const RecyclingCenter = mongoose.model('RecyclingCenter', recyclingCenterSchema);
export const CollectionRequest = mongoose.model('CollectionRequest', requestSchema);
export const Payment = mongoose.model('Payment', paymentSchema);
export const Notification = mongoose.model('Notification', notificationSchema);
