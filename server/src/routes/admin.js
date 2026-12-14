import { Router } from 'express';
import { z } from 'zod';
import { requireAdmin } from '../auth.js';
import { HttpError } from '../errors.js';
import { addDays, todayNairobi } from '../dates.js';
import { pricingRoutes } from './adminPricing.js';
import { analyticsRoutes } from './adminAnalytics.js';

// Minimal operator API, protected by the ADMIN_TOKEN header. Disabled if ADMIN_TOKEN is unset.
export function adminRoutes({ db, cfg }) {
  const r = Router();
  r.use(requireAdmin(cfg));

  r.get('/properties', (req, res) => {
    const status = z.enum(['pending', 'active', 'hidden']).catch('pending').parse(req.query.status);
    res.json({ properties: db.prepare(`SELECT p.id,p.title,p.zone,p.price_kes,p.status,p.created_at,h.name AS host,h.phone
                                       FROM properties p JOIN hosts h ON h.id=p.host_id WHERE p.status=? ORDER BY p.created_at`).all(status) });
  });

  r.post('/properties/:id/status', (req, res) => {
    const { status } = z.object({ status: z.enum(['pending', 'active', 'hidden']) }).parse(req.body);
    const info = db.prepare('UPDATE properties SET status=? WHERE id=?').run(status, req.params.id);
    if (!info.changes) throw new HttpError(404, 'Stay not found');
    res.json({ ok: true });
  });

  // Money received for a booking that is not confirmed (dates taken meanwhile, or cancelled by guest) => refund by hand.
  r.get('/refunds', (_req, res) => {
    res.json({ refunds: db.prepare(`
      SELECT b.ref, b.status, b.guest_name, p.phone, p.amount_kes, p.mpesa_receipt
      FROM payments p JOIN bookings b ON b.ref=p.booking_ref
      WHERE p.status='success' AND b.status='cancelled' ORDER BY p.updated_at DESC`).all() });
  });

  r.get('/summary', (_req, res) => {
    const one = (sql, ...a) => db.prepare(sql).get(...a);
    const today = todayNairobi();
    res.json({
      confirmedBookings: one(`SELECT COUNT(*) n FROM bookings WHERE status='confirmed'`).n,
      grossKES: one(`SELECT COALESCE(SUM(total_kes),0) n FROM bookings WHERE status='confirmed'`).n,
      collectedKES: one(`SELECT COALESCE(SUM(amount_kes),0) n FROM payments WHERE status='success'`).n,
      arrivalsNext14d: one(`SELECT COUNT(*) n FROM bookings WHERE status='confirmed' AND check_in BETWEEN ? AND ?`, today, addDays(today, 14)).n,
      pendingStays: one(`SELECT COUNT(*) n FROM properties WHERE status='pending'`).n,
      refundsDue: one(`SELECT COUNT(*) n FROM payments p JOIN bookings b ON b.ref=p.booking_ref WHERE p.status='success' AND b.status='cancelled'`).n,
      inquiries: one('SELECT COUNT(*) n FROM inquiries').n
    });
  });

  r.get('/bookings', (req, res) => {
    const status = z.enum(['all', 'pending_payment', 'confirmed', 'cancelled', 'expired']).catch('all').parse(req.query.status);
    const rows = db.prepare(`SELECT b.ref, b.status, b.check_in, b.check_out, b.nights, b.guests, b.guest_name, b.guest_phone,
                                    b.total_kes, b.due_now_kes, b.balance_kes, b.created_at, p.title AS property
                               FROM bookings b JOIN properties p ON p.id=b.property_id
                              WHERE (@status='all' OR b.status=@status) ORDER BY b.created_at DESC LIMIT 300`).all({ status });
    res.json({ bookings: rows });
  });

  r.get('/inquiries', (_req, res) => res.json({ inquiries: db.prepare('SELECT * FROM inquiries ORDER BY id DESC LIMIT 200').all() }));
  pricingRoutes(r, { db });
  analyticsRoutes(r, { db });
  return r;
}
