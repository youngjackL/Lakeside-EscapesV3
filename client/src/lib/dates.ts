// Stay dates are 'YYYY-MM-DD' strings in Kenya time (UTC+3, no DST).
const DAY = 86_400_000;
const ms = (s: string) => Date.parse(`${s}T00:00:00Z`);

export const addDays = (s: string, n: number) => new Date(ms(s) + n * DAY).toISOString().slice(0, 10);
export const diffNights = (a: string, b: string) => Math.round((ms(b) - ms(a)) / DAY);
export const todayNairobi = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
export const monthStart = (s: string) => s.slice(0, 7) + '-01';
export const addMonths = (s: string, n: number) => {
  const d = new Date(ms(monthStart(s)));
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
};
export const weekday = (s: string) => new Date(ms(s)).getUTCDay(); // 0 = Sunday
export const daysInMonth = (s: string) => {
  const d = new Date(ms(monthStart(s)));
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
};
export const fmtShort = (s: string) =>
  new Date(ms(s)).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
export const fmtMonth = (s: string) =>
  new Date(ms(s)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
/** Next Friday (or today if it is Friday) -> Sunday: the classic Naivasha weekend. */
export const nextWeekend = (from = todayNairobi()) => {
  const w = weekday(from);
  const ci = addDays(from, (5 - w + 7) % 7);
  return { checkIn: ci, checkOut: addDays(ci, 2) };
};
