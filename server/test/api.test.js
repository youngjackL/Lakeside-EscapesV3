import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { createApp } from '../src/app.js';
import { seedDatabase } from '../src/seed.js';
import { addDays, todayNairobi } from '../src/dates.js';
import { quote } from '../src/pricing.js';
import { normalizeKePhone } from '../src/phone.js';

let ctx, base, sms = [];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lakeside-'));
const T = todayNairobi();
const day = (n) => addDays(T, n);

const call = async (method, url, body, headers = {}) => {
  const r = await fetch(base + url, {
    method, headers: { 'content-type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined
  });
  return { status: r.status, body: await r.json().catch(() => null) };
};
const booking = (over = {}) => ({
  propertyId: 'naivasha-01', checkIn: day(20), checkOut: day(22), guests: 2, guestName: 'Njeri Mwangi',
  phone: '0712 345 678', paymentPlan: 'full', addons: [], ...over
});
const until = async (fn, ms = 3000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { const v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 25)); }
  throw new Error('timed out');
};
const darajaBody = (checkoutRequestId, amount, receipt = 'RKT1ABC23', code = 0) => ({
  Body: { stkCallback: {
    MerchantRequestID: 'm1', CheckoutRequestID: checkoutRequestId, ResultCode: code,
    ResultDesc: code === 0 ? 'The service request is processed successfully.' : 'Request cancelled by user',
    ...(code === 0 ? { CallbackMetadata: { Item: [
      { Name: 'Amount', Value: amount }, { Name: 'MpesaReceiptNumber', Value: receipt }, { Name: 'PhoneNumber', Value: 254712345678 } ] } } : {})
  } }
});

