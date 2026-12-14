// Real positions for the Naivasha zones (mirrors server/src/geo.js).
// Lake Oloidien is approximate (about 3 km).
export const ZONE_CENTERS: Record<string, { lat: number; lng: number }> = {
  'Moi South Lake Rd': { lat: -0.8176, lng: 36.3925 },
  'Crescent Island': { lat: -0.7675, lng: 36.4072 },
  Oloidien: { lat: -0.8, lng: 36.29 },
  'Mount Longonot': { lat: -0.9153, lng: 36.4569 },
  'Kihoto/Town': { lat: -0.717, lng: 36.433 }
};
export const LAKE_CENTER = { lat: -0.7685, lng: 36.3506 };
export const BOUNDS = { latMin: -1.05, latMax: -0.55, lngMin: 36.15, lngMax: 36.6 };
export const inBounds = (lat: number, lng: number) =>
  Number.isFinite(lat) && Number.isFinite(lng) &&
  lat >= BOUNDS.latMin && lat <= BOUNDS.latMax && lng >= BOUNDS.lngMin && lng <= BOUNDS.lngMax;

const hash = (s: string) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

/** Position of a stay. Uses its saved lat/lng; sample/legacy stays get their zone centre plus a small repeatable offset. */
export function locate(p: { id: string; zone?: string; coords?: { lat?: number; lng?: number } }): { lat: number; lng: number } {
  const c = p.coords;
  if (c && typeof c.lat === 'number' && typeof c.lng === 'number' && inBounds(c.lat, c.lng)) return { lat: c.lat, lng: c.lng };
  const z = ZONE_CENTERS[p.zone || ''] || LAKE_CENTER;
  const h = hash(p.id);
  const a = ((h % 3600) / 3600) * 2 * Math.PI;
  const r = 0.003 + (((h >>> 12) % 1000) / 1000) * 0.008;
  return { lat: +(z.lat + Math.sin(a) * r).toFixed(5), lng: +(z.lng + Math.cos(a) * r).toFixed(5) };
}
