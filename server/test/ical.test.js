import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import Database from 'better-sqlite3';
import { createApp } from '../src/app.js';
import { seedDatabase } from '../src/seed.js';
import { addDays, todayNairobi } from '../src/dates.js';
import { buildIcs, parseIcs, isPrivateAddress, validateFeedUrl } from '../src/ical.js';

const T = todayNairobi();
const day = (n) => addDays(T, n);
const compact = (s) => s.replace(/-/g, '');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lakeside-ical-'));

// What "Airbnb" currently returns; tests mutate it between syncs.
let remoteIcs = '';
let remoteFails = null;
const cal = (...events) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${events.join('')}END:VCALENDAR\r\n`;
const ev = (s, e, extra = '') => `BEGIN:VEVENT\r\nUID:${s}@x\r\nDTSTART;VALUE=DATE:${compact(s)}\r\n${e ? `DTEND;VALUE=DATE:${compact(e)}\r\n` : ''}${extra}END:VEVENT\r\n`;

let ctx, base, hostAuth, otherAuth;
const call = async (method, url, body, headers = {}) => {
  const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: r.status, body: json, text, headers: r.headers };
};

before(async () => {
  ctx = createApp({
    dbPath: ':memory:', uploadDir: tmp, adminToken: 'admintok', jwtSecret: 'x'.repeat(40), clientDist: '/nonexistent',
    bookingRateLimitPerHour: 10000, authRateLimitPer15Min: 10000, icalSyncMinutes: 0, siteUrl: 'https://lakeside.example',
    mpesa: { mode: 'mock', mockDelayMs: 20, callbackSecret: 's3cret' },
    notify: async () => ({ ok: true }),
    fetchIcs: async () => { if (remoteFails) throw new Error(remoteFails); return remoteIcs; }
  });
  seedDatabase(ctx.db, { hostEmail: 'host@test.ke', hostPassword: 'correct-horse-9' });
  await new Promise((r) => { ctx.server = ctx.app.listen(0, r); });
  base = `http://127.0.0.1:${ctx.server.address().port}/api`;
  hostAuth = { authorization: `Bearer ${(await call('POST', '/host/login', { email: 'host@test.ke', password: 'correct-horse-9' })).body.token}` };
  await call('POST', '/host/register', { name: 'Other Host', email: 'other@test.ke', phone: '0711222333', password: 'longenough1' });
  otherAuth = { authorization: `Bearer ${(await call('POST', '/host/login', { email: 'other@test.ke', password: 'longenough1' })).body.token}` };
});
after(() => { ctx.server.close(); ctx.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

test('SSRF guard: private/loopback/link-local addresses and unsafe URLs are refused', () => {
  for (const a of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '224.0.0.1'])
    assert.ok(isPrivateAddress(a), `${a} should be private`);
  for (const a of ['8.8.8.8', '172.32.0.1', '151.101.1.1', '2606:4700:4700::1111'])
    assert.ok(!isPrivateAddress(a), `${a} should be public`);
  assert.match(validateFeedUrl('http://airbnb.com/x.ics'), /https/);
  assert.match(validateFeedUrl('https://user:pw@airbnb.com/x.ics'), /username/);
  assert.match(validateFeedUrl('https://airbnb.com:8443/x.ics'), /port/);
  assert.match(validateFeedUrl('https://127.0.0.1/x.ics'), /hostname/);
  assert.match(validateFeedUrl('https://[::1]/x.ics'), /hostname/);
  assert.match(validateFeedUrl('not a url'), /valid URL/);
  assert.equal(validateFeedUrl('https://www.airbnb.com/calendar/ical/123.ics?s=abc'), null);
});

test('parseIcs: all-day, UTC times (to Nairobi), folded lines, cancelled, past, merging', () => {
  const text = [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT', `DTSTART;VALUE=DATE:${compact(day(5))}`, `DTEND;VALUE=DATE:${compact(day(8))}`, 'SUMMARY:Reserved', 'END:VEVENT',
    // adjacent -> merged with the one above
    'BEGIN:VEVENT', `DTSTART;VALUE=DATE:${compact(day(8))}`, `DTEND;VALUE=DATE:${compact(day(10))}`, 'END:VEVENT',
    // 22:00Z is 01:00 next day in Nairobi
    'BEGIN:VEVENT', `DTSTART:${compact(day(20))}T220000Z`, `DTEND:${compact(day(22))}T080000Z`, 'END:VEVENT',
    'BEGIN:VEVENT', `DTSTART;VALUE=DATE:${compact(day(30))}`, 'STATUS:CANCELLED', 'END:VEVENT',
    'BEGIN:VEVENT', `DTSTART;VALUE=DATE:${compact(day(-9))}`, `DTEND;VALUE=DATE:${compact(day(-5))}`, 'END:VEVENT',
    // no DTEND => one night; description line folded across two lines
    'BEGIN:VEVENT', `DTSTART;VALUE=DATE:${compact(day(40))}`, 'DESCRIPTION:long text', ' continues here', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:garbage', 'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');
  const { events } = parseIcs(text, { today: T });
  assert.deepEqual(events, [
    { start: day(5), end: day(10) },
    { start: day(21), end: day(22) },   // UTC 22:00 on d20 -> Nairobi d21; end UTC 08:00 on d22 -> d22
    { start: day(40), end: day(41) }
  ]);
});

test('export: confirmed bookings + manual blocks, no guest details, imported blocks not echoed', async () => {
  const b = await call('POST', '/bookings', { propertyId: 'naivasha-01', checkIn: day(50), checkOut: day(52), guests: 2, guestName: 'Secret Guestname',
                                                 phone: '0712345678', paymentPlan: 'full', addons: [] });
  assert.equal(b.status, 201);
  for (let i = 0; i < 100; i++) {
    if ((await call('GET', `/bookings/${b.body.ref}?phone=0712345678`)).body.status === 'confirmed') break;
    await new Promise((r) => setTimeout(r, 25));
  }
  await call('POST', '/host/properties/naivasha-01/blocks', { start: day(60), end: day(62), reason: 'Painting' }, hostAuth);

  const r = await call('GET', '/properties/naivasha-01/calendar.ics');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /text\/calendar/);
  assert.ok(r.text.includes(`DTSTART;VALUE=DATE:${compact(day(50))}`));
  assert.ok(r.text.includes(`DTEND;VALUE=DATE:${compact(day(52))}`));
  assert.ok(r.text.includes(`DTSTART;VALUE=DATE:${compact(day(60))}`));
  assert.ok(!/Secret|Guestname|0712345678|Painting/.test(r.text), 'no personal data or reasons in the public feed');
  assert.ok(r.text.startsWith('BEGIN:VCALENDAR') && r.text.trimEnd().endsWith('END:VCALENDAR'));
  assert.ok(r.text.split('\r\n').every((l) => Buffer.byteLength(l) <= 75), 'lines are folded');
  assert.equal((await call('GET', '/properties/nope/calendar.ics')).status, 404);
});

test('import: host connects a calendar -> dates blocked -> guests cannot book them', async () => {
  remoteIcs = cal(ev(day(30), day(33)), ev(day(70), day(72)));
  const add = await call('POST', '/host/properties/naivasha-01/ical', { label: 'Airbnb', url: 'https://www.airbnb.com/calendar/ical/1.ics?s=x' }, hostAuth);
  assert.equal(add.status, 201);
  assert.equal(add.body.feed.eventCount, 2);
  assert.equal(add.body.feed.conflicts, 0);

  const avail = await call('GET', `/properties/naivasha-01/availability?from=${day(25)}&to=${day(80)}`);
  assert.ok(avail.body.busy.some((x) => x.start === day(30) && x.end === day(33)));
  const clash = await call('POST', '/bookings', { propertyId: 'naivasha-01', checkIn: day(31), checkOut: day(32), guests: 2, guestName: 'Late Comer',
                                                     phone: '0722000111', paymentPlan: 'full', addons: [] });
  assert.equal(clash.status, 409);

  // the imported block is not re-exported (prevents platform loops)
  const ics = (await call('GET', '/properties/naivasha-01/calendar.ics')).text;
  assert.ok(!ics.includes(compact(day(30))));

  const list = await call('GET', '/host/properties/naivasha-01/ical', null, hostAuth);
  assert.equal(list.body.exportUrl, 'https://lakeside.example/api/properties/naivasha-01/calendar.ics');
  assert.equal(list.body.feeds.length, 1);
});

test('import: re-sync replaces old dates, flags overlaps with our own bookings, survives remote errors', async () => {
  const [feed] = (await call('GET', '/host/properties/naivasha-01/ical', null, hostAuth)).body.feeds;
  // Airbnb now reports the 33rd-34th plus a stay overlapping OUR confirmed booking on day 50-52
  remoteIcs = cal(ev(day(33), day(34)), ev(day(51), day(53)));
  const s = await call('POST', `/host/properties/naivasha-01/ical/${feed.id}/sync`, null, hostAuth);
  assert.equal(s.body.result.ok, true);
  assert.equal(s.body.feed.eventCount, 2);
  assert.equal(s.body.feed.conflicts, 1, 'double-booking is surfaced to the host');
  const busy = (await call('GET', `/properties/naivasha-01/availability?from=${day(25)}&to=${day(80)}`)).body.busy;
  assert.ok(!busy.some((x) => x.start === day(30)), 'old imported block removed');
  assert.ok(busy.some((x) => x.start === day(33)));

  // Airbnb is down: keep the last good data, report the error
  remoteFails = 'The platform returned HTTP 503';
  const bad = await call('POST', `/host/properties/naivasha-01/ical/${feed.id}/sync`, null, hostAuth);
  assert.equal(bad.body.result.ok, false);
  assert.match(bad.body.feed.lastError, /503/);
  assert.ok((await call('GET', `/properties/naivasha-01/availability?from=${day(25)}&to=${day(80)}`)).body.busy.some((x) => x.start === day(33)));
  remoteFails = null;

  // an empty/invalid response must not wipe the calendar
  remoteIcs = '<html>login page</html>';
  assert.equal((await call('POST', `/host/properties/naivasha-01/ical/${feed.id}/sync`, null, hostAuth)).body.result.ok, false);
  assert.ok((await call('GET', `/properties/naivasha-01/availability?from=${day(25)}&to=${day(80)}`)).body.busy.some((x) => x.start === day(33)));
});

test('import: validation, ownership and removal', async () => {
  const url = 'https://www.booking.com/ical/9.ics';
  remoteIcs = cal(ev(day(90), day(92)));
  assert.equal((await call('POST', '/host/properties/naivasha-01/ical', { label: 'x', url: 'http://insecure.example/a.ics' }, hostAuth)).status, 400);
  assert.equal((await call('POST', '/host/properties/naivasha-01/ical', { label: 'Meta', url: 'https://169.254.169.254/latest' }, hostAuth)).status, 400);
  assert.equal((await call('POST', '/host/properties/naivasha-01/ical', { label: 'No auth', url }, undefined)).status, 401);
  assert.equal((await call('POST', '/host/properties/naivasha-01/ical', { label: 'Not mine', url }, otherAuth)).status, 404);

  remoteFails = 'DNS lookup failed';
  const typo = await call('POST', '/host/properties/naivasha-01/ical', { label: 'Booking.com', url }, hostAuth);
  assert.equal(typo.status, 400);
  assert.match(typo.body.error, /Could not read/);
  remoteFails = null;
  assert.equal((await call('GET', '/host/properties/naivasha-01/ical', null, hostAuth)).body.feeds.length, 1, 'failed link was not kept');

  const ok = await call('POST', '/host/properties/naivasha-01/ical', { label: 'Booking.com', url }, hostAuth);
  assert.equal(ok.status, 201);
  assert.equal((await call('POST', '/host/properties/naivasha-01/ical', { label: 'Booking.com', url }, hostAuth)).status, 409);

  assert.equal((await call('DELETE', `/host/properties/naivasha-01/ical/${ok.body.feed.id}`, null, otherAuth)).status, 404);
  assert.equal((await call('DELETE', `/host/properties/naivasha-01/ical/${ok.body.feed.id}`, null, hostAuth)).status, 200);
  assert.ok(!(await call('GET', `/properties/naivasha-01/availability?from=${day(85)}&to=${day(100)}`)).body.busy.some((x) => x.start === day(90)),
    'removing a calendar frees its dates');
});

test('syncAll refreshes every active feed', async () => {
  remoteIcs = cal(ev(day(110), day(111)));
  assert.equal(await ctx.ical.syncAll(), 1);
  assert.ok((await call('GET', `/properties/naivasha-01/availability?from=${day(100)}&to=${day(120)}`)).body.busy.some((x) => x.start === day(110)));
});

test('buildIcs output round-trips through parseIcs', () => {
  const ics = buildIcs(ctx.db, { id: 'naivasha-01', title: 'Acacia, Shore; Villa' });
  const { events } = parseIcs(ics, { today: T });
  assert.ok(events.some((e) => e.start === day(50) && e.end === day(52)));
});

test('admin: summary and bookings need the token', async () => {
  assert.equal((await call('GET', '/admin/summary')).status, 403);
  const h = { 'x-admin-token': 'admintok' };
  const s = await call('GET', '/admin/summary', null, h);
  assert.equal(s.status, 200);
  assert.ok(s.body.confirmedBookings >= 1 && s.body.grossKES > 0 && s.body.arrivalsNext14d === 0);
  const all = await call('GET', '/admin/bookings', null, h);
  assert.ok(all.body.bookings.length >= 1 && all.body.bookings[0].property);
  const conf = await call('GET', '/admin/bookings?status=confirmed', null, h);
  assert.ok(conf.body.bookings.every((b) => b.status === 'confirmed'));
  assert.equal((await call('GET', '/admin/bookings?status=bogus', null, h)).status, 200, 'unknown filter falls back to all');
});

test('backup script writes a verified copy and prunes old ones', () => {
  const dbFile = path.join(tmp, 'live.db');
  const bdir = path.join(tmp, 'bk');
  const live = createApp({ dbPath: dbFile, uploadDir: tmp, adminToken: '', jwtSecret: 'y'.repeat(40), clientDist: '/nonexistent', icalSyncMinutes: 0 });
  seedDatabase(live.db, {});
  live.close();
  fs.mkdirSync(bdir, { recursive: true });
  const old = path.join(bdir, 'lakeside-2020-01-01-0000.db');
  fs.writeFileSync(old, 'old');
  fs.utimesSync(old, new Date('2020-01-01'), new Date('2020-01-01'));
  const out = execFileSync(process.execPath, [path.join(import.meta.dirname, '..', 'scripts', 'backup.js')],
    { env: { ...process.env, DB_PATH: dbFile, BACKUP_DIR: bdir, BACKUP_KEEP_DAYS: '14' }, encoding: 'utf8' });
  assert.match(out, /Backup OK/);
  assert.ok(!fs.existsSync(old), 'old backup pruned');
  const [file] = fs.readdirSync(bdir);
  const copy = new Database(path.join(bdir, file), { readonly: true });
  assert.equal(copy.prepare('SELECT COUNT(*) n FROM properties').get().n, 8);
  copy.close();
});
