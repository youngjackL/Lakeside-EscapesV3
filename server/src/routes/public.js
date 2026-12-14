import { Router } from 'express';
import crypto from 'node:crypto';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { HttpError } from '../errors.js';
import { getSetting } from '../db.js';
import { isValidDate, addDays, todayNairobi } from '../dates.js';
import { normalizeKePhone } from '../phone.js';
import { parseCallback } from '../mpesa.js';
import { loadProperties } from '../services/serialize.js';
import { buildIcs } from '../ical.js';
import { loadFees } from '../pricing.js';
import { ZONE_CENTERS } from '../geo.js';
import { ZONES, CATEGORIES } from './host.js';

const dateStr = z.string().refine(isValidDate, 'Use YYYY-MM-DD');
const bookingSchema = z.object({
  propertyId: z.string().min(1).max(80),
  checkIn: dateStr,
  checkOut: dateStr,
  guests: z.number().int().min(1).max(30),
  addons: z.array(z.string().max(40)).max(10).default([]),
  guestName: z.string().trim().min(2).max(80),
  phone: z.string().min(9).max(20),
  guestEmail: z.string().trim().email().max(120).optional().or(z.literal('')),
  note: z.string().trim().max(300).optional(),
  paymentPlan: z.enum(['full', 'deposit']).default('full')
});

const quoteSchema = bookingSchema.pick({ propertyId: true, checkIn: true, checkOut: true, guests: true, addons: true, paymentPlan: true });

// Anonymous usage events. Free text is kept short and scrubbed of anything that looks like a phone number or email.
const eventSchema = z.object({
  type: z.enum(['search', 'view', 'whatsapp']),
  sid: z.string().regex(/^[A-Za-z0-9_-]{8,40}$/),
  zone: z.string().max(40).nullish(),
  category: z.string().max(40).nullish(),
  q: z.string().max(80).nullish(),
  guests: z.number().int().min(1).max(40).nullish(),
  nights: z.number().int().min(1).max(60).nullish(),
  results: z.number().int().min(0).max(1000).nullish(),
  propertyId: z.string().max(80).nullish()
});
const cleanQuery = (q) => {
  const t = (q || '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 60);
  return !t || /\d{5,}/.test(t) || t.includes('@') ? null : t;
};

const reviewSchema = z.object({
  ref: z.string().min(4).max(20),
  phone: z.string().min(9).max(20),
  rating: z.number().int().min(1).max(5),
  text: z.string().trim().min(10).max(1000),
  location: z.string().trim().max(60).optional()
});

const inquirySchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z.string().min(9).max(20),
  message: z.string().trim().min(5).max(800)
});

