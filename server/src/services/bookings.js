import crypto from 'node:crypto';
import { HttpError } from '../errors.js';
import { addDays, nightsBetween, nowIso, todayNairobi } from '../dates.js';
import { quote, loadFees, loadSeasonRules } from '../pricing.js';
import { getSetting } from '../db.js';
import { normalizeKePhone } from '../phone.js';

const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
const makeRef = () =>
  'VSH-' + Array.from(crypto.randomBytes(6), (b) => REF_ALPHABET[b % REF_ALPHABET.length]).join('');

const MAX_NIGHTS = 30;
const RECONCILE_AFTER_MS = 20_000;

export function makeBookingService({ db, cfg, mpesa, notify }) {
  const q = {
    expire: db.prepare(`UPDATE bookings SET status='expired'
                        WHERE status='pending_payment' AND hold_expires_at <= ?`),
    conflict: db.prepare(`
      SELECT 1 FROM bookings
       WHERE property_id = @pid AND check_in < @co AND check_out > @ci AND ref != @ex
         AND (status = 'confirmed' OR (status = 'pending_payment' AND hold_expires_at > @now))
      UNION ALL
      SELECT 1 FROM blocked_dates WHERE property_id = @pid AND start_date < @co AND end_date > @ci
      LIMIT 1`),
    busy: db.prepare(`
      SELECT check_in AS start, check_out AS end FROM bookings
       WHERE property_id = @pid AND check_out > @from AND check_in < @to
         AND (status = 'confirmed' OR (status = 'pending_payment' AND hold_expires_at > @now))
      UNION ALL
      SELECT start_date, end_date FROM blocked_dates
       WHERE property_id = @pid AND end_date > @from AND start_date < @to
      ORDER BY 1`)
  };

  const expireHolds = (now = Date.now()) => q.expire.run(nowIso(now)).changes;

  const isFree = (pid, ci, co, now = Date.now(), excludeRef = '') =>
    !q.conflict.get({ pid, ci, co, now: nowIso(now), ex: excludeRef });

  /** Booked/blocked date ranges (no guest details) for the calendar widget. */
  function availability(pid, from, to, now = Date.now()) {
    const ranges = q.busy.all({ pid, from, to, now: nowIso(now) });
    // merge touching/overlapping ranges
    const merged = [];
    for (const r of ranges) {
      const last = merged[merged.length - 1];
      if (last && r.start <= last.end) last.end = r.end > last.end ? r.end : last.end;
      else merged.push({ ...r });
    }
    return merged;
  }

  /** Atomically validate, price and HOLD the dates. Throws HttpError on any rule violation. */
  const createBooking = db.transaction((input, now = Date.now()) => {
    expireHolds(now);
    const property = db.prepare(`SELECT * FROM properties WHERE id = ? AND status = 'active'`).get(input.propertyId);
    if (!property) throw new HttpError(404, 'This stay is no longer available');

    const nights = nightsBetween(input.checkIn, input.checkOut);
    if (nights < 1) throw new HttpError(400, 'Check-out must be after check-in');
    if (nights > MAX_NIGHTS) throw new HttpError(400, `Maximum stay is ${MAX_NIGHTS} nights`);
    if (nights < property.min_nights)
      throw new HttpError(400, `This stay needs at least ${property.min_nights} nights`);
    if (input.checkIn < todayNairobi(now)) throw new HttpError(400, 'Check-in cannot be in the past');
    if (input.guests > property.max_guests)
      throw new HttpError(400, `This stay sleeps at most ${property.max_guests} guests`);

    const phone = normalizeKePhone(input.phone);
    if (!phone) throw new HttpError(400, 'Enter a valid Safaricom number, e.g. 0712 345 678');

    const addonIds = [...new Set(input.addons || [])];
    const addons = addonIds.length
      ? db.prepare(`SELECT * FROM addons WHERE active = 1 AND id IN (${addonIds.map(() => '?').join(',')})`).all(...addonIds)
      : [];
    if (addons.length !== addonIds.length) throw new HttpError(400, 'Unknown add-on selected');

    // A guest retrying (typo in the phone prompt, closed the tab) must not be blocked by their own unpaid hold.
    db.prepare(`UPDATE bookings SET status='cancelled', hold_expires_at=NULL
                WHERE property_id=? AND guest_phone=? AND status='pending_payment'
                  AND check_in < ? AND check_out > ?`).run(property.id, phone, input.checkOut, input.checkIn);

    if (!isFree(property.id, input.checkIn, input.checkOut, now))
      throw new HttpError(409, 'Sorry, those dates were just taken. Please pick different dates.');

    const price = quote({
      property, addons, nights, guests: input.guests,
      paymentPlan: input.paymentPlan, checkIn: input.checkIn,
      depositPercent: Number(getSetting(db, 'deposit_percent', 30)),
      fees: loadFees(db), rules: loadSeasonRules(db)
    });
    const holdMin = Number(getSetting(db, 'hold_minutes', 10));

    let ref;
    do { ref = makeRef(); } while (db.prepare('SELECT 1 FROM bookings WHERE ref = ?').get(ref));

    db.prepare(`INSERT INTO bookings
      (ref, property_id, check_in, check_out, nights, guests, guest_name, guest_phone, guest_email, note, addons,
       accommodation_kes, addons_kes, cleaning_kes, service_fee_kes, total_kes, payment_plan, due_now_kes,
       balance_kes, status, hold_expires_at)
      VALUES (@ref,@pid,@ci,@co,@nights,@guests,@name,@phone,@email,@note,@addons,
              @acc,@add,@clean,@fee,@total,@plan,@due,@bal,'pending_payment',@hold)`).run({
      ref, pid: property.id, ci: input.checkIn, co: input.checkOut, nights, guests: input.guests,
      name: input.guestName, phone, email: input.guestEmail || null, note: input.note || null,
      addons: JSON.stringify(addonIds),
      acc: price.accommodation, add: price.addons, clean: price.cleaning, fee: price.serviceFee,
      total: price.total, plan: input.paymentPlan, due: price.dueNow, bal: price.balance,
      hold: nowIso(now + holdMin * 60_000)
    });
    return db.prepare('SELECT * FROM bookings WHERE ref = ?').get(ref);
  });

  /** What the stay would cost right now. Same rules and maths as createBooking, but nothing is held. */
  function previewQuote(input, now = Date.now()) {
    const property = db.prepare(`SELECT * FROM properties WHERE id = ? AND status = 'active'`).get(input.propertyId);
    if (!property) throw new HttpError(404, 'This stay is no longer available');
    const nights = nightsBetween(input.checkIn, input.checkOut);
    if (nights < 1) throw new HttpError(400, 'Check-out must be after check-in');
    if (nights > MAX_NIGHTS) throw new HttpError(400, `Maximum stay is ${MAX_NIGHTS} nights`);
    const addonIds = [...new Set(input.addons || [])];
    const addons = addonIds.length
      ? db.prepare(`SELECT * FROM addons WHERE active = 1 AND id IN (${addonIds.map(() => '?').join(',')})`).all(...addonIds)
      : [];
    if (addons.length !== addonIds.length) throw new HttpError(400, 'Unknown add-on selected');
    const price = quote({
      property, addons, nights, guests: input.guests, paymentPlan: input.paymentPlan || 'full', checkIn: input.checkIn,
      depositPercent: Number(getSetting(db, 'deposit_percent', 30)), fees: loadFees(db), rules: loadSeasonRules(db)
    });
    return { nights, available: isFree(property.id, input.checkIn, input.checkOut, now), ...price };
  }

  const cancelBooking = (ref) =>
    db.prepare(`UPDATE bookings SET status='cancelled', hold_expires_at=NULL
                WHERE ref=? AND status IN ('pending_payment','expired')`).run(ref);

  /** Send the STK push and record the payment. If Safaricom rejects, the hold is released. */
  async function startPayment(booking) {
    let push;
    try {
      push = await mpesa.stkPush({
        phone: booking.guest_phone,
        amount: booking.due_now_kes,
        reference: booking.ref,
        description: 'Naivasha stay'
      });
    } catch (e) {
      cancelBooking(booking.ref);
      console.error('[mpesa] stk push failed:', e.message);
      throw new HttpError(502, 'Could not reach M-Pesa. Please try again in a moment.');
    }
    db.prepare(`INSERT INTO payments (booking_ref, amount_kes, phone, merchant_request_id, checkout_request_id)
                VALUES (?,?,?,?,?)`).run(booking.ref, booking.due_now_kes, booking.guest_phone,
                                         push.merchantRequestId, push.checkoutRequestId);

    if (cfg.mpesa.mode === 'mock') {
      // Simulates the customer approving (or cancelling) on their phone.
      // Mock rule: a number ending in 0000 behaves like "customer cancelled".
      const cancelled = booking.guest_phone.endsWith('0000');
      setTimeout(() => {
        applyStkResult(cancelled
          ? { checkoutRequestId: push.checkoutRequestId, resultCode: 1032, resultDesc: 'Request cancelled by user' }
          : {
              checkoutRequestId: push.checkoutRequestId, resultCode: 0, resultDesc: 'The service request is processed successfully.',
              amount: booking.due_now_kes, receipt: 'MOCK' + crypto.randomBytes(4).toString('hex').toUpperCase()
            }).catch((e) => console.error(e));
      }, cfg.mpesa.mockDelayMs).unref?.();
    }
    return push;
  }

  /** Idempotent: safe to call for duplicate callbacks, late callbacks and reconciliation. */
  const applyStkResultTx = db.transaction((r, now = Date.now()) => {
    const payment = db.prepare('SELECT * FROM payments WHERE checkout_request_id = ?').get(r.checkoutRequestId);
    if (!payment) return { outcome: 'unknown' };
    if (payment.status !== 'pending') return { outcome: 'duplicate', booking: null };

    const booking = db.prepare('SELECT * FROM bookings WHERE ref = ?').get(payment.booking_ref);
    const raw = JSON.stringify(r);

    if (r.resultCode !== 0) {
      db.prepare(`UPDATE payments SET status='failed', result_code=?, result_desc=?, raw_callback=?, updated_at=? WHERE id=?`)
        .run(r.resultCode, r.resultDesc ?? null, raw, nowIso(now), payment.id);
      if (booking.status === 'pending_payment' || booking.status === 'expired') cancelBooking(booking.ref);
      return { outcome: 'failed', booking };
    }

    if (r.amount != null && r.amount !== payment.amount_kes) {
      db.prepare(`UPDATE payments SET status='failed', result_code=?, result_desc=?, raw_callback=?, updated_at=? WHERE id=?`)
        .run(r.resultCode, `Amount mismatch: expected ${payment.amount_kes}, got ${r.amount}`, raw, nowIso(now), payment.id);
      console.error(`[mpesa] AMOUNT MISMATCH on ${booking.ref}: expected ${payment.amount_kes}, got ${r.amount}`);
      return { outcome: 'mismatch', booking };
    }

    db.prepare(`UPDATE payments SET status='success', result_code=0, result_desc=?, mpesa_receipt=?, raw_callback=?, updated_at=? WHERE id=?`)
      .run(r.resultDesc ?? null, r.receipt, raw, nowIso(now), payment.id);

    if (booking.status === 'confirmed') return { outcome: 'confirmed', booking };

    // Pending, or the hold expired / was cancelled while the customer was still typing their PIN.
    if (isFree(booking.property_id, booking.check_in, booking.check_out, now, booking.ref)) {
      db.prepare(`UPDATE bookings SET status='confirmed', hold_expires_at=NULL WHERE ref=?`).run(booking.ref);
      return { outcome: 'confirmed', booking: { ...booking, status: 'confirmed' } };
    }
    // Money received but the dates were taken: needs a manual refund (see /api/admin/refunds).
    db.prepare(`UPDATE bookings SET status='cancelled', hold_expires_at=NULL WHERE ref=?`).run(booking.ref);
    console.error(`[mpesa] PAID BUT DATES TAKEN: refund ${payment.amount_kes} to ${payment.phone} (${booking.ref})`);
    return { outcome: 'refund_needed', booking };
  });

  async function applyStkResult(r, now = Date.now()) {
    const res = applyStkResultTx(r, now);
    if (res.outcome === 'confirmed' && res.booking) await sendConfirmations(res.booking.ref);
    return res;
  }

  async function sendConfirmations(ref) {
    const b = db.prepare(`SELECT b.*, p.title, h.phone AS host_phone, h.name AS host_name
                          FROM bookings b JOIN properties p ON p.id=b.property_id JOIN hosts h ON h.id=p.host_id
                          WHERE b.ref=?`).get(ref);
    if (!b) return;
    await notify(b.guest_phone,
      `Karibu Naivasha! Booking ${b.ref} confirmed: ${b.title}, ${b.check_in} to ${b.check_out}. ` +
      `${b.balance_kes > 0 ? `Balance KES ${b.balance_kes} due on arrival. ` : ''}Host ${b.host_name}: +${b.host_phone.replace(/\D/g, '')}`);
    const hp = normalizeKePhone(b.host_phone);
    if (hp) await notify(hp, `New booking ${b.ref}: ${b.guest_name}, ${b.guests} guests, ${b.check_in} to ${b.check_out} at ${b.title}.`);
  }

  /** What the guest sees. Needs ref AND the phone used at booking (cheap proof of ownership). */
  async function getBookingForGuest(ref, phoneInput) {
    const phone = normalizeKePhone(phoneInput);
    let b = db.prepare('SELECT * FROM bookings WHERE ref = ?').get(ref);
    if (!b || !phone || b.guest_phone !== phone) throw new HttpError(404, 'Booking not found');

    expireHolds();
    if (b.status === 'pending_payment' && cfg.mpesa.mode !== 'mock') {
      const pay = db.prepare(`SELECT * FROM payments WHERE booking_ref=? AND status='pending' ORDER BY id DESC LIMIT 1`).get(ref);
      if (pay && Date.now() - Date.parse(pay.created_at) > RECONCILE_AFTER_MS) {
        try {
          const res = await mpesa.stkQuery(pay.checkout_request_id);
          if (res) await applyStkResult(res);
        } catch (e) { console.error('[mpesa] reconcile failed', e.message); }
      }
    }
    b = db.prepare('SELECT * FROM bookings WHERE ref = ?').get(ref);
    const prop = db.prepare(`SELECT p.title, p.id, h.name AS host_name, h.phone AS host_phone
                             FROM properties p JOIN hosts h ON h.id=p.host_id WHERE p.id=?`).get(b.property_id);
    const pay = db.prepare('SELECT status, mpesa_receipt, result_desc FROM payments WHERE booking_ref=? ORDER BY id DESC LIMIT 1').get(ref);
    return {
      ref: b.ref, status: b.status,
      propertyId: prop.id, propertyTitle: prop.title,
      checkIn: b.check_in, checkOut: b.check_out, nights: b.nights, guests: b.guests, guestName: b.guest_name,
      totalKES: b.total_kes, dueNowKES: b.due_now_kes, balanceKES: b.balance_kes, paymentPlan: b.payment_plan,
      breakdown: { accommodation: b.accommodation_kes, addons: b.addons_kes, cleaning: b.cleaning_kes, serviceFee: b.service_fee_kes },
      receipt: pay?.mpesa_receipt ?? null,
      failureReason: pay?.status === 'failed' ? pay.result_desc : null,
      host: b.status === 'confirmed' ? { name: prop.host_name, phone: prop.host_phone } : null
    };
  }

  /** Guest abandons checkout while the M-Pesa prompt is pending: free the dates immediately. */
  function releaseHold(ref, phoneInput) {
    const phone = normalizeKePhone(phoneInput);
    const b = db.prepare('SELECT * FROM bookings WHERE ref = ?').get(ref);
    if (!b || !phone || b.guest_phone !== phone) throw new HttpError(404, 'Booking not found');
    if (b.status === 'pending_payment') cancelBooking(ref);
    return { ref, status: db.prepare('SELECT status FROM bookings WHERE ref=?').get(ref).status };
  }

  /** Free cancellation up to 48h before check-in. Refunds are processed manually by the operator. */
  function cancelByGuest(ref, phoneInput, now = Date.now()) {
    const phone = normalizeKePhone(phoneInput);
    const b = db.prepare('SELECT * FROM bookings WHERE ref = ?').get(ref);
    if (!b || !phone || b.guest_phone !== phone) throw new HttpError(404, 'Booking not found');
    if (b.status !== 'confirmed') throw new HttpError(409, 'Only confirmed bookings can be cancelled');
    const hoursLeft = (Date.parse(`${b.check_in}T14:00:00+03:00`) - now) / 3_600_000;
    if (hoursLeft < 48) throw new HttpError(409, 'Free cancellation closes 48 hours before check-in. Please contact the host.');
    db.prepare(`UPDATE bookings SET status='cancelled' WHERE ref=?`).run(ref);
    return { ref, status: 'cancelled', refundKES: b.due_now_kes };
  }

  return {
    expireHolds, isFree, availability, createBooking, previewQuote, startPayment, applyStkResult,
    getBookingForGuest, cancelByGuest, releaseHold, sendConfirmations, addDays
  };
}
