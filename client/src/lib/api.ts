import { INITIAL_PROPERTIES } from '../data/properties';
import { runtime } from './runtime';
import { addDays, diffNights, todayNairobi } from './dates';

const BASE = (import.meta.env.VITE_API_URL as string) || '';
export const FORCE_DEMO = import.meta.env.VITE_DEMO_MODE === 'true';
const TOKEN_KEY = 'le_host_token';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export const getToken = () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } };
export const setToken = (t: string | null) => {
  try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { /* private mode */ }
};

async function request<T = any>(method: string, path: string, body?: unknown, auth = false, extra: Record<string, string> = {}): Promise<T> {
  const headers: Record<string, string> = { ...extra };
  if (body !== undefined && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
  if (auth) { const t = getToken(); if (t) headers.Authorization = `Bearer ${t}`; }
  let res: Response;
  try {
    res = await fetch(`${BASE}/api${path}`, {
      method, headers,
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body)
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your internet connection and try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error || `Request failed (${res.status})`);
  return data as T;
}

// ---------------------------------------------------------------------------
// Demo mode (no backend): sample data + a local, clearly-labelled payment simulation.
// ---------------------------------------------------------------------------
const demoBookings: any[] = [];
const demoBusy = (id: string) =>
  demoBookings.filter((b) => b.propertyId === id).map((b) => ({ start: b.checkIn, end: b.checkOut }));

const demo = {
  async properties() { return { properties: INITIAL_PROPERTIES }; },
  async availability(id: string) { return { busy: demoBusy(id) }; },
  async createBooking(input: any) {
    if (demoBusy(input.propertyId).some((r) => r.start < input.checkOut && r.end > input.checkIn))
      throw new ApiError(409, 'Sorry, those dates were just taken. Please pick different dates.');
    const ref = 'VSH-DEMO' + Math.floor(10 + Math.random() * 89);
    const b = { ...input, ref, createdAt: Date.now() };
    demoBookings.push(b);
    return { ref, status: 'pending_payment', demo: true };
  },
  async getBooking(ref: string) {
    const b = demoBookings.find((x) => x.ref === ref);
    if (!b) throw new ApiError(404, 'Booking not found');
    return { ref, status: Date.now() - b.createdAt > 2500 ? 'confirmed' : 'pending_payment', demo: true };
  }
};

export const useDemo = () => runtime.demo || FORCE_DEMO;

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------
export const api = {
  async bootstrap() {
    if (FORCE_DEMO) { runtime.demo = true; return (await demo.properties()).properties; }
    try {
      const [cfg, props] = await Promise.all([request('GET', '/config'), request('GET', '/properties')]);
      runtime.fx = cfg.fxKesPerUsd;
      runtime.depositPercent = cfg.depositPercent;
      runtime.mpesaMode = cfg.mpesaMode;
      if (cfg.fees) runtime.fees = cfg.fees;
      if (cfg.seasons) runtime.seasons = cfg.seasons;
      if (cfg.addons?.length) runtime.addons = cfg.addons;
      if (cfg.whatsappNumber) runtime.whatsapp = cfg.whatsappNumber;
      return props.properties as any[];
    } catch (e: any) {
      if (e instanceof ApiError && e.status === 0) {
        // Backend not reachable: fall back to the bundled sample data so the site still renders.
        runtime.demo = true;
        return (await demo.properties()).properties;
      }
      throw e;
    }
  },

  availability: (id: string, from?: string, to?: string) =>
    useDemo() ? demo.availability(id) : request('GET', `/properties/${id}/availability?from=${from ?? todayNairobi()}&to=${to ?? addDays(todayNairobi(), 365)}`),

  createBooking: (input: any) => (useDemo() ? demo.createBooking(input) : request('POST', '/bookings', input)),
  getBooking: (ref: string, phone: string) =>
    useDemo() ? demo.getBooking(ref) : request('GET', `/bookings/${encodeURIComponent(ref)}?phone=${encodeURIComponent(phone)}`),
  releaseBooking: (ref: string, phone: string) => (useDemo() ? Promise.resolve({}) : request('POST', `/bookings/${encodeURIComponent(ref)}/release`, { phone })),
  cancelBooking: (ref: string, phone: string) => request('POST', `/bookings/${encodeURIComponent(ref)}/cancel`, { phone }),
  quote: (input: any) => request('POST', '/quote', input),
  postReview: (propertyId: string, body: any) => request('POST', `/properties/${propertyId}/reviews`, body),
  postInquiry: (propertyId: string, body: any) => request('POST', `/properties/${propertyId}/inquiries`, body),

  host: {
    register: (b: any) => request('POST', '/host/register', b),
    login: (b: any) => request('POST', '/host/login', b),
    me: () => request('GET', '/host/me', undefined, true),
    properties: () => request('GET', '/host/properties', undefined, true),
    createProperty: (b: any) => request('POST', '/host/properties', b, true),
    bookings: () => request('GET', '/host/bookings', undefined, true),
    blocks: (id: string) => request('GET', `/host/properties/${id}/blocks`, undefined, true),
    addBlock: (id: string, b: any) => request('POST', `/host/properties/${id}/blocks`, b, true),
    removeBlock: (blockId: number) => request('DELETE', `/host/blocks/${blockId}`, undefined, true),
    upload: (file: File) => { const f = new FormData(); f.append('image', file); return request('POST', '/host/uploads', f, true); },
    ical: (id: string) => request('GET', `/host/properties/${id}/ical`, undefined, true),
    addIcal: (id: string, b: { label: string; url: string }) => request('POST', `/host/properties/${id}/ical`, b, true),
    syncIcal: (id: string, feedId: number) => request('POST', `/host/properties/${id}/ical/${feedId}/sync`, {}, true),
    setImages: (id: string, images: string[]) => request('PUT', `/host/properties/${id}/images`, { images }, true),
    setLocation: (id: string, lat: number, lng: number) => request('PUT', `/host/properties/${id}/location`, { lat, lng }, true),
    removeIcal: (id: string, feedId: number) => request('DELETE', `/host/properties/${id}/ical/${feedId}`, undefined, true)
  },

  // Operator back-office. The token is the server's ADMIN_TOKEN, held in sessionStorage only.
  admin: {
    get: (path: string, token: string) => request('GET', `/admin${path}`, undefined, false, { 'X-Admin-Token': token }),
    post: (path: string, token: string, body: unknown = {}) => request('POST', `/admin${path}`, body, false, { 'X-Admin-Token': token }),
    put: (path: string, token: string, body: unknown = {}) => request('PUT', `/admin${path}`, body, false, { 'X-Admin-Token': token }),
    del: (path: string, token: string) => request('DELETE', `/admin${path}`, undefined, false, { 'X-Admin-Token': token })
  }
};

export { diffNights };
