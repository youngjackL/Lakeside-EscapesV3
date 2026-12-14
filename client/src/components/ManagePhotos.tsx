import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import PhotoUploader from './PhotoUploader';

/** Hosts change the photos of a stay they already listed: add, remove, reorder, choose the cover. */
export default function ManagePhotos({ stays, onSaved }: { stays: any[]; onSaved?: () => void }) {
  const [id, setId] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => { if (!id && stays[0]) setId(stays[0].id); }, [stays, id]);
  useEffect(() => { setPhotos(stays.find((s) => s.id === id)?.images || []); setMsg(null); }, [id, stays]);
  if (!stays.length) return null;

  const save = async () => {
    setMsg(null);
    try { await api.host.setImages(id, photos); setMsg({ ok: true, text: 'Photos saved.' }); onSaved?.(); }
    catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
  };
  return (
    <section className="space-y-3 border-t border-stone-200 pt-5">
      <h3 className="font-bold text-stone-900 text-sm">Manage photos</h3>
      <select value={id} onChange={(e) => setId(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm">
        {stays.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
      </select>
      <PhotoUploader value={photos} onChange={setPhotos} onBusy={setBusy} />
      <button type="button" onClick={save} disabled={busy || !photos.length} className="px-4 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50">
        {busy ? 'Uploading…' : 'Save photos'}
      </button>
      {msg && <p className={`text-xs font-semibold ${msg.ok ? 'text-emerald-700' : 'text-rose-600'}`}>{msg.text}</p>}
    </section>
  );
}
