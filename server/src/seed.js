import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashPassword } from './auth.js';
import { backfillCoordinates } from './db.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const dbDir = path.resolve(here, '..', '..', 'database');
const readJson = (f) => JSON.parse(fs.readFileSync(path.join(dbDir, f), 'utf8'));

/** Loads the original 8 curated Naivasha stays + add-on catalogue. Idempotent unless force=true. */
export function seedDatabase(db, { force = false, hostEmail, hostPassword } = {}) {
  const existing = db.prepare('SELECT COUNT(*) AS n FROM properties').get().n;
  if (existing > 0 && !force) return { skipped: true, existing };

  const properties = readJson('seed-properties.json');
  const addons = readJson('seed-addons.json');

  const run = db.transaction(() => {
    for (const a of addons) {
      db.prepare(`INSERT OR REPLACE INTO addons (id,name,price_kes,unit,description) VALUES (?,?,?,?,?)`)
        .run(a.id, a.name, a.priceKES, a.unit, a.description);
    }
    const hostIds = new Map();
    let first = true;
    for (const p of properties) {
      const key = `${p.host.name}|${p.host.phone}`;
      if (!hostIds.has(key)) {
        const useLogin = first && hostEmail && hostPassword;
        const r = db.prepare(`INSERT INTO hosts (name,email,phone,password_hash,avatar,bio,is_superhost,years_hosting,response_time)
                              VALUES (?,?,?,?,?,?,?,?,?)`)
          .run(p.host.name, useLogin ? hostEmail.toLowerCase() : null, p.host.phone,
               useLogin ? hashPassword(hostPassword) : null,
               p.host.avatar, p.host.bio, p.host.isSuperhost ? 1 : 0, p.host.yearsHosting, p.host.responseTime);
        hostIds.set(key, r.lastInsertRowid);
        first = false;
      }
      db.prepare(`INSERT OR REPLACE INTO properties
        (id,host_id,title,subtitle,zone,exact_location,distance_info,category,tags,price_kes,compare_price_kes,
         max_guests,bedrooms,beds,baths,coord_x,coord_y,description,is_direct_host,is_guest_favorite,best_value,
         price_drop,status,base_rating,base_reviews_count)
        VALUES (@id,@host,@title,@subtitle,@zone,@loc,@dist,@cat,@tags,@price,@cmp,@mg,@bed,@beds,@baths,@x,@y,@desc,
                @direct,@fav,@bv,@pd,'active',@rating,@rc)`).run({
        id: p.id, host: hostIds.get(key), title: p.title, subtitle: p.subtitle, zone: p.zone,
        loc: p.exactLocation, dist: p.distanceInfo, cat: p.category, tags: JSON.stringify(p.tags),
        price: p.priceKES, cmp: p.comparePlatformPriceKES, mg: p.maxGuests, bed: p.bedrooms, beds: p.beds,
        baths: p.baths, x: p.coords.x, y: p.coords.y, desc: p.description,
        direct: p.isDirectHost ? 1 : 0, fav: p.isGuestFavorite ? 1 : 0, bv: p.bestValue ? 1 : 0, pd: p.priceDrop ? 1 : 0,
        rating: p.rating, rc: p.reviewsCount
      });
      db.prepare('DELETE FROM property_images WHERE property_id=?').run(p.id);
      db.prepare('DELETE FROM amenities WHERE property_id=?').run(p.id);
      db.prepare('DELETE FROM reviews WHERE property_id=? AND booking_ref IS NULL').run(p.id);
      p.images.forEach((url, i) =>
        db.prepare('INSERT INTO property_images (property_id,url,position) VALUES (?,?,?)').run(p.id, url, i));
      p.amenities.forEach((a) =>
        db.prepare('INSERT INTO amenities (property_id,name,icon,category) VALUES (?,?,?,?)').run(p.id, a.name, a.icon, a.category));
      p.reviews.forEach((r) =>
        db.prepare(`INSERT INTO reviews (property_id,author,location,rating,text,display_date) VALUES (?,?,?,?,?,?)`)
          .run(p.id, r.author, r.location, r.rating, r.text, r.date));
    }
  });
  run();
  backfillCoordinates(db);
  return { skipped: false, properties: properties.length };
}

// CLI: `npm run seed` (add --force to reload the sample data)
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { loadConfig } = await import('./config.js');
  const { openDb } = await import('./db.js');
  const db = openDb(loadConfig());
  const out = seedDatabase(db, {
    force: process.argv.includes('--force'),
    hostEmail: process.env.SEED_HOST_EMAIL,
    hostPassword: process.env.SEED_HOST_PASSWORD
  });
  console.log(out.skipped ? `Database already has ${out.existing} properties (use --force to reseed)` : `Seeded ${out.properties} properties`);
}
