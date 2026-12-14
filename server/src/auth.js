import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password, stored) {
  if (!stored) return false;
  const [scheme, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const test = crypto.scryptSync(password, salt, 64);
  const known = Buffer.from(hash, 'hex');
  return known.length === test.length && crypto.timingSafeEqual(known, test);
}

export const signToken = (cfg, host) =>
  jwt.sign({ sub: host.id, name: host.name }, cfg.jwtSecret, { expiresIn: '7d' });

export function requireHost(cfg) {
  return (req, res, next) => {
    const h = req.headers.authorization || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Login required' });
    try {
      const p = jwt.verify(token, cfg.jwtSecret);
      req.hostId = Number(p.sub);
      next();
    } catch {
      res.status(401).json({ error: 'Session expired, please log in again' });
    }
  };
}

export function requireAdmin(cfg) {
  return (req, res, next) => {
    const given = Buffer.from(String(req.headers['x-admin-token'] || ''));
    const want = Buffer.from(cfg.adminToken || '');
    if (!want.length || given.length !== want.length || !crypto.timingSafeEqual(given, want))
      return res.status(403).json({ error: 'Forbidden' });
    next();
  };
}
