import { useState } from 'react';
import { api } from '../lib/api';

const input = 'w-full px-3 py-2 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-stone-900';

/** Only guests with a confirmed stay can review: they prove it with booking ref + phone. */
export function ReviewForm({ propertyId, onDone }: { propertyId: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ ref: '', phone: '', rating: 5, text: '', location: '' });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      await api.postReview(propertyId, { ...f, ref: f.ref.trim().toUpperCase() });
      setMsg({ ok: true, text: 'Thank you! Your verified review is now live.' });
      onDone();
    } catch (err: any) { setMsg({ ok: false, text: err.message }); }
    setBusy(false);
  };

  if (!open) return (
    <button onClick={() => setOpen(true)} className="text-sm font-semibold underline text-stone-700">
      Stayed here? Write a verified review
    </button>
  );
  return (
    <form onSubmit={submit} className="p-4 rounded-2xl border border-stone-200 space-y-3 bg-stone-50">
      <p className="text-xs text-stone-500">Use the booking reference and phone number from your confirmation SMS.</p>
      <div className="grid grid-cols-2 gap-3">
        <input className={input} placeholder="Booking ref (VSH-…)" value={f.ref} onChange={(e) => setF({ ...f, ref: e.target.value })} required />
        <input className={input} placeholder="Phone used to book" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} required />
        <select className={input + ' bg-white'} value={f.rating} onChange={(e) => setF({ ...f, rating: Number(e.target.value) })}>
          {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{'★'.repeat(n)} ({n})</option>)}
        </select>
        <input className={input} placeholder="Where are you from? (optional)" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} />
      </div>
      <textarea className={input} rows={3} minLength={10} maxLength={1000} placeholder="How was your stay?" value={f.text}
        onChange={(e) => setF({ ...f, text: e.target.value })} required />
      {msg && <p className={`text-xs font-semibold ${msg.ok ? 'text-emerald-700' : 'text-rose-600'}`}>{msg.text}</p>}
      <button disabled={busy} className="px-4 py-2 rounded-xl bg-stone-900 text-white text-sm font-bold disabled:opacity-50">
        {busy ? 'Checking…' : 'Submit review'}
      </button>
    </form>
  );
}

/** Lead capture: the host calls back, even when the guest isn't ready to book. */
export function InquiryForm({ propertyId, hostName }: { propertyId: string; hostName: string }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: '', phone: '', message: '' });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      await api.postInquiry(propertyId, f);
      setMsg({ ok: true, text: `Sent! ${hostName} will call or WhatsApp you shortly.` });
      setF({ name: '', phone: '', message: '' });
    } catch (err: any) { setMsg({ ok: false, text: err.message }); }
    setBusy(false);
  };

  if (!open) return (
    <button onClick={() => setOpen(true)} className="text-sm font-semibold underline text-stone-700">
      Have a question? Message {hostName.split(' ')[0]}
    </button>
  );
  return (
    <form onSubmit={submit} className="p-4 rounded-2xl border border-stone-200 space-y-3 bg-stone-50">
      <div className="grid grid-cols-2 gap-3">
        <input className={input} placeholder="Your name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
        <input className={input} type="tel" placeholder="Phone / WhatsApp" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} required />
      </div>
      <textarea className={input} rows={3} minLength={5} maxLength={800} placeholder="Do you allow dogs? Is there parking for 3 cars?…"
        value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} required />
      {msg && <p className={`text-xs font-semibold ${msg.ok ? 'text-emerald-700' : 'text-rose-600'}`}>{msg.text}</p>}
      <button disabled={busy} className="px-4 py-2 rounded-xl bg-stone-900 text-white text-sm font-bold disabled:opacity-50">
        {busy ? 'Sending…' : 'Send message'}
      </button>
    </form>
  );
}
