import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { api } from '../lib/api';
import {
  addDays, addMonths, daysInMonth, diffNights, fmtMonth, fmtShort, monthStart, nextWeekend, todayNairobi, weekday
} from '../lib/dates';

type Range = { checkIn: string; checkOut: string };
type Busy = { start: string; end: string };

/**
 * Availability-aware calendar. A day is "taken" if a night starting that day is booked/held/blocked.
 * Check-out may fall on the first day of a taken block (back-to-back stays), check-in may not.
 */
export default function DateRangePicker({
  propertyId, value, onChange, minNights = 1
}: { propertyId: string; value: Range; onChange: (r: Range) => void; minNights?: number }) {
  const today = todayNairobi();
  const [month, setMonth] = useState(monthStart(value.checkIn || today));
  const [busy, setBusy] = useState<Busy[]>([]);
  const [loading, setLoading] = useState(true);
  const [hint, setHint] = useState('');

  useEffect(() => {
    let live = true;
    setLoading(true);
    api.availability(propertyId)
      .then((r: any) => live && setBusy(r.busy || []))
      .catch(() => live && setBusy([]))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [propertyId]);

  const isTaken = (d: string) => busy.some((r) => r.start <= d && d < r.end);
  // Furthest possible check-out given a check-in = start of the next taken block
  const limitFor = (ci: string) => {
    const next = busy.filter((r) => r.start >= ci).map((r) => r.start).sort()[0];
    return next || addDays(ci, 30);
  };
  const selectingEnd = !!value.checkIn && !value.checkOut;

  const pick = (d: string) => {
    setHint('');
    if (!selectingEnd) { // choose check-in
      if (isTaken(d)) return;
      onChange({ checkIn: d, checkOut: '' });
      return;
    }
    if (d <= value.checkIn) { if (!isTaken(d)) onChange({ checkIn: d, checkOut: '' }); return; }
    if (d > limitFor(value.checkIn)) {
      setHint('Those dates include nights that are already booked.');
      if (!isTaken(d)) onChange({ checkIn: d, checkOut: '' });
      return;
    }
    if (diffNights(value.checkIn, d) < minNights) {
      setHint(`Minimum stay is ${minNights} nights.`);
      return;
    }
    if (diffNights(value.checkIn, d) > 30) { setHint('Maximum stay is 30 nights.'); return; }
    onChange({ checkIn: value.checkIn, checkOut: d });
  };

  const cells = useMemo(() => {
    const lead = (weekday(month) + 6) % 7; // Monday-first
    return [...Array(lead).fill(null), ...Array.from({ length: daysInMonth(month) }, (_, i) => addDays(month, i))];
  }, [month]);

  const weekend = nextWeekend();
  const weekendOk = !isTaken(weekend.checkIn) && !isTaken(addDays(weekend.checkIn, 1));
  const canPrev = month > monthStart(today);

  return (
    <div className="p-3.5 space-y-3" aria-busy={loading}>
      <div className="flex items-center justify-between">
        <div>
          <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-500">Dates</span>
          <span className="text-sm font-bold text-stone-900">
            {value.checkIn ? fmtShort(value.checkIn) : 'Select check-in'}
            {' → '}
            {value.checkOut ? fmtShort(value.checkOut) : 'check-out'}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" disabled={!canPrev} onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month"
            className="w-7 h-7 rounded-full border border-stone-300 flex items-center justify-center disabled:opacity-30 hover:bg-stone-100">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month"
            className="w-7 h-7 rounded-full border border-stone-300 flex items-center justify-center hover:bg-stone-100">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <p className="text-xs font-semibold text-stone-700 text-center">{fmtMonth(month)}</p>
      <div className="grid grid-cols-7 gap-y-1 text-center text-[10px] font-bold text-stone-400">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i}>{d}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-y-1">
        {cells.map((d, i) => {
          if (!d) return <span key={i} />;
          const past = d < today;
          const taken = isTaken(d);
          const start = d === value.checkIn;
          const end = d === value.checkOut;
          const inRange = value.checkIn && value.checkOut && d > value.checkIn && d < value.checkOut;
          // while choosing check-out, days beyond the limit are visually disabled
          const beyond = selectingEnd && d > value.checkIn && d > limitFor(value.checkIn);
          const disabled = past || (taken && !(selectingEnd && d > value.checkIn && d <= limitFor(value.checkIn)));
          const cls = start || end
            ? 'bg-stone-900 text-white font-bold'
            : inRange ? 'bg-stone-200 text-stone-900'
            : disabled || beyond ? 'text-stone-300 ' + (taken && !past ? 'line-through' : '')
            : 'text-stone-800 hover:bg-stone-100';
          return (
            <button key={d} type="button" disabled={disabled} onClick={() => pick(d)}
              aria-label={`${fmtShort(d)}${taken ? ' (unavailable)' : ''}`}
              className={`h-8 text-xs rounded-lg transition ${cls}`}>
              {Number(d.slice(8))}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <button type="button" disabled={!weekendOk}
          onClick={() => { onChange(weekend); setMonth(monthStart(weekend.checkIn)); setHint(''); }}
          className="text-[11px] font-bold text-teal-700 underline disabled:opacity-40 disabled:no-underline">
          Next weekend (Fri–Sun)
        </button>
        {(value.checkIn || value.checkOut) && (
          <button type="button" onClick={() => { onChange({ checkIn: '', checkOut: '' }); setHint(''); }}
            className="text-[11px] text-stone-500 underline">Clear</button>
        )}
      </div>
      {hint && <p className="text-[11px] font-semibold text-rose-600">{hint}</p>}
      {minNights > 1 && !hint && <p className="text-[11px] text-stone-500">Minimum stay: {minNights} nights</p>}
    </div>
  );
}
