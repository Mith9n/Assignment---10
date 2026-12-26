import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB, Category, Area, RecyclingCenter, CollectionRequest, User, Notification, Payment } from './db.js';
import { generateRequestNumber } from './utils/helpers.js';

const CLIENT_URL = (process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/+$/, '');

const DEMO = {
  admin: { name: 'Binly Admin', email: 'admin@binly.app', phone: '+8801700000001', password: 'Admin@1234' },
  operator: { name: 'Rahim Operator', email: 'operator@binly.app', phone: '+8801700000002', password: 'Operator@1234' },
  operator2: { name: 'Karim Operator', email: 'operator2@binly.app', phone: '+8801700000003', password: 'Operator@1234' },
  customer: { name: 'Nadia Customer', email: 'customer@binly.app', phone: '+8801700000004', password: 'Customer@1234' },
};

async function createAdminOnce() {
  const res = await fetch(`${CLIENT_URL}/api/setup-admin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(DEMO.admin),
  });
  const data = await res.json().catch(() => ({}));
  if (res.ok) console.log('Admin created:', DEMO.admin.email);
  else if (res.status === 403) console.log('Admin already exists, skipping:', DEMO.admin.email);
  else throw new Error(`Admin setup failed: ${data.error || res.status}`);
}

async function createUserOnce(user, role) {
  const existing = await User.findOne({ email: user.email }).lean();
  if (existing) {
    console.log(`${role} already exists:`, user.email);
    return existing;
  }
  const res = await fetch(`${CLIENT_URL}/api/internal/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-internal-secret': process.env.INTERNAL_SECRET || '' },
    body: JSON.stringify({ ...user, role }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Create ${role} failed: ${data.error || res.status}`);
  console.log(`${role} created:`, user.email);
  return User.findById(data.id).lean();
}

async function seed() {
  // Wait for the Next.js server and Express server to be ready
  for (let i = 0; i < 30; i++) {
    try {
      const [a, b] = await Promise.all([
        fetch(`${CLIENT_URL}/api/setup-admin`, { method: 'GET' }),
        fetch(`http://localhost:${process.env.PORT || 5000}/api/health`),
      ]);
      if (b.ok) break;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 2000));
  }

  await createAdminOnce();
  const operator = await createUserOnce(DEMO.operator, 'operator');
  const operator2 = await createUserOnce(DEMO.operator2, 'operator');
  const customer = await createUserOnce(DEMO.customer, 'customer');

  // Categories
  if ((await Category.countDocuments()) === 0) {
    await Category.insertMany([
      {
        name: 'Plastic',
        description: 'Clean plastic bottles, containers, packaging and bags. Rinse food containers before pickup.',
        image: `${CLIENT_URL}/images/plastic.jpg`,
        pricePerKg: 0.8,
        examples: ['PET bottles', 'Plastic containers', 'Plastic bags', 'Detergent bottles'],
        active: true,
      },
      {
        name: 'Paper & Cardboard',
        description: 'Newspapers, office paper, magazines and cardboard boxes. Keep paper dry and flatten boxes.',
        image: `${CLIENT_URL}/images/paper.jpg`,
        pricePerKg: 0.4,
        examples: ['Newspapers', 'Cardboard boxes', 'Magazines', 'Office paper'],
        active: true,
      },
      {
        name: 'Glass',
        description: 'Glass bottles and jars of any color. Remove caps and rinse before collection.',
        image: `${CLIENT_URL}/images/glass.jpg`,
        pricePerKg: 0.3,
        examples: ['Glass bottles', 'Jars', 'Glass containers'],
        active: true,
      },
      {
        name: 'Metal',
        description: 'Aluminium cans, tins and clean scrap metal. Empty and rinse cans before pickup.',
        image: `${CLIENT_URL}/images/metal.jpg`,
        pricePerKg: 1.2,
        examples: ['Aluminium cans', 'Tin cans', 'Scrap metal', 'Foil trays'],
        active: true,
      },
      {
        name: 'Organic Waste',
        description: 'Food scraps, vegetable peels, garden trimmings and other compostable material.',
        image: `${CLIENT_URL}/images/organic.jpg`,
        pricePerKg: 0.25,
        examples: ['Food scraps', 'Fruit and vegetable peels', 'Garden leaves', 'Tea and coffee grounds'],
        active: true,
      },
      {
        name: 'E-Waste',
        description: 'Small electronics, chargers, cables and old devices. Remove personal data before disposal.',
        image: `${CLIENT_URL}/images/ewaste.jpg`,
        pricePerKg: 2.5,
        examples: ['Chargers and cables', 'Old phones', 'Keyboards', 'Small appliances'],
        active: true,
      },
    ]);
    console.log('Categories seeded');
  }

  // Areas
  if ((await Area.countDocuments()) === 0) {
    await Area.insertMany([
      { name: 'Dhanmondi', city: 'Dhaka', description: 'Residential streets and apartment buildings in Dhanmondi.', active: true },
      { name: 'Gulshan', city: 'Dhaka', description: 'Gulshan 1 and 2, including commercial buildings.', active: true },
      { name: 'Uttara', city: 'Dhaka', description: 'Sectors 1 to 14 in Uttara.', active: true },
      { name: 'Mirpur', city: 'Dhaka', description: 'Mirpur 1 to 14 residential areas.', active: true },
      { name: 'Chattogram Sadar', city: 'Chattogram', description: 'Central Chattogram city area.', active: true },
    ]);
    console.log('Areas seeded');
  }

  // Recycling centers
  if ((await RecyclingCenter.countDocuments()) === 0) {
    await RecyclingCenter.insertMany([
      { name: 'GreenLoop Recycling Center', address: 'Tejgaon Industrial Area, Dhaka', active: true },
      { name: 'EcoSort Materials', address: 'Keraniganj, Dhaka', active: true },
      { name: 'City Metal Works', address: 'Shyampur, Dhaka', active: true },
    ]);
    console.log('Recycling centers seeded');
  }

  // Sample requests (only when no requests exist)
  if ((await CollectionRequest.countDocuments()) === 0 && customer && operator) {
    const cats = await Category.find().lean();
    const areas = await Area.find().lean();
    const byName = (n) => cats.find((c) => c.name === n);
    const area = areas[0];
    const item = (name, est, actual = null) => {
      const c = byName(name);
      const base = {
        categoryId: String(c._id),
        categoryName: c.name,
        categoryImage: c.image,
        pricePerKg: c.pricePerKg,
        estimatedWeight: est,
        description: '',
        image: '',
        actualWeight: actual,
      };
      return base;
    };
    const round2 = (n) => Math.round(n * 100) / 100;
    const fee = (items) => round2(items.reduce((s, i) => s + i.estimatedWeight * i.pricePerKg, 0));
    const nextWeek = (days) => new Date(Date.now() + days * 86400000);

    const r1Items = [item('Plastic', 8), item('Paper & Cardboard', 12)];
    const r2Items = [item('Glass', 15)];
    const r3Items = [item('Metal', 10)];
    const r4Items = [item('Plastic', 18, 20), item('Organic Waste', 9, 10)];

    await CollectionRequest.insertMany([
      {
        requestNumber: await generateRequestNumber(),
        customerId: String(customer._id),
        customerName: customer.name,
        customerEmail: customer.email,
        customerPhone: customer.phone,
        items: r1Items,
        areaId: String(area._id),
        areaName: `${area.name}, ${area.city}`,
        city: area.city,
        address: 'House 12, Road 5, Dhanmondi',
        preferredDate: nextWeek(3),
        preferredTimeSlot: '10:00 AM - 12:00 PM',
        instructions: 'Call before arrival.',
        status: 'REQUESTED',
        paymentStatus: 'UNPAID',
        estimatedFee: fee(r1Items),
        timeline: [{ status: 'REQUESTED', note: 'Request submitted' }],
      },
      {
        requestNumber: await generateRequestNumber(),
        customerId: String(customer._id),
        customerName: customer.name,
        customerEmail: customer.email,
        customerPhone: customer.phone,
        items: r2Items,
        areaId: String(areas[1]?._id || area._id),
        areaName: `${areas[1]?.name || area.name}, ${areas[1]?.city || area.city}`,
        city: areas[1]?.city || area.city,
        address: 'Flat 4B, Road 11, Gulshan 1',
        preferredDate: nextWeek(2),
        preferredTimeSlot: '12:00 PM - 02:00 PM',
        status: 'APPROVED',
        paymentStatus: 'UNPAID',
        estimatedFee: fee(r2Items),
        assignedOperatorId: String(operator._id),
        assignedOperatorName: operator.name,
        assignedOperatorPhone: operator.phone,
        timeline: [
          { status: 'REQUESTED', note: 'Request submitted' },
          { status: 'APPROVED', note: `Approved and assigned to ${operator.name}` },
        ],
      },
      {
        requestNumber: await generateRequestNumber(),
        customerId: String(customer._id),
        customerName: customer.name,
        customerEmail: customer.email,
        customerPhone: customer.phone,
        items: r3Items,
        areaId: String(areas[2]?._id || area._id),
        areaName: `${areas[2]?.name || area.name}, ${areas[2]?.city || area.city}`,
        city: areas[2]?.city || area.city,
        address: 'House 7, Road 12, Sector 4, Uttara',
        preferredDate: nextWeek(1),
        preferredTimeSlot: '02:00 PM - 04:00 PM',
        status: 'SCHEDULED',
        paymentStatus: 'UNPAID',
        estimatedFee: fee(r3Items),
        assignedOperatorId: String(operator._id),
        assignedOperatorName: operator.name,
        assignedOperatorPhone: operator.phone,
        scheduledDate: nextWeek(1),
        scheduledTimeSlot: '02:00 PM - 04:00 PM',
        timeline: [
          { status: 'REQUESTED', note: 'Request submitted' },
          { status: 'APPROVED', note: `Approved and assigned to ${operator.name}` },
          { status: 'SCHEDULED', note: 'Pickup scheduled for 02:00 PM - 04:00 PM' },
        ],
      },
      {
        requestNumber: await generateRequestNumber(),
        customerId: String(customer._id),
        customerName: customer.name,
        customerEmail: customer.email,
        customerPhone: customer.phone,
        items: r4Items,
        areaId: String(areas[3]?._id || area._id),
        areaName: `${areas[3]?.name || area.name}, ${areas[3]?.city || area.city}`,
        city: areas[3]?.city || area.city,
        address: 'House 22, Road 3, Mirpur 6',
        preferredDate: nextWeek(-1),
        preferredTimeSlot: '10:00 AM - 12:00 PM',
        status: 'AWAITING_PAYMENT',
        paymentStatus: 'UNPAID',
        estimatedFee: fee(r4Items),
        finalFee: round2(r4Items.reduce((s, i) => s + i.actualWeight * i.pricePerKg, 0)),
        assignedOperatorId: String(operator._id),
        assignedOperatorName: operator.name,
        assignedOperatorPhone: operator.phone,
        scheduledDate: nextWeek(-1),
        scheduledTimeSlot: '10:00 AM - 12:00 PM',
        collectionNotes: 'Waste was clean and well sorted.',
        collectedAt: new Date(),
        timeline: [
          { status: 'REQUESTED', note: 'Request submitted' },
          { status: 'APPROVED', note: `Approved and assigned to ${operator.name}` },
          { status: 'SCHEDULED', note: 'Pickup scheduled' },
          { status: 'COLLECTED', note: 'Waste collected and weighed' },
          { status: 'AWAITING_PAYMENT', note: 'Final fee calculated' },
        ],
      },
    ]);
    // Notify the second operator account so its notification list has an example
    await Notification.create({
      userId: String(operator2._id),
      title: 'Welcome to Binly',
      message: 'New requests assigned to you by admin will appear in your dashboard.',
      type: 'info',
      link: '/operator/requests',
    });
    console.log('Sample requests seeded');
  }

  const counts = {
    users: await User.countDocuments(),
    categories: await Category.countDocuments(),
    areas: await Area.countDocuments(),
    requests: await CollectionRequest.countDocuments(),
    payments: await Payment.countDocuments(),
  };
  console.log('Seed complete:', counts);
  console.log('\nDemo credentials:');
  console.log('Admin:    ', DEMO.admin.email, '/', DEMO.admin.password);
  console.log('Operator: ', DEMO.operator.email, '/', DEMO.operator.password);
  console.log('Customer: ', DEMO.customer.email, '/', DEMO.customer.password);
}

connectDB()
  .then(seed)
  .then(async () => {
    await mongoose.disconnect();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error('Seed failed:', err.message);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  });
