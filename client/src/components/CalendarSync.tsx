import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';

interface Feed { id: number; label: string; url: string; lastSyncedAt: string | null; lastError: string | null; eventCount: number; conflicts: number }

const when = (iso: string | null) => {
  if (!iso) return 'never';
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  return mins < 1 ? 'just now' : mins < 60 ? `${mins} min ago` : mins < 1440 ? `${Math.round(mins / 60)} h ago` : `${Math.round(mins / 1440)} d ago`;
};

/** Two-way calendar sync with Airbnb / Booking.com / Vrbo so a stay is never double-booked. */
export default function CalendarSync({ stays }: { stays: { id: string; title: string; status: string }[] }) {
  // `stays` arrives after mount, so derive the selection instead of freezing stays[0] at first render
  const [picked, setPicked] = useState('');
  const id = stays.some((s) => s.id === picked) ? picked : stays[0]?.id || '';
  const setId = setPicked;
  const [exportUrl, setExportUrl] = useState('');
  const [feeds, setFeeds] = useState<Feed[]>([]);
  const [label, setLabel] = useState('Airbnb');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState<number | 'add' | null>(null);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try { const r: any = await api.host.ical(id); setExportUrl(r.exportUrl); setFeeds(r.feeds); setErr(''); }
    catch (e: any) { setErr(e.message); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy('add'); setErr('');
    try { await api.host.addIcal(id, { label, url: url.trim() }); setUrl(''); await load(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(null); }
  };
  const sync = async (f: Feed) => { setBusy(f.id); try { await api.host.syncIcal(id, f.id); await load(); } catch (e: any) { setErr(e.message); } finally { setBusy(null); } };
  const remove = async (f: Feed) => {
    if (!window.confirm(`Disconnect ${f.label}? Its blocked dates will be freed.`)) return;
    try { await api.host.removeIcal(id, f.id); await load(); } catch (e: any) { setErr(e.message); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(exportUrl); setCopied(true); setTimeout(() => setCopied(false), 1500); }
    catch { window.prompt('Copy this link:', exportUrl); }
  };

  if (!stays.length) return null;
  const isActive = stays.find((s) => s.id === id)?.status === 'active';

  return (
    <section className="rounded-2xl border border-stone-200 p-4 space-y-3" aria-labelledby="cal-sync">
      <h4 id="cal-sync" className="text-xs font-bold uppercase tracking-wider text-stone-500">Calendar sync (avoid double bookings)</h4>
      {stays.length > 1 && (
        <select value={id} onChange={(e) => setId(e.target.value)} aria-label="Stay" className="px-2 py-2 rounded-lg border border-stone-300 text-xs bg-white w-full sm:w-auto">
          {stays.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
        </select>
      )}
      {err && <p role="alert" className="text-xs font-semibold text-rose-600 bg-rose-50 px-3 py-2 rounded-lg">{err}</p>}

      <div className="text-xs space-y-1">
        <p className="font-semibold text-stone-800">1. Send our bookings to Airbnb / Booking.com</p>
        <p className="text-stone-500">Paste this link into the other platform’s “import calendar” setting. It shows dates only, never guest details.</p>
        {isActive ? (
          <div className="flex gap-2">
            <input readOnly value={exportUrl} onFocus={(e) => e.currentTarget.select()} aria-label="Calendar link" className="flex-1 min-w-0 px-2 py-2 rounded-lg border border-stone-300 text-[11px] bg-stone-50" />
            <button type="button" onClick={copy} className="px-3 py-2 rounded-lg bg-stone-900 text-white font-bold">{copied ? 'Copied' : 'Copy'}</button>
          </div>
        ) : <p className="text-amber-700 font-semibold">Available once this stay is approved and live.</p>}
      </div>

      <div className="text-xs space-y-2">
        <p className="font-semibold text-stone-800">2. Bring their bookings in here</p>
        <p className="text-stone-500">In Airbnb / Booking.com / Vrbo, copy the “export calendar” (.ics) link and paste it below. We refresh it every 30 minutes.</p>
        {feeds.map((f) => (
          <div key={f.id} className="bg-stone-50 rounded-lg px-3 py-2 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-stone-900">{f.label} <span className="font-medium text-stone-500">· {f.eventCount} blocked period{f.eventCount === 1 ? '' : 's'} · synced {when(f.lastSyncedAt)}</span></span>
              <span className="flex gap-3 shrink-0">
                <button type="button" disabled={busy === f.id} onClick={() => sync(f)} className="font-bold text-teal-700">{busy === f.id ? 'Syncing…' : 'Sync now'}</button>
                <button type="button" onClick={() => remove(f)} className="font-bold text-rose-600">Remove</button>
              </span>
            </div>
            {f.conflicts > 0 && <p className="font-semibold text-rose-700">⚠ {f.conflicts} of their booking{f.conflicts === 1 ? '' : 's'} overlap{f.conflicts === 1 ? 's' : ''} a confirmed booking here. Contact the guests to resolve it.</p>}
            {f.lastError && <p className="text-amber-700">{f.lastError}</p>}
          </div>
        ))}
        <form onSubmit={add} className="grid grid-cols-1 sm:grid-cols-[8rem_1fr_auto] gap-2">
          <select value={label} onChange={(e) => setLabel(e.target.value)} aria-label="Platform" className="px-2 py-2 rounded-lg border border-stone-300 bg-white">
            {['Airbnb', 'Booking.com', 'Vrbo', 'Other'].map((l) => <option key={l}>{l}</option>)}
          </select>
          <input required type="url" inputMode="url" placeholder="https://… .ics link" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Calendar link to import"
            className="px-2 py-2 rounded-lg border border-stone-300" />
          <button disabled={busy === 'add'} className="px-3 py-2 rounded-lg bg-stone-900 text-white font-bold disabled:opacity-60">{busy === 'add' ? 'Checking…' : 'Connect'}</button>
        </form>
      </div>
    </section>
  );
}
