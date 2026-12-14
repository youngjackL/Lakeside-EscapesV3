import { useEffect, useState } from 'react';
import { api } from '../lib/api';

const kes = (n: number) => `KES ${Math.round(Number(n) || 0).toLocaleString('en-KE')}`;
const card = 'bg-white border border-stone-200 rounded-2xl p-4';

/** Horizontal bars in plain CSS: no chart library to download. */
function Bars({ rows, label, value, fmt = (n: number) => String(n), empty = 'No data yet.' }: { rows: any[]; label: (r: any) => string; value: (r: any) => number; fmt?: (n: number) => string; empty?: string }) {
  const max = Math.max(1, ...rows.map(value));
  if (!rows.length) return <p className="text-sm text-stone-500">{empty}</p>;
  return (
    <ul className="space-y-1.5">
      {rows.map((r, i) => (
        <li key={i} className="text-xs">
          <div className="flex justify-between gap-2"><span className="truncate font-semibold text-stone-700">{label(r)}</span><span className="text-stone-500 shrink-0">{fmt(value(r))}</span></div>
          <div className="h-2 rounded-full bg-stone-100 overflow-hidden"><div className="h-full bg-teal-600 rounded-full" style={{ width: `${(value(r) / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}
const Stat = ({ label, value, hint }: { label: string; value: string | number; hint?: string }) => (
  <div className={card}><div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">{label}</div>
    <div className="text-2xl font-extrabold text-stone-900 mt-1">{value}</div>{hint && <div className="text-[11px] text-stone-400">{hint}</div>}</div>
);

/** What guests look for, how they move to a booking, how money and stays are doing, and what needs attention. */
export default function AdminInsights({ token }: { token: string }) {
  const [days, setDays] = useState(30);
  const [a, setA] = useState<any>(null);
  const [err, setErr] = useState('');
  useEffect(() => { setErr(''); api.admin.get(`/analytics?days=${days}`, token).then(setA).catch((e) => setErr(e.message)); }, [days, token]);
  if (err) return <p className="text-xs font-semibold text-rose-600 bg-rose-50 px-3 py-2 rounded-lg">{err}</p>;
  if (!a) return <p className="text-xs text-stone-500">Loading…</p>;
  const { demand: dm, funnel: f, money: m, ops } = a;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <p className="text-xs text-stone-500">Search data is anonymous: no names, phone numbers or IP addresses are stored.</p>
        <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Period" className="px-3 py-2 rounded-lg border border-stone-300 text-xs bg-white">
          {[7, 30, 90, 365].map((d) => <option key={d} value={d}>Last {d} days</option>)}
        </select>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Avg booking" value={kes(m.avgBookingKES)} hint={`${m.avgNights} nights, books ${m.avgLeadDays} days ahead`} />
        <Stat label="Occupancy, next 30 days" value={`${a.occupancy.next30dPct}%`} />
        <Stat label="Cancellation rate" value={`${m.cancellationRate}%`} />
        <Stat label="Repeat guests" value={`${m.repeatRate}%`} hint={`${m.repeatGuests} guests`} />
        <Stat label="Abandoned checkouts" value={m.abandoned} hint={`${kes(m.abandonedKES)} not paid`} />
        <Stat label="M-Pesa failure rate" value={`${m.paymentFailureRate}%`} />
        <Stat label="Chose deposit" value={`${m.depositShare}%`} hint={`${kes(m.outstandingKES)} due on arrival`} />
        <Stat label="Service fees earned" value={kes(m.serviceFeesKES)} />
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <section className={card}><h2 className="font-extrabold text-stone-900 mb-2">Most searched areas</h2>
          <Bars rows={dm.zones} label={(r) => r.zone} value={(r) => r.n} fmt={(n) => `${n} searches`} empty="Nobody has searched by area yet." /></section>
        <section className={card}><h2 className="font-extrabold text-stone-900 mb-2">Most searched words</h2>
          <Bars rows={dm.queries} label={(r) => r.q} value={(r) => r.n} fmt={(n) => `${n}×`} empty="No typed searches yet." /></section>
        <section className={card}><h2 className="font-extrabold text-stone-900 mb-2">Stay types people want</h2>
          <Bars rows={dm.categories} label={(r) => r.category} value={(r) => r.n} /></section>
        <section className={card}><h2 className="font-extrabold text-stone-900 mb-2">Group size and length of stay</h2>
          <Bars rows={dm.guestMix} label={(r) => `${r.guests} guests`} value={(r) => r.n} />
          <div className="h-3" /><Bars rows={dm.nightsMix} label={(r) => `${r.nights} nights`} value={(r) => r.n} empty="" /></section>
      </div>

      <section className={card}>
        <h2 className="font-extrabold text-stone-900">Searches that found nothing</h2>
        <p className="text-xs text-stone-500 mb-2">Unmet demand: consider recruiting hosts or adding stays for these.</p>
        {dm.zeroResults.length === 0 ? <p className="text-sm text-stone-500">None. Every search found something.</p> : (
          <ul className="text-sm divide-y divide-stone-100">{dm.zeroResults.map((r: any, i: number) => (
            <li key={i} className="py-1.5 flex justify-between"><span>{r.q}{r.zone ? ` · ${r.zone}` : ''}{r.category ? ` · ${r.category}` : ''}{r.guests ? ` · ${r.guests} guests` : ''}</span><b>{r.n}×</b></li>))}</ul>)}
      </section>

      <section className={card}>
        <h2 className="font-extrabold text-stone-900 mb-3">From search to booking</h2>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-center">
          {[['Searched', f.searchers], ['Opened a stay', f.viewers], ['Started booking', f.bookingsStarted], ['Paid / confirmed', f.confirmed], ['WhatsApp taps', f.whatsappClicks]].map(([l, v]) => (
            <div key={String(l)}><div className="text-2xl font-extrabold">{v}</div><div className="text-[11px] font-bold uppercase text-stone-500">{l}</div></div>))}
        </div>
        <p className="text-xs text-stone-500 mt-2">{f.viewRate}% of visitors who searched opened a stay. {f.conversion}% of started bookings were paid.</p>
      </section>

      <div className="grid md:grid-cols-2 gap-4">
        <section className={card}><h2 className="font-extrabold text-stone-900 mb-2">Revenue by month</h2>
          <Bars rows={m.revenueByMonth} label={(r) => r.month} value={(r) => r.revenue} fmt={kes} empty="No confirmed bookings yet." /></section>
        <section className={card}><h2 className="font-extrabold text-stone-900 mb-2">Revenue by area</h2>
          <Bars rows={m.revenueByZone} label={(r) => r.zone} value={(r) => r.revenue} fmt={kes} empty="No confirmed bookings in this period." /></section>
      </div>

      <section className={card}>
        <h2 className="font-extrabold text-stone-900 mb-2">Stays: attention vs bookings</h2>
        <div className="overflow-x-auto"><table className="w-full text-xs">
          <thead><tr className="text-left text-stone-500"><th className="py-1">Stay</th><th>Area</th><th className="text-right">Views</th><th className="text-right">Bookings</th><th className="text-right">Revenue</th></tr></thead>
          <tbody>{a.stays.map((s: any) => <tr key={s.id} className="border-t border-stone-100"><td className="py-1.5 font-semibold">{s.title}</td><td>{s.zone}</td><td className="text-right">{s.views}</td><td className="text-right">{s.bookings}</td><td className="text-right">{kes(s.revenue)}</td></tr>)}</tbody>
        </table></div>
        <p className="text-xs text-stone-500 mt-2">Lots of views but no bookings usually means the price, photos or description need work.</p>
      </section>

      <div className="grid md:grid-cols-2 gap-4">
        <section className={card}><h2 className="font-extrabold text-stone-900 mb-2">Arrivals, next 7 days</h2>
          {ops.arrivals.length === 0 ? <p className="text-sm text-stone-500">None.</p> : ops.arrivals.map((x: any) => (
            <div key={x.ref} className="text-xs py-1.5 border-t border-stone-100 first:border-0"><b>{x.check_in}</b> · {x.property} · {x.guest_name} (<a className="underline" href={`tel:+${x.guest_phone}`}>+{x.guest_phone}</a>){x.balance_kes > 0 && <span className="text-amber-700 font-semibold"> · collect {kes(x.balance_kes)}</span>}</div>))}
          <h3 className="font-bold text-xs mt-3">Leaving today</h3>
          {ops.departures.length === 0 ? <p className="text-xs text-stone-500">None.</p> : ops.departures.map((x: any) => <div key={x.ref} className="text-xs py-1">{x.property} · {x.guest_name}</div>)}
        </section>
        <section className={card}><h2 className="font-extrabold text-stone-900 mb-2">Needs attention</h2>
          <p className="text-xs text-stone-500">Unpaid holds right now: <b>{ops.activeHolds.n}</b> ({kes(ops.activeHolds.v)})</p>
          {a.occupancy.idleStays.length > 0 && <p className="text-xs mt-2"><b>No bookings in the next 30 days:</b> {a.occupancy.idleStays.join(', ')}</p>}
          <h3 className="font-bold text-xs mt-3">Listings to improve (fewer than 5 photos, or no reviews)</h3>
          {ops.needAttention.length === 0 ? <p className="text-xs text-stone-500">All good.</p> : ops.needAttention.map((x: any) => <div key={x.id} className="text-xs py-1">{x.title}: {x.photos} photos, {x.reviews} reviews</div>)}
        </section>
      </div>
    </div>
  );
}
