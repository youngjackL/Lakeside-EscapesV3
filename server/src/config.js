import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..');

/** Build the runtime config. `overrides` lets tests inject an in-memory DB, mock M-Pesa, etc. */
export function loadConfig(overrides = {}) {
  const env = process.env;
  const isProd = env.NODE_ENV === 'production';

  const cfg = {
    isProd,
    port: Number(env.PORT || 4000),
    dbPath: env.DB_PATH || path.join(ROOT, 'data', 'lakeside.db'),
    schemaPath: path.join(ROOT, '..', 'database', 'schema.sql'),
    uploadDir: env.UPLOAD_DIR || path.join(ROOT, 'uploads'),
    clientDist: env.CLIENT_DIST || path.join(ROOT, '..', 'client', 'dist'),
    siteUrl: (env.SITE_URL || 'http://localhost:5173').replace(/\/$/, ''),
    corsOrigins: (env.CORS_ORIGINS || 'http://localhost:5173').split(',').map((s) => s.trim()).filter(Boolean),
    jwtSecret: env.JWT_SECRET || 'dev-only-secret-change-me',
    adminToken: env.ADMIN_TOKEN || '',
    reviewRequiresCheckout: env.REVIEW_REQUIRES_CHECKOUT !== 'false',
    trustProxy: env.TRUST_PROXY === 'true',
    bookingRateLimitPerHour: Number(env.BOOKING_RATE_LIMIT || 15),
    authRateLimitPer15Min: Number(env.AUTH_RATE_LIMIT || 20),

    mpesa: {
      // 'mock' (no network, auto-confirms) | 'sandbox' | 'production'
      mode: env.MPESA_MODE || 'mock',
      consumerKey: env.MPESA_CONSUMER_KEY || '',
      consumerSecret: env.MPESA_CONSUMER_SECRET || '',
      shortcode: env.MPESA_SHORTCODE || '174379',
      passkey: env.MPESA_PASSKEY || '',
      // CustomerPayBillOnline for Paybill, CustomerBuyGoodsOnline for a Till number
      transactionType: env.MPESA_TRANSACTION_TYPE || 'CustomerPayBillOnline',
      // Public HTTPS base of THIS api, e.g. https://api.yourdomain.co.ke
      callbackBase: (env.MPESA_CALLBACK_BASE || 'http://localhost:4000').replace(/\/$/, ''),
      // Random string embedded in the callback path (Safaricom does not sign callbacks)
      callbackSecret: env.MPESA_CALLBACK_SECRET || 'dev-callback-secret',
      mockDelayMs: Number(env.MPESA_MOCK_DELAY_MS ?? 3000)
    },

    sms: {
      username: env.AT_USERNAME || '',
      apiKey: env.AT_API_KEY || '',
      senderId: env.AT_SENDER_ID || ''
    },

    whatsappNumber: env.WHATSAPP_NUMBER || '',
    // Minutes between automatic pulls of other platforms' calendars (0 = off)
    icalSyncMinutes: Number(env.ICAL_SYNC_MINUTES ?? 30)
  };

  Object.assign(cfg, overrides);
  if (overrides.mpesa) cfg.mpesa = { ...cfg.mpesa, ...overrides.mpesa };

  if (!['mock', 'sandbox', 'production'].includes(cfg.mpesa.mode))
    throw new Error(`MPESA_MODE must be mock, sandbox or production (got "${cfg.mpesa.mode}")`);

  if (isProd) {
    if (cfg.jwtSecret === 'dev-only-secret-change-me' || cfg.jwtSecret.length < 32)
      throw new Error('JWT_SECRET must be set to a random string of 32+ chars in production');
    // Mock mode confirms bookings without any money moving. Never allow that on a live site by accident.
    if (cfg.mpesa.mode === 'mock' && env.ALLOW_MOCK_PAYMENTS !== 'true')
      throw new Error('MPESA_MODE=mock would confirm bookings WITHOUT payment. Use sandbox/production, or set ALLOW_MOCK_PAYMENTS=true for a demo site.');
    if (cfg.mpesa.callbackSecret === 'dev-callback-secret' && cfg.mpesa.mode !== 'mock')
      throw new Error('MPESA_CALLBACK_SECRET must be set in production');
  }
  return cfg;
}
