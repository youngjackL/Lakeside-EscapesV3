// Real-world positions for the Naivasha zones. Used as the starting point for a stay's map pin
// (hosts then drop their own exact pin) and to keep submitted pins inside the Naivasha area.
//
// Sources: Lake Naivasha centre, Naivasha town and Mount Longonot from Wikipedia; Crescent Island from
// two mapping sites that agree (about 5 km east of the lake centre); Moi South Lake Rd from a coordinate
// lookup. Lake Oloidien is APPROXIMATE (+/- 3 km): it sits just south-west of the main lake.
export const ZONE_CENTERS = {
  'Moi South Lake Rd': { lat: -0.8176, lng: 36.3925 },
  'Crescent Island': { lat: -0.7675, lng: 36.4072 },
  'Oloidien': { lat: -0.8000, lng: 36.2900 },
  'Mount Longonot': { lat: -0.9153, lng: 36.4569 },
  'Kihoto/Town': { lat: -0.7170, lng: 36.4330 }
};
export const LAKE_CENTER = { lat: -0.7685, lng: 36.3506 };

// Anything outside this box is not in the Naivasha area: reject it rather than draw a pin in the ocean.
export const BOUNDS = { latMin: -1.05, latMax: -0.55, lngMin: 36.15, lngMax: 36.6 };
export const inBounds = (lat, lng) =>
  Number.isFinite(lat) && Number.isFinite(lng) &&
  lat >= BOUNDS.latMin && lat <= BOUNDS.latMax && lng >= BOUNDS.lngMin && lng <= BOUNDS.lngMax;

const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

/** Zone centre plus a small repeatable offset (<= ~1.2 km) so stays in one zone don't stack on one pixel. */
export function zoneLocation(zone, id) {
  const c = ZONE_CENTERS[zone] || LAKE_CENTER;
  const h = hash(id);
  const angle = ((h % 3600) / 3600) * 2 * Math.PI;
  const radius = 0.003 + (((h >>> 12) % 1000) / 1000) * 0.008; // degrees
  return { lat: +(c.lat + Math.sin(angle) * radius).toFixed(5), lng: +(c.lng + Math.cos(angle) * radius).toFixed(5) };
}
