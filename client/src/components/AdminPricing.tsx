import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api';

const kes = (n: number) => `KES ${Math.round(Number(n) || 0).toLocaleString('en-KE')}`;
const STATE: Record<string, string> = { current: 'bg-emerald-100 text-emerald-800', upcoming: 'bg-sky-100 text-sky-800', past: 'bg-stone-100 text-stone-500' };
const FIELDS: [string, string, string][] = [
  ['servicePct', 'Guest service fee', '% of the accommodation total. Not charged on Direct Host stays.'],
  ['cleaningSmall', 'Cleaning fee, standard stays', 'KES per booking'],
  ['cleaningLarge', 'Cleaning fee, large stays', 'KES per booking'],
  ['largeBedrooms', 'Large stay starts at', 'bedrooms'],
  ['depositPercent', 'Deposit', '% paid now when a guest chooses the deposit option'],
  ['holdMinutes', 'Payment hold', 'minutes the dates are held while the guest pays'],
  ['fxKesPerUsd', 'Exchange rate', 'KES per 1 USD, used for the $ display']
];

/** Every fee and seasonal price rule in one place. Changes apply to new quotes straight away; existing bookings keep their price. */
export default function AdminPricing({ token }: { token: string }) {
  const [d, setD] = useState<any>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [season, setSeason] = useState({ name: '', start: '', end: '', pct: '20', scope: 'all', zone: '', propertyId: '' });

  const load = useCallback(async () => {
    try {
      const r: any = await api.admin.get('/pricing', token);
      setD(r); setForm(Object.fromEntries(Object.entries(r.fees).map(([k, v]) => [k, String(v)])));
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
  }, [token]);
  useEffect(() => { load(); }, [load]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setMsg(null);
    try { await fn(); setMsg({ ok: true, text: ok }); await load(); }
    catch (e) { setMsg({ ok: false, text: e instanceof ApiError ? e.message : 'Something went wrong' }); }
  };

  if (!d) return <p className="text-xs text-stone-500">{msg?.text || 'Loading…'}</p>;
  const changed = Object.fromEntries(FIELDS.map(([k]) => [k, Number(form[k])]).filter(([k, v]) => v !== d.fees[k as string]));

  const addSeason = (e: React.FormEvent) => {
    e.preventDefault();
    const body: any = { name: season.name, start: season.start, end: season.end, pct: Number(season.pct) };
    if (season.scope === 'zone') body.zone = season.zone;
    if (season.scope === 'stay') body.propertyId = season.propertyId;
    run(async () => { await api.admin.post('/seasons', token, body); setSeason({ ...season, name: '' }); }, 'Season added. New quotes use it now.');
  };
  const card = 'bg-white border border-stone-200 rounded-2xl p-4';
  const input = 'w-full px-3 py-2 rounded-lg border border-stone-300 text-sm';

  return (
    <div className="space-y-5">
      {msg && <p role="status" className={`text-xs font-semibold px-3 py-2 rounded-lg ${msg.ok ? 'text-emerald-800 bg-emerald-50' : 'text-rose-600 bg-rose-50'}`}>{msg.text}</p>}

      <section className={card}>
        <h2 className="font-extrabold text-stone-900">Fees</h2>
        <p className="text-xs text-stone-500 mb-3">Applies to new bookings immediately. Bookings already made keep the price the guest agreed to.</p>
        <div className="grid sm:grid-cols-2 gap-3">
          {FIELDS.map(([k, label, hint]) => (
            <label key={k} className="block text-xs font-semibold text-stone-700">{label}
              <input type="number" inputMode="decimal" min={d.limits[k].min} max={d.limits[k].max} value={form[k] ?? ''}
                     onChange={(e) => setForm({ ...form, [k]: e.target.value })} className={`${input} mt-1 ${changed[k] !== undefined ? 'border-amber-500 bg-amber-50' : ''}`} />
              <span className="font-normal text-stone-400">{hint} (allowed {d.limits[k].min} to {d.limits[k].max})</span>
            </label>
          ))}
        </div>
        <button disabled={!Object.keys(changed).length} onClick={() => run(() => api.admin.put('/pricing/fees', token, changed), 'Fees saved.')}
                className="mt-4 px-4 py-2.5 rounded-xl bg-stone-900 text-white text-sm font-bold disabled:opacity-40">
          {Object.keys(changed).length ? `Save ${Object.keys(changed).length} change${Object.keys(changed).length > 1 ? 's' : ''}` : 'No changes'}
        </button>
      </section>

      <section className={card}>
        <h2 className="font-extrabold text-stone-900">Seasonal prices</h2>
        <p className="text-xs text-stone-500 mb-3">Raise or lower nightly rates for a date range, e.g. +25% over Christmas or −15% in the long rains. This changes what guests pay (and what hosts earn), so agree it with hosts first. If rules overlap: one stay beats one area, one area beats all stays; otherwise the newest wins.</p>
        <form onSubmit={addSeason} className="grid sm:grid-cols-6 gap-2 items-end">
          <label className="sm:col-span-2 text-xs font-semibold">Name<input required minLength={2} maxLength={60} placeholder="Christmas peak" value={season.name} onChange={(e) => setSeason({ ...season, name: e.target.value })} className={input} /></label>
          <label className="text-xs font-semibold">From<input required type="date" value={season.start} onChange={(e) => setSeason({ ...season, start: e.target.value })} className={input} /></label>
          <label className="text-xs font-semibold">To (last night)<input required type="date" min={season.start} value={season.end} onChange={(e) => setSeason({ ...season, end: e.target.value })} className={input} /></label>
          <label className="text-xs font-semibold">Change %<input required type="number" min={-90} max={300} step={1} value={season.pct} onChange={(e) => setSeason({ ...season, pct: e.target.value })} className={input} /></label>
          <label className="text-xs font-semibold">Applies to
            <select value={season.scope} onChange={(e) => setSeason({ ...season, scope: e.target.value })} className={input}>
              <option value="all">All stays</option><option value="zone">One area</option><option value="stay">One stay</option>
            </select></label>
          {season.scope === 'zone' && <label className="sm:col-span-3 text-xs font-semibold">Area<select required value={season.zone} onChange={(e) => setSeason({ ...season, zone: e.target.value })} className={input}><option value="">Choose…</option>{d.zones.map((z: string) => <option key={z}>{z}</option>)}</select></label>}
          {season.scope === 'stay' && <label className="sm:col-span-3 text-xs font-semibold">Stay<select required value={season.propertyId} onChange={(e) => setSeason({ ...season, propertyId: e.target.value })} className={input}><option value="">Choose…</option>{d.properties.map((p: any) => <option key={p.id} value={p.id}>{p.title}</option>)}</select></label>}
          <button className="sm:col-span-2 px-4 py-2.5 rounded-xl bg-teal-700 text-white text-sm font-bold">Add season</button>
        </form>
        <div className="mt-4 space-y-2">
          {d.seasons.length === 0 && <p className="text-sm text-stone-500">No seasonal prices yet.</p>}
          {d.seasons.map((s: any) => (
            <div key={s.id} className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 px-3 py-2 text-sm ${s.active ? '' : 'opacity-60'}`}>
              <div>
                <span className="font-bold">{s.name}</span>{' '}
                <span className={`font-extrabold ${s.pct > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>{s.pct > 0 ? '+' : ''}{s.pct}%</span>
                <div className="text-xs text-stone-500">{s.start} → {s.end} · {s.propertyTitle || s.zone || 'All stays'}</div>
              </div>
              <div className="flex items-center gap-3 text-xs font-bold">
                <span className={`px-2 py-0.5 rounded-full ${STATE[s.state]}`}>{s.state}</span>
                <button onClick={() => run(() => api.admin.put(`/seasons/${s.id}`, token, { active: !s.active }), s.active ? 'Season switched off.' : 'Season switched on.')} className="underline">{s.active ? 'Switch off' : 'Switch on'}</button>
                <button onClick={() => window.confirm(`Delete "${s.name}"?`) && run(() => api.admin.del(`/seasons/${s.id}`, token), 'Season deleted.')} className="text-rose-600 underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className={card}>
        <h2 className="font-extrabold text-stone-900">Add-ons</h2>
        <div className="mt-2 divide-y divide-stone-100">
          {d.addons.map((a: any) => <AddonRow key={a.id} a={a} onSave={(b) => run(() => api.admin.put(`/addons/${a.id}`, token, b), `${a.name} updated.`)} />)}
        </div>
      </section>

      <section className={card}>
        <h2 className="font-extrabold text-stone-900">Change log</h2>
        {d.log.length === 0 ? <p className="text-sm text-stone-500 mt-1">Nothing changed yet.</p> : (
          <ul className="mt-2 text-xs divide-y divide-stone-100">
            {d.log.map((l: any, i: number) => (
              <li key={i} className="py-1.5 flex flex-wrap gap-x-2"><span className="text-stone-400">{String(l.ts).replace('T', ' ').slice(0, 16)} UTC</span>
                <span className="font-semibold">{l.item}</span><span>{l.oldValue ?? '—'} → {l.newValue}</span></li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function AddonRow({ a, onSave }: { a: any; onSave: (b: { priceKES?: number; active?: boolean }) => void }) {
  const [price, setPrice] = useState(String(a.priceKES));
  return (
    <div className="py-2 flex flex-wrap items-center justify-between gap-2 text-sm">
      <div><span className="font-semibold">{a.name}</span> <span className="text-xs text-stone-400">{a.unit}</span></div>
      <div className="flex items-center gap-2">
        <input type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} aria-label={`${a.name} price in KES`} className="w-28 px-2 py-1.5 rounded-lg border border-stone-300 text-sm" />
        <button disabled={Number(price) === a.priceKES} onClick={() => onSave({ priceKES: Number(price) })} className="text-xs font-bold underline disabled:opacity-30">Save</button>
        <button onClick={() => onSave({ active: !a.active })} className={`text-xs font-bold px-2.5 py-1 rounded-full ${a.active ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-200 text-stone-600'}`}>{a.active ? 'On sale' : 'Off'}</button>
        <span className="text-xs text-stone-400 w-24 text-right">{kes(a.priceKES)}</span>
      </div>
    </div>
  );
}
