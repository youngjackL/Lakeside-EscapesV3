import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { zoneLocation } from './geo.js';

/** Give every stay a real map position (zone centre + small stable offset) if it has none yet. */
export function backfillCoordinates(db) {
  const rows = db.prepare('SELECT id, zone FROM properties WHERE lat IS NULL OR lng IS NULL').all();
  const set = db.prepare('UPDATE properties SET lat=?, lng=? WHERE id=?');
  for (const r of rows) { const p = zoneLocation(r.zone, r.id); set.run(p.lat, p.lng, r.id); }
  return rows.length;
}

// schema.sql only creates what is missing. Columns added after a database already exists need an ALTER.
function migrate(db) {
  const cols = db.prepare('PRAGMA table_info(properties)').all().map((c) => c.name);
  if (!cols.includes('lat')) db.exec('ALTER TABLE properties ADD COLUMN lat REAL');
  if (!cols.includes('lng')) db.exec('ALTER TABLE properties ADD COLUMN lng REAL');
  backfillCoordinates(db);
}

export function openDb(cfg) {
  if (cfg.dbPath !== ':memory:') fs.mkdirSync(path.dirname(cfg.dbPath), { recursive: true });
  const db = new Database(cfg.dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  // Existing databases need their columns before the schema's new statements run.
  const hasProps = db.prepare(`SELECT 1 FROM sqlite_master WHERE type='table' AND name='properties'`).get();
  if (hasProps) migrate(db);
  db.exec(fs.readFileSync(cfg.schemaPath, 'utf8'));
  migrate(db);
  return db;
}

export const getSetting = (db, key, fallback) => {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : fallback;
};
