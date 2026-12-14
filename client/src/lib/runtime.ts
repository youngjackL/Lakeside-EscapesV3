import { ADDONS_CATALOG } from '../data/addons';

/** Values the server can override at start-up (exchange rate, add-on prices, deposit %). */
export const runtime = {
  fx: 129,
  depositPercent: 30,
  addons: ADDONS_CATALOG as any[],
  fees: { servicePct: 8, cleaningSmall: 1500, cleaningLarge: 3500, largeBedrooms: 4 },
  seasons: [] as { id: number; name: string; start: string; end: string; pct: number; zone: string | null; propertyId: string | null }[],
  demo: false,
  mpesaMode: 'mock',
  whatsapp: (import.meta.env.VITE_WHATSAPP_NUMBER as string) || ''
};
