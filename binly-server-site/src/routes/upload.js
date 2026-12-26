import { Router } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { requireAuth, asyncHandler } from '../middleware/auth.js';

const router = Router();
const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
// Keep below Vercel's ~4.5 MB request-body limit for serverless deployments.
const MAX_SIZE = 4 * 1024 * 1024;
const HOSTING_TIMEOUT_MS = 20_000;

function hasImageSignature(buffer, mime) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return false;
  if (mime === 'image/jpeg') return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mime === 'image/png') return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (mime === 'image/gif') {
    const header = buffer.subarray(0, 6).toString('ascii');
    return header === 'GIF87a' || header === 'GIF89a';
  }
  if (mime === 'image/webp') {
    return buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  return false;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SIZE },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED.includes(file.mimetype)) return cb(new Error('Only JPG, PNG, WEBP or GIF images are allowed'));
    cb(null, true);
  },
});

router.post(
  '/',
  requireAuth,
  (req, res, next) => {
    upload.single('file')(req, res, (err) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ error: 'Image must be 4 MB or smaller' });
        return res.status(400).json({ error: err.message || 'Upload failed' });
      }
      next();
    });
  },
  asyncHandler(async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No image file provided' });
    if (!ALLOWED.includes(req.file.mimetype)) return res.status(400).json({ error: 'Unsupported image type' });
    if (!hasImageSignature(req.file.buffer, req.file.mimetype)) {
      return res.status(400).json({ error: 'The uploaded file is not a valid image' });
    }

    const apiKey = process.env.IMGBB_API_KEY;
    if (apiKey) {
      const form = new FormData();
      form.append('image', req.file.buffer.toString('base64'));
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), HOSTING_TIMEOUT_MS);
      try {
        const r = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(apiKey)}`, {
          method: 'POST',
          body: form,
          signal: controller.signal,
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok || !data?.data?.url) return res.status(502).json({ error: 'Image hosting failed. Try again.' });
        return res.json({ url: data.data.url });
      } catch (err) {
        if (err?.name === 'AbortError') return res.status(504).json({ error: 'Image hosting timed out. Try again.' });
        return res.status(502).json({ error: 'Image hosting failed. Try again.' });
      } finally {
        clearTimeout(timer);
      }
    }

    // Local disk fallback only works outside serverless (Vercel disk is read-only)
    if (process.env.VERCEL) return res.status(502).json({ error: 'Image hosting failed. Try again.' });
    const ext = req.file.mimetype === 'image/png' ? 'png' : req.file.mimetype === 'image/webp' ? 'webp' : req.file.mimetype === 'image/gif' ? 'gif' : 'jpg';
    const name = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    fs.writeFileSync(path.join(UPLOAD_DIR, name), req.file.buffer);
    const base = process.env.PUBLIC_API_URL || `http://localhost:${Number(process.env.PORT) || 5000}`;
    res.json({ url: `${base}/uploads/${name}` });
  })
);

export default router;
