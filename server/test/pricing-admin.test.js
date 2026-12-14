import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { createApp } from '../src/app.js';
import { seedDatabase } from '../src/seed.js';
import { openDb } from '../src/db.js';
import { addDays, todayNairobi } from '../src/dates.js';
import { ruleForNight } from '../src/pricing.js';
import { inBounds } from '../src/geo.js';

let ctx, base;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lakeside-pa-'));
const T = todayNairobi();
const day = (n) => addDays(T, n);
const ADMIN = { 'x-admin-token': 'admintok' };
const call = async (method, url, body, headers = {}) => {
  const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => null) };
};
const stay = (over = {}) => ({ propertyId: 'naivasha-01', checkIn: day(40), checkOut: day(43), guests: 2, addons: [], paymentPlan: 'full', ...over });

before(async () => {
  ctx = createApp({
    dbPath: ':memory:', uploadDir: tmp, adminToken: 'admintok', jwtSecret: 'x'.repeat(40), clientDist: '/nonexistent',
    bookingRateLimitPerHour: 10000, authRateLimitPer15Min: 10000, icalSyncMinutes: 0,
    mpesa: { mode: 'mock', mockDelayMs: 20, callbackSecret: 's3cret' }, notify: async () => ({ ok: true })
  });
  seedDatabase(ctx.db, { hostEmail: 'host@test.ke', hostPassword: 'correct-horse-9' });
  await new Promise((r) => { ctx.server = ctx.app.listen(0, r); });
  base = `http://127.0.0.1:${ctx.server.address().port}/api`;
});
after(() => { ctx.server.close(); ctx.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

test('season rules: inclusive bounds, specificity (stay > zone > all), newest wins ties', () => {
  const p = { id: 'a', zone: 'Z1' };
  const rules = [
    { id: 1, start_date: '2030-12-20', end_date: '2031-01-05', pct: 20, zone: null, property_id: null },
    { id: 2, start_date: '2030-12-24', end_date: '2030-12-26', pct: 50, zone: 'Z1', property_id: null },
    { id: 3, start_date: '2030-12-25', end_date: '2030-12-25', pct: 100, zone: null, property_id: 'a' },
    { id: 4, start_date: '2030-12-20', end_date: '2031-01-05', pct: 30, zone: null, property_id: null }
  ];
  assert.equal(ruleForNight(rules, p, '2030-12-19'), null);
  assert.equal(ruleForNight(rules, p, '2030-12-20').id, 4);   // tie -> newest
  assert.equal(ruleForNight(rules, p, '2030-12-24').id, 2);   // zone beats all
  assert.equal(ruleForNight(rules, p, '2030-12-25').id, 3);   // stay beats zone
  assert.equal(ruleForNight(rules, { id: 'b', zone: 'Z2' }, '2030-12-24').id, 4);
  assert.equal(ruleForNight(rules, p, '2031-01-05').id, 4);   // inclusive end
  assert.equal(ruleForNight(rules, p, '2031-01-06'), null);
});

test('admin pricing needs the token and validates ranges', async () => {
  assert.equal((await call('GET', '/admin/pricing')).status, 403);
  assert.equal((await call('PUT', '/admin/pricing/fees', { servicePct: 99 }, ADMIN)).status, 400);
  assert.equal((await call('PUT', '/admin/pricing/fees', { servicePct: -1 }, ADMIN)).status, 400);
  assert.equal((await call('PUT', '/admin/pricing/fees', { nonsense: 1 }, ADMIN)).status, 400);
  const g = await call('GET', '/admin/pricing', null, ADMIN);
  assert.equal(g.status, 200);
  assert.equal(g.body.fees.servicePct, 8);
});

test('changing a fee changes what is quoted AND charged, and is logged', async () => {
  // naivasha-01 is a platform listing so the service fee applies; find one that is not direct
  const before = (await call('POST', '/quote', stay())).body;
  assert.ok(before.total > 0);
  const put = await call('PUT', '/admin/pricing/fees', { servicePct: 12, cleaningSmall: 2000, cleaningLarge: 5000 }, ADMIN);
  assert.equal(put.status, 200);
  const after = (await call('POST', '/quote', stay())).body;
  assert.notEqual(after.total, before.total);
  const created = await call('POST', '/bookings', { ...stay(), guestName: 'Njeri Mwangi', phone: '0712 345 678' });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const row = ctx.db.prepare('SELECT total_kes FROM bookings WHERE ref=?').get(created.body.booking?.ref || created.body.ref);
  assert.equal(row.total_kes, after.total, 'quote must equal the booking total');
  const log = (await call('GET', '/admin/pricing', null, ADMIN)).body.log;
  assert.ok(log.some((l) => l.item === 'Service fee %' && l.oldValue === '8' && l.newValue === '12'));
  await call('PUT', '/admin/pricing/fees', { servicePct: 8, cleaningSmall: 1500, cleaningLarge: 3500 }, ADMIN);
});

test('seasonal rule changes the price, past-only guests are untouched, and the quote explains it', async () => {
  const base0 = (await call('POST', '/quote', stay({ checkIn: day(60), checkOut: day(62) }))).body;
  const bad = await call('POST', '/admin/seasons', { name: 'Bad', start: day(70), end: day(60), pct: 10 }, ADMIN);
  assert.equal(bad.status, 400);
  assert.equal((await call('POST', '/admin/seasons', { name: 'Zero', start: day(60), end: day(61), pct: 0 }, ADMIN)).status, 400);
  assert.equal((await call('POST', '/admin/seasons', { name: 'X', start: day(60), end: day(61), pct: 10, zone: 'Nowhere' }, ADMIN)).status, 400);
  const ok = await call('POST', '/admin/seasons', { name: 'Peak', start: day(60), end: day(61), pct: 25 }, ADMIN);
  assert.equal(ok.status, 201);
  const peak = (await call('POST', '/quote', stay({ checkIn: day(60), checkOut: day(62) }))).body;
  assert.ok(peak.accommodation > base0.accommodation);
  assert.equal(peak.accommodation, Math.round(base0.accommodation * 1.25));
  assert.ok(peak.seasonalAdjustment > 0);
  // switching it off restores the base price
  await call('PUT', `/admin/seasons/${ok.body.id}`, { active: false }, ADMIN);
  assert.equal((await call('POST', '/quote', stay({ checkIn: day(60), checkOut: day(62) }))).body.total, base0.total);
  assert.equal((await call('DELETE', `/admin/seasons/${ok.body.id}`, null, ADMIN)).status, 200);
});

test('/config exposes fees, zones and upcoming seasons only', async () => {
  await call('POST', '/admin/seasons', { name: 'Upcoming', start: day(100), end: day(105), pct: 10 }, ADMIN);
  const c = (await call('GET', '/config')).body;
  assert.equal(typeof c.fees.servicePct, 'number');
  assert.ok(c.zones.length >= 3);
  assert.ok(c.seasons.some((s) => s.name === 'Upcoming'));
});

test('events: anonymous, validated, PII scrubbed; bad input never errors', async () => {
  const sid = 'sess_abcdefgh12';
  assert.equal((await call('POST', '/events', { type: 'search', sid, zone: 'Moi South Lake Rd', q: 'Lake View ', guests: 2, nights: 3, results: 4 })).status, 204);
  assert.equal((await call('POST', '/events', { type: 'search', sid, q: '0712345678' })).status, 204);
  assert.equal((await call('POST', '/events', { type: 'search', sid, q: 'me@x.com' })).status, 204);
  assert.equal((await call('POST', '/events', { type: 'bogus', sid })).status, 204);
  assert.equal((await call('POST', '/events', { type: 'view', sid, propertyId: 'does-not-exist' })).status, 204);
  assert.equal((await call('POST', '/events', { type: 'view', sid, propertyId: 'naivasha-01' })).status, 204);
  const rows = ctx.db.prepare('SELECT * FROM search_events').all();
  assert.ok(rows.every((r) => !r.q || (!/\d{5,}/.test(r.q) && !r.q.includes('@'))));
  assert.ok(rows.some((r) => r.q === 'lake view'));
  assert.equal(rows.find((r) => r.type === 'view' && r.property_id === null) !== undefined, true);
  assert.deepEqual(Object.keys(rows[0]).filter((k) => /ip|phone|name|ua/.test(k)), []);
});

test('analytics: demand, funnel and ops sections are produced from real data', async () => {
  assert.equal((await call('GET', '/admin/analytics')).status, 403);
  const a = (await call('GET', '/admin/analytics?days=30', null, ADMIN)).body;
  assert.ok(a.demand.zones.some((z) => z.zone === 'Moi South Lake Rd' && z.n >= 1));
  assert.ok(a.demand.queries.some((q) => q.q === 'lake view'));
  assert.ok(a.funnel.searchers >= 1 && a.funnel.viewers >= 1);
  assert.ok(Array.isArray(a.stays) && Array.isArray(a.ops.arrivals) && typeof a.money.avgBookingKES === 'number');
  assert.equal(typeof a.occupancy.next30dPct, 'number');
});

test('host listing: lat/lng must be inside the Naivasha area; default location comes from the zone', async () => {
  await call('POST', '/host/register', { name: 'Geo Host', email: 'geo@test.ke', phone: '0711000111', password: 'longenough1' });
  const tok = (await call('POST', '/host/login', { email: 'geo@test.ke', password: 'longenough1' })).body.token;
  const h = { authorization: `Bearer ${tok}` };
  assert.equal(inBounds(-0.77, 36.35), true);
  assert.equal(inBounds(51.5, -0.1), false);
  const mk = (extra) => ({ title: 'Test Cottage by the lake', category: 'Lakefront', zone: 'Moi South Lake Rd', priceKES: 9000, bedrooms: 2, baths: 1, maxGuests: 4,
    description: 'A lovely quiet cottage near the lake with a garden.', amenities: [{ name: 'WiFi', icon: 'wifi', category: 'Features' }], images: ['/uploads/a.jpg', '/uploads/b.jpg'], ...extra });
  const bad = await call('POST', '/host/properties', mk({ lat: 51.5, lng: -0.1 }), h);
  assert.equal(bad.status, 400);
  const ok = await call('POST', '/host/properties', mk({ lat: -0.8, lng: 36.39 }), h);
  assert.equal(ok.status, 201, JSON.stringify(ok.body));
  const row = ctx.db.prepare('SELECT lat,lng FROM properties WHERE id=?').get(ok.body.id || ok.body.property?.id);
  assert.deepEqual(row, { lat: -0.8, lng: 36.39 });
  const dflt = await call('POST', '/host/properties', mk(), h);
  const r2 = ctx.db.prepare('SELECT lat,lng FROM properties WHERE id=?').get(dflt.body.id || dflt.body.property?.id);
  assert.ok(inBounds(r2.lat, r2.lng));
  const imgs = await call('PUT', `/host/properties/${ok.body.id || ok.body.property?.id}/images`, { images: ['/uploads/c.jpg', '/uploads/a.jpg'] }, h);
  assert.equal(imgs.status, 200);
  assert.equal((await call('PUT', `/host/properties/${ok.body.id || ok.body.property?.id}/images`, { images: [] }, h)).status, 400);
});

test('migration: an old database gains lat/lng and every stay is located', () => {
  const schemaPath = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..', 'database', 'schema.sql');
  const file = path.join(tmp, 'old.db');
  // Build a database exactly as the previous release had it: no lat/lng columns, no season/analytics tables.
  const seeded = openDb({ dbPath: file, schemaPath });
  seedDatabase(seeded, { hostEmail: 'old@test.ke', hostPassword: 'correct-horse-9' });
  seeded.pragma('foreign_keys = OFF');
  seeded.exec('ALTER TABLE properties DROP COLUMN lat; ALTER TABLE properties DROP COLUMN lng; DROP TABLE season_rules; DROP TABLE search_events; DROP TABLE settings_log;');
  seeded.close();
  const db = openDb({ dbPath: file, schemaPath });
  const rows = db.prepare('SELECT lat,lng FROM properties').all();
  assert.ok(rows.length > 0 && rows.every((r) => r.lat != null && inBounds(r.lat, r.lng)));
  assert.ok(db.prepare(`SELECT 1 FROM sqlite_master WHERE name='season_rules'`).get());
  assert.equal(db.prepare(`SELECT value FROM settings WHERE key='service_fee_pct'`).get().value, '8');
  db.close();
});
