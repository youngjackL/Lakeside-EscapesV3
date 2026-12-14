import { useCallback, useEffect, useState } from 'react';
import { api, setToken } from '../lib/api';
import { addDays, fmtShort, todayNairobi } from '../lib/dates';
import CalendarSync from './CalendarSync';
import ManagePhotos from './ManagePhotos';

const STATUS: Record<string, string> = {
  active: 'bg-emerald-100 text-emerald-800', pending: 'bg-amber-100 text-amber-800', hidden: 'bg-stone-200 text-stone-700'
};

/** The host's real data: their stays + review status, confirmed bookings, and date blocking. */
export default function HostDashboard({ refreshKey, onLogout, fmt }: { refreshKey: number; onLogout: () => void; fmt: (n: number) => string }) {
  const [stays, setStays] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [blocks, setBlocks] = useState<Record<string, any[]>>({});
  const [err, setErr] = useState('');
  const [form, setForm] = useState({ id: '', start: addDays(todayNairobi(), 7), end: addDays(todayNairobi(), 9), reason: '' });

  const load = useCallback(async () => {
    try {
      const [p, b]: any = await Promise.all([api.host.properties(), api.host.bookings()]);
      setStays(p.properties); setBookings(b.bookings);
      const entries = await Promise.all(p.properties.map(async (s: any) => [s.id, (await api.host.blocks(s.id) as any).blocks]));
      setBlocks(Object.fromEntries(entries));
      setForm((f) => ({ ...f, id: f.id || p.properties[0]?.id || '' }));
    } catch (e: any) {
      if (e.status === 401) { setToken(null); onLogout(); } else setErr(e.message);
    }
  }, [onLogout]);
  useEffect(() => { load(); }, [load, refreshKey]);

  const addBlock = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('');
    try { await api.host.addBlock(form.id, { start: form.start, end: form.end, reason: form.reason }); await load(); }
    catch (e: any) { setErr(e.message); }
  };
  const rmBlock = async (id: number) => { try { await api.host.removeBlock(id); await load(); } catch (e: any) { setErr(e.message); } };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500">Your dashboard</h3>
        <button onClick={() => { setToken(null); onLogout(); }} className="text-xs underline text-stone-500">Log out</button>
      </div>
      {err && <p className="text-xs font-semibold text-rose-600 bg-rose-50 px-3 py-2 rounded-lg">{err}</p>}

      <div className="space-y-2">
        {stays.length === 0 && <p className="text-xs text-stone-500">No stays yet. Publish your first one below.</p>}
        {stays.map((s) => (
          <div key={s.id} className="flex items-center justify-between rounded-xl border border-stone-200 p-3 text-xs">
            <div>
              <span className="font-bold text-stone-900">{s.title}</span>
              <span className="block text-stone-500">{s.zone} · {fmt(s.priceKES)} / night</span>
            </div>
            <span className={`px-2 py-0.5 rounded-full font-bold ${STATUS[s.status]}`}>
              {s.status === 'pending' ? 'In review' : s.status}
            </span>
          </div>
        ))}
      </div>

      <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4">
        <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-800 mb-2">Bookings ({bookings.length})</h4>
        {bookings.length === 0 && <p className="text-xs text-emerald-900/70">Confirmed bookings appear here the moment M-Pesa clears.</p>}
        <div className="space-y-2">
          {bookings.map((b) => (
            <div key={b.ref} className="bg-white rounded-xl p-3 border border-emerald-100 flex items-center justify-between text-xs">
              <div>
                <span className="font-bold text-stone-900">{b.title}</span>
                <span className="text-stone-500 block">{b.guest_name} · {b.guests} guests · {fmtShort(b.check_in)} → {fmtShort(b.check_out)}</span>
                <span className="text-stone-500 block">
                  <a className="underline" href={`tel:+${b.guest_phone}`}>+{b.guest_phone}</a> · {b.ref}{b.receipt ? ` · ${b.receipt}` : ''}
                </span>
                {b.balance_kes > 0 && b.status === 'confirmed' && <span className="block font-semibold text-amber-700">Collect {fmt(b.balance_kes)} on arrival</span>}
              </div>
              <div className="text-right">
                <span className="font-extrabold text-emerald-700 block">{fmt(b.total_kes)}</span>
                {b.status === 'cancelled' && <span className="text-rose-600 font-bold">Cancelled</span>}
              </div>
            </div>
          ))}
        </div>
      </div>

      {stays.length > 0 && (
        <form onSubmit={addBlock} className="rounded-2xl border border-stone-200 p-4 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-stone-500">Block dates (maintenance, owner stay, offline booking)</h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <select value={form.id} onChange={(e) => setForm({ ...form, id: e.target.value })} className="px-2 py-2 rounded-lg border border-stone-300 text-xs bg-white col-span-2 sm:col-span-1">
              {stays.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
            </select>
            <input type="date" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} className="px-2 py-2 rounded-lg border border-stone-300 text-xs" />
            <input type="date" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} className="px-2 py-2 rounded-lg border border-stone-300 text-xs" />
            <button className="px-3 py-2 rounded-lg bg-stone-900 text-white text-xs font-bold">Block</button>
          </div>
          <p className="text-[11px] text-stone-400">The end date is the first day the stay is free again.</p>
          {stays.flatMap((s) => (blocks[s.id] || []).map((b) => (
            <div key={b.id} className="flex items-center justify-between text-xs bg-stone-50 rounded-lg px-3 py-2">
              <span>{s.title}: {fmtShort(b.start_date)} → {fmtShort(b.end_date)}{b.reason?.startsWith('ical:') ? ' (imported from another platform)' : b.reason ? ` (${b.reason})` : ''}</span>
              {b.reason?.startsWith('ical:') ? <span className="text-stone-400">Managed in Calendar sync</span> : <button type="button" onClick={() => rmBlock(b.id)} className="text-rose-600 font-bold">Remove</button>}
            </div>
          )))}
        </form>
      )}

      <ManagePhotos stays={stays} />
      <CalendarSync stays={stays} />
    </div>
  );
}