before(async () => {
  ctx = createApp({
    dbPath: ':memory:', uploadDir: tmp, adminToken: 'admintok', jwtSecret: 'x'.repeat(40),
    reviewRequiresCheckout: false, bookingRateLimitPerHour: 10000, authRateLimitPer15Min: 10000, clientDist: '/nonexistent',
    mpesa: { mode: 'mock', mockDelayMs: 40, callbackSecret: 's3cret' },
    notify: async (to, msg) => { sms.push({ to, msg }); return { ok: true }; }
  });
  seedDatabase(ctx.db, { hostEmail: 'host@test.ke', hostPassword: 'correct-horse-9' });
  await new Promise((r) => { ctx.server = ctx.app.listen(0, r); });
  base = `http://127.0.0.1:${ctx.server.address().port}/api`;
});
after(() => { ctx.server.close(); ctx.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

test('phone normalisation', () => {
  for (const p of ['0712345678', '+254 712 345 678', '254712345678', '712345678', '0112345678'])
    assert.match(normalizeKePhone(p), /^254[17]\d{8}$/);
  assert.equal(normalizeKePhone('0212345678'), null);
  assert.equal(normalizeKePhone('abc'), null);
});

test('pricing matches the original UI formula, incl. deposit split', () => {
  const villa = { price_kes: 28500, bedrooms: 4, is_direct_host: 1 };
  const addons = [{ price_kes: 4500, unit: 'per day' }, { price_kes: 3500, unit: 'per group' }, { price_kes: 2500, unit: 'per person' }];
  const q = quote({ property: villa, addons, nights: 2, guests: 3 });
  assert.equal(q.accommodation, 57000);
  assert.equal(q.addons, 9000 + 3500 + 7500);
  assert.equal(q.cleaning, 3500);
  assert.equal(q.serviceFee, 0);
  assert.equal(q.total, 57000 + 20000 + 3500);
  const d = quote({ property: villa, nights: 2, guests: 2, paymentPlan: 'deposit', depositPercent: 30 });
  assert.equal(d.dueNow + d.balance, d.total);
  assert.equal(d.dueNow, Math.round(d.total * 0.3));
  assert.equal(quote({ property: { ...villa, is_direct_host: 0, bedrooms: 2 }, nights: 1, guests: 1 }).serviceFee, 2280);
});

test('lists seeded stays with the shape the UI expects', async () => {
  const { body } = await call('GET', '/properties');
  assert.equal(body.properties.length, 8);
  const p = body.properties.find((x) => x.id === 'naivasha-01');
  assert.equal(p.priceKES, 28500);
  assert.equal(p.rating, 4.96);
  assert.equal(p.reviewsCount, 84);
  assert.ok(p.images.length >= 3 && p.amenities.length && p.host.phone && p.coords.lat && p.coords.lng);
});

test('full booking flow: hold -> M-Pesa -> confirmed -> dates blocked for others', async () => {
  const r = await call('POST', '/bookings', booking({ addons: ['chef'] }));
  assert.equal(r.status, 201);
  // chef = 4500/day * 2 nights; villa 4 bedrooms => cleaning 3500
  assert.equal(r.body.totalKES, 57000 + 9000 + 3500);
  assert.equal(r.body.status, 'pending_payment');

  // dates are held immediately
  const avail = await call('GET', `/properties/naivasha-01/availability?from=${day(15)}&to=${day(30)}`);
  assert.deepEqual(avail.body.busy, [{ start: day(20), end: day(22) }]);
  const clash = await call('POST', '/bookings', booking({ checkIn: day(21), checkOut: day(23), phone: '0722000111' }));
  assert.equal(clash.status, 409);

  const done = await until(async () => {
    const s = await call('GET', `/bookings/${r.body.ref}?phone=0712345678`);
    return s.body.status === 'confirmed' && s.body;
  });
  assert.match(done.receipt, /^MOCK/);
  assert.equal(done.host.name, 'Wanjiku & David');
  assert.ok(sms.some((m) => m.to === '254712345678' && m.msg.includes(r.body.ref)));
  // back-to-back stay (check-in on the previous check-out day) is allowed
  const b2b = await call('POST', '/bookings', booking({ checkIn: day(22), checkOut: day(23), phone: '0722000111' }));
  assert.equal(b2b.status, 201);
});

test('wrong phone cannot read a booking', async () => {
  const r = await call('POST', '/bookings', booking({ checkIn: day(40), checkOut: day(41) }));
  assert.equal((await call('GET', `/bookings/${r.body.ref}?phone=0799999999`)).status, 404);
});

test('customer cancels on phone -> booking cancelled and dates released', async () => {
  const r = await call('POST', '/bookings', booking({ checkIn: day(50), checkOut: day(52), phone: '0700000000' }));
  const s = await until(async () => {
    const x = await call('GET', `/bookings/${r.body.ref}?phone=0700000000`);
    return x.body.status === 'cancelled' && x.body;
  });
  assert.match(s.failureReason, /cancelled/i);
  assert.equal((await call('POST', '/bookings', booking({ checkIn: day(50), checkOut: day(52), phone: '0711111111' }))).status, 201);
});

test('two simultaneous requests for the same dates: exactly one wins', async () => {
  const results = await Promise.all([1, 2, 3, 4, 5].map((i) =>
    call('POST', '/bookings', booking({ checkIn: day(60), checkOut: day(62), phone: `07220000${i}0`, guestName: `Guest ${i}` }))));
  assert.equal(results.filter((x) => x.status === 201).length, 1);
  assert.equal(results.filter((x) => x.status === 409).length, 4);
});

test('guest can retry or release their own unpaid hold', async () => {
  const a = await call('POST', '/bookings', booking({ checkIn: day(130), checkOut: day(132), phone: '0700000000' }));
  // same guest retries the same dates (e.g. fixed a typo): not blocked by own hold
  const retry = await call('POST', '/bookings', booking({ checkIn: day(130), checkOut: day(132), phone: '0700000000' }));
  assert.equal(retry.status, 201);
  assert.equal((await call('GET', `/bookings/${a.body.ref}?phone=0700000000`)).body.status, 'cancelled');
  // explicit release frees the dates for other people straight away
  assert.equal((await call('POST', `/bookings/${retry.body.ref}/release`, { phone: '0711999888' })).status, 404);
  assert.equal((await call('POST', `/bookings/${retry.body.ref}/release`, { phone: '0700000000' })).body.status, 'cancelled');
  assert.equal((await call('POST', '/bookings', booking({ checkIn: day(130), checkOut: day(132), phone: '0755000111' }))).status, 201);
});

test('validation: past dates, too many guests, bad phone, unknown add-on, bad dates', async () => {
  assert.equal((await call('POST', '/bookings', booking({ checkIn: day(-3), checkOut: day(-1) }))).status, 400);
  assert.equal((await call('POST', '/bookings', booking({ guests: 12, checkIn: day(70), checkOut: day(71) }))).status, 400);
  assert.equal((await call('POST', '/bookings', booking({ phone: '123', checkIn: day(70), checkOut: day(71) }))).status, 400);
  assert.equal((await call('POST', '/bookings', booking({ addons: ['hacked'], checkIn: day(70), checkOut: day(71) }))).status, 400);
  assert.equal((await call('POST', '/bookings', booking({ checkIn: day(72), checkOut: day(71) }))).status, 400);
  assert.equal((await call('POST', '/bookings', booking({ checkIn: '2026-02-30', checkOut: '2026-03-02' }))).status, 400);
  assert.equal((await call('POST', '/bookings', booking({ propertyId: 'nope', checkIn: day(70), checkOut: day(71) }))).status, 404);
});

test('client cannot dictate the price', async () => {
  const r = await call('POST', '/bookings', { ...booking({ checkIn: day(80), checkOut: day(81) }), totalKES: 1, priceKES: 1, dueNowKES: 1 });
  assert.equal(r.status, 201);
  assert.equal(r.body.totalKES, 28500 + 3500);
});

test('deposit plan charges the deposit now and records the balance', async () => {
  const r = await call('POST', '/bookings', booking({ checkIn: day(90), checkOut: day(91), paymentPlan: 'deposit' }));
  assert.equal(r.body.dueNowKES, Math.round(32000 * 0.3));
  assert.equal(r.body.balanceKES, 32000 - r.body.dueNowKES);
});

test('callback endpoint: bad secret rejected; real Daraja payload confirms once; replay is harmless', async () => {
  const slow = createApp({ bookingRateLimitPerHour: 10000, dbPath: ':memory:', uploadDir: tmp, mpesa: { mode: 'mock', mockDelayMs: 1e9, callbackSecret: 's3cret' }, notify: async () => ({}) });
  seedDatabase(slow.db);
  const srv = await new Promise((res) => { const s = slow.app.listen(0, () => res(s)); });
  const b = `http://127.0.0.1:${srv.address().port}/api`;
  const c = async (m, u, body) => { const r = await fetch(b + u, { method: m, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => null) }; };
  try {
    const bk = await c('POST', '/bookings', booking({ checkIn: day(30), checkOut: day(31) }));
    const pay = slow.db.prepare('SELECT * FROM payments WHERE booking_ref=?').get(bk.body.ref);
    assert.equal((await c('POST', '/mpesa/callback/wrong', darajaBody(pay.checkout_request_id, 32000))).status, 403);
    assert.equal((await c('POST', '/mpesa/callback/s3cret', darajaBody(pay.checkout_request_id, 31999))).status, 200); // wrong amount
    assert.equal(slow.db.prepare('SELECT status FROM bookings WHERE ref=?').get(bk.body.ref).status, 'pending_payment');
  } finally { srv.close(); slow.close(); }

  const slow2 = createApp({ bookingRateLimitPerHour: 10000, dbPath: ':memory:', uploadDir: tmp, mpesa: { mode: 'mock', mockDelayMs: 1e9, callbackSecret: 's3cret' }, notify: async () => ({}) });
  seedDatabase(slow2.db);
  const srv2 = await new Promise((res) => { const s = slow2.app.listen(0, () => res(s)); });
  const b2 = `http://127.0.0.1:${srv2.address().port}/api`;
  const c2 = async (m, u, body) => (await fetch(b2 + u, { method: m, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })).status;
  try {
    const bk = await (await fetch(b2 + '/bookings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(booking({ checkIn: day(30), checkOut: day(31) })) })).json();
    const pay = slow2.db.prepare('SELECT * FROM payments WHERE booking_ref=?').get(bk.ref);
    assert.equal(await c2('POST', '/mpesa/callback/s3cret', darajaBody(pay.checkout_request_id, 32000)), 200);
    assert.equal(await c2('POST', '/mpesa/callback/s3cret', darajaBody(pay.checkout_request_id, 32000)), 200); // replay
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(slow2.db.prepare('SELECT status FROM bookings WHERE ref=?').get(bk.ref).status, 'confirmed');
    assert.equal(slow2.db.prepare(`SELECT COUNT(*) n FROM payments WHERE status='success'`).get().n, 1);
    assert.equal(await c2('POST', '/mpesa/callback/s3cret', { junk: true }), 200); // malformed => ack, ignore
  } finally { srv2.close(); slow2.close(); }
});

test('paid after the hold expired AND someone else took the dates => flagged for refund, not double-booked', async () => {
  const x = createApp({ dbPath: ':memory:', uploadDir: tmp, mpesa: { mode: 'mock', mockDelayMs: 1e9 }, notify: async () => ({}) });
  seedDatabase(x.db);
  try {
    const t0 = Date.now();
    const A = x.bookings.createBooking({ ...booking({ checkIn: day(100), checkOut: day(102) }), guestName: 'Late Payer' }, t0);
    await x.bookings.startPayment(A);
    const B = x.bookings.createBooking({ ...booking({ checkIn: day(100), checkOut: day(102), phone: '0733000111' }), guestName: 'Fast Payer' }, t0 + 11 * 60_000);
    assert.equal(x.db.prepare('SELECT status FROM bookings WHERE ref=?').get(A.ref).status, 'expired');
    const pay = x.db.prepare('SELECT * FROM payments WHERE booking_ref=?').get(A.ref);
    const res = await x.bookings.applyStkResult({ checkoutRequestId: pay.checkout_request_id, resultCode: 0, amount: A.due_now_kes, receipt: 'LATE123' }, t0 + 12 * 60_000);
    assert.equal(res.outcome, 'refund_needed');
    assert.equal(x.db.prepare('SELECT status FROM bookings WHERE ref=?').get(A.ref).status, 'cancelled');
    assert.equal(x.db.prepare('SELECT status FROM bookings WHERE ref=?').get(B.ref).status, 'pending_payment');
  } finally { x.close(); }
});

test('late payment on an expired hold with dates still free => confirmed', async () => {
  const x = createApp({ dbPath: ':memory:', uploadDir: tmp, mpesa: { mode: 'mock', mockDelayMs: 1e9 }, notify: async () => ({}) });
  seedDatabase(x.db);
  try {
    const t0 = Date.now();
    const A = x.bookings.createBooking(booking({ checkIn: day(100), checkOut: day(102) }), t0);
    await x.bookings.startPayment(A);
    x.bookings.expireHolds(t0 + 11 * 60_000);
    const pay = x.db.prepare('SELECT * FROM payments WHERE booking_ref=?').get(A.ref);
    const res = await x.bookings.applyStkResult({ checkoutRequestId: pay.checkout_request_id, resultCode: 0, amount: A.due_now_kes, receipt: 'LATE999' }, t0 + 12 * 60_000);
    assert.equal(res.outcome, 'confirmed');
  } finally { x.close(); }
});

test('host: register, list a stay (pending), admin approves, blocks dates', async () => {
  const reg = await call('POST', '/host/register', { name: 'Amina Host', email: 'Amina@Test.ke', phone: '0722 123 456', password: 'longenough1' });
  assert.equal(reg.status, 201);
  assert.equal((await call('POST', '/host/register', { name: 'Dup', email: 'amina@test.ke', phone: '0722123456', password: 'longenough1' })).status, 409);
  assert.equal((await call('POST', '/host/login', { email: 'amina@test.ke', password: 'wrong-password' })).status, 401);
  const login = await call('POST', '/host/login', { email: 'amina@test.ke', password: 'longenough1' });
  const auth = { authorization: `Bearer ${login.body.token}` };

  assert.equal((await call('POST', '/host/properties', { title: 'x' })).status, 401);
  const created = await call('POST', '/host/properties', {
    title: 'Fever Tree Cottage', zone: 'Oloidien', category: 'A-Frames', priceKES: 9000, maxGuests: 4, bedrooms: 2,
    images: ['https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=800'] }, auth);
  assert.equal(created.status, 201);
  const id = created.body.id;
  assert.equal((await call('POST', '/host/properties', { title: 'Bad', zone: 'Oloidien', category: 'A-Frames', priceKES: 9000, maxGuests: 4, bedrooms: 2, images: ['javascript:alert(1)'] }, auth)).status, 400);

  // hidden from public until approved
  assert.ok(!(await call('GET', '/properties')).body.properties.some((p) => p.id === id));
  assert.equal((await call('GET', `/properties/${id}/availability`)).status, 404);
  assert.equal((await call('POST', `/admin/properties/${id}/status`, { status: 'active' }, { 'x-admin-token': 'nope' })).status, 403);
  assert.equal((await call('POST', `/admin/properties/${id}/status`, { status: 'active' }, { 'x-admin-token': 'admintok' })).status, 200);
  const listed = (await call('GET', '/properties')).body.properties.find((p) => p.id === id);
  assert.equal(listed.rating, null); // no fake 5.0 for brand-new listings
  assert.equal(listed.comparePlatformPriceKES, 9000); // no invented "savings"

  const blk = await call('POST', `/host/properties/${id}/blocks`, { start: day(10), end: day(15), reason: 'Maintenance' }, auth);
  assert.equal(blk.status, 201);
  assert.equal((await call('POST', '/bookings', booking({ propertyId: id, checkIn: day(12), checkOut: day(13), guests: 2 }))).status, 409);
  // another host cannot touch it
  const other = await call('POST', '/host/login', { email: 'host@test.ke', password: 'correct-horse-9' });
  assert.equal((await call('POST', `/host/properties/${id}/blocks`, { start: day(20), end: day(21) }, { authorization: `Bearer ${other.body.token}` })).status, 404);
  assert.equal((await call('DELETE', `/host/blocks/${blk.body.id}`, null, auth)).status, 200);
  assert.equal((await call('POST', '/bookings', booking({ propertyId: id, checkIn: day(12), checkOut: day(13), guests: 2 }))).status, 201);
});

test('host dashboard shows confirmed bookings of own stays only', async () => {
  const login = await call('POST', '/host/login', { email: 'host@test.ke', password: 'correct-horse-9' });
  const r = await call('GET', '/host/bookings', null, { authorization: `Bearer ${login.body.token}` });
  assert.equal(r.status, 200);
  assert.ok(r.body.bookings.length >= 1);
  assert.ok(r.body.bookings.every((b) => b.property_id === 'naivasha-01'));
});

test('verified reviews: need ref+phone, once only, and move the rating', async () => {
  const { body: confirmed } = await call('GET', '/host/bookings', null,
    { authorization: `Bearer ${(await call('POST', '/host/login', { email: 'host@test.ke', password: 'correct-horse-9' })).body.token}` });
  const b = confirmed.bookings.find((x) => x.status === 'confirmed' && x.guest_phone === '254712345678');
  const url = '/properties/naivasha-01/reviews';
  assert.equal((await call('POST', url, { ref: b.ref, phone: '0799000111', rating: 5, text: 'Amazing place by the lake' })).status, 403);
  assert.equal((await call('POST', url, { ref: b.ref, phone: '0712345678', rating: 1, text: 'Too short' })).status, 400);
  assert.equal((await call('POST', url, { ref: b.ref, phone: '0712345678', rating: 3, text: 'Decent stay, a bit windy.' })).status, 201);
  assert.equal((await call('POST', url, { ref: b.ref, phone: '0712345678', rating: 5, text: 'Trying to review twice' })).status, 409);
  const p = (await call('GET', '/properties/naivasha-01')).body;
  assert.equal(p.reviewsCount, 85);
  assert.equal(p.rating, Math.round(((4.96 * 84 + 3) / 85) * 100) / 100);
  assert.equal(p.reviews[0].verified, true);
});

test('guest cancellation: allowed >48h before, refund flagged for the operator', async () => {
  const r = await call('POST', '/bookings', booking({ checkIn: day(120), checkOut: day(121), phone: '0744555666' }));
  await until(async () => (await call('GET', `/bookings/${r.body.ref}?phone=0744555666`)).body.status === 'confirmed');
  assert.equal((await call('POST', `/bookings/${r.body.ref}/cancel`, { phone: '0700111222' })).status, 404);
  assert.equal((await call('POST', `/bookings/${r.body.ref}/cancel`, { phone: '0744555666' })).status, 200);
  const refunds = await call('GET', '/admin/refunds', null, { 'x-admin-token': 'admintok' });
  assert.ok(refunds.body.refunds.some((x) => x.ref === r.body.ref));
  const near = await call('POST', '/bookings', booking({ checkIn: day(1), checkOut: day(2), phone: '0744555777' }));
  await until(async () => (await call('GET', `/bookings/${near.body.ref}?phone=0744555777`)).body.status === 'confirmed');
  assert.equal((await call('POST', `/bookings/${near.body.ref}/cancel`, { phone: '0744555777' })).status, 409);
});

test('config, sitemap, inquiries and 404s', async () => {
  const cfg = await call('GET', '/config');
  assert.equal(cfg.body.fxKesPerUsd, 129);
  assert.equal(cfg.body.addons.length, 4);
  const sm = await fetch(base + '/sitemap.xml');
  assert.match(await sm.text(), /naivasha-01/);
  assert.equal((await call('POST', '/properties/naivasha-01/inquiries', { name: 'Kip', phone: '0712000000', message: 'Do you allow dogs?' })).status, 201);
  assert.equal((await call('GET', '/nope')).status, 404);
  assert.equal((await call('GET', '/admin/refunds')).status, 403);
});
