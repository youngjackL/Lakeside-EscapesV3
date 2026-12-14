import { Router } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { HttpError } from '../errors.js';
import { hashPassword, verifyPassword, signToken, requireHost } from '../auth.js';
import { isValidDate } from '../dates.js';
import { normalizeKePhone } from '../phone.js';
import { loadProperties } from '../services/serialize.js';
import { inBounds, zoneLocation } from '../geo.js';
import { MAX_FEEDS_PER_PROPERTY, validateFeedUrl } from '../ical.js';

export const ZONES = ['Moi South Lake Rd', 'Crescent Island', 'Oloidien', 'Mount Longonot', 'Kihoto/Town'];
export const CATEGORIES = ['Lakefront', 'Bush & Safari', 'A-Frames', 'Group Villas', 'Glamping'];

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email().max(120),
  phone: z.string().min(9).max(20),
  password: z.string().min(8).max(100)
});
const loginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(100) });

const imageUrl = z.string().max(500).refine((u) => /^https:\/\//.test(u) || u.startsWith('/uploads/'), 'Images must be https URLs or uploads');
const propertySchema = z.object({
  title: z.string().trim().min(3).max(100),
  subtitle: z.string().trim().max(160).optional().default(''),
  zone: z.enum(ZONES),
  category: z.enum(CATEGORIES),
  priceKES: z.number().int().min(2000).max(500000),
  comparePriceKES: z.number().int().min(2000).max(1000000).optional(),
  maxGuests: z.number().int().min(1).max(40),
  bedrooms: z.number().int().min(1).max(20),
  baths: z.number().min(1).max(20).optional(),
  minNights: z.number().int().min(1).max(14).default(1),
  description: z.string().trim().max(2000).optional().default(''),
  images: z.array(imageUrl).min(1).max(12),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  amenities: z.array(z.object({ name: z.string().trim().min(2).max(80), icon: z.string().max(20).default('check'),
                                category: z.string().max(30).default('Features') })).max(30).default([])
});
const feedSchema = z.object({ label: z.string().trim().min(2).max(40), url: z.string().trim().max(600) });
const blockSchema = z.object({
  start: z.string().refine(isValidDate), end: z.string().refine(isValidDate), reason: z.string().max(120).optional()
});

export function hostRoutes({ db, cfg, ical }) {
  const r = Router();
  const auth = requireHost(cfg);
  const authLimiter = rateLimit({ windowMs: 15 * 60_000, limit: cfg.authRateLimitPer15Min, standardHeaders: true, legacyHeaders: false,
                                  message: { error: 'Too many attempts. Please wait a few minutes.' } });

  fs.mkdirSync(cfg.uploadDir, { recursive: true });
  const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
  const upload = multer({
    storage: multer.diskStorage({
      destination: cfg.uploadDir,
      filename: (_req, file, cb) => cb(null, crypto.randomBytes(12).toString('hex') + EXT[file.mimetype])
    }),
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, cb) => cb(EXT[file.mimetype] ? null : new HttpError(400, 'Only JPG, PNG or WebP images'), !!EXT[file.mimetype])
  });

  r.post('/register', authLimiter, (req, res) => {
    const b = registerSchema.parse(req.body);
    const phone = normalizeKePhone(b.phone);
    if (!phone) throw new HttpError(400, 'Enter a valid Kenyan phone number');
    if (db.prepare('SELECT 1 FROM hosts WHERE email=?').get(b.email)) throw new HttpError(409, 'An account with this email already exists');
    const info = db.prepare('INSERT INTO hosts (name,email,phone,password_hash) VALUES (?,?,?,?)')
      .run(b.name, b.email, '+' + phone, hashPassword(b.password));
    const host = { id: Number(info.lastInsertRowid), name: b.name };
    res.status(201).json({ token: signToken(cfg, host), host: { id: host.id, name: host.name, email: b.email } });
  });

  r.post('/login', authLimiter, (req, res) => {
    const b = loginSchema.parse(req.body);
    const host = db.prepare('SELECT * FROM hosts WHERE email=?').get(b.email);
    if (!host || !verifyPassword(b.password, host.password_hash)) throw new HttpError(401, 'Wrong email or password');
    res.json({ token: signToken(cfg, host), host: { id: host.id, name: host.name, email: host.email } });
  });

  r.get('/me', auth, (req, res) => {
    const h = db.prepare('SELECT id,name,email,phone FROM hosts WHERE id=?').get(req.hostId);
    if (!h) throw new HttpError(401, 'Account not found');
    res.json(h);
  });

  r.get('/properties', auth, (req, res) =>
    res.json({ properties: loadProperties(db, { hostId: req.hostId, statuses: ['active', 'pending', 'hidden'] }) }));

  r.post('/properties', auth, (req, res) => {
    const b = propertySchema.parse(req.body);
    if ((b.lat === undefined) !== (b.lng === undefined)) throw new HttpError(400, 'Send both latitude and longitude, or neither');
    if (b.lat !== undefined && !inBounds(b.lat, b.lng)) throw new HttpError(400, 'That pin is outside the Naivasha area. Move it onto the map of Naivasha.');
    const host = db.prepare('SELECT * FROM hosts WHERE id=?').get(req.hostId);
    const slug = b.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
    const id = `${slug}-${crypto.randomBytes(2).toString('hex')}`;
    const loc = b.lat !== undefined ? { lat: b.lat, lng: b.lng } : zoneLocation(b.zone, id);
    db.transaction(() => {
      db.prepare(`INSERT INTO properties
        (id,host_id,title,subtitle,zone,exact_location,distance_info,category,tags,price_kes,compare_price_kes,
         max_guests,bedrooms,beds,baths,min_nights,lat,lng,description,is_direct_host,status)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,'pending')`).run(
        id, host.id, b.title, b.subtitle || `Scenic ${b.category.toLowerCase()} retreat in ${b.zone}`,
        b.zone, `${b.zone}, Naivasha`, `${b.zone} location`, b.category, JSON.stringify([b.category, 'Direct Host']),
        b.priceKES, b.comparePriceKES ?? b.priceKES, b.maxGuests, b.bedrooms, b.bedrooms, b.baths ?? b.bedrooms,
        b.minNights, loc.lat, loc.lng,
        b.description || `A welcoming stay in ${b.zone}, Naivasha, close to Lake Naivasha and Hell's Gate National Park.`);
      b.images.forEach((u, i) => db.prepare('INSERT INTO property_images (property_id,url,position) VALUES (?,?,?)').run(id, u, i));
      b.amenities.forEach((a) => db.prepare('INSERT INTO amenities (property_id,name,icon,category) VALUES (?,?,?,?)').run(id, a.name, a.icon, a.category));
    })();
    res.status(201).json({ id, status: 'pending', message: 'Submitted. Your listing goes live after a quick review.' });
  });

  r.post('/uploads', auth, upload.single('image'), (req, res) => {
    if (!req.file) throw new HttpError(400, 'No image received');
    res.status(201).json({ url: `/uploads/${req.file.filename}` });
  });

  r.get('/bookings', auth, (req, res) => {
    const rows = db.prepare(`
      SELECT b.ref, b.status, b.check_in, b.check_out, b.nights, b.guests, b.guest_name, b.guest_phone, b.note,
             b.total_kes, b.due_now_kes, b.balance_kes, b.created_at, p.id AS property_id, p.title,
             (SELECT mpesa_receipt FROM payments WHERE booking_ref=b.ref AND status='success' LIMIT 1) AS receipt
      FROM bookings b JOIN properties p ON p.id=b.property_id
      WHERE p.host_id=? AND b.status IN ('confirmed','cancelled')
      ORDER BY b.check_in DESC LIMIT 200`).all(req.hostId);
    res.json({ bookings: rows });
  });

  // Replace a stay's photo set (first photo = cover). Photos are uploaded first, then referenced here.
  r.put('/properties/:id/images', auth, (req, res) => {
    ownProperty(req.hostId, req.params.id);
    const { images } = z.object({ images: z.array(imageUrl).min(1).max(12) }).strict().parse(req.body);
    db.transaction(() => {
      db.prepare('DELETE FROM property_images WHERE property_id=?').run(req.params.id);
      images.forEach((u, i) => db.prepare('INSERT INTO property_images (property_id,url,position) VALUES (?,?,?)').run(req.params.id, u, i));
    })();
    res.json({ ok: true, count: images.length });
  });

  r.put('/properties/:id/location', auth, (req, res) => {
    ownProperty(req.hostId, req.params.id);
    const { lat, lng } = z.object({ lat: z.number(), lng: z.number() }).strict().parse(req.body);
    if (!inBounds(lat, lng)) throw new HttpError(400, 'That pin is outside the Naivasha area');
    db.prepare('UPDATE properties SET lat=?, lng=? WHERE id=?').run(lat, lng, req.params.id);
    res.json({ ok: true });
  });

  const ownProperty = (hostId, id) => {
    const p = db.prepare('SELECT id FROM properties WHERE id=? AND host_id=?').get(id, hostId);
    if (!p) throw new HttpError(404, 'Stay not found');
  };

  r.get('/properties/:id/blocks', auth, (req, res) => {
    ownProperty(req.hostId, req.params.id);
    res.json({ blocks: db.prepare('SELECT * FROM blocked_dates WHERE property_id=? ORDER BY start_date').all(req.params.id) });
  });

  r.post('/properties/:id/blocks', auth, (req, res) => {
    ownProperty(req.hostId, req.params.id);
    const b = blockSchema.parse(req.body);
    if (b.end <= b.start) throw new HttpError(400, 'End date must be after start date');
    const clash = db.prepare(`SELECT ref FROM bookings WHERE property_id=? AND status='confirmed' AND check_in < ? AND check_out > ?`)
      .get(req.params.id, b.end, b.start);
    if (clash) throw new HttpError(409, `Those dates overlap confirmed booking ${clash.ref}`);
    const info = db.prepare('INSERT INTO blocked_dates (property_id,start_date,end_date,reason) VALUES (?,?,?,?)')
      .run(req.params.id, b.start, b.end, b.reason || null);
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  });

  r.delete('/blocks/:blockId', auth, (req, res) => {
    const info = db.prepare(`DELETE FROM blocked_dates WHERE id=? AND property_id IN (SELECT id FROM properties WHERE host_id=?)`)
      .run(req.params.blockId, req.hostId);
    if (!info.changes) throw new HttpError(404, 'Block not found');
    res.json({ ok: true });
  });

  // ---- Calendar sync (iCal) with Airbnb / Booking.com / Vrbo ------------------------------------
  const feedView = (f) => ({ id: f.id, label: f.label, url: f.url, lastSyncedAt: f.last_synced_at, lastError: f.last_error,
                             eventCount: f.event_count, conflicts: f.conflicts });

  r.get('/properties/:id/ical', auth, (req, res) => {
    ownProperty(req.hostId, req.params.id);
    const feeds = db.prepare('SELECT * FROM ical_feeds WHERE property_id=? ORDER BY id').all(req.params.id);
    res.json({ exportUrl: `${cfg.siteUrl}/api/properties/${req.params.id}/calendar.ics`, feeds: feeds.map(feedView) });
  });

  r.post('/properties/:id/ical', auth, async (req, res) => {
    ownProperty(req.hostId, req.params.id);
    const b = feedSchema.parse(req.body);
    const bad = validateFeedUrl(b.url);
    if (bad) throw new HttpError(400, bad);
    const count = db.prepare('SELECT COUNT(*) n FROM ical_feeds WHERE property_id=?').get(req.params.id).n;
    if (count >= MAX_FEEDS_PER_PROPERTY) throw new HttpError(400, `You can connect up to ${MAX_FEEDS_PER_PROPERTY} calendars per stay`);
    if (db.prepare('SELECT 1 FROM ical_feeds WHERE property_id=? AND url=?').get(req.params.id, b.url))
      throw new HttpError(409, 'That calendar is already connected');
    const id = Number(db.prepare('INSERT INTO ical_feeds (property_id,label,url) VALUES (?,?,?)').run(req.params.id, b.label, b.url).lastInsertRowid);
    const result = await ical.syncFeed(db.prepare('SELECT * FROM ical_feeds WHERE id=?').get(id));
    if (!result.ok) {  // a link that fails on first contact is almost always a typo: don't keep it
      db.prepare('DELETE FROM ical_feeds WHERE id=?').run(id);
      throw new HttpError(400, `Could not read that calendar: ${result.error}`);
    }
    res.status(201).json({ feed: feedView(db.prepare('SELECT * FROM ical_feeds WHERE id=?').get(id)) });
  });

  r.post('/properties/:id/ical/:feedId/sync', auth, async (req, res) => {
    ownProperty(req.hostId, req.params.id);
    const feed = db.prepare('SELECT * FROM ical_feeds WHERE id=? AND property_id=?').get(req.params.feedId, req.params.id);
    if (!feed) throw new HttpError(404, 'Calendar not found');
    const result = await ical.syncFeed(feed);
    res.json({ result, feed: feedView(db.prepare('SELECT * FROM ical_feeds WHERE id=?').get(feed.id)) });
  });

  r.delete('/properties/:id/ical/:feedId', auth, (req, res) => {
    ownProperty(req.hostId, req.params.id);
    const feed = db.prepare('SELECT id FROM ical_feeds WHERE id=? AND property_id=?').get(req.params.feedId, req.params.id);
    if (!feed) throw new HttpError(404, 'Calendar not found');
    db.prepare('DELETE FROM blocked_dates WHERE property_id=? AND reason=?').run(req.params.id, `ical:${feed.id}`);
    db.prepare('DELETE FROM ical_feeds WHERE id=?').run(feed.id);
    res.json({ ok: true });
  });

  return r;
}
