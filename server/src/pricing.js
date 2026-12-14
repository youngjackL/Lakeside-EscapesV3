// Single source of truth for price maths. The amount that is charged is ALWAYS computed here
// (the React client asks POST /api/quote and displays exactly this).
import { addDays } from './dates.js';
import { getSetting } from './db.js';

export const DEFAULT_FEES = { servicePct: 8, cleaningSmall: 1500, cleaningLarge: 3500, largeBedrooms: 4 };
export const DIRECT_FEE_PCT = DEFAULT_FEES.servicePct / 100; // kept for older imports

/** Fees currently set by the operator (Admin > Pricing). */
export function loadFees(db) {
  const n = (k, d) => { const v = Number(getSetting(db, k, d)); return Number.isFinite(v) ? v : d; };
  return {
    servicePct: n('service_fee_pct', DEFAULT_FEES.servicePct),
    cleaningSmall: n('cleaning_small_kes', DEFAULT_FEES.cleaningSmall),
    cleaningLarge: n('cleaning_large_kes', DEFAULT_FEES.cleaningLarge),
    largeBedrooms: n('cleaning_large_bedrooms', DEFAULT_FEES.largeBedrooms)
  };
}

export function loadSeasonRules(db) {
  return db.prepare(`SELECT id,name,start_date,end_date,pct,zone,property_id FROM season_rules WHERE active=1`).all();
}

export function addonCost(addon, { nights, guests }) {
  switch (addon.unit) {
    case 'per day': return addon.price_kes * nights;
    case 'per person': return addon.price_kes * guests;
    default: return addon.price_kes; // 'per group' | 'one-way'
  }
}

/**
 * The rule that sets the price for one night. If several apply, the most specific wins
 * (a single stay beats a zone, a zone beats "everything"); between equals the newest rule wins.
 */
export function ruleForNight(rules, property, date) {
  let best = null;
  let bestScore = -1;
  for (const r of rules) {
    if (date < r.start_date || date > r.end_date) continue;
    if (r.property_id && r.property_id !== property.id) continue;
    if (r.zone && r.zone !== property.zone) continue;
    const score = r.property_id ? 2 : r.zone ? 1 : 0;
    if (score > bestScore || (score === bestScore && r.id > best.id)) { best = r; bestScore = score; }
  }
  return best;
}

/** Price of every night of a stay, with the season rule that changed it (if any). */
export function nightlyRates({ property, checkIn, nights, rules = [] }) {
  const out = [];
  for (let i = 0; i < nights; i++) {
    const date = addDays(checkIn, i);
    const rule = checkIn ? ruleForNight(rules, property, date) : null;
    const price = rule ? Math.max(1, Math.round(property.price_kes * (1 + rule.pct / 100))) : property.price_kes;
    out.push({ date, price, pct: rule ? rule.pct : 0, season: rule ? rule.name : null });
  }
  return out;
}

export function quote({
  property, addons = [], nights, guests, paymentPlan = 'full', depositPercent = 30,
  fees = DEFAULT_FEES, rules = [], checkIn = null
}) {
  const nightly = checkIn ? nightlyRates({ property, checkIn, nights, rules })
                          : Array.from({ length: nights }, () => ({ date: null, price: property.price_kes, pct: 0, season: null }));
  const baseAccommodation = property.price_kes * nights;
  const accommodation = nightly.reduce((s, n) => s + n.price, 0);
  const addonsTotal = addons.reduce((s, a) => s + addonCost(a, { nights, guests }), 0);
  const cleaning = property.bedrooms >= fees.largeBedrooms ? fees.cleaningLarge : fees.cleaningSmall;
  const serviceFee = property.is_direct_host ? 0 : Math.round((accommodation * fees.servicePct) / 100);
  const total = accommodation + addonsTotal + cleaning + serviceFee;
  const dueNow = paymentPlan === 'deposit' ? Math.max(1, Math.round((total * depositPercent) / 100)) : total;

  // Group consecutive nights with the same season for a readable breakdown
  const seasons = [];
  for (const n of nightly) {
    if (!n.season) continue;
    const last = seasons.find((s) => s.name === n.season && s.pct === n.pct);
    if (last) last.nights += 1; else seasons.push({ name: n.season, pct: n.pct, nights: 1 });
  }
  return {
    accommodation, baseAccommodation, seasonalAdjustment: accommodation - baseAccommodation, seasons,
    addons: addonsTotal, cleaning, serviceFee, total, dueNow, balance: total - dueNow,
    nightly
  };
}
