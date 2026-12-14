// iCalendar (.ics) export + import, so a stay listed on Airbnb / Booking.com / Vrbo and here
// can't be double-booked. Export publishes confirmed bookings and manual blocks as "Reserved"
// (no guest details). Import pulls other platforms' feeds into blocked_dates.
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import { addDays, isValidDate, nowIso, todayNairobi } from './dates.js';

const MAX_BYTES = 1024 * 1024;
const MAX_EVENTS = 500;
export const MAX_FEEDS_PER_PROPERTY = 5;
export const feedReason = (id) => `ical:${id}`;

// ---------------------------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------------------------
const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const ymd = (s) => s.replace(/-/g, '');
// RFC 5545: lines should be folded at 75 octets. Calendar apps tolerate longer lines, but fold anyway.
const fold = (line) => {
  const out = [];
  let rest = line;
  while (Buffer.byteLength(rest) > 75) {
    let cut = 75;
    while (Buffer.byteLength(rest.slice(0, cut)) > 75) cut--;
    out.push(rest.slice(0, cut));
    rest = ' ' + rest.slice(cut);
  }
  out.push(rest);
  return out.join('\r\n');
};

export function buildIcs(db, property, { now = Date.now() } = {}) {
  const today = todayNairobi(now);
  const stamp = nowIso(now).replace(/[-:]/g, '').replace(/\.\d+/, '');
  const bookings = db.prepare(
    `SELECT ref, check_in, check_out FROM bookings
      WHERE property_id=? AND status='confirmed' AND check_out > ? ORDER BY check_in`).all(property.id, today);
  // Imported blocks are NOT echoed back: that would loop one platform's dates through us to another's.
  const blocks = db.prepare(
    `SELECT id, start_date, end_date FROM blocked_dates
      WHERE property_id=? AND end_date > ? AND (reason IS NULL OR reason NOT LIKE 'ical:%') ORDER BY start_date`).all(property.id, today);

  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Lakeside Escapes KE//Availability//EN',
    'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${esc(property.title)}`
  ];
  const event = (uid, start, end) => lines.push(
    'BEGIN:VEVENT', `UID:${uid}@lakeside-escapes`, `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${ymd(start)}`, `DTEND;VALUE=DATE:${ymd(end)}`, 'SUMMARY:Reserved', 'TRANSP:OPAQUE', 'END:VEVENT');
  for (const b of bookings) event(`booking-${b.ref}`, b.check_in, b.check_out);
  for (const b of blocks) event(`block-${b.id}`, b.start_date, b.end_date);
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

// ---------------------------------------------------------------------------------------------
// Import: parse
// ---------------------------------------------------------------------------------------------
const unfold = (text) => text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');

/** 'YYYYMMDD' or 'YYYYMMDDTHHMMSS[Z]' -> 'YYYY-MM-DD' in Nairobi time (UTC+3). Null if unusable. */
function toNairobiDate(value) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  if (!isValidDate(date)) return null;
  if (m[4] && m[7]) return new Date(Date.parse(`${date}T${m[4]}:${m[5]}:${m[6]}Z`) + 3 * 3600_000).toISOString().slice(0, 10);
  return date; // all-day or floating local time: take the calendar date as written
}

/**
 * Returns [{ start, end }] (end exclusive) for upcoming, non-cancelled events.
 * Recurring events (RRULE) are not expanded; the feed is reported as having skipped them.
 */
export function parseIcs(text, { today = todayNairobi() } = {}) {
  const events = [];
  let skippedRecurring = 0;
  let cur = null;
  for (const line of unfold(String(text))) {
    if (line === 'BEGIN:VEVENT') { cur = {}; continue; }
    if (line === 'END:VEVENT') {
      if (cur && cur.start && cur.status !== 'CANCELLED') {
        if (cur.rrule) skippedRecurring++;
        const end = cur.end && cur.end > cur.start ? cur.end : addDays(cur.start, 1);
        if (end > today) events.push({ start: cur.start < today ? today : cur.start, end });
      }
      cur = null; continue;
    }
    if (!cur) continue;
    const i = line.indexOf(':');
    if (i < 1) continue;
    const name = line.slice(0, i).split(';')[0].toUpperCase();
    const value = line.slice(i + 1);
    if (name === 'DTSTART') cur.start = toNairobiDate(value);
    else if (name === 'DTEND') cur.end = toNairobiDate(value);
    else if (name === 'STATUS') cur.status = value.trim().toUpperCase();
    else if (name === 'RRULE') cur.rrule = true;
  }
  // Merge overlaps/adjacent so one long stay isn't stored as many rows
  events.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  const merged = [];
  for (const e of events) {
    const last = merged[merged.length - 1];
    if (last && e.start <= last.end) { if (e.end > last.end) last.end = e.end; } else merged.push({ ...e });
  }
  return { events: merged.slice(0, MAX_EVENTS), skippedRecurring };
}

