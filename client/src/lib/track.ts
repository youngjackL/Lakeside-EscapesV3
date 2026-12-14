// Anonymous usage events for the operator's Insights tab. No names, phone numbers or IPs are ever sent:
// just a random per-tab id, what was searched and which stay was opened. Honors "Do Not Track".
import { FORCE_DEMO } from './api';
import { runtime } from './runtime';

const BASE = (import.meta.env.VITE_API_URL as string) || '';
const dnt = () => typeof navigator !== 'undefined' && (navigator.doNotTrack === '1' || (window as any).doNotTrack === '1');
const sid = () => {
  try {
    let s = sessionStorage.getItem('le_sid');
    if (!s) { s = 's' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); sessionStorage.setItem('le_sid', s); }
    return s;
  } catch { return 'nostorage' + Math.random().toString(36).slice(2, 10); }
};

function send(body: Record<string, unknown>) {
  if (FORCE_DEMO || runtime.demo || dnt()) return;
  try {
    fetch(`${BASE}/api/events`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sid: sid(), ...body }), keepalive: true }).catch(() => {});
  } catch { /* analytics must never break the site */ }
}

let timer: ReturnType<typeof setTimeout> | undefined;
/** Debounced: only the search the visitor settles on is recorded. */
export function trackSearch(s: { zone?: string; category?: string; q?: string; guests?: number; nights?: number; results: number }) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (!s.q && (!s.zone || s.zone === 'All Naivasha') && (!s.category || s.category === 'All')) return; // nothing chosen yet
    send({ type: 'search', zone: s.zone === 'All Naivasha' ? undefined : s.zone, category: s.category === 'All' ? undefined : s.category,
           q: s.q?.trim() || undefined, guests: s.guests, nights: s.nights, results: s.results });
  }, 1500);
}
export const trackView = (propertyId: string) => send({ type: 'view', propertyId });
export const trackWhatsApp = () => send({ type: 'whatsapp' });
