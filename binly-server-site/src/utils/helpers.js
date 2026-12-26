import { Notification, User, CollectionRequest } from '../db.js';

export async function notify(userId, { title, message = '', type = 'info', link = '' }) {
  if (!userId) return;
  try {
    await Notification.create({ userId: String(userId), title, message, type, link });
  } catch (e) {
    console.error('notify failed', e.message);
  }
}

export async function notifyAdmins(payload) {
  const admins = await User.find({ role: 'admin', active: { $ne: false } }, { _id: 1 }).lean();
  await Promise.all(admins.map((a) => notify(String(a._id), payload)));
}

export async function generateRequestNumber() {
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  for (let i = 0; i < 10; i++) {
    const rand = Math.floor(1000 + Math.random() * 9000);
    const num = `BLY-${stamp}-${rand}`;
    const exists = await CollectionRequest.exists({ requestNumber: num });
    if (!exists) return num;
  }
  return `BLY-${Date.now()}`;
}

export function parsePagination(query, defaultLimit = 10) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

export function escapeRegex(str = '') {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const COLLECTABLE = ['REQUESTED', 'APPROVED', 'SCHEDULED'];
