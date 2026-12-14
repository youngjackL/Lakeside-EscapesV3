import { z } from 'zod';
import { HttpError } from '../errors.js';
import { loadFees } from '../pricing.js';
import { getSetting } from '../db.js';
import { todayNairobi } from '../dates.js';
import { ZONES } from './host.js';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => !Number.isNaN(Date.parse(s)), 'Invalid date');

// key in `settings`, label for the change log, allowed range
const FEE_FIELDS = {
  servicePct: ['service_fee_pct', 'Service fee %', 0, 30],
  cleaningSmall: ['cleaning_small_kes', 'Cleaning fee (small stay)', 0, 50000],
  cleaningLarge: ['cleaning_large_kes', 'Cleaning fee (large stay)', 0, 100000],
  largeBedrooms: ['cleaning_large_bedrooms', 'Bedrooms for the large-stay cleaning fee', 1, 20],
  depositPercent: ['deposit_percent', 'Deposit %', 5, 100],
  holdMinutes: ['hold_minutes', 'Payment hold (minutes)', 5, 60],
  fxKesPerUsd: ['fx_kes_per_usd', 'KES per USD', 50, 300]
};
const feesSchema = z.object(Object.fromEntries(
  Object.entries(FEE_FIELDS).map(([k, [, , lo, hi]]) => [k, z.number().min(lo).max(hi).optional()])
)).strict();

const seasonSchema = z.object({
  name: z.string().trim().min(2).max(60),
  start: date,
  end: date,
  pct: z.number().int().min(-90).max(300).refine((n) => n !== 0, 'Percent cannot be 0'),
  zone: z.string().optional(),
  propertyId: z.string().max(80).optional()
}).strict();

export function pricingRoutes(r, { db }) {
  const log = db.prepare('INSERT INTO settings_log (area,item,old_value,new_value) VALUES (?,?,?,?)');

  const allFees = () => ({
    ...loadFees(db),
    depositPercent: Number(getSetting(db, 'deposit_percent', 30)),
    holdMinutes: Number(getSetting(db, 'hold_minutes', 10)),
    fxKesPerUsd: Number(getSetting(db, 'fx_kes_per_usd', 129))
  });

  r.get('/pricing', (_req, res) => {
    const today = todayNairobi();
    res.json({
      fees: allFees(),
      limits: Object.fromEntries(Object.entries(FEE_FIELDS).map(([k, [, label, lo, hi]]) => [k, { label, min: lo, max: hi }])),
      addons: db.prepare('SELECT id,name,price_kes AS priceKES,unit,active FROM addons ORDER BY name').all(),
      seasons: db.prepare(`SELECT s.id,s.name,s.start_date AS start,s.end_date AS end,s.pct,s.zone,s.property_id AS propertyId,
                                  s.active, p.title AS propertyTitle,
                                  CASE WHEN s.end_date < @t THEN 'past' WHEN s.start_date > @t THEN 'upcoming' ELSE 'current' END AS state
                             FROM season_rules s LEFT JOIN properties p ON p.id=s.property_id
                            ORDER BY s.start_date DESC`).all({ t: today }),
      zones: ZONES,
      properties: db.prepare(`SELECT id,title,zone FROM properties WHERE status='active' ORDER BY title`).all(),
      log: db.prepare('SELECT ts,area,item,old_value AS oldValue,new_value AS newValue FROM settings_log ORDER BY id DESC LIMIT 30').all()
    });
  });

  r.put('/pricing/fees', (req, res) => {
    const body = feesSchema.parse(req.body);
    const cur = allFees();
    db.transaction(() => {
      for (const [k, v] of Object.entries(body)) {
        if (v === undefined || v === cur[k]) continue;
        const [key, label] = FEE_FIELDS[k];
        db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, String(v));
        log.run('fee', label, String(cur[k]), String(v));
      }
    })();
    res.json({ fees: allFees() });
  });

  r.put('/addons/:id', (req, res) => {
    const b = z.object({ priceKES: z.number().int().min(0).max(1_000_000).optional(), active: z.boolean().optional() }).strict().parse(req.body);
    const a = db.prepare('SELECT * FROM addons WHERE id=?').get(req.params.id);
    if (!a) throw new HttpError(404, 'Add-on not found');
    db.transaction(() => {
      if (b.priceKES !== undefined && b.priceKES !== a.price_kes) {
        db.prepare('UPDATE addons SET price_kes=? WHERE id=?').run(b.priceKES, a.id);
        log.run('addon', `${a.name} price`, String(a.price_kes), String(b.priceKES));
      }
      if (b.active !== undefined && Number(b.active) !== a.active) {
        db.prepare('UPDATE addons SET active=? WHERE id=?').run(b.active ? 1 : 0, a.id);
        log.run('addon', `${a.name} on sale`, a.active ? 'yes' : 'no', b.active ? 'yes' : 'no');
      }
    })();
    res.json({ ok: true });
  });

  r.post('/seasons', (req, res) => {
    const s = seasonSchema.parse(req.body);
    if (s.end < s.start) throw new HttpError(400, 'The end date must be on or after the start date');
    if ((Date.parse(s.end) - Date.parse(s.start)) / 86_400_000 > 400) throw new HttpError(400, 'A season can be at most 400 days long');
    if (s.zone && !ZONES.includes(s.zone)) throw new HttpError(400, 'Unknown zone');
    if (s.zone && s.propertyId) throw new HttpError(400, 'Choose a zone or a single stay, not both');
    if (s.propertyId && !db.prepare('SELECT 1 FROM properties WHERE id=?').get(s.propertyId)) throw new HttpError(400, 'Stay not found');
    const info = db.prepare('INSERT INTO season_rules (name,start_date,end_date,pct,zone,property_id) VALUES (?,?,?,?,?,?)')
      .run(s.name, s.start, s.end, s.pct, s.zone || null, s.propertyId || null);
    const scope = s.propertyId ? 'one stay' : s.zone || 'all stays';
    log.run('season', `${s.name} (${s.start} → ${s.end}, ${scope})`, null, `${s.pct > 0 ? '+' : ''}${s.pct}%`);
    res.status(201).json({ id: info.lastInsertRowid });
  });

  r.put('/seasons/:id', (req, res) => {
    const { active } = z.object({ active: z.boolean() }).strict().parse(req.body);
    const s = db.prepare('SELECT * FROM season_rules WHERE id=?').get(req.params.id);
    if (!s) throw new HttpError(404, 'Season not found');
    db.prepare('UPDATE season_rules SET active=? WHERE id=?').run(active ? 1 : 0, s.id);
    log.run('season', s.name, s.active ? 'on' : 'off', active ? 'on' : 'off');
    res.json({ ok: true });
  });

  r.delete('/seasons/:id', (req, res) => {
    const s = db.prepare('SELECT * FROM season_rules WHERE id=?').get(req.params.id);
    if (!s) throw new HttpError(404, 'Season not found');
    db.prepare('DELETE FROM season_rules WHERE id=?').run(s.id);
    log.run('season', s.name, `${s.pct}%`, 'deleted');
    res.json({ ok: true });
  });
}
