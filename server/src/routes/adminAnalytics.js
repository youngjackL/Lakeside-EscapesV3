import { z } from 'zod';
import { addDays, todayNairobi } from '../dates.js';

const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);

export function analyticsRoutes(r, { db }) {
  const all = (sql, ...a) => db.prepare(sql).all(...a);
  const one = (sql, ...a) => db.prepare(sql).get(...a);

  r.get('/analytics', (req, res) => {
    const days = z.coerce.number().int().min(1).max(365).catch(30).parse(req.query.days);
    const today = todayNairobi();
    const since = `${addDays(today, -days)}T00:00:00`;

    // ---- Demand: what visitors look for (anonymous) ----
    const searches = all(`SELECT zone, COUNT(*) n, COUNT(DISTINCT sid) visitors FROM search_events
                           WHERE type='search' AND zone IS NOT NULL AND ts>=? GROUP BY zone ORDER BY n DESC`, since);
    const queries = all(`SELECT q, COUNT(*) n, ROUND(AVG(results),1) avgResults FROM search_events
                          WHERE type='search' AND q IS NOT NULL AND ts>=? GROUP BY q ORDER BY n DESC LIMIT 15`, since);
    const categories = all(`SELECT category, COUNT(*) n FROM search_events
                             WHERE type='search' AND category IS NOT NULL AND ts>=? GROUP BY category ORDER BY n DESC`, since);
    const guestMix = all(`SELECT guests, COUNT(*) n FROM search_events WHERE type='search' AND guests IS NOT NULL AND ts>=? GROUP BY guests ORDER BY n DESC LIMIT 8`, since);
    const nightsMix = all(`SELECT nights, COUNT(*) n FROM search_events WHERE type='search' AND nights IS NOT NULL AND ts>=? GROUP BY nights ORDER BY n DESC LIMIT 8`, since);
    // Searches that found nothing = unmet demand
    const zeroResults = all(`SELECT COALESCE(q,'(filters only)') q, zone, category, guests, COUNT(*) n FROM search_events
                              WHERE type='search' AND results=0 AND ts>=? GROUP BY q,zone,category,guests ORDER BY n DESC LIMIT 10`, since);

    // ---- Funnel ----
    const searchers = one(`SELECT COUNT(DISTINCT sid) n FROM search_events WHERE type='search' AND ts>=?`, since).n;
    const viewers = one(`SELECT COUNT(DISTINCT sid) n FROM search_events WHERE type='view' AND ts>=?`, since).n;
    const started = one(`SELECT COUNT(*) n FROM bookings WHERE created_at>=?`, since).n;
    const confirmed = one(`SELECT COUNT(*) n FROM bookings WHERE status='confirmed' AND created_at>=?`, since).n;
    const whatsapp = one(`SELECT COUNT(*) n FROM search_events WHERE type='whatsapp' AND ts>=?`, since).n;

    // ---- Per stay: attention vs bookings ----
    const stays = all(`
      SELECT p.id, p.title, p.zone,
             (SELECT COUNT(*) FROM search_events e WHERE e.type='view' AND e.property_id=p.id AND e.ts>=@since) views,
             (SELECT COUNT(*) FROM bookings b WHERE b.property_id=p.id AND b.status='confirmed' AND b.created_at>=@since) bookings,
             (SELECT COALESCE(SUM(total_kes),0) FROM bookings b WHERE b.property_id=p.id AND b.status='confirmed' AND b.created_at>=@since) revenue
        FROM properties p WHERE p.status='active' ORDER BY views DESC, revenue DESC LIMIT 20`, { since });

    // ---- Money ----
    const revenueByMonth = all(`SELECT substr(created_at,1,7) month, COUNT(*) bookings, SUM(total_kes) revenue
                                  FROM bookings WHERE status='confirmed' GROUP BY month ORDER BY month DESC LIMIT 12`).reverse();
    const revenueByZone = all(`SELECT p.zone, COUNT(*) bookings, SUM(b.total_kes) revenue FROM bookings b JOIN properties p ON p.id=b.property_id
                                WHERE b.status='confirmed' AND b.created_at>=? GROUP BY p.zone ORDER BY revenue DESC`, since);
    const k = one(`SELECT COUNT(*) n, COALESCE(AVG(total_kes),0) avgValue, COALESCE(AVG(nights),0) avgNights,
                          COALESCE(AVG(julianday(check_in)-julianday(substr(created_at,1,10))),0) avgLead,
                          COALESCE(SUM(CASE WHEN payment_plan='deposit' THEN 1 ELSE 0 END),0) deposits,
                          COALESCE(SUM(balance_kes),0) outstanding,
                          COALESCE(SUM(service_fee_kes),0) serviceFees
                     FROM bookings WHERE status='confirmed' AND created_at>=?`, since);
    const cancelled = one(`SELECT COUNT(*) n FROM bookings WHERE status='cancelled' AND created_at>=?`, since).n;
    const expired = one(`SELECT COUNT(*) n, COALESCE(SUM(total_kes),0) v FROM bookings WHERE status='expired' AND created_at>=?`, since);
    const payFail = one(`SELECT SUM(status='failed') f, COUNT(*) n FROM payments WHERE created_at>=?`, since);
    const repeat = one(`SELECT COUNT(*) n FROM (SELECT guest_phone FROM bookings WHERE status='confirmed' GROUP BY guest_phone HAVING COUNT(*)>1)`).n;
    const guestsTotal = one(`SELECT COUNT(DISTINCT guest_phone) n FROM bookings WHERE status='confirmed'`).n;

    // ---- Occupancy: share of listed nights that are booked over the next 30 days ----
    const horizon = addDays(today, 30);
    const active = all(`SELECT id,title FROM properties WHERE status='active'`);
    const booked = new Map(all(`SELECT property_id id, SUM(MAX(0, julianday(MIN(check_out,@h)) - julianday(MAX(check_in,@t)))) n
                                   FROM bookings WHERE status IN ('confirmed','pending_payment') AND check_out>@t AND check_in<@h GROUP BY property_id`,
                               { t: today, h: horizon }).map((x) => [x.id, x.n]));
    const bookedNights = [...booked.values()].reduce((a, b) => a + b, 0);
    const idle = active.filter((p) => !booked.get(p.id)).map((p) => p.title).slice(0, 10);

    // ---- Operations ----
    const arrivals = all(`SELECT b.ref,b.check_in,b.guests,b.guest_name,b.guest_phone,b.balance_kes,p.title property FROM bookings b JOIN properties p ON p.id=b.property_id
                           WHERE b.status='confirmed' AND b.check_in BETWEEN ? AND ? ORDER BY b.check_in`, today, addDays(today, 7));
    const departures = all(`SELECT b.ref,b.guest_name,p.title property FROM bookings b JOIN properties p ON p.id=b.property_id
                             WHERE b.status='confirmed' AND b.check_out=?`, today);
    const needAttention = all(`SELECT p.id,p.title,(SELECT COUNT(*) FROM property_images i WHERE i.property_id=p.id) photos,
                                      (SELECT COUNT(*) FROM reviews r WHERE r.property_id=p.id) reviews
                                 FROM properties p WHERE p.status='active'
                                  AND ((SELECT COUNT(*) FROM property_images i WHERE i.property_id=p.id) < 5 OR NOT EXISTS (SELECT 1 FROM reviews r WHERE r.property_id=p.id)) LIMIT 15`);
    const holds = one(`SELECT COUNT(*) n, COALESCE(SUM(total_kes),0) v FROM bookings WHERE status='pending_payment'`);

    res.json({
      days,
      demand: { zones: searches, queries, categories, guestMix, nightsMix, zeroResults },
      funnel: { searchers, viewers, bookingsStarted: started, confirmed, whatsappClicks: whatsapp,
                viewRate: pct(viewers, searchers), conversion: pct(confirmed, started) },
      stays,
      money: {
        revenueByMonth, revenueByZone,
        confirmed: k.n, avgBookingKES: Math.round(k.avgValue), avgNights: Math.round(k.avgNights * 10) / 10,
        avgLeadDays: Math.round(k.avgLead), depositShare: pct(k.deposits, k.n), outstandingKES: k.outstanding, serviceFeesKES: k.serviceFees,
        cancellationRate: pct(cancelled, cancelled + k.n), abandoned: expired.n, abandonedKES: expired.v,
        paymentFailureRate: pct(payFail.f || 0, payFail.n), repeatGuests: repeat, repeatRate: pct(repeat, guestsTotal)
      },
      occupancy: { next30dPct: pct(bookedNights, active.length * 30), idleStays: idle },
      ops: { arrivals, departures, needAttention, activeHolds: holds }
    });
  });
}
