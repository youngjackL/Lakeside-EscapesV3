import { createApp } from './app.js';
import { seedDatabase } from './seed.js';

const { app, db, cfg } = createApp();

// Demo stays (with made-up reviews and phone numbers) are for development only. A production
// database starts empty; hosts register and list real stays. Opt in with SEED_SAMPLE_DATA=true.
const wantSeed = process.env.SEED_SAMPLE_DATA ? process.env.SEED_SAMPLE_DATA === 'true' : !cfg.isProd;
if (wantSeed) {
  const seeded = seedDatabase(db, { hostEmail: process.env.SEED_HOST_EMAIL, hostPassword: process.env.SEED_HOST_PASSWORD });
  if (!seeded.skipped) console.log(`Seeded ${seeded.properties} sample stays`);
}

app.listen(cfg.port, () =>
  console.log(`Lakeside Escapes API on :${cfg.port} (M-Pesa mode: ${cfg.mpesa.mode})`));
