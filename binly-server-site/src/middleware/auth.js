import { createRemoteJWKSet, jwtVerify } from 'jose';
import { User } from '../db.js';

const issuer = (process.env.BETTER_AUTH_URL || process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/+$/, '');
const JWKS = createRemoteJWKSet(new URL(`${issuer}/api/auth/jwks`));

/**
 * Verify the Better Auth JWT (Bearer token) and load the current user.
 */
export async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) return res.status(401).json({ error: 'Authentication required' });

    const { payload } = await jwtVerify(token, JWKS, { issuer, audience: issuer });
    const user = await User.findById(payload.sub).lean();
    if (!user) return res.status(401).json({ error: 'User no longer exists' });
    if (user.active === false) return res.status(403).json({ error: 'Account is deactivated' });

    req.user = {
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role || 'customer',
      phone: user.phone || '',
      image: user.image || '',
      active: user.active !== false,
      createdAt: user.createdAt,
    };
    next();
  } catch (err) {
    const expired = err?.code === 'ERR_JWT_EXPIRED';
    return res.status(401).json({ error: expired ? 'Session expired. Please log in again.' : 'Invalid token' });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have access to this resource' });
    }
    next();
  };
}

export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}
