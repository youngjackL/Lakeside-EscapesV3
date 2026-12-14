// Consistent online backup of the SQLite database (safe while the server is running), plus pruning.
//   node scripts/backup.js                 -> data/backups/lakeside-YYYY-MM-DD-HHMM.db
// Run from cron (see docs/HOSTING_PLAN.md). Copy the backups OFF the server (rclone / rsync / S3).
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { ROOT } from '../src/config.js';

const dbPath = process.env.DB_PATH || path.join(ROOT, 'data', 'lakeside.db');
const dir = process.env.BACKUP_DIR || path.join(path.dirname(dbPath), 'backups');
const keepDays = Number(process.env.BACKUP_KEEP_DAYS || 14);

if (!fs.existsSync(dbPath)) { console.error(`No database at ${dbPath}`); process.exit(1); }
fs.mkdirSync(dir, { recursive: true });

const stamp = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 16).replace('T', '-').replace(':', ''); // Nairobi time
const dest = path.join(dir, `lakeside-${stamp}.db`);

const db = new Database(dbPath, { readonly: true });
try {
  await db.backup(dest);
} finally {
  db.close();
}

// Verify the copy opens and passes an integrity check before trusting it (and before deleting old ones).
const check = new Database(dest, { readonly: true });
const verdict = check.pragma('integrity_check', { simple: true });
check.close();
if (verdict !== 'ok') { fs.rmSync(dest, { force: true }); console.error(`Backup failed integrity check: ${verdict}`); process.exit(2); }

let pruned = 0;
const cutoff = Date.now() - keepDays * 86_400_000;
for (const f of fs.readdirSync(dir)) {
  if (!/^lakeside-.*\.db$/.test(f)) continue;
  const full = path.join(dir, f);
  if (full !== dest && fs.statSync(full).mtimeMs < cutoff) { fs.rmSync(full); pruned++; }
}
console.log(`Backup OK: ${dest} (${(fs.statSync(dest).size / 1024).toFixed(0)} KB). Pruned ${pruned} older than ${keepDays} days.`);