export function publicRoutes({ db, cfg, bookings, mpesa }) {
  const r = Router();
  const bookLimiter = rateLimit({ windowMs: 60 * 60_000, limit: cfg.bookingRateLimitPerHour, standardHeaders: true, legacyHeaders: false,
                                  message: { error: 'Too many booking attempts. Please try again later.' } });
  const lookupLimiter = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false });

  r.get('/health', (_req, res) => res.json({ ok: true }));

  r.get('/config', (_req, res) => {
    res.json({
      fxKesPerUsd: Number(getSetting(db, 'fx_kes_per_usd', 129)),
      depositPercent: Number(getSetting(db, 'deposit_percent', 30)),
      holdMinutes: Number(getSetting(db, 'hold_minutes', 10)),
      mpesaMode: cfg.mpesa.mode,
      whatsappNumber: cfg.whatsappNumber,
      fees: loadFees(db),
      zones: Object.entries(ZONE_CENTERS).map(([name, c]) => ({ name, ...c })),
      // Current and upcoming seasonal price rules (past ones are not shown)
      seasons: db.prepare(`SELECT id,name,start_date AS start,end_date AS end,pct,zone,property_id AS propertyId
                             FROM season_rules WHERE active=1 AND end_date >= ? ORDER BY start_date`).all(todayNairobi()),
      addons: db.prepare('SELECT id,name,price_kes AS priceKES,unit,description FROM addons WHERE active=1').all()
    });
  });

  // The price the guest will actually be charged, nightly breakdown included. The site displays exactly this.
  r.post('/quote', lookupLimiter, (req, res) => {
    const q = bookings.previewQuote(quoteSchema.parse(req.body));
    res.json(q);
  });

  const eventLimiter = rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false });
  r.post('/events', eventLimiter, (req, res) => {
    const e = eventSchema.safeParse(req.body);
    if (!e.success) return res.status(204).end(); // analytics must never produce errors for visitors
    const d = e.data;
    const zone = d.zone && ZONES.includes(d.zone) ? d.zone : null;
    const category = d.category && CATEGORIES.includes(d.category) ? d.category : null;
    const pid = d.propertyId && db.prepare('SELECT 1 FROM properties WHERE id=?').get(d.propertyId) ? d.propertyId : null;
    db.prepare(`INSERT INTO search_events (type,sid,zone,category,q,guests,nights,results,property_id) VALUES (?,?,?,?,?,?,?,?,?)`)
      .run(d.type, d.sid, zone, category, cleanQuery(d.q), d.guests ?? null, d.nights ?? null, d.results ?? null, pid);
    res.status(204).end();
  });

  r.get('/properties', (_req, res) => res.json({ properties: loadProperties(db) }));

  r.get('/properties/:id', (req, res) => {
    const [p] = loadProperties(db, { ids: [req.params.id] });
    if (!p) throw new HttpError(404, 'Stay not found');
    res.json(p);
  });

  r.get('/properties/:id/availability', (req, res) => {
    const from = isValidDate(req.query.from) ? req.query.from : todayNairobi();
    const to = isValidDate(req.query.to) ? req.query.to : addDays(from, 365);
    const exists = db.prepare(`SELECT 1 FROM properties WHERE id=? AND status='active'`).get(req.params.id);
    if (!exists) throw new HttpError(404, 'Stay not found');
    res.json({ from, to, busy: bookings.availability(req.params.id, from, to) });
  });

  // Subscribe-able calendar (paste this link into Airbnb / Booking.com "import calendar"). No guest details.
  r.get('/properties/:id/calendar.ics', lookupLimiter, (req, res) => {
    const p = db.prepare(`SELECT id,title FROM properties WHERE id=? AND status='active'`).get(req.params.id);
    if (!p) throw new HttpError(404, 'Stay not found');
    res.set({ 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'public, max-age=300',
              'Content-Disposition': `inline; filename="${p.id}.ics"` });
    res.send(buildIcs(db, p));
  });

  r.post('/properties/:id/inquiries', bookLimiter, (req, res) => {
    const body = inquirySchema.parse(req.body);
    const phone = normalizeKePhone(body.phone);
    if (!phone) throw new HttpError(400, 'Enter a valid phone number');
    db.prepare('INSERT INTO inquiries (property_id,name,phone,message) VALUES (?,?,?,?)')
      .run(req.params.id, body.name, phone, body.message);
    res.status(201).json({ ok: true });
  });

  // ---- reviews: only the guest of a confirmed, finished stay can review (ref + phone) ----
  r.post('/properties/:id/reviews', lookupLimiter, (req, res) => {
    const body = reviewSchema.parse(req.body);
    const phone = normalizeKePhone(body.phone);
    const b = db.prepare('SELECT * FROM bookings WHERE ref=? AND property_id=?').get(body.ref.toUpperCase(), req.params.id);
    if (!b || !phone || b.guest_phone !== phone || b.status !== 'confirmed')
      throw new HttpError(403, 'We could not verify a confirmed stay with those details');
    if (cfg.reviewRequiresCheckout && b.check_out > todayNairobi())
      throw new HttpError(409, 'You can review after your check-out date');
    if (db.prepare('SELECT 1 FROM reviews WHERE booking_ref=?').get(b.ref))
      throw new HttpError(409, 'You have already reviewed this stay');
    const month = new Date(Date.now() + 3 * 3600_000).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    db.prepare(`INSERT INTO reviews (property_id,booking_ref,author,location,rating,text,display_date)
                VALUES (?,?,?,?,?,?,?)`).run(
      req.params.id, b.ref, b.guest_name.split(' ')[0] + ' ' + (b.guest_name.split(' ')[1]?.[0] ?? '') + '.',
      body.location || 'Kenya', body.rating, body.text, month);
    res.status(201).json({ ok: true });
  });

  // ---- bookings ----
  r.post('/bookings', bookLimiter, async (req, res) => {
    const input = bookingSchema.parse(req.body);
    const booking = bookings.createBooking(input);
    await bookings.startPayment(booking); // throws 502 (and releases the dates) if M-Pesa is unreachable
    res.status(201).json({
      ref: booking.ref, status: booking.status, nights: booking.nights,
      totalKES: booking.total_kes, dueNowKES: booking.due_now_kes, balanceKES: booking.balance_kes,
      holdExpiresAt: booking.hold_expires_at, mpesaMode: cfg.mpesa.mode
    });
  });

  r.get('/bookings/:ref', lookupLimiter, async (req, res) => {
    res.json(await bookings.getBookingForGuest(req.params.ref.toUpperCase(), req.query.phone));
  });

  r.post('/bookings/:ref/release', lookupLimiter, (req, res) => {
    res.json(bookings.releaseHold(req.params.ref.toUpperCase(), req.body?.phone));
  });

  r.post('/bookings/:ref/cancel', lookupLimiter, (req, res) => {
    res.json(bookings.cancelByGuest(req.params.ref.toUpperCase(), req.body?.phone));
  });

  // ---- Safaricom callback. The secret in the path stands in for a signature (Daraja doesn't sign). ----
  r.post('/mpesa/callback/:secret', async (req, res) => {
    const a = Buffer.from(req.params.secret);
    const b = Buffer.from(cfg.mpesa.callbackSecret);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(403).end();
    const parsed = parseCallback(req.body);
    // Always ack quickly with 200, process afterwards. Never leak internal state to the caller.
    res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
    if (!parsed) return console.warn('[mpesa] malformed callback ignored');
    try { await bookings.applyStkResult(parsed); }
    catch (e) { console.error('[mpesa] callback processing failed', e); }
  });

  // ---- SEO ----
  r.get('/sitemap.xml', (_req, res) => {
    const ids = db.prepare(`SELECT id FROM properties WHERE status='active'`).all();
    const urls = [cfg.siteUrl + '/', ...ids.map((x) => `${cfg.siteUrl}/?stay=${x.id}`)];
    res.type('application/xml').send(
      `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">` +
      urls.map((u) => `<url><loc>${u.replace(/&/g, '&amp;')}</loc></url>`).join('') + '</urlset>');
  });

  return r;
}
