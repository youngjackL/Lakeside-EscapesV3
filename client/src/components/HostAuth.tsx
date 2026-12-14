import { useState } from 'react';
import { api, setToken } from '../lib/api';

const input = 'w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-stone-900';

export default function HostAuth({ onAuthed }: { onAuthed: () => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      const r: any = mode === 'login'
        ? await api.host.login({ email: f.email, password: f.password })
        : await api.host.register(f);
      setToken(r.token);
      onAuthed();
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  };

  return (
    <form onSubmit={submit} className="max-w-sm mx-auto space-y-3 py-4">
      <h3 className="font-extrabold text-stone-900 text-lg">{mode === 'login' ? 'Host login' : 'Become a host'}</h3>
      <p className="text-xs text-stone-500">
        {mode === 'login' ? 'Manage your stays, bookings and blocked dates.' : 'List your Naivasha stay with 0% commission. New listings are reviewed before going live.'}
      </p>
      {mode === 'register' && (
        <>
          <input className={input} placeholder="Full name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
          <input className={input} type="tel" placeholder="Phone (for guests & payouts)" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} required />
        </>
      )}
      <input className={input} type="email" placeholder="Email" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required />
      <input className={input} type="password" placeholder="Password (8+ characters)" minLength={mode === 'register' ? 8 : 1}
        autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required />
      {err && <p className="text-xs font-semibold text-rose-600 bg-rose-50 px-3 py-2 rounded-lg">{err}</p>}
      <button disabled={busy} className="w-full py-3 rounded-xl bg-stone-900 text-white font-bold text-sm disabled:opacity-50">
        {busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}
      </button>
      <button type="button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setErr(''); }} className="w-full text-xs text-stone-600 underline">
        {mode === 'login' ? 'New here? Create a host account' : 'Already hosting? Log in'}
      </button>
    </form>
  );
}