// ---------------------------------------------------------------------------------------------
// Import: SSRF-safe fetch. The URL is typed in by a host, so it must never reach our own network.
// Addresses are checked at connect time (custom lookup), which also defeats DNS rebinding.
// ---------------------------------------------------------------------------------------------
export function isPrivateAddress(addr) {
  const fam = net.isIP(addr);
  if (fam === 4) {
    const [a, b, c] = addr.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 192 && b === 0 && c === 0) || (a === 198 && (b === 18 || b === 19));
  }
  if (fam === 6) {
    const x = addr.toLowerCase();
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(x);
    if (mapped) return isPrivateAddress(mapped[1]);
    return x === '::' || x === '::1' || /^f[cd]/.test(x) || /^fe[89ab]/.test(x) || x.startsWith('ff');
  }
  return true; // not an IP at all: refuse
}

export function validateFeedUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { return 'That does not look like a valid URL'; }
  if (u.protocol !== 'https:') return 'The calendar link must start with https://';
  if (u.username || u.password) return 'The calendar link must not contain a username or password';
  if (u.port && u.port !== '443') return 'Only the standard HTTPS port is allowed';
  if (net.isIP(u.hostname.replace(/^\[|\]$/g, ''))) return 'Use the calendar link as given by the platform (a hostname, not an IP address)';
  if (raw.length > 600) return 'That link is too long';
  return null;
}

const safeLookup = (hostname, options, cb) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addrs) => {
    if (err) return cb(err);
    if (!addrs.length || addrs.some((a) => isPrivateAddress(a.address))) return cb(new Error('Blocked: address is not public'));
    if (options && options.all) return cb(null, addrs);
    cb(null, addrs[0].address, addrs[0].family);
  });
};

export function fetchIcsText(url, { timeoutMs = 8000 } = {}) {
  return new Promise((resolve, reject) => {
    const bad = validateFeedUrl(url);
    if (bad) return reject(new Error(bad));
    const req = https.request(url, { method: 'GET', lookup: safeLookup, timeout: timeoutMs,
      headers: { 'User-Agent': 'LakesideEscapes-CalendarSync/1.0', Accept: 'text/calendar, text/plain, */*' } }, (res) => {
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`The platform returned HTTP ${res.statusCode}`)); } // no redirects followed
      const chunks = []; let size = 0;
      res.on('data', (c) => {
        size += c.length;
        if (size > MAX_BYTES) { req.destroy(new Error('Calendar file is too large')); return; }
        chunks.push(c);
      });
      res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('The platform took too long to respond')));
    req.on('error', reject);
    req.end();
  });
}

// ---------------------------------------------------------------------------------------------
// Import: sync
// ---------------------------------------------------------------------------------------------
export function makeIcalService({ db, cfg }) {
  const fetchIcs = cfg.fetchIcs || fetchIcsText;

  async function syncFeed(feed, now = Date.now()) {
    const stamp = nowIso(now);
    try {
      const text = await fetchIcs(feed.url);
      if (!/BEGIN:VCALENDAR/.test(text)) throw new Error('That link did not return a calendar (.ics) file');
      const { events, skippedRecurring } = parseIcs(text, { today: todayNairobi(now) });
      const reason = feedReason(feed.id);
      let conflicts = 0;
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare('DELETE FROM blocked_dates WHERE property_id=? AND reason=?').run(feed.property_id, reason);
        const ins = db.prepare('INSERT INTO blocked_dates (property_id,start_date,end_date,reason) VALUES (?,?,?,?)');
        const clash = db.prepare(`SELECT 1 FROM bookings WHERE property_id=? AND status='confirmed' AND check_in < ? AND check_out > ?`);
        for (const e of events) {
          ins.run(feed.property_id, e.start, e.end, reason);
          // Their guest overlaps one of ours: the dates stay blocked, and we tell the host to resolve it.
          if (clash.get(feed.property_id, e.end, e.start)) conflicts++;
        }
        db.prepare('UPDATE ical_feeds SET last_synced_at=?, last_error=?, event_count=?, conflicts=? WHERE id=?')
          .run(stamp, skippedRecurring ? `${skippedRecurring} recurring event(s) were skipped` : null, events.length, conflicts, feed.id);
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
      return { ok: true, events: events.length, conflicts };
    } catch (e) {
      db.prepare('UPDATE ical_feeds SET last_error=?, last_synced_at=? WHERE id=?').run(String(e.message).slice(0, 200), stamp, feed.id);
      return { ok: false, error: e.message };
    }
  }

  async function syncAll() {
    const feeds = db.prepare(`SELECT f.* FROM ical_feeds f JOIN properties p ON p.id=f.property_id WHERE p.status='active'`).all();
    for (const f of feeds) await syncFeed(f); // sequential: be gentle with other platforms
    return feeds.length;
  }

  return { syncFeed, syncAll };
}
