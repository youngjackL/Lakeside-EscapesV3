/** Normalise Kenyan mobile numbers to 2547XXXXXXXX / 2541XXXXXXXX. Returns null if invalid. */
export function normalizeKePhone(input) {
  const d = String(input ?? '').replace(/[^\d]/g, '');
  let n = null;
  if (/^0[17]\d{8}$/.test(d)) n = '254' + d.slice(1);
  else if (/^254[17]\d{8}$/.test(d)) n = d;
  else if (/^[17]\d{8}$/.test(d)) n = '254' + d;
  return n;
}
