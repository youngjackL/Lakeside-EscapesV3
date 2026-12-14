import React, { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api';
import AdminPricing from './AdminPricing';
import AdminInsights from './AdminInsights';

/**
 * Back-office at /#/admin for the operator. Sign in with the server's ADMIN_TOKEN.
 * Tabs: overview numbers, all bookings, stays waiting for approval, refunds owed, guest enquiries.
 */
const kes = (n: number) => `KES ${Math.round(Number(n) || 0).toLocaleString('en-KE')}`;
const TABS = ['Overview', 'Insights', 'Pricing', 'Bookings', 'Stays', 'Refunds', 'Enquiries'] as const;
type Tab = (typeof TABS)[number];
const KEY = 'le_admin_token';

const PILL: Record<string, string> = {
  confirmed: 'bg-emerald-100 text-emerald-800', pending_payment: 'bg-amber-100 text-amber-800',
  cancelled: 'bg-rose-100 text-rose-700', expired: 'bg-stone-100 text-stone-600'
};

export default function AdminPage() {
  const [token, setToken] = useState<string>(() => { try { return sessionStorage.getItem(KEY) || ''; } catch { return ''; } });
  const [input, setInput] = useState('');
  const [tab, setTab] = useState<Tab>('Overview');
  const [rows, setRows] = useState<{ tab: Tab; data: any } | null>(null);
  const [staysFilter, setStaysFilter] = useState<'pending' | 'active' | 'hidden'>('pending');
  const [bookingFilter, setBookingFilter] = useState('all');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const logout = useCallback(() => {
    try { sessionStorage.removeItem(KEY); } catch { /* private mode */ }
    setToken(''); setRows(null);
  }, []);

  const path = {
    Insights: null, Pricing: null,
    Overview: '/summary', Bookings: `/bookings?status=${bookingFilter}`, Stays: `/properties?status=${staysFilter}`,
    Refunds: '/refunds', Enquiries: '/inquiries'
  }[tab];

  const load = useCallback(async () => {
    if (!token || !path) return;
    setLoading(true); setError('');
    try { setRows({ tab, data: await api.admin.get(path, token) }); }
    catch (e) {
      if (e instanceof ApiError && e.status === 403) { logout(); setError('That admin token was not accepted.'); }
      else setError((e as Error).message);
    } finally { setLoading(false); }
  }, [token, path, tab, logout]);
  useEffect(() => { load(); }, [load]);

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault(); setError('');
    try {
      await api.admin.get('/summary', input.trim());          // verify before storing
      try { sessionStorage.setItem(KEY, input.trim()); } catch { /* private mode */ }
      setToken(input.trim()); setInput('');
    } catch (err) {
      setError(err instanceof ApiError && err.status === 403 ? 'That admin token was not accepted.'
        : err instanceof ApiError && err.status === 404 ? 'Admin is disabled: set ADMIN_TOKEN on the server.' : (err as Error).message);
    }
  };

  const setStayStatus = async (id: string, status: 'active' | 'hidden', confirmMsg?: string) => {
    if (confirmMsg && !window.confirm(confirmMsg)) return;
    try { await api.admin.post(`/properties/${id}/status`, token, { status }); await load(); }
    catch (e) { setError((e as Error).message); }
  };

  if (!token) {
    return (
      <div className="min-h-screen bg-stone-50 flex items-center justify-center p-4">
        <form onSubmit={signIn} className="w-full max-w-sm bg-white rounded-3xl border border-stone-200 shadow-xl p-7 space-y-4">
          <h1 className="text-xl font-extrabold text-stone-900">Lakeside Escapes · Admin</h1>
          <label className="block text-xs font-semibold text-stone-600">Admin token
            <input type="password" required autoComplete="current-password" value={input} onChange={(e) => setInput(e.target.value)}
              className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm" />
          </label>
          {error && <p role="alert" className="text-xs font-semibold text-rose-600 bg-rose-50 px-3 py-2 rounded-lg">{error}</p>}
          <button className="w-full py-3 rounded-2xl bg-teal-700 text-white font-bold text-sm">Sign in</button>
          <a href="#/" onClick={() => window.location.reload()} className="block text-center text-xs text-stone-500 underline">Back to the site</a>
        </form>
      </div>
    );
  }

  const data = rows?.tab === tab ? rows.data : null;
  const list = (key: string): any[] => (data?.[key] as any[]) || [];

  return (
    <div className="min-h-screen bg-stone-50">
      <header className="bg-white border-b border-stone-200">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <h1 className="font-extrabold text-stone-900">Lakeside Escapes · Admin</h1>
          <div className="flex items-center gap-4 text-xs font-bold">
            <button onClick={load} className="text-stone-600 underline">Refresh</button>
            <button onClick={logout} className="text-stone-600 underline">Sign out</button>
          </div>
        </div>
        <nav className="max-w-6xl mx-auto px-4 flex gap-5 overflow-x-auto" aria-label="Admin sections">
          {TABS.map((t) => (
            <button key={t} onClick={() => setTab(t)} aria-current={tab === t}
              className={`py-2.5 text-xs font-bold border-b-2 whitespace-nowrap ${tab === t ? 'border-stone-900 text-stone-900' : 'border-transparent text-stone-500'}`}>{t}</button>
          ))}
        </nav>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-3">
        {error && <p role="alert" className="text-xs font-semibold text-rose-600 bg-rose-50 px-3 py-2 rounded-lg">{error}</p>}
        {loading && !data && <p className="text-xs text-stone-500">Loading…</p>}

        {tab === 'Insights' && <AdminInsights token={token} />}
        {tab === 'Pricing' && <AdminPricing token={token} />}

        {tab === 'Overview' && data && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              ['Confirmed bookings', data.confirmedBookings], ['Booked value', kes(data.grossKES)],
              ['M-Pesa collected', kes(data.collectedKES)], ['Arrivals, next 14 days', data.arrivalsNext14d],
              ['Stays awaiting approval', data.pendingStays], ['Refunds to send', data.refundsDue], ['Enquiries', data.inquiries]
            ].map(([label, value]) => (
              <div key={String(label)} className="bg-white border border-stone-200 rounded-2xl p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">{label}</div>
                <div className="text-2xl font-extrabold text-stone-900 mt-1">{value}</div>
              </div>
            ))}
          </div>
        )}

        {tab === 'Bookings' && (
          <>
            <select value={bookingFilter} onChange={(e) => setBookingFilter(e.target.value)} className="px-3 py-2 rounded-lg border border-stone-300 text-xs bg-white" aria-label="Filter bookings">
              {['all', 'confirmed', 'pending_payment', 'cancelled', 'expired'].map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
            </select>
            {data && list('bookings').length === 0 && <p className="text-sm text-stone-500">No bookings yet.</p>}
            {list('bookings').map((b) => (
              <div key={b.ref} className="bg-white border border-stone-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
                <div>
                  <div className="font-bold text-stone-900">{b.property} <span className="text-stone-400 font-medium">· {b.ref}</span></div>
                  <div className="text-xs text-stone-500">{b.guest_name} · <a className="underline" href={`tel:+${b.guest_phone}`}>+{b.guest_phone}</a> · {b.guests} guests · {b.check_in} → {b.check_out} ({b.nights}n)</div>
                  {b.balance_kes > 0 && b.status === 'confirmed' && <div className="text-xs font-semibold text-amber-700">Balance {kes(b.balance_kes)} due on arrival</div>}
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-extrabold">{kes(b.total_kes)}</span>
                  <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${PILL[b.status] || PILL.expired}`}>{b.status.replace('_', ' ')}</span>
                </div>
              </div>
            ))}
          </>
        )}

        {tab === 'Stays' && (
          <>
            <div className="flex gap-2">
              {(['pending', 'active', 'hidden'] as const).map((s) => (
                <button key={s} onClick={() => setStaysFilter(s)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold ${staysFilter === s ? 'bg-stone-900 text-white' : 'bg-white border border-stone-300 text-stone-700'}`}>{s}</button>
              ))}
            </div>
            {data && list('properties').length === 0 && <p className="text-sm text-stone-500">Nothing {staysFilter}.</p>}
            {list('properties').map((p) => (
              <div key={p.id} className="bg-white border border-stone-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
                <div>
                  <div className="font-bold text-stone-900">{p.title} <span className="text-stone-400 font-medium">· {p.zone}</span></div>
                  <div className="text-xs text-stone-500">{p.host} · <a className="underline" href={`tel:${p.phone}`}>{p.phone}</a> · {kes(p.price_kes)}/night</div>
                </div>
                <div className="flex gap-3 items-center">
                  {p.status !== 'active' && (
                    <button onClick={() => setStayStatus(p.id, 'active', 'Publish this stay? Call the host to verify it first.')}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold">Approve &amp; publish</button>)}
                  {p.status !== 'hidden' && (
                    <button onClick={() => setStayStatus(p.id, 'hidden', 'Hide this stay from the site?')} className="text-xs font-bold text-rose-600 underline">Hide</button>)}
                </div>
              </div>
            ))}
          </>
        )}

        {tab === 'Refunds' && (
          <>
            {data && list('refunds').length === 0 && <p className="text-sm text-stone-500">No refunds owed.</p>}
            {list('refunds').map((r) => (
              <div key={r.ref} className="bg-white border border-rose-200 rounded-2xl p-4 text-sm">
                <div className="font-bold text-rose-700">M-Pesa {r.mpesa_receipt} · {kes(r.amount_kes)} · +{r.phone}</div>
                <div className="text-xs text-stone-500">{r.guest_name} · booking {r.ref} is {r.status}. Money was received but the stay is not confirmed: reverse it from the M-Pesa Business portal.</div>
              </div>
            ))}
          </>
        )}

        {tab === 'Enquiries' && (
          <>
            {data && list('inquiries').length === 0 && <p className="text-sm text-stone-500">No enquiries yet.</p>}
            {list('inquiries').map((q) => (
              <div key={q.id} className="bg-white border border-stone-200 rounded-2xl p-4 text-sm">
                <div className="font-bold text-stone-900">{q.name} · <a className="underline font-semibold" href={`tel:${q.phone}`}>{q.phone}</a>
                  <span className="text-stone-400 font-medium"> · {q.property_id || 'general'} · {String(q.created_at).slice(0, 10)}</span></div>
                <p className="text-xs text-stone-600 mt-1 whitespace-pre-wrap">{q.message}</p>
              </div>
            ))}
          </>
        )}
      </main>
    </div>
  );
}
