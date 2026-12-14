import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import fs from 'node:fs';
import { ZodError } from 'zod';
import multer from 'multer';
import { loadConfig } from './config.js';
import { openDb } from './db.js';
import { makeMpesa } from './mpesa.js';
import { makeNotifier } from './notify.js';
import { makeBookingService } from './services/bookings.js';
import { publicRoutes } from './routes/public.js';
import { hostRoutes } from './routes/host.js';
import { adminRoutes } from './routes/admin.js';
import { HttpError } from './errors.js';
import { makeIcalService } from './ical.js';

export function createApp(overrides = {}) {
  const cfg = loadConfig(overrides);
  const db = openDb(cfg);
  const mpesa = makeMpesa(cfg);
  const notify = overrides.notify || makeNotifier(cfg);
  const bookings = makeBookingService({ db, cfg, mpesa, notify });
  const ical = makeIcalService({ db, cfg });

  const app = express();
  if (cfg.trustProxy) app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'https://images.unsplash.com', 'https://tile.openstreetmap.org', 'https://*.tile.openstreetmap.org'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        scriptSrc: ["'self'"],
        connectSrc: ["'self'"]
      }
    }
  }));
  app.use(cors({ origin: cfg.corsOrigins, methods: ['GET', 'POST', 'PUT', 'DELETE'] }));
  app.use(express.json({ limit: '100kb' }));
  app.use('/api', rateLimit({ windowMs: 15 * 60_000, limit: 600, standardHeaders: true, legacyHeaders: false }));

  app.use('/api/host', hostRoutes({ db, cfg, ical }));
  if (cfg.adminToken) app.use('/api/admin', adminRoutes({ db, cfg }));
  app.use('/api', publicRoutes({ db, cfg, bookings, mpesa }));
  app.use('/uploads', express.static(cfg.uploadDir, { maxAge: '30d', immutable: true }));

  // Single-process deploy: serve the built React app if present
  if (fs.existsSync(path.join(cfg.clientDist, 'index.html'))) {
    app.use(express.static(cfg.clientDist, { maxAge: '1h', index: false }));
    app.get(/^\/(?!api\/|uploads\/).*/, (_req, res) => res.sendFile(path.join(cfg.clientDist, 'index.html')));
  }

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err instanceof ZodError)
      return res.status(400).json({ error: err.issues[0]?.message ? `${err.issues[0].path.join('.') || 'input'}: ${err.issues[0].message}` : 'Invalid input' });
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, ...err.extra });
    if (err instanceof multer.MulterError) return res.status(400).json({ error: err.message });
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on our side' });
  });

  // Release abandoned holds every minute
  // Anonymous analytics are only kept for ~13 months.
  const purgeEvents = () => { try { db.prepare(`DELETE FROM search_events WHERE ts < strftime('%Y-%m-%dT%H:%M:%fZ','now','-400 days')`).run(); } catch { /* db closing */ } };
  purgeEvents();
  const purgeTimer = setInterval(purgeEvents, 6 * 3600_000); purgeTimer.unref();
  const timer = setInterval(() => bookings.expireHolds(), 60_000);
  timer.unref();
  // Pull other platforms' calendars on a schedule (a failed feed never stops the others)
  const syncTimer = cfg.icalSyncMinutes > 0
    ? setInterval(() => ical.syncAll().catch((e) => console.error('[ical]', e.message)), cfg.icalSyncMinutes * 60_000)
    : null;
  syncTimer?.unref();

  return { app, db, cfg, bookings, ical, close: () => { clearInterval(timer); clearInterval(purgeTimer); if (syncTimer) clearInterval(syncTimer); db.close(); } };
}
