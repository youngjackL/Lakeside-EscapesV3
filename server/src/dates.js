// Date helpers. All stay dates are plain 'YYYY-MM-DD' strings in Africa/Nairobi (UTC+3, no DST).
const DAY = 86_400_000;
const RE = /^\d{4}-\d{2}-\d{2}$/;

export const isValidDate = (s) => {
  if (typeof s !== 'string' || !RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

export const nightsBetween = (checkIn, checkOut) =>
  Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / DAY);

export const addDays = (s, n) => new Date(Date.parse(`${s}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

export const todayNairobi = (now = Date.now()) => new Date(now + 3 * 3600_000).toISOString().slice(0, 10);

export const nowIso = (now = Date.now()) => new Date(now).toISOString();
